+++
title = "手搓 LLM 笔记 33：V5 Forge——从 Dense FFN 到稀疏 MoE"
date = 2026-12-03T15:28:32+08:00
lastmod = 2026-12-03T15:28:32+08:00
draft = true
slug = "llm-33-v5-forge-mini-moe"
tags = ["LLM", "V5 Forge", "MoE", "PyTorch", "学习笔记"]
summary = "独立实现 V5 Forge 的 Mini MoE、稀疏分发、路由辅助损失与最小 GPTModelV5；记录张量形状、A0/A1 输出与梯度对照、Dense 训练对照，以及代码审查发现的跨层 FFN 共享问题。"
+++

今天的目标不是给 V4 再塞一个模块，而是新开一个完全独立的版本：**V5 Forge**。

V4 继续作为稳定的 Qwen3 Dense 基线，V5 则作为架构锻造场，按下面的顺序演进：

```text
V5-A：Mini MoE
V5-B：MLA
V5-C：MTP
```

今天只推进 V5-A，而且不提前宣称完成。

## 一、先写出一个“能看懂”的 MoE

第一版叫 `MiniMoEFFN`，只用于验证 MoE 的路由和合并语义。

设：

```text
B：Batch
T：Token 数
D：隐藏维度
E：Routed Expert 数量
K：每个 Token 选中的专家数
```

它的主数据流是：

```text
x：[B, T, D]
  ↓
Router：[B, T, E]
  ↓
Top-K indices / weights：[B, T, K]
  ↓
所有 Expert 计算并 stack：[B, T, E, D]
  ↓
按 indices gather：[B, T, K, D]
  ↓
按 weights 加权，对 K 求和：[B, T, D]
  ↓
加上 Shared Expert 输出：[B, T, D]
```

刚开始我把 Router 的输出理解成了“给每个专家复制一份 x”。实际上，Router 只负责给每个 Token 的每个专家打分：

```text
Router 输出：专家分数
Top-K 输出：专家编号和合并权重
Expert 输入：仍然是 Token 的 D 维隐藏状态
```

`torch.topk()` 返回两份张量：

- `top_k_logits`：分数最高的 K 个 logits；
- `top_k_indices`：这些分数对应的专家下标。

对 Top-K logits 做 Softmax，得到每个 Token 的 K 个合并权重。它们不是“专家回答正确的概率”，只是当前 Token 在选中的专家之间分配输出的相对比例。

这一版最容易写错的是 `stack / gather / unsqueeze / expand`。我把每一步 shape 都写在代码旁边，花了一个小时，才把它们从“抄来的写法”变成自己能解释的东西。

## 二、A1：从“先算再挑”改成“先挑再算”

A0 会把所有 Expert 都算一遍，再挑出 Top-K 的输出。这只适合验证语义，并不是真正的稀疏计算。

于是有了独立的 `SparseMiniMoEFFN`：

```text
Router / Top-K
→ 按专家编号建立 assignment_mask
→ nonzero 找出 token_indices 和 slot_indices
→ index_select 取出分给当前 Expert 的 Token
→ 只计算这些 Token
→ 乘上对应权重
→ index_add 累加回各 Token 的位置
```

这里两个下标承担不同职责：

```text
token_indices：哪些 Token 选中了当前 Expert
slot_indices：当前 Expert 位于这些 Token 的 Top-K 第几个位置
```

`slot_indices` 不能省略，因为同一个 Expert 在不同 Token 的 Top-K 中可能位于不同位置，对应的权重也不同。

我没有再继承 A0，而是保留两个独立实现：A0 作为学习现场和标准答案，A1 验证真正的稀疏分发。两边的参数结构相同，因此可以加载同一份 state_dict 做对照。

## 三、输出一致还不够，梯度也必须一致

A1 最初的验收包括：

- A0 / A1 输出一致；
- 未选中的 Expert 调用次数为零；
- 被选中的 Expert 只接收分配给自己的 Token；
- 反向传播可以得到有限梯度。

后来又补了一项更严格的测试：

```text
相同输入、相同权重
→ A0 / A1 分别 forward + backward
→ 对比输入梯度
→ 对比 Router 梯度
→ 对比所有 Expert 参数梯度
```

这时才不只是“输出看起来一样”，而是进一步确认：**稀疏分发没有改变训练语义。**

同时把 `ffn_bias` 统一应用到 Routed Experts 和 Shared Expert，避免配置开关只对其中一边生效。

## 四、RoPE、Attention 与 TransformerBlock

RoPE 直接复用了之前做过的实现思路，但文件完全独立，没有 import V4。

测试覆盖了：

- 位置为 0 时输入保持不变；
- 二维向量旋转 90° 后，`[1, 2] → [-2, 1]`；
- 同一份 cos / sin 能广播到多个 Batch 和 Head；
- 奇数 `head_dim` 会被拒绝。

这里还抓到一次测试输入少写了一维的问题。RoPE 输入应该是 `[B, H, T, D]`，而不是 `[B, T, D]`。这是我指给 Kimi 的错误，也提醒我：测试通过之前，先要确认测试本身写对了。

随后实现了独立的 `V5Attention`，包含：

```text
Q / K / V 投影
QK RMSNorm
RoPE
GQA
Causal Mask
KV Cache 与 position_offset
```

验收包括：

- GQA 的输出与 KV 形状正确；
- 修改未来 Token 不会改变历史位置的输出；
- 全量 Prefill 与逐 Token Cache Decode 输出一致。

`V5TransformerBlock` 则保持原来的结构：

```text
x = x + Attention(Norm1(x))
x = x + SparseMoEFFN(Norm2(x))
```

Attention 的计算路径不改，只把 Norm2 后面的 Dense FFN 替换成 Sparse MoE FFN。

## 五、GPTModelV5 主干接通

在 Block 外补上：

```text
Token IDs
→ Embedding
→ N 个 V5 Block
→ FinalNorm
→ LM Head
→ Logits + 每层 KV Cache
```

同时保留 `ffn_type`：

- `dense`：使用普通 SwiGLUFFN；
- `moe`：使用 SparseMiniMoEFFN。

这样后续做 Dense / MoE 对照时，不需要维护两套模型。

这里还有一个反复出现的形状问题：多头拼接后的宽度是 `n_heads * head_dim`，但残差流仍然是 `emb_dim`。

所以：

```text
Attention context：[B, T, n_heads * head_dim]
→ out_proj 投影回 emb_dim
→ 与 shortcut 做残差相加
```

如果 `n_heads * head_dim == emb_dim`，只是形状恰好相同，并不意味着概念上是同一个维度。

## 六、路由统计与负载均衡辅助损失

新增 `moe_metrics.py`，分别记录：

- `assignment_counts`：每个 Expert 分到多少个 Token-Expert 组合；
- `assignment_fractions`：实际 Top-K 分配比例；
- `mean_router_probs`：Router 对全部 Expert 的平均概率。

辅助损失采用：

```text
E × Σ(assignment_fraction_i × mean_router_prob_i)
```

其中，分配比例来自离散的 Top-K 选择，平均概率来自对全部 Expert 的 Softmax。

当前测试中：

- 均匀路由时，辅助损失约为 1；
- 路由集中到一个 Expert 时，损失明显增大；
- 辅助损失可以反向传播到 Router。

随后给 MoE、Block 和 GPTModelV5 增加了 `return_router_info` 选项。默认返回行为不变，只有显式打开时，才返回每层的：

```text
router_logits
top_k_indices
```

这样训练时就可以组成：

```text
total_loss = task_loss + aux_coef × 各层辅助损失均值
```

`aux_coef` 目前只是实验超参数，没有宣称找到合适的最优值。

## 七、训练冒烟与 Dense 对照

训练冒烟不再只检查 backward，而是让 AdamW 真正更新 5 步：

```text
输入固定的极小 Token 序列
→ 计算 next-token loss
→ 加上 MoE 辅助损失
→ backward
→ optimizer.step
```

实测任务损失下降，且路由统计中的分配比例和平均概率都保持归一化。

随后又做了 Dense FFN / Sparse MoE 对照：

- 两边的 Embedding、Attention、Norm 和输出头使用相同初始权重；
- MoE 的 Shared Expert 与 Dense FFN 使用相同初始权重；
- 使用相同输入、优化器和训练步数；
- 两条路径的任务损失都下降。

这组结果只证明**两条训练路径都可以工作**。步数很少，不证明 MoE 的质量、收敛速度或性能优于 Dense。

## 八、代码审查发现：FFN 被跨层共享了

今天最重要的一个 Bug，不是张量形状，而是 Python 的对象引用。

在改成 `ffn_type` 配置时，我把 FFN 的创建移到了循环外：

```python
ffn = make_ffn(cfg)

for _ in range(n_layers):
    block = V5TransformerBlock(
        cfg,
        attention=V5Attention(cfg),
        ffn=ffn,
    )
```

这意味着只创建了一个 FFN 实例，随后所有 Block 都引用它：

```text
第 0 层 FFN ──┐
第 1 层 FFN ──┼── 同一个实例、同一份参数
第 2 层 FFN ──┘
```

Router、Routed Experts 和 Shared Expert 都会跨层共享。它仍然可能通过形状、输出和 Cache 测试，所以之前没有发现。

正确的做法应该是：

```python
for _ in range(n_layers):
    block = V5TransformerBlock(
        cfg,
        attention=V5Attention(cfg),
        ffn=make_ffn(cfg),  # 每层重新创建
    )
```

**当前状态：问题已定位，工厂函数修复和防止模块共享的测试已经给出，但尚未完成最终运行验收，不能写成已修复。**

这次 Bug 也让我意识到：验收不能只看 shape 和输出，还要检查模块对象与参数存储是否真的独立。

## 九、今天留下的真实测试记录

以下数字都是当时实际运行结果，彼此是逐步累积的测试集合，不重复相加：

| 阶段 | 实际结果 |
| --- | --- |
| A0 路由、形状与合并语义 | `3 passed` |
| A1 稀疏分发与基础反向传播 | `6 passed` |
| A0 / A1 输出与梯度一致性 | `9 passed` |
| RoPE | `13 passed` |
| V5Attention | `16 passed` |
| 真实 Attention + MoE Block | `17 passed` |
| GPTModelV5 主干 | `19 passed` |
| 路由统计与辅助损失 | `22 passed` |
| Router 信息逐层传出 | `24 passed` |
| 训练冒烟 | `25 passed` |
| Dense / MoE 对照训练 | `26 passed` |

这些测试都是小配置、CPU 上的最小验证，不能替代 BF16、CUDA、长序列、真实数据收敛和性能验收。

## 十、当前边界与下一步

今天的 V5-A 仍然处于施工中：

- Mini MoE 的路由、稀疏分发和 Shared Expert 已实现；
- 路由统计与辅助损失已接入模型；
- 最小 GPTModelV5 已跑通全量与增量前向；
- Dense / MoE 对照训练已跑通；
- 跨层 FFN 共享问题已定位，待修复并复测；
- 尚无 BF16 / CUDA 长序列与性能基线；
- 尚无真实数据上的长期收敛结论；
- 不包含 SSD Offload、专家预取、Grouped GEMM 或生产级优化；
- V5-B MLA、V5-C MTP 均未开始。

下一步优先完成：

1. 用工厂函数确保每层独立创建 FFN，并增加对象与参数存储独立性测试；
2. 重跑全部 V5 测试，确认没有引入新的回归；
3. 再检查训练对照中的总参数、每 Token 激活参数和路由分布；
4. 将 Mini MoE 接入 S0 同口径基线，区分结构正确与实际性能。

今天收获的不只是 MoE。一个小时的 shape 推导、一次梯度对照、一次对象引用审查，最终指向的是同一件事：

> **代码能跑只是起点。我们还必须知道它到底在算什么、参数到底有几份，以及测试究竟证明了什么。**
