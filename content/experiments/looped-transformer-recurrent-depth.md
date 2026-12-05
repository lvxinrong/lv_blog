+++
title = "手搓实验 01：Loop Transformer 的 0.6B 最小复现"
slug = "looped-transformer-recurrent-depth"
date = 2026-12-06T01:06:33+08:00
lastmod = 2026-12-06
draft = false
tags = ["LLM", "Loop Transformer", "Recurrent Depth", "Qwen", "手搓实验"]
summary = "Loop Transformer 未排期候选实验：先做零训练、无 Cache 的 0.6B 静态循环探针，再按结果决定是否研究自适应深度、跨轮 KV 与可训练 Bridge。"
+++

这是一份**未排期的实验备忘**，只保留开工所需的最小上下文。

> 当前状态：已阅读外部资料并完成 Qwen 只读代码勘察；未修改实现、未运行实验测试、未训练，暂无结果。0.6B 优先，4B 未启动。本实验不阻塞主线，也不计入已完成实验。

## 起因

Jason Titus 的 [Looped Qwen4-35B-A3B](https://blog.tiltastech.com/projects/looped-qwen4-35b-recurrent-depth/) 提供了一个有意思的对照：冻结基底，把中间 16 层作为共享 Core 重复执行，只用少量跨轮 Bridge 传递信息，再用 `d=1` 区分适配器与循环计算的贡献。

[作者评分表](https://github.com/jasontitus/loopedqwen/blob/main/docs/SCORECARD_QWEN4_35B.md)报告了质量提升，也显示 `T=3` 吞吐明显下降。这些都是**作者自报结果，不是我们的结论**。真正值得借鉴的是实验结构，而不是预设分数可以复现。

## 想回答的问题

1. 原模型不训练，直接重复共享中间层，是否已经有可利用的迭代信号？
2. 上一轮信息是否已充分包含在隐藏状态中，还是上一轮草稿 KV 仍有互补价值？
3. 若有质量收益，能否抵过额外计算、Cache 与延迟成本？
4. 0.6B 若出现可重复信号，再决定是否迁移到 4B。

## 最小起点：零训练静态探针

循环次数是外部控制信息，不是 Token 内容。`num_passes` 只决定 Core 执行几遍；隐藏状态始终保持 `(B,T,D)`，不新增 `(B,T,D,1)` 或 `(B,T,D+1)` 输入维度。

```text
Prelude 一次
  → 同一个共享 Core 重复 T 次
  → Coda 一次
```

第一轮只做：

- `model.eval()`、`torch.no_grad()`、`use_cache=False`。
- 不加 Bridge，不训练，不修改输入 Embedding，不复制 Core 权重。
- 重复输入 Core 的是上一轮隐藏状态 `h`，不是原始 Token IDs。
- 在同一验证数据上比较 `T=1 / 2 / 3` 的 NLL、逐样本 paired 变化、隐藏状态变化与执行成本。

`F(F(h))` 可能改善、不变或漂移。若静态循环全面变差，就先停止扩张；若只有部分样本受益，再研究动态深度。

## 两种跨轮 KV 假设

这里的“草稿 KV”指**上一轮 Loop 的 K/V**，不是投机解码的 draft model Cache。

| 对照 | 定义 | 假设 |
|---|---|---|
| P0 | 原始 `T=1` | 基线 |
| P1：`pass-local-kv` | 每轮只看当前轮自己的因果 K/V，上一轮信息只经隐藏状态传入 | 当前 `h` 已是信息叠加结果，旧草稿可能冗余 |
| P2：`cross-pass-draft-kv` | 同时读取当前轮与紧邻上一轮的因果 K/V | “温故而知新”：隐藏状态可能有损，旧草稿仍有细节 |

开工时必须守住：

- 草稿同样遵守因果性，位置 `t` 不能读取草稿中 `t` 之后的信息。
- 同一 Token 在不同轮次仍使用原位置，不能因循环增加 `position_offset`。
- 多轮 Cache 逻辑上按 `cache[layer][pass]` 区分，不能直接 append 成新 Token。
- P2 若直接拼接两份 K/V，会扩大注意力上下文并改变 Softmax 分配，这是一个混杂因素，不能把全部变化都归因于“温故知新”。

P1 与 P2 的比较只回答“草稿是否互补”。若两者都不如 P0，应优先怀疑零训练迭代能力，而不是继续堆 Cache。

## 后续可选方向

只有最小探针给出信号后才逐项考虑：

1. **Prefill 自适应**：用隐藏状态变化量或预测熵选择请求级 `T_request`，Decode 暂时沿用相同深度。表示收敛不等于答案正确，阈值只能在验证集确定。
2. **可训练 Bridge / Halting Head**：直接重复无法精修，或固定规则判断不准时再引入。
3. **Token / Decode 动态深度**：需要处理缺失轮次 Cache、回填与调度，留到最后。

Loop 是用更多计算换更少独立权重，但不自动节省 KV、HBM 带宽或端到端时间。所有结果都应同时记录质量、Token 数、TTFT、Decode TPS、总耗时、内存与 Goodput。

## Qwen 勘察留下的开工入口

以下是只读勘察摘要，行号在开工时重新核对：

- 真实 Qwen3 权重走 **V4**，不是 V5 Forge：`src/squid/checkpoints/qwen3.py:121` 构造 `GPTModelV4`。
- 主 forward：`src/squid/model/v4_qwen3/gpt.py:55`；中间层容器为 `trf_block = nn.Sequential`。
- Cache：`src/squid/model/v4_qwen3/layers.py:141`，每层为 `(keys, values)`，RoPE 后的 K 入 Cache。
- 生成：`src/squid/generate/engine.py:7`，对 `past_kv` 基本只做 opaque 回传。
- 0.6B 为 28 层；候选 Core `8..19` 只是一个起点，尚未验证，不做扫参预设。
- 可复用现有 held-out 评测、算术同题评测与 `generate/benchmark.py`；真实执行时再补测试、Cache 契约和训练细节。

真正开工时从**零训练、无 Cache、静态 `T=1/2/3`** 开始。实际命令、输出、失败与修正届时再追加，不提前把整棵问题树展开。
