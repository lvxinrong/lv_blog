+++
title = "手搓推理系统 06：变长 Batch 的第一块拼图——左 Padding 与逐行位置编码"
slug = "squid-serving-06-variable-batch-padding"
date = 2026-12-21T14:09:31+08:00
lastmod = 2026-12-21
draft = false
tags = ["LLM", "Squid-Serving", "推理系统", "Variable Batch", "Padding", "RoPE", "手搓推理系统"]
summary = "从等长静态 Batch 迈向变长：实现 KV 左 Padding、有效历史 Mask 与逐行 position_offsets，完成 Qwen3Attention、完整 GPTModel 和多步 Batch Runtime 的串行对照。不同历史长度的 Session 已能组批执行、拆回并保存；不同新增输入长度的分路 Prefill + 共享 Decode 已接入 Executor，首 Token EOS 与真实 Session 写回均通过，全量回归 81 项。HTTP 接入与性能验收仍待完成。"
[cover]
    image = "covers/squid-serving-06-variable-batch-padding.jpg"
    alt = "手搓推理系统 06：变长 Batch 的第一块拼图"
    hiddenInList = true
    hiddenInSingle = true
+++

> 这是「手搓推理系统」的第 06 篇。
>
> 等长静态 Batch 闭环之后，下一个真实问题出现了：不同 Session 的历史长度并不相同，不能让每轮对话都严格对齐。

周五的等长静态 Batch 已有完整基线：固定长度 Decode、交错 EOS、跨轮 Session 组批与写回、三段执行接口，全量回归 79 项通过。

今天开始处理不同历史长度，先限定一个最小场景：

```text
Session A：缓存 2 个 Token
Session B：缓存 4 个 Token
本轮各新增 1 个 Token
```

目标不是马上接 HTTP，而是先回答：

> **怎样把不同长度的历史放到同一个 Batch 中，同时保证 Padding 不参与计算、每个 Token 的位置仍然正确？**

## 一、为什么等长限制必须打破

此前 `prepare_batch()` 要求所有请求共享同一个 `position_offset`，因为 `run_static_batch()` 和模型都只接收一个标量位置偏移。

这只适合理想化样本。真实多轮 Session 中，历史长度天然不同；如果强行要求每轮对话长度一致，Batch 只能覆盖很小的一组实验场景。

但变长不是简单删除校验，它同时涉及：

```text
历史 KV 形状不同，不能直接 stack
不同请求的新 Token 位置不同
Padding 不能被 Attention 当成真实历史
```

所以本轮先只处理不同历史长度，不同时处理不同新增输入长度。

## 二、第一块拼图：左 Padding

新增 `batch_padding.py`，将较短的 KV 历史左侧补零，使各 Session 的执行态张量具有相同序列长度。

例如：

```text
A：2 个真实 Token
B：4 个真实 Token

补齐后：
A：Padding、Padding、真实 Token、真实 Token
B：真实 Token、真实 Token、真实 Token、真实 Token
```

对应的有效历史 Mask 是：

```python
[
    [False, False, True, True],
    [True, True, True, True],
]
```

`False` 表示 Padding，`True` 表示真实有效历史。

这里没有新增 Padding Token ID，也没有修改 Tokenizer 或 Embedding。补进去的只是用于形状对齐的零值 KV 张量，而且只存在于执行态。

`cached_token_count` 仍分别保留 2 和 4，Padding 不会被算作真实历史。

## 三、组批后还要能拆回原始值

测试不仅检查形状和 Mask，还检查：

- A 的左侧两个位置确实为零；
- A 右侧有效历史与原始张量逐值一致；
- B 的全部历史保持不变；
- 两个 Entry 的 `cached_token_count` 没有被 Padding 改变。

真实测试结果：

```text
tests/test_batch_padding.py：1 passed
Squid-Serving 全量：80 passed
```

这证明左 Padding 辅助函数已经闭环，但它此时还没有接入模型，不能据此宣称变长 Forward 已完成。

## 四、模型侧原本的两个限制

`Qwen3Attention` 原来的实现有两个限制：

```text
position_offset 是标量
→ torch.arange 生成一份所有 Batch 行共用的位置序列

q_len == 1 时 mask_bool = None
→ Decode 不会主动屏蔽历史 Padding
```

因此，只把补齐后的 KV 传进模型是不安全的：位置可能错，Padding 也可能被 Attention 读取。

本轮给 Attention 新增两个可选参数：

```text
position_offsets：每个 Batch 行独立的起始位置
history_mask：每行历史 KV 的有效标记
```

原有调用方不传这两个参数时，仍走旧路径，保持单请求与等长 Batch 兼容。

## 五、逐行 RoPE，不等于逐行完整 Forward

`position_offsets=[2, 4]` 表示：

```text
A 的新 Token 从位置 2 开始
B 的新 Token 从位置 4 开始
```

当前实现为每个 Batch 行分别计算 RoPE，再把结果沿 Batch 维拼接：

```text
每行 position_ids
→ compute_cos_sin
→ apply_rope
→ torch.cat
```

循环只用于逐行位置编码，不是逐行重新执行整个模型。QKV 投影、Attention 主计算仍然共享 Batch Forward。

这是正确性优先的实现，后续若证明 RoPE 循环成为瓶颈，再考虑向量化优化。

## 六、Padding 最终复用原有 masked_fill

`history_mask` 标记有效历史，而 `masked_fill` 中的 `mask_bool=True` 表示需要屏蔽，因此需要先补当前 Token，再取反：

```text
有效标记 True / False
→ 补上当前 Token 的 True
→ 取反得到 Padding Mask
→ True 的位置改成 -inf
→ Softmax 后不再贡献注意力
```

如果已有因果 Mask，则通过：

```python
mask_bool = mask_bool | padding_mask
```

合并。只要“不能看未来”或“这是无效历史”任意一个成立，对应位置就会被屏蔽。

Decode 时 `q_len=1`，没有未来 Token 可屏蔽，主要使用 Padding Mask。

## 七、一个具体 Mask 例子

假设历史 KV 长度为 4，当前新增 2 个 Token，Key 总长度为 6。

原来的因果 Mask 为：

```text
[
    [False, False, False, False, False,  True],
    [False, False, False, False, False, False],
]
```

它只负责屏蔽未来，不知道前两个位置是 Padding。

有效标记补上当前 Token 后：

```text
[False, False, True, True, True, True]
```

取反得到：

```text
[True, True, False, False, False, False]
```

与因果 Mask 做 OR 后：

```text
[
    [ True,  True, False, False, False,  True],
    [ True,  True, False, False, False, False],
]
```

于是第一个 Query 只能看真实历史与当前第一个 Token，第二个 Query 可以再看当前第二个 Token，Padding 始终不参与。

## 八、注意力层的最小验收

新增 `tests/qwen3/test_attention_v4_variable_past.py`，分别准备长度 2 和长度 4 的真实历史 KV，左 Padding 到相同长度后执行 Batch Attention。

测试对照：

- Batch 输出与两个独立串行 Attention 输出一致；
- A 的位置从 2 开始，B 从 4 开始；
- A 最终 KV 去除左侧 Padding 后与串行一致；
- B 的最终 KV 与串行一致；
- 容差为 `rtol=atol=1e-4`。

真实执行结果：

```text
tests/qwen3/test_attention_v4_variable_past.py：1 passed
tests/qwen3：11 passed
```

这说明左 Padding、逐行 RoPE 和历史 Mask 在注意力层最小场景中已经形成闭环。

## 九、注意力层首轮验收边界

首轮验证只证明注意力层机制成立：左 Padding、有效历史 Mask、逐行位置偏移，以及 A=2、B=4 的串行对照。当时尚未接入完整 GPTModel 和 Batch Runtime。

后续章节继续补齐参数透传、真实多步生成和 Executor 写回；首轮结论不直接当作端到端变长 Batch 已完成。

## 十、后续优化候选：将逐行 RoPE 向量化

当前 `position_offsets` 的实现为每个 Batch 行分别执行位置计算：

```python
for row in range(b):
    apply_rope(
        queries[row:row + 1],
        cos_parts[row],
        sin_parts[row],
    )
```

这不是逐行重新执行完整模型，QKV 投影、Attention 和 FFN 仍共享 Batch Forward；循环只发生在逐行 RoPE 部分。它优先考虑的是正确性和可读性，不是最终性能。

后续可以向量化成一次 Batch 张量运算：

```text
当前：
逐行 position_ids → compute_cos_sin → apply_rope → torch.cat

目标：
position_ids [B, T]
→ cos / sin [B, T, head_dim / 2]
→ apply_rope 支持每行独立位置
→ 一次处理全部 Batch 行
```

为此需要同时修改 cos / sin 的生成方式和 apply_rope 的广播规则，不能只删掉 for 循环，否则可能把不同行的位置混用。

向量化不等于必然提速。B=2 时 Python 循环开销可能很小，B 增大后才更值得评估。后续应先分别测量 RoPE、Attention 和完整 Forward 的耗时，确认循环确实位于瓶颈，再比较实现前后的：

- Token 输出与 KV 数值一致性；
- 不同 Batch 大小的耗时；
- 峰值内存与额外张量分配；
- 单请求与既有等长 Batch 回归。

本条仅记录为性能优化候选，不代表已经实现或验证向量化收益。

## 十一、完整模型与 Session 写回闭环

随后把 `position_offsets / history_mask` 从 GPTModelV4 透传到每个 TransformerBlock，再进入 Attention。新增独立的 `run_variable_batch()`，保留等长 `run_static_batch()` 作为基线。

变长 Runtime 为每个原始请求分别维护结果，并在每次 Forward 后同步更新：

```text
active_position_offsets：仍活跃请求的位置
active_history_mask：仍活跃请求的历史有效标记
num_computed_tokens：按原始请求分别递增
past_kv：随 EOS 过滤并按原始请求拆分
```

初始 Prefill 后，每行位置增加本轮输入长度，Mask 追加本轮有效输入；每次 Decode 后，活跃行位置增加 1，Mask 追加一个有效 Token。EOS 请求先保存当前结果，再同步过滤 `next_tokens / past_kv / active_indices / position_offsets / history_mask`。

真实 Qwen 多步对照输出为：

```text
A_generated=[2, 9, 2]
A_num_computed_tokens=5
A_max_kv_diff=0.0003662109375

B_generated=[323, 279, 2732]
B_num_computed_tokens=7
B_max_kv_diff=0.000244140625

serial_generation_calls=6
batch_generation_calls=3
Multi-step variable batch matches serial generation
```

A 的历史长度为 2，B 为 4；两边各新增一个输入 Token 并生成 3 个 Token，因此最终 KV 覆盖数分别为 5 和 7。串行合计 6 次 Forward，Batch 为 3 次，Token IDs 与计算数量一致，KV 在声明的组合容差内通过。

真实 Smoke 最后切换到 `prepare_batch → execute_batch → commit_batch_results`，并按 `pad_lengths` 在提交前剔除左侧 Padding：

```text
session-a_saved_token_ids=6
session-a_cached_token_count=5
session-b_saved_token_ids=8
session-b_cached_token_count=7
```

A 的逻辑序列包含 6 个 Token、真实 KV 为 5；B 分别为 8 和 7。写回后每个 Session 的 KV Batch 维都恢复为 1，A 的补齐内容没有进入持久化缓存。

最终全量回归为 80 项通过，Qwen3 定向 11 项通过。

## 十二、不同新增输入长度：分路 Prefill + 共享 Decode

不同新增输入长度不强行共享 Prefill，而是采用分阶段路径：

```text
每个请求使用自己的增量输入与历史 KV 分别 Prefill
→ 各自采样第一个 Token
→ 将新的历史 KV 左 Padding 并构造 Mask
→ 后续 Token 使用 run_variable_batch 共享 Decode
```

最小场景为：A 历史 2 个 Token、本轮新增 1 个；B 历史 4 个、本轮新增 2 个。两边各生成 4 个 Token。

真实 Qwen 输出：

```text
A_generated=[2, 9, 2, 9]
A_max_kv_diff=0.0003662109375

B_generated=[323, 279, 2732, 315]
B_max_kv_diff=0.00030517578125

serial_forward_calls=8
staged_forward_calls=5
Different input lengths use separate prefill and shared decode
```

串行合计 8 次 Forward；分路 Prefill 2 次，后续共享 Decode 3 次，共 5 次。Token IDs、num_computed_tokens 和去除 Padding 后的 KV 均与串行一致。

这条路径不宣称共享变长 Prefill，也不引入输入 Token Padding。它证明不同新增输入长度可以先通过“分路 Prefill + 共享 Decode”进入同一套 Batch 生成，而不是被输入长度卡住。

## 十三、分阶段 Executor 闭环与当前边界

随后把分路 Prefill + 共享 Decode 整理为 `run_staged_batch()`，由 `execute_batch()` 在不同新增输入长度时优先进入。该分支会先为每个请求独立 Prefill 和采样首 Token，再让未结束请求共享后续 Decode。

首个 Token 即 EOS 的请求会直接保存结束状态，不参与后续 Forward；其他请求按 Prefill 后的真实历史长度重新计算 Padding 和位置。`StagedBatchResult.pad_lengths` 用于提交时剔除共享 Decode 期间的左侧 Padding。

新增测试同时覆盖：

- 不同历史长度；
- 不同新增输入长度；
- A 首 Token 即 EOS、B 继续生成；
- 每个请求独立的 num_computed_tokens；
- 提交后的逻辑 Token 序列和真实 KV 数量。

`tests/test_batch_executor.py` 共 5 项定向测试通过，全量回归更新为 81 项。

真实 Smoke 也切换到 Executor，输出为：

```text
A_generated=[2, 9, 2, 9]
B_generated=[323, 279, 2732, 315]

session-a_saved_token_ids=7
session-a_cached_token_count=6
session-b_saved_token_ids=10
session-b_cached_token_count=9
serial_forward_calls=8
staged_forward_calls=5
Different input lengths use separate prefill and shared decode
```

A 的逻辑序列和真实 KV 分别为 7 / 6，B 为 10 / 9，写回后 Batch 维均恢复为 1，Padding 没有进入 Session 存储。

当前仍未完成：HTTP、FIFO、预算、取消与背压接入，Continuous Batching 动态加入，完整 squid-llms 全量回归，以及性能与吞吐验收。

下一步定义独立的实验性 Batch HTTP 契约，保留单请求 `/v1/generate` 基线，不直接改写现有接口行为。

> **变长 Batch 的关键不是把零补进去，而是让模型知道哪些位置真实、每个请求从哪里继续。**
