+++
title = "手搓 LLM 笔记 34：V5 Forge——从 KV Cache 到 MLA 的 Latent 表示"
date = 2026-12-03T23:26:17+08:00
lastmod = 2026-12-04T15:31:48+08:00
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
- 当前 V5 相关测试为 `39 passed`；
- 已实现 Latent KV 与 RoPE Key 的缓存及显式上投影；
- 尚未将 `attention_type=mla` 接入 GPTModelV5；
- 尚未做真实权重、长序列、训练收敛或 S0 性能对照；
- 尚未实现矩阵吸收优化；
- 不代表兼容 DeepSeek 官方 MLA 实现或权重；
- S1-B 仍在施工中，不能提前写成完成。

下一步优先完成：

1. 给 GPTModelV5 增加明确的 Attention 类型选择，让 GQA / MLA 可以同口径切换；
2. 验证 MLA 接入 Block 与完整模型后的增量 Decode；
3. 比较 MLA / GQA 的理论 Cache、实际显存、训练与性能；
4. 再决定是否需要研究矩阵吸收和更进一步的压缩传输。

今天的理解已经不再只是“MLA 能压缩 KV”。更准确的是：**它把 K/V 的生成方式、缓存结构和训练约束一起改变了。**
