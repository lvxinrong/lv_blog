+++
title = "手搓 LLM 笔记 34：V5 Forge——从 KV Cache 到 MLA 的 Latent 表示"
date = 2026-12-03T23:26:17+08:00
lastmod = 2026-12-04T18:40:47+08:00
draft = false
slug = "llm-34-v5-forge-mla"
tags = ["LLM", "V5 Forge", "MLA", "KV Cache", "RoPE", "学习笔记"]
summary = "从 MoE 转向 V5-B MLA：完成 MLAKVProjector 与最小 V5MLAAttention，记录 Latent KV、RoPE、W_key/W_value 的 down/up 重构、原生低秩训练感悟及当前集成与性能验收边界。"
+++

今天正式进入 **V5-B MLA**。

MoE 改的是 Norm2 后面的 FFN，MLA 则必须进入 Attention 内部：K/V 的生成方式、RoPE 分支和 Cache 布局都会改变。

不过今晚没有继续猛猛往下写，只推进一个问题：**MLA 的 KV 到底是怎么被压缩、生成并放进 Cache 的？**

## 一、MLA 不是把旧 KV 文件压缩一下

一开始容易把 MLA 理解成：先按普通方式产生完整 K/V，再找一个压缩算法把 Cache 变小。

但我们现在实现的是另一条路：

```text
x
→ 先投影成低维 Latent KV
→ 让 Latent KV 直接成为 Cache 的主要内容
→ 需要时再通过上投影生成内容 K / V
```

所以它不是对已有 Cache 做无损压缩，而是模型结构上的一种**有损、可学习的低秩表示**。

这也意味着 `v_up` 不是“把原始 V 无损恢复出来”，而是“从 Latent KV 重新生成 V”。

## 二、MLAKVProjector 只做三件事

当前的 `MLAKVProjector` 是一个教学模块，负责：

```text
1. 把 x 压成 Latent KV
2. 把 Latent KV 投影成内容 K / V
3. 单独生成共享的 RoPE Key
```

它还不是完整的 MLA Attention，更不是 DeepSeek 官方实现。当前没有接入 Q 的 Nope/RoPE 拆分、Attention Score、Mask、Softmax、Context 和完整 GPTModelV5。

### 四个容易混淆的维度

`kv_lora_rank` 是 Latent KV 的压缩宽度：

```text
x：[B, T, emb_dim]
→ kv_down
latent：[B, T, kv_lora_rank]
```

`qk_nope_head_dim` 是不参与 RoPE 的 Q/K 内容维度，用于内容分数。

`qk_rope_head_dim` 是独立的位置分支维度，用于 RoPE 位置分数。

`v_head_dim` 是每个 Head 的 V 输出维度，决定 Attention 加权求和后的内容宽度。

它们之间只有一个直接的定义关系：

```text
qk_nope_head_dim + qk_rope_head_dim = head_dim
```

这里说的是**每个 Head 的 Q/K 总维度**，不要求等于 `emb_dim`，也不要求等于 `n_heads * head_dim`。

`v_head_dim` 也是独立配置，不必须等于 Q/K 的总维度。

## 三、Latent KV 为什么是 `[B, 1, T, R]`

这一句是：

```python
latent_kv = self.kv_down(x).unsqueeze(1)
```

拆开就是：

```text
x：[B, T, emb_dim]
→ kv_down：[B, T, kv_lora_rank]
→ unsqueeze(1)：[B, 1, T, kv_lora_rank]
```

其中 `1` 是 Head 维，表示**所有 Head 共享同一份 Latent KV**。

后面的：

```python
latent_kv.squeeze(1)
```

只是把这个临时的 `1` 去掉，恢复成 `[B,T,R]`，方便继续做 `nn.Linear` 投影。`unsqueeze` 和 `squeeze` 本身不压缩或复制数据，只是在整理形状。

### 为什么进入 Cache 和 Attention 时必须补上 Head 维

仅仅说“补一个 `1` 表示共享”还不够。这个形状首先是为了与 Attention 的统一布局对齐：

```text
Q / K / V：[B, H, T, D]
Latent KV / RoPE Key：[B, 1, T, R]
```

当 `k_rope` 是 `[B, 1, T, rope_dim]`，而 `q_rope` 是 `[B, H, T, rope_dim]` 时，PyTorch 可以把 `k_rope` 的 Head 维 `1` 广播成 H，直接完成所有 Head 的位置分数计算，不需要真的复制 H 份 RoPE Key。

另一个更直接的原因出现在历史 Cache 拼接：

```text
历史 Cache：[B, 1, past_T, R]
新增 Cache：[B, 1, new_T, R]
```

沿 `dim=2` 拼接后才是：

```text
[B, 1, past_T + new_T, R]
```

如果仍然使用 `[B,T,R]`，在 `dim=2` 上拼接就会错误地拼到 R 特征维，而不是 Token 时间维。

因此，这个 `1` 同时承担三件事：

1. 把 Latent KV 接入 `[B,H,T,D]` 的 Attention 形状约定；
2. 明确表示所有 Head 共享同一份 Latent KV / RoPE Key，并通过广播避免物理复制；
3. 让历史与新增 Cache 能沿 Token 维正确拼接。

可以把两个阶段分开理解：

```text
做 kv_down / k_up / v_up：
[B, T, R] 更方便做普通 Linear

进入 Cache、广播和增量拼接：
[B, 1, T, R] 更自然地表达共享 KV 的 Attention 布局
```

所以 `unsqueeze(1)` 不是压缩、复制或引入新的专家维度，而是**把 Latent KV 接入 Attention 与 Cache 世界的接口约定**。

## 四、内容 K / V 是显式上投影生成的

内容 K 的路径是：

```text
latent_kv：[B, 1, T, R]
→ squeeze(1)：[B, T, R]
→ k_up：[B, T, n_heads * qk_nope_head_dim]
→ view：[B, T, n_heads, qk_nope_head_dim]
→ transpose(1, 2)：[B, n_heads, T, qk_nope_head_dim]
```

V 的路径类似：

```text
latent_kv：[B, 1, T, R]
→ squeeze(1)：[B, T, R]
→ v_up：[B, T, n_heads * v_head_dim]
→ view：[B, T, n_heads, v_head_dim]
→ transpose(1, 2)：[B, n_heads, T, v_head_dim]
```

当前采用显式升维的教学路径，是为了先把结构写清楚。后面如果要研究矩阵吸收，再考虑把 Q 投影到 Latent 空间，避免显式还原完整 K。

## 五、RoPE Key 是另一条独立分支

`k_rope` 不是从 `kv_down` 的 Latent 中生成，而是：

```text
x
→ k_rope_proj
→ unsqueeze(1)
→ apply_rope
→ [B, 1, T, qk_rope_head_dim]
```

这对应之前讨论的 Decoupled RoPE：

```text
内容部分：Latent KV → 上投影 → k_nope
位置部分：x → k_rope_proj → RoPE → k_rope
```

`k_rope` 的 Head 维也是 `1`，因此可以在多个 Head 之间共享。

这里还修正了一个自己的注释错误：不能把 `k_rope` 的最后一维也写成 `R`。两个维度必须分开：

```text
latent_kv：[B, 1, T, kv_lora_rank]
k_rope：[B, 1, T, qk_rope_head_dim]
```

后续计算 Cache 大小时，也必须分别计算 Latent 和 RoPE 分支，不能混成一个维度。

## 六、从投影修复到完整 Attention

第一次运行 `test_v5_mla.py` 时，3 个 MLA 测试全部失败，报错发生在 `v_up` 的 `view` 阶段：输出元素总数与目标形状不一致。

随后检查发现是自己把 `v_up` 写错了。修正输出宽度后，重新运行投影器测试得到 `3 passed`，确认：

- Latent KV、内容 K/V、RoPE Key 的形状正确；
- 改变 `position_offset` 只影响 RoPE 分支；
- 分段投影与完整序列投影一致。

随后新建独立的 `mla_attention.py`，实现 `V5MLAAttention`，不再把完整 Attention 塞进 `MLAKVProjector` 所在的 `mla.py`。

完整前向变成：

```text
Q：q_proj → 拆分 q_nope / q_rope

KV：x → Latent KV + 共享 RoPE Key
内容 K/V：从 Latent 历史中显式上投影

内容分数 = q_nope @ k_nope.T
位置分数 = q_rope @ k_rope.T
总分数 = 两部分相加后除以 sqrt(head_dim)
```

Cache 中保存的是：

```text
latent_kv
k_rope
```

而不是每个 Head 的完整 K/V。历史 Latent 会沿 Token 维拼接，再显式上投影成内容 K/V。

新增测试验证了：

- 输出和 Cache 形状；
- 修改未来 Token 不会改变历史输出；
- 全量 Prefill 与逐 Token Cache Decode 输出一致。

这一阶段全部 V5 测试最终为 `39 passed`。这只是 V5 相关测试集合，不代表整个项目全量回归。

## 七、W_query、W_key、W_value 去哪了

实现之后，我才真正看明白：Q/K/V 没有消失，只是生成方式变了。

Q 仍然由：

```text
x → q_proj → Q
```

生成，`q_proj` 就相当于以前的 `W_query`。

但 K/V 不再是：

```text
x → W_key → K
x → W_value → V
```

而是：

```text
x → kv_down → Latent KV
                  ├─ k_up → 内容 K
                  └─ v_up → V

x → k_rope_proj → 共享 RoPE Key
```

所以完整 `W_key / W_value` 在原生 MLA 结构中并不是先存在、再被压缩，而是**从架构上就被两段投影替代了**。

如果只是从已有 Dense / GQA 权重出发，也可以通过低秩分解初始化 down / up 矩阵；但原生 MLA 可以直接从训练开始学习这些投影，不需要先存在一个完整 W_key。

这是今天最出乎意料、也最值得记住的一点。

## 八、原生低秩与事后压缩，不是一回事

事后压缩更像是：

```text
模型已经学好完整表示
→ 再压掉一部分信息
→ 希望不要损失太多
```

而原生低秩结构是：

```text
模型从出生起就只有有限的 Latent 通道
→ down / up 投影在训练中共同学习
→ 任务损失决定哪些信息值得保留
```

所以模型不是在学习“压缩损失”这个抽象概念，而是**从训练开始，就学习怎样在有限通道里保留对任务最有用的信息**。

模型里的其他部件也会围绕这个瓶颈共同适应，而不是先形成完整表示，再被迫砍一刀。

这仍然不代表原生低秩一定更好，也不代表没有信息损失。它只是把压缩从“事后附加的损伤”，变成“结构出生时就存在的约束”。

## 九、从模型结构到排查 Skill 的类比

这个思路还让我想起了之前设计生产问题排查 Skill 的经验：要给足模型上下文信息。

两者其实发生在不同阶段：

```text
排查 Skill：
推理时提供日志、源码、指标和证据
→ 让模型在完整现场里判断

原生低秩结构：
训练时持续施加低秩或精度约束
→ 让模型围绕约束学习保留重要信息
```

模型并不是像人一样“知道哪里会被压缩”，而是训练过程中始终受到这个约束，梯度和表示会围绕它适应。

所以共同点不是“模型知道规则文字”，而是：**不要让模型在关键信息缺失或约束突然出现的情况下工作。**一个是在推理时补足现场，一个是在训练时让约束成为自身的一部分。

至于“如果模型从训练开始就处于异构环境，是否一定更适合异构推理”，我现在的回答是：不一定自动成立。模型结构、训练方式和后端实现是不同层次。真正值得做的是让目标部署约束更早进入模型与系统设计，并用实验验证，而不是直接宣称异构训练一定更好。

这些感悟目前都是思考假设，不是本次 MLA 实现已经验证过的实验结论。

## 十、当前边界与下一步

当前真实状态：

- `MLAKVProjector` 修复后测试为 `3 passed`；
- `V5MLAAttention` 已实现并通过最小前向、因果和增量 Cache 对照；
- Q 侧 RoPE 漏旋转已由红队发现，并通过位置平移不变量测试补齐；
- 当前 V5 相关测试为 `44 passed`；
- 已实现 Latent KV 与 RoPE Key 的缓存及显式上投影；
- `attention_type=mla` 已接入 GPTModelV5，并通过模型级 Cache 与增量 Decode 对照；
- MLA 训练冒烟已通过，任务损失从 `16.281300` 降至 `14.666806`；
- GQA / MLA 的 Cache、显存与性能对照已完成；
- 尚未做真实权重、更长序列、长期训练收敛与生产级验证；
- 尚未实现矩阵吸收优化；
- 不代表兼容 DeepSeek 官方 MLA 实现或权重；
- **S1-B 可以验收，S0-E 仍需等待 MTP 接入，S0 整体仍未收官。**

下一步优先完成：

1. S1-C：实现并验收 MTP；
2. 补充更长上下文与真实权重的对照；
3. 需要时再研究矩阵吸收和更进一步的压缩传输。

今天的理解已经不再只是“MLA 能压缩 KV”。更准确的是：**它把 K/V 的生成方式、缓存结构和训练约束一起改变了。**

## 十一、红队补上的 Q 侧 RoPE

GPT 红队在代码审查中指出了一个很隐蔽的问题：`k_rope` 在 Projector 中做了旋转，但 `q_rope` 拆分、转置后直接参与了位置分数计算。

这在形状上不会报错，全量与增量测试也可能因为“两边同样漏掉”而继续通过。它属于**语义正确性问题**，不是形状问题。

修复方式是在 `q_rope` 转置后，使用同一组 position_ids、cos / sin 对其执行 RoPE：

```text
q_rope 拆分并转置
→ 按当前 Q 的位置执行 apply_rope
→ 再与已经旋转过的 k_rope 计算位置分数
```

为了单独验证这个分支，新增了一个位置平移不变量测试：固定 Q/K 的内容和基础位置向量，同时平移两边的绝对位置，正确的 RoPE 实现应保持相对位置点积不变。

测试中 `FixedKRoPE` 最初也错误地使用了 `torch.ones_like(x)`，把最后一维写成了 `emb_dim=16`；随后修正为明确的 `qk_rope_head_dim=2`。这也提醒我们：测试替身本身也需要满足被替代模块的输出形状。

修复后，全部 V5 相关测试为 `42 passed`。

这次红队审查的价值不是多挑出一个注释问题，而是证明：**形状正确、全量与增量一致，也不等于位置语义已经正确。一个真正的不变量测试，能抓到普通回归漏掉的语义错误。**

## 十二、MLA / GQA：Cache 与性能对照

最后用同一套 V5 小模型配置，分别运行 GQA 与 MLA。两组均使用 Dense FFN，避免把 MoE 分发成本混入 Attention 对照。

报告文件：

```text
data/reports/v5-gqa-dense-bf16-baseline.json
data/reports/v5-mla-dense-bf16-baseline.json
```

共同条件：

```text
BF16
Prompt：541 tokens
固定生成：64 tokens
warmup：2 次
正式测量：5 次
统计：中位数
```

### Cache 与资源账本

| 指标 | GQA | MLA | 变化 |
| --- | ---: | ---: | ---: |
| 总参数 | 1,115,392 | 955,264 | 少约 14.4% |
| Prefill KV | 553,984 Bytes | 25,968 Bytes | 少约 95.31% |
| 测量 peak allocated | 39.67 MB | 47.90 MB | 高约 20.8% |
| 测量 peak reserved | 52.43 MB | 50.33 MB | 低约 4% |
| Decode TPS | 262.95 | 268.14 | 高约 2% |
| 总耗时 | 0.2483 s | 0.2430 s | 低约 2.1% |

MLA 的 Prefill KV 从 `553,984` 降至 `25,968 Bytes`，约为 GQA 的 `4.6875%`，也就是约 `21.33×` 更小。这与当前 Latent KV + 共享 RoPE Key 的理论计算完全一致。

但 Cache 缩小并没有自动转化为等比例的总显存或性能收益。当前 peak allocated 反而更高，提示显式上投影、完整内容 K/V 物化和临时张量仍有成本。总耗时与 Decode TPS 的差异只有约 2%，不足以宣称稳定提速。

这组对照最重要的结论是：

> **MLA 能显著减少 KV Cache，但 Cache 缩小不等于整卡显存和性能同比例改善。计算、临时内存和运行时成本仍需单独记账。**

### 权重与 KV 的占比，取决于工作负载

当前是小模型、单请求、541 Token。权重、临时激活、logits 和分配器行为仍然占据主要位置，KV Cache 不是大头。

vLLM 所面向的生产 Serving 则不同：更大的模型、更长的上下文和更多并发请求，会让 KV 随“请求数 × 上下文长度”持续增长。权重相对固定，KV 却不断增加，于是 KV 很容易成为主要瓶颈。

因此，当前结果与生产经验并不矛盾。它们只说明：**在不同工作负载下，权重与 KV 的主导地位会变化。**

后续可以用 `L=8192` 和并发请求继续验证：当 KV 开始占据主要显存时，MLA 的 Latent Cache 收益是否才真正显现。

这次 S1-B 最终留下的，不只是一个能运行的 MLA，而是一组可以被复核的证据：结构正确、增量一致、训练可更新、Cache 明确缩小，同时也不掩饰计算与运行时成本。

## 十三、Goodput：吞吐之外，还要看有效完成

今天还补上了 Serving 指标中一个很重要的概念：**Goodput**。

Throughput（吞吐量）看的是系统完成了多少工作；Goodput 看的是其中有多少工作是在用户能够接受的条件内真正完成的。

例如一个推理服务每秒完成 100 个请求，但只有 70 个满足延迟目标，其余请求超时或等待过久，那么：

```text
Throughput = 100 请求/s
Goodput = 70 请求/s
```

在 LLM 推理中，“有效完成”需要先明确条件，例如：

- TTFT 不超过目标；
- TPOT 不超过目标；
- 端到端延迟在预算内；
- 没有超时、错误或明显质量不合格。

Goodput 不是一个脱离场景的固定公式，而是一组带条件的有效吞吐指标。

这也解释了为什么不能只追求更大的 Batch。更大的 Batch 可能提高原始吞吐，却同时拉长排队和端到端延迟；GPU 很忙，也不代表用户真正得到了更多可接受的结果。

对当前的 MLA 对照也一样：Decode TPS 和总耗时仍然要看，但未来进入 Squid-Serving 和异构集群后，真正需要优化的会逐步变成：

> **在相同延迟目标下，系统每秒能够正确完成多少请求，以及每个有效完成需要付出多少成本。**

今天的 MLA 到这里收官。结构、训练、Cache、性能与指标口径，都已经留下了可以回头复核的现场。

## 十四、矩阵吸收：从 Q/K 结合律里省掉完整 K

最后还有一个从当前代码里自然长出来的优化直觉。

当前显式上投影路径是：

```text
Latent → k_up → 完整内容 K
Q_nope @ 完整 K.T
```

但矩阵乘法满足结合律。用列向量的简化写法：

```text
score = q^T (W c)
      = (q^T W) c
```

换成当前代码的行批次布局，可以近似理解为：

```text
原来：
Q_nope @ (Latent @ k_up).T

改组后：
(Q_nope @ k_up) @ Latent.T
```

也就是：

```text
原来：Latent 先升维成完整 K，再和 Q 点乘
改组后：Q 先投影到 Latent 维度，再直接与 Cache 中的 Latent 点乘
```

这就是之前讨论过的“矩阵吸收”：**K 不还原，把 Q 投影到压缩后的空间。**

它并不意味着所有计算都消失，而是有机会：

- 不为全部历史 Token 物化完整内容 K；
- 减少一个很大的中间张量及其显存读写；
- 降低显式上投影带来的峰值内存与执行成本。

当前实现仍保留显式上投影作为正确性基线。若后续实现矩阵吸收，需要在相同输入、相同权重下比较两条路径的 logits、生成行为、显存和性能，不能只凭公式相同就宣称优化成功。

这条想法目前尚未实现，也不阻塞已经完成的 S1-B。它只是为 MLA 留下一条可以继续深入的路径。
