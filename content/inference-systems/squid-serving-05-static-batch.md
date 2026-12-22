+++
title = "手搓推理系统 05：从 B=1 到 B=2，第一次静态 Batch"
slug = "squid-serving-05-static-batch"
date = 2026-12-18T13:32:33+08:00
lastmod = 2026-12-18
draft = false
tags = ["LLM", "Squid-Serving", "推理系统", "Static Batch", "KV Cache", "手搓推理系统"]
summary = "完成单请求主干复习后，以真实 Qwen3-0.6B 验证 B=2 的共享 Prefill、固定长度 Decode、交错 EOS 与跨轮 Session 组批。串行与 Batch 的 Token IDs、KV 和计算数量均完成对照，两个 Session 的 B=1 KV 可组批执行并按 session_id 拆回保存；prepare / execute / commit 三段接口已通过真实模型复验，全量回归 79 项通过。变长 Batch 与 HTTP 接入仍待完成。"
[cover]
    image = "covers/squid-serving-05-static-batch.jpg"
    alt = "手搓推理系统 05：从 B=1 到 B=2，第一次静态 Batch"
    hiddenInList = true
    hiddenInSingle = true
+++

> 这是「手搓推理系统」的第 05 篇。
>
> 单请求主干复习完成后，终于可以把张量的第一维真正利用起来：`B=1 → B=2`。

在单请求阶段，`input_ids` 的形状一直是 `[1, T]`。HTTP 可以并发接入，但 FIFO 只有一个执行槽，模型每次 Forward 也只处理一个请求。

这次先不碰 HTTP、Scheduler、Session 和缓存复用，只验证一个最小问题：

> **两个等长请求能否组成 `[2, T]`，共享一次 Forward，并保持与两个 B=1 请求相同的结果？**

## 一、先限定实验边界

本轮实验条件为：

```text
模型：Qwen3-0.6B
设备：CPU
输入 A：[1, 2, 3, 4]
输入 B：[5, 6, 7, 8]
Batch 输入：[2, 4]
采样：temperature=0.0
```

固定长度生成阶段额外限定：

- `max_new_tokens=4`；
- 初始 `past_kv=None`、`position_offset=0`；
- 不处理 EOS，先排除某一行提前结束的复杂度；
- 不接 HTTP、FIFO、Session、TTL、取消和背压；
- 不根据 Forward 次数直接推导性能或吞吐收益。

保留单请求 `runtime.py` 作为基线，新增独立 `batch_runtime.py`，不在第一步改动原有生成路径。

## 二、第一步：B=2 的共享 Prefill

实验用 `CountingModel` 包装同一个真实模型，分别执行：

```text
串行路径：
model(A)
model(B)

Batch 路径：
model(torch.cat([A, B], dim=0))
```

真实输出为：

```text
serial_forward_calls=2
batch_forward_calls=1
batch_input_shape=(2, 4)
batch_logits_shape=(2, 4, 151936)
max_logits_diff=0.0
max_kv_diff=0.0
B=2 shared prefill matches two serial prefill calls
```

这一步证明：

- 当前模型能够接受 `B=2`；
- 一次共享 Forward 可以产生两个 Batch 行的 logits 和 KV；
- 两个 Batch 行与各自独立 B=1 的结果逐值一致；
- Batch 行没有发生数据串位。

脚本位于 `scripts/smoke_static_batch.py`。

## 三、从 B 的作用理解共享计算

过去我一直把 B 当成 1，因此容易把模型执行理解成“一个 Server 只能串行处理请求”。

实际上需要分两层：

```text
Scheduler 层面：
一个批次执行完，再执行下一个批次，仍然可以串行

Batch 内部：
多个请求合并成张量，一次 Forward 共同计算
```

模型权重只有一份，但每个请求拥有独立的输入行、KV 和输出：

```text
input_ids：[B, T]
logits：[B, T, vocab_size]
```

在 GPU 上，这些矩阵运算可以利用设备的并行计算能力；在当前 CPU 环境中，是否加速则取决于算子向量化、线程和内存带宽。Batch 是执行结构，不是性能保证。

## 四、第二步：固定长度的完整 Decode

随后把实验扩展到 4 个采样 step。每个 step 都从 `[B, vocab_size]` 中采样：

```text
next_tokens：[B, 1]
→ 如果需要继续生成
→ 将 next_tokens 与 past_kv 一起送入下一次 Forward
→ position_offset 与 num_computed_tokens 同步增加
```

真实输出为：

```text
serial_steps=[[3, 323], [4, 364], [3, 368], [4, 29636]]
batch_steps=[[3, 323], [4, 364], [3, 368], [4, 29636]]
serial_forward_calls=8
batch_forward_calls=4
num_computed_tokens=7
max_kv_diff=0.000396728515625
B=2 fixed-length generation matches serial generation
```

两个请求的 Prompt 长度均为 4，最多生成 4 个 Token：

```text
单请求 Forward：1 次 Prefill + 3 次 Decode = 4 次
两个串行请求：2 × 4 = 8 次
B=2 Batch：4 次共享 Forward
```

最后只采样、不再送回模型的 Token 不计入 KV，因此：

```text
num_computed_tokens = 4 + (4 - 1) = 7
```

完整脚本位于 `scripts/smoke_static_batch_decode.py`。

## 五、浮点比较不能只看“通过”两个字

第一次完整 KV 对照失败在一个很小的差异：

```text
Mismatched elements: 1 / 7168
Greatest absolute difference: 1.5974044799804688e-05
```

Prefill 恰好逐值相同，不代表后续 Decode 每一步都能 bitwise 一致。Batch 形状改变后，底层算子的向量化和归约顺序可能产生微小浮点差异，并在后续 Forward 中继续累积。

实验最终使用：

```python
rtol = 1e-4
atol = 1e-4
```

并记录真实的最大绝对差：

```text
max_kv_diff = 0.000396728515625
```

它大于 `atol` 却仍能通过，是因为 `assert_close` 的判定同时考虑参考值大小：

```text
允许误差 = atol + rtol × |参考值|
```

所以本轮正确结论是：

> **固定步数的 Token IDs 完全一致；最终 KV 在声明的浮点组合容差下通过，而不是全部 bitwise 相等。**

这条结论只覆盖当前输入、模型、设备与采样配置，不推广为所有 Batch 和模型都必然一致。

## 六、两个搬移与检查问题

### `logits[:, -1, :]` 不能写成 `logits[:, -1:, :]`

整理模块时，切片多写了一个冒号，导致后续 `next_tokens` 变成 `[B, 1, 1]`，模型 Embedding 期望 `[B, T]`，最终报：

```text
ValueError: too many values to unpack (expected 3)
```

正确切片为：

```python
logits[:, -1, :]  # [B, vocab_size]
```

修正后，`next_tokens` 恢复为 `[B, 1]`。

### PyCharm 把调用次数推成了 `Literal[0]`

`CountingModel` 的 `calls` 被 IDE 推断为永远为 0，导致 `assert batch_forward_calls == 1` 被误标为不可能成立。显式声明：

```python
self.calls: int = 0
```

既保留关键断言，也不改变运行行为。真实 Forward 次数仍以运行输出为准。

## 七、结果开始按原始请求拆分

固定长度 Batch 的共享结果可以写成 `generated_steps`，但后续一旦某个请求先遇到 EOS，各请求的 KV、结束原因和计算数量就会不同。

因此新增：

```text
BatchRequestResult
├─ generated_token_ids
├─ past_kv
├─ num_computed_tokens
└─ finish_reason
```

`_take_batch_row()` 用于从嵌套 `past_kv` 中切出某个请求的 Batch 行。它没有直接索引外层 `past_kv[row]`，因为外层是模型层数；真正的 Batch 维在每层 K、V 张量内部：

```text
past_kv[row]：会错误地选到某一层
K / V[row:row+1]：才是在选择某个请求，并保留 batch=1 维
```

当前旧的聚合字段暂时保留，服务于固定长度 Smoke；逐行 EOS 实现时还需要继续统一结果接口。

新增 `tests/test_static_batch.py` 后：

```text
4 项静态 Batch 测试通过
全量回归：79 passed
```

覆盖 B=2 与串行结果、B=1 兼容、零生成长度拒绝，以及每请求结果结构。

## 八、下一轮 EOS：活跃行必须有过滤与映射

接下来要处理：

```text
A 在第 2 步遇到 EOS
B 仍需生成到第 4 步
```

不能因为 A 结束就停止整个 Batch，也不能让 A 无意义地继续 Forward，使它的 KV 和计算数量偏离串行结果。

A 退出时需要保留：

```text
包含 EOS 的 generated_token_ids
finish_reason = "eos"
EOS 当时的 past_kv
EOS 当时的 num_computed_tokens
```

后续活跃计算则需要同步过滤：

```text
next_tokens
past_kv
active_indices
```

`active_indices` 保存当前 Batch 行对应的原始请求下标。A 退出后，B 可能从 row 1 变成 row 0，但它仍然必须映射回原来的请求。

这里需要区分：

```text
generated_token_ids：每个请求最终输出了什么
next_tokens：下一次 Forward 要输入哪些活跃请求的 Token
```

## 九、Session 与 Batch 的存储边界

当前设想的持久化边界是：**Session 与 CacheEntry 保持 1v1，Batch 只存在于执行过程中。**

```text
执行前：
多个 Session 的 B=1 CacheEntry
→ 临时组成执行态 Batch

执行结束：
按 original_index 拆回 B=1
→ 分别保存到对应 Session
```

这样 CacheManager 的 `get / save / delete` 不需要理解 Batch，Session 级 TTL、预算、提交和输出也能保持独立。

但 Batch 与执行态 KV 仍然密切相关。特别是不同 Session 的 `cached_token_count` 不同时，历史 KV 的序列长度不同，不能直接拼成等长 Batch。静态 Batch 初期需要限定相同形状，后续再处理变长与 Padding。

## 十、逐行 EOS：从统一生命周期到独立请求生命周期

随后给 `run_static_batch()` 增加了可选 `eos_id`。不传时仍保持固定长度行为；传入后，每个请求可以独立结束。

核心结构包括：

```text
active_indices：当前 Batch 行 → 原始请求下标
request_results：按原始请求分别保存输出、KV、计算数量与结束原因
continuing_rows：当前 step 后仍需继续 Forward 的行
```

EOS 请求在当前 step 就先保存结果：

```text
generated_token_ids 中加入 EOS
finish_reason = "eos"
保留当前 past_kv
保留当前 num_computed_tokens
```

保存发生在下一次 Forward 之前，因此 EOS 不会继续进入 KV，结果与单请求停止时一致。随后再过滤活跃请求的 `next_tokens / past_kv / active_indices`，只让剩余请求继续 Decode。

新增 FakeModel 场景中：

```text
A 第一步生成 EOS
B 继续生成 3 个 Token
```

结果为：

```text
A：[5]，finish_reason="eos"，num_computed_tokens=3
B：[8, 9, 10]，finish_reason="length"，num_computed_tokens=5
Batch Forward：3 次
Batch 行数变化：[2, 1, 1]
tests/test_static_batch.py：5 passed
```

新增 EOS 测试后，全量回归更新为 79 项通过，覆盖原有单请求、固定长度 Batch 与逐行 EOS 路径。

## 十一、关键认知更新：Decode 输入是 `[B_active, 1]`

实现 EOS 后，我一度卡在“请求退出以后，下一次模型输入是不是 `[2, T]`”。根源是仍然把 Decode 输入想象成 Prefill 的完整序列。

实际上：

```text
Prefill：
输入 [B, T]
输出 logits [B, T, vocab_size]

Decode：
输入 [B_active, 1]
输出 logits [B_active, 1, vocab_size]
```

原始 `input_ids [B, T]` 不会在每次 Decode 中重复使用。历史 Token 已经保存在 `past_kv` 中，下一次 Decode 只需输入上一步刚采样的 `next_tokens`，其序列长度固定为 1。

以三个请求为例：

```text
Prefill：
input_ids [3, T]
→ logits [3, T, vocab_size]
→ next_tokens [3, 1]
```

一个请求遇到 EOS 后：

```text
next_tokens：[3, 1] → [2, 1]
past_kv：Batch 维 3 → 2
active_indices：3 个原始下标 → 2 个原始下标
```

下一次 Decode 是：

```python
model(
    next_tokens,       # [2, 1]，不是 [2, T]
    past_kv=past_kv,   # Batch 维为 2
    position_offset=T,
)
```

如果又有一个请求退出：

```text
next_tokens：[2, 1] → [1, 1]
past_kv：Batch 维 2 → 1
```

因此，变化的是**活跃 Batch 数和 past_kv 的历史长度**，不是把原始 `[B, T]` 输入简单删掉一行后继续传给模型。

## 十二、三份数据必须同步过滤

请求退出时，下面三个结构必须使用同一组行选择：

```text
next_tokens
past_kv
active_indices
```

它们始终满足：

```text
next_tokens.shape[0]
== past_kv 的 Batch 维大小
== len(active_indices)
```

否则可能出现：

- 一个请求的 Token 配上另一个请求的 KV；
- Batch 行与原始请求映射错位；
- 已结束请求仍被无意义地继续计算。

`finished_indices` 可以记录哪些原始请求已结束，但不能单独替代 `active_indices`。当 Batch 收缩后，原始请求 2 可能已经从 row 2 变成 row 0，仅靠 finished 集合无法知道当前行应该对应谁。当前 `finish_reason` 已能承担结束状态记录。

当前实现以 `continuing_rows` 是否为空决定何时停止；如果最后所有请求同时 EOS，变量 `active_indices` 可能仍保留旧映射，但对应请求的结果已经保存。后续可整理为先更新 active_indices，再判断是否为空，使变量语义也更直观。

旧聚合字段 `generated_steps / past_kv / num_computed_tokens` 仍用于固定长度 Smoke 兼容；存在 EOS 时，应以 `requests` 中按原始请求保存的结果为准。

## 十三、真实 Qwen 的交错 EOS 验收

为避免依赖自然 Prompt 的 EOS 时机，新增 `scripts/smoke_static_batch_eos.py`，只修改指定 step 的 EOS logit：强制 A 在第一个采样 Token 结束、B 在第三个结束。Prefill、Decode、KV 生成和活跃行过滤仍全部使用真实 Qwen3-0.6B，因此这里验证的是 EOS 控制链路，不宣称自然输入一定按此时间结束。

真实输出为：

```text
A_generated=[151645]
A_finish_reason=eos
A_num_computed_tokens=4
A_max_kv_diff=0.0

B_generated=[323, 364, 151645]
B_finish_reason=eos
B_num_computed_tokens=6
B_max_kv_diff=0.0

serial_forward_calls=4
batch_forward_calls=3
Real-model staggered EOS matches serial generation
```

A 在 Prefill 后立即结束，因此计算数为 Prompt 长度 4；B 在两个普通 Token 后遇到 EOS，因此计算数为 4 + 2 = 6。两个串行请求合计 Forward 4 次，Batch 合计 3 次。

两个请求的 Token IDs、结束原因、num_computed_tokens 均与串行一致，最终 KV 最大差异均为 0.0。这说明当前逐行 EOS、活跃行过滤、KV 拆分和原始请求结果保存已经在真实模型路径上闭环，不再只是 FakeModel 的控制逻辑成立。

## 十四、跨轮 Session 组批与写回

新增 `BatchRequestContext`，把请求的关键身份放在一起：

```text
request_id：取消、日志与状态跟踪
session_id：缓存读取、提交与 TTL
original_index：原始 Batch 位置与结果归位
input_ids：本次完整逻辑输入
```

执行前，两个 Session 分别产生 B=1 的 CacheEntry，再由 `resolve_cache_reuse()` 计算第二轮增量。`stack_past_kv()` 只在执行过程中把多份 B=1 KV 堆叠为 B=2，CacheManager 的 Session 接口不变。

组批辅助函数会明确拒绝除 Batch 维外形状不一致的张量。正常测试验证相同缓存长度可以精确组批、拆回；异常测试验证不同缓存长度不会假装可以直接拼接。两项测试与既有回归共同推进到 72 项。

随后给 `run_static_batch()` 增加 `initial_past_kv` 与 `position_offset`，区分入口缓存和持续变化的 `active_past_kv`。真实跨轮 Smoke 使用两个 Session，各自复用 4 个旧 Token、计算 2 个增量 Token，再生成 3 个 Token，输出为：

```text
A_generated=[5, 14, 16]
A_num_computed_tokens=8
A_max_kv_diff=0.000213623046875

B_generated=[16, 11, 15]
B_num_computed_tokens=8
B_max_kv_diff=0.0002899169921875

serial_forward_calls=6
batch_forward_calls=3
Cross-session cached B=2 matches serial generation
```

两个 Session 的串行第二轮合计 Forward 6 次，Batch 合计 3 次；最终计算数量均为 8，Token IDs 与各自串行结果一致，KV 在既有浮点组合容差内通过。

## 十五、拆回 Session 存储

生成结束后，按 `original_index → session_id` 把每个请求拆回 B=1，并保存：

```text
token_ids = context.input_ids + generated_token_ids
past_kv = 当前请求自己的 B=1 KV
cached_token_count = 当前请求的 num_computed_tokens
```

真实写回结果：

```text
session-a_saved_token_ids=9
session-a_cached_token_count=8
session-b_saved_token_ids=9
session-b_cached_token_count=8
```

两个 Session 的逻辑序列都包含 6 个输入 Token 与 3 个生成 Token，因此长度为 9；最后一个采样 Token 未再进入 KV，所以 cached_token_count 为 8。每份写回 KV 的 Batch 维都恢复为 1，证明没有串 Session，也没有把执行态 B=2 直接塞回 CacheManager。

期间还修复了一个真实问题：初始 Prefill 曾误写为 `past_kv=None`，导致组好的缓存没有进入模型。补充回归后，FakeModel 会记录每次收到的 past_kv 与 position_offset，验证初始缓存没有漏传、偏移也按 Prompt 长度正确推进。最终全量回归达到：

```text
79 passed
```

## 十六、prepare / execute / commit 三段执行接口

最后把 Smoke 中的编排提炼到 `batch_executor.py`：

```text
prepare_batch：
按 session_id 读取 CacheEntry
→ resolve_cache_reuse
→ 校验 original_index 与 position_offset
→ 组批 input_ids 和 initial_past_kv

execute_batch：
调用 run_static_batch
→ 只负责计算，不自动修改旧 CacheEntry

commit_batch_results：
按 original_index → session_id 拆回 B=1
→ 保存新的 Token IDs、KV 与 cached_token_count
```

`PreparedBatch` 统一保存 contexts、Batch 输入、初始 KV 与共享位置偏移。prepare 会拒绝 original_index 不连续、position_offset 不一致，以及有缓存与无缓存请求混合组批；后两种限制分别对应后续变长 Batch 和混合执行需要解决的问题，不用静默降级掩盖。

新增测试验证：

- 有缓存的 prepare / execute / commit 全流程；
- 无缓存的新 Session 路径；
- 不同 position_offset 明确拒绝；
- 缓存与非缓存混合状态明确拒绝。

`tests/test_batch_executor.py` 共 4 项定向测试通过，全量回归达到 79 项。

随后将真实 `smoke_static_batch_cache.py` 切换到这三段接口，串行基线与写回校验保持不变，真实输出仍为：

```text
A_generated=[5, 14, 16]
A_num_computed_tokens=8

B_generated=[16, 11, 15]
B_num_computed_tokens=8

session-a_saved_token_ids=9
session-a_cached_token_count=8
session-b_saved_token_ids=9
session-b_cached_token_count=8
serial_forward_calls=6
batch_forward_calls=3
Cross-session cached B=2 matches serial generation
```

这证明三段接口不仅在 FakeModel 中成立，也完成了真实 Qwen 的跨轮 Session 复验。execute 只计算、commit 才替换缓存的提交边界也得以保留。

## 十七、当前完成边界

已经完成：

- B=2 真实模型共享 Prefill 与固定长度 Decode；
- 串行与 Batch 的逐步 Token 对照；
- FakeModel 与真实 Qwen 的交错 EOS 和 KV 拆分；
- 相同缓存长度下的跨轮 Session 组批、执行、拆回与保存；
- 每请求结果与 Session 映射；
- prepare / execute / commit 可复用接口及真实模型复验；
- 最近一次全量回归 79 项通过。

尚未完成：

- 不同缓存长度请求的变长 Batch 与 Padding；
- HTTP、FIFO、预算、取消与背压接入；
- GPU 或 CPU 的性能与吞吐验收。

至此，等长静态 Batch 基线已正式闭环：全量 79 项回归通过，Prefill、固定长度 Decode、交错 EOS 与跨轮 Session 组批四组真实 Smoke 均已完成。下一步转入不同历史长度的变长 Batch，先验证左 Padding、逐行有效历史 Mask 与独立 position_offset，再考虑 Batch HTTP 接入。

> **B 是张量的第一维，也是单请求走向多请求的第一道门。先证明两行能一起算对，再讨论怎样让更多请求持续进出。**
