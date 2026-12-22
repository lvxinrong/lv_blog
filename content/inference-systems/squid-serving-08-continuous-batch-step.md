+++
title = "手搓推理系统 08：Continuous Batching 的第一步——单步执行与动态加入"
slug = "squid-serving-08-continuous-batch-step"
date = 2026-12-22T11:44:28+08:00
lastmod = 2026-12-22
draft = false
tags = ["LLM", "Squid-Serving", "推理系统", "Continuous Batching", "Scheduler", "手搓推理系统"]
summary = "从固定 Batch 走向动态调度：实现可断言的调度轨迹、BatchStepState、start_batch_step 与 decode_one_step，再把新请求 C 的状态合并进正在运行的 A、B。真实 Qwen 中三者随后共享一次 Decode，输出与各自串行结果一致，全量回归 86 项通过。自动 Continuous Runner 初版已实现并在逐行复查，已识别新 Batch 与运行途中加入请求的不同 Decode 语义；HTTP 接入和性能验收仍待完成。"
[cover]
    image = "covers/squid-serving-08-continuous-batch-step.jpg"
    alt = "手搓推理系统 08：单步执行与动态加入"
    hiddenInList = true
    hiddenInSingle = true
+++

> 这是「手搓推理系统」的第 08 篇。
>
> 固定 Batch 已能处理变长历史、变长输入和交错 EOS。下一步是让新请求在 Batch 运行途中到达并加入。

此前的 `/v1/batch_generate` 是一次调用携带固定请求组，不能表示：

```text
A、B 正在生成
→ C 随后到达
→ C 在下一个调度边界加入
→ A 先结束，B、C 继续
```

这就是 Continuous Batching 要解决的第一个最小场景。

## 一、先建立可观察的调度轨迹

新增 `ContinuousBatchScheduler`、`ContinuousRequestSpec` 和 `ContinuousScheduleEvent`，先把请求到达、Prefill、Decode 和 Finish 组成可断言的事件序列。

命名上与已有类型分开：

```text
ScheduleRequest：当前 FIFO / HTTP 的调度请求
ContinuousRequestSpec：连续调度实验输入
ContinuousScheduleEvent：连续调度轨迹事件
BatchRequestContext：Batch 执行上下文
```

测试场景中，A 需要 3 个 Token，B 需要 4 个，C 在 step 2 到达并需要 3 个。

真实轨迹为：

```text
(0, prefill, [A, B])
(0, decode, [A, B])
(1, decode, [A, B])
(2, prefill, [C])
(2, decode, [A, B, C])
(2, finish, [A])
(3, decode, [B, C])
(3, finish, [B])
(4, decode, [C])
(4, finish, [C])
```

这里验证了 C 的动态加入、A 的独立退出，以及活跃 Batch 的顺序保持。

但轨迹模型只回答“调度顺序是什么”，不证明模型已经执行。

## 二、为什么一次性 Runtime 不够

`run_variable_batch()` 会一次执行到所有请求结束，无法在中途暂停并插入 C。

Continuous Batching 需要可暂停、可恢复的单步状态，因此新增：

```text
BatchStepState
├─ contexts
├─ active_indices
├─ next_tokens
├─ past_kv
├─ position_offsets
├─ history_mask
└─ results
```

`decode_one_step()` 每次只执行一次 Decode Forward：

```text
使用 next_tokens 与 past_kv 执行 Forward
→ 更新位置、Mask 和每请求计算数量
→ 采样下一个 Token
→ 处理 EOS 与活跃行过滤
→ 返回下一步仍可继续使用的状态
```

真实 Qwen 对照证明，拆成单步后，Token IDs、num_computed_tokens 和 KV 与一次性 Batch 生成一致。

## 三、新请求也要进入同一种状态

新增 `start_batch_step()`，让请求完成 Prefill 和首 Token 采样后直接生成 `BatchStepState`。

对于无缓存新请求：

```text
Prefill 后 position_offset = 输入长度
history_mask = 当前有效输入
num_computed_tokens = 输入长度
next_tokens = 首 Token
```

真实 Qwen 验证中，C 的启动状态与独立单请求首 Token 和 KV 一致：

```text
request_c_first_token=[691]
New request prefill produces a valid BatchStepState
```

这样初始 A、B 和后续 C 都可以用同一种状态描述，不再为首请求和后到请求维护两套执行结构。

## 四、合并正在运行与新到达的状态

`merge_batch_step_states()` 负责把 C 合并进 A、B。

关键步骤是：

```text
识别并去除旧 Padding
→ 按当前真实历史长度重新左 Padding
→ 重建 history_mask
→ 拼接 next_tokens
→ 对齐 position_offsets
→ 保持 original_index → Session / Result 映射
```

合并时，A、B、C 的下一个位置分别为 5、7、2，活跃 Batch 为 `[0, 1, 2]`。

这也意味着 Batch 行位置和原始请求身份继续分离：C 加入后，不需要改变任何已有 Session 的标识。

## 五、活跃结果不能沿用旧 KV 快照

第一版合并后出现 KV 形状不一致，原因不是 Mask，而是结果对象复用：

- A、B 在之前已经 finalize，past_kv 不是 None；
- 合并继续 Decode 后，finalize 只在 past_kv is None 时写入；
- 因而 A、B 保留了合并前的旧 KV 快照。

修复为：

```text
活跃请求每次 finalize 都根据当前 state.past_kv 刷新结果
EOS 请求已退出 active_indices，保留 EOS 当时的快照
```

这条边界保证了状态可以暂停、合并、继续执行，而不会把旧资源误认为当前结果。

## 六、真实 C 动态加入

合并后只执行一次共享 Decode，A、B 生成第四个 Token，C 生成第二个 Token。

真实输出：

```text
merged_request_0_generated=[2, 9, 2, 9]
merged_request_0_max_kv_diff=0.0003662109375

merged_request_1_generated=[323, 279, 2732, 315]
merged_request_1_max_kv_diff=0.00030517578125

merged_request_2_generated=[691, 14]
merged_request_2_max_kv_diff=0.0002899169921875

C joins A and B before one shared decode step
```

A、B、C 的 Token IDs、计算数量和去除 Padding 后的 KV 分别与独立串行结果一致。

全量回归保持：

```text
86 passed
```

这一步不再只是轨迹模拟：C 已在真实 Batch 执行中加入，并与 A、B 共享了一次 Forward。

## 七、自动 Runner 初版：调度名单与执行状态

随后给出 `ContinuousBatchRunner` 初版，把前面的调度模拟与真实 BatchStepState 组合起来。本轮没有继续增加功能，而是逐行阅读并核对其语义。

Runner 的关键数据分为：

```text
pending：尚未到 arrival_step 的请求
waiting：已经到达、等待 Batch 空位的请求
state：当前真实执行状态，包含活跃行、KV、位置、Mask 与结果
finished：已经结束请求的 request_id 集合
all_results：request_id → BatchRequestResult 的结果汇总
events：实际 Runner 的调度轨迹
step：本次运行内所有请求共享的调度时间轴
```

`ContinuousExecutionRequest` 将调度 spec 与执行 context 组合起来；`ContinuousRunResult` 同时返回事件轨迹和每请求真实结果。

当前 Runner 仍是一个有限输入的实验执行器：构造时传入完整 requests，一次 run 处理完整组请求。真实服务需要长生命周期 Runner 与动态 submit，不能按调度步重新创建。

## 八、本轮代码阅读确认的执行语义

### `had_active` 是本轮开始时的快照

它表示本轮准入前是否已经存在活跃 Batch，不等于准入后的 `state.active_indices`。

如果本轮从空闲状态启动新 Batch：

```text
had_active = False
→ start_batch_step 已完成 Prefill 和首 Token
→ 跳过额外 decode_one_step
→ 避免新 Batch 在本轮多生成一个 Token
```

如果本轮开始前已有活跃 Batch：

```text
had_active = True
→ 新到请求可以单独 Prefill 并 merge
→ 对合并后的完整 state 执行一次 decode_one_step
```

Decode 事件在真正调用 decode_one_step 之前记录，是为了保留本步开始时的参与者名单；否则 EOS 请求在执行后退出，事件会漏掉它实际参与过本步 Decode 的事实。

### 新 Batch 与运行途中加入的语义并不完全相同

当前实现中，新 Batch 启动时，每个请求本轮只经过 Prefill 和首 Token；但 C 加入已有 Batch 时，会先单独 Prefill，再跟随 A、B 参与合并后的 Decode，因此 C 在同一调度步可能产生两个 Token。

这不是理解错误，而是当前 Runner 明确存在的不对称：

```text
新 Batch 启动：Prefill + 首 Token，本轮不额外 Decode
已有 Batch 加入：Prefill + 合并后立即参与 Decode
```

如果希望统一为“新请求每轮最多产生一个 Token”，后续应让旧 Batch 先 Decode，再 Prefill 和合并新请求，或在合并当步不让新请求参与 Decode。当前先把这一语义记录下来，不在代码阅读阶段悄悄改变行为。

### 当前输入限制与后续优化

初始组批仍要求 input_ids 等长，以形成规则 `[B, T]` 张量。真实服务需要接入已有的分路 Prefill + 共享 Decode，或实现输入 Padding、逐行位置和有效 Mask。

运行途中准入当前每次取一个 waiting 请求，分别 Prefill 和 merge，能够自然支持不同长度。后续可按剩余空位批量准入，让同长度新请求共享 Prefill，但应先有性能证据再优化。

## 九、晚间逐行复查：把单步状态的时序钉牢

Runner 主流程读完后，复习回到 `batch_step.py`。这一遍没有新增实现，也没有把代码阅读当成新的运行验收；目的是把每个字段什么时候写入、什么时候过滤、什么时候才真正推进说清楚。

### `_sample_and_filter()`：采样与过滤是两类动作

Prefill 或 Decode 输出的 `logits` 形状为 `(B, T, vocab_size)`，其中保存的是词表原始分数，不是 Softmax 后的概率。取最后一个 Token 位置时：

```text
logits[:, -1, :]：(B, T, vocab_size) → (B, vocab_size)
sample_next()：按词表维 argmax，并用 keepdim 保留维度 → (B, 1)
reshape(-1).tolist()：展开成一维 Python 整数列表，供逐行记录
```

这里再次确认：整数索引 `-1` 会删除序列维；如果要用最后一个位置并保留 `(B, 1)`，应写切片 `-1:`。

`_sample_and_filter()` 每次都会采样并记录新 Token、更新 `state.next_tokens`；只有出现 EOS 时，才会保存退出请求的单行 KV，并按 `continuing_rows` 过滤 `next_tokens`、`past_kv`、`active_indices`、`position_offsets` 和 `history_mask`。

它不会自行推进位置或追加历史 Mask。没有 EOS 时，这些字段只保留原状；有 EOS 时，也只是过滤活跃行。

### `start_batch_step()`：Prefill、首 Token 与状态初始化

函数入口不是只做 Prefill，而是完成：

```text
完整 Prompt Prefill
→ 得到初始 KV Cache 与 logits
→ 采样并记录首 Token
→ 初始化后续 Decode 所需的 BatchStepState
→ 处理首 Token 即 EOS 的边界
```

创建 state 时，`next_tokens=input_ids[:, :1]` 只是 `(B, 1)` 的占位值，提供正确的形状、数据类型和设备信息；它并不表示 Prompt 的第一个 Token 是预测结果，随后会被真实采样结果覆盖。

`position_offsets=[input_length] * batch_size` 表示当前等长 Batch 的下一次 Decode 都从 `input_length` 位置开始。首 Token 虽然已经采样，却尚未作为输入送入模型，所以这里不是 `input_length + 1`。

初始 `history_mask` 是 `(B, T)` 的全 `True` 布尔张量，只表示等长 Prompt 没有 Padding、每个位置都是有效 Token。它不是完整 Attention Mask，因果遮罩仍由模型负责。

每个请求同时拥有独立的 `BatchRequestResult`：

```text
generated_token_ids=[]：首 Token 尚未写入，随后由采样阶段追加
past_kv=None：运行中的 KV 统一保存在 state.past_kv，退出时再拆成单行结果
num_computed_tokens=input_length：只记录已经过模型计算的 Prompt
finish_reason="length"：默认结束原因，不表示此刻已经结束；EOS 时再改写
```

因此，`start_batch_step()` 末尾调用 `_sample_and_filter()` 时，不会再次计算 KV，也不会推进 `position_offsets` 或给 `history_mask` 增加一列；首 Token EOS 只会触发结果保存与活跃行过滤。

### `decode_one_step()`：先消费旧 Token，再提交状态变化

Decode 的时序可以压缩成一句话：**先用旧状态把当前 Token 送入模型，再提交这个 Token 带来的 KV、位置和 Mask 变化，最后采样下一个 Token。**

把本次输入 Token 记为 `t`：

```text
Forward 前：
next_tokens = t
past_kv / history_mask = t 之前的历史
position_offset = t 本次应使用的位置

Forward(t) 后：
past_kv 已包含 t
position_offset += 1，为下一次 Decode 做准备
history_mask 在序列维追加一个 True，标记 t 已成为有效历史
num_computed_tokens += 1，因为 t 真正经过了一次模型计算

最后：
根据新 logits 采样下一个 Token
更新 next_tokens，并处理新 Token 为 EOS 的情况
```

Mask 拼接的形状变化为：

```text
(B, T) + (B, 1) → (B, T + 1)
```

新追加的 `True` 对应刚刚被消费的 `t`，不是尚未采样的下一个 Token。同理，新采样的 Token 要等下一次 Decode 真正进入模型后，才计入 `num_computed_tokens`。

`state.results` 按请求的原始身份保存，因此 Decode 后通过 `active_indices` 找到对应结果并累加计算量；已经结束的请求不再参与 Forward，也不会继续增加。

### `_active_entries()`：合并前先拆行、去旧 Padding

晚间复习停在 `merge_batch_step_states()` 的第一个辅助函数。它把 state 中的活跃请求逐个拆成独立的 `SessionCacheEntry`，去除已有左 Padding，并返回对应的全局原始下标。

这里需要区分三个下标：

```text
row：当前紧凑活跃 Batch 张量中的行号，用来取 past_kv
local_index：当前 helper 用它索引 state.contexts / state.results
context.original_index：请求在 Runner 原始请求列表中的全局身份
```

取出一行 KV 后，函数用第一个 KV 张量的 `shape[2]` 得到物理序列长度，再与真实计算长度比较：

```text
existing_padding = physical_length - num_computed_tokens
```

例如物理长度为 8、真实计算长度为 5，说明左侧已有 3 个 Padding，需要先删除。若差值为负数，说明 KV 与结果计数已经出现不一致，应直接报错，不能继续合并。

返回的 `entries` 携带去 Padding 后的 `past_kv` 和 `cached_token_count`；这里的 `token_ids` 置空，合并所依赖的核心数据是 KV 与真实缓存长度。`active_global_indices` 则按相同顺序保存 `context.original_index`。

这一步只完成了合并前的标准化：**拆行、去旧 Padding、记录身份**。不同请求如何重新左 Padding、重建 Mask 并拼回一个 state，留给下一次继续阅读。

## 十、当前完成边界

已经完成：

- 可断言的连续调度轨迹；
- 可暂停与恢复的 BatchStepState；
- start / merge / decode / finalize 的真实模型验证；
- 真实 Qwen 中 C 动态加入并共享 Decode；
- 自动 Continuous Runner 初版及主流程逐行审查；
- `_sample_and_filter()`、`start_batch_step()` 和 `decode_one_step()` 的本轮逐行复查；
- `_active_entries()` 的拆行、去 Padding 与全局身份映射复查；
- 最近一次全量回归 86 项通过。

尚未完成：

- `merge_batch_step_states()` 主体与 `finalize_batch_step()` 的本轮逐行复查；
- Runner 初版新增测试的执行与验收；
- 新请求 Decode 语义的统一决策；
- 等待队列、线程、真实到达时间与动态 submit；
- 动态加入过程中的 Session 提交、HTTP 输出与资源清理；
- 取消、超时、预算、背压和性能验收。

明天从 `merge_batch_step_states()` 主体继续，随后阅读 `finalize_batch_step()`。代码复习结束后，先执行 `tests/test_continuous_runner.py` 和全量 `pytest`，再决定是否统一后加入请求的 Decode 语义，并用真实 Qwen 验证自动 Runner。当前自动 Runner 仍是复查中的初版，不能替代已经通过的真实手工 Smoke 证据。

> **Continuous Batching 的第一步，不是让请求永远同时开始，而是让它们能在正确边界加入、独立结束。**
