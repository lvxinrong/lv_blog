+++
title = "手搓 LLM 笔记 34：V5 Forge——从 KV Cache 到 MLA 的 Latent 表示"
date = 2026-12-03T23:26:17+08:00
lastmod = 2026-12-03T23:31:05+08:00
draft = false
slug = "llm-34-v5-forge-mla"
tags = ["LLM", "V5 Forge", "MLA", "KV Cache", "RoPE", "学习笔记"]
summary = "从 MoE 转向 V5-B MLA：先实现并理解 MLAKVProjector，拆清 Latent KV、内容 K/V 与共享 RoPE Key 的维度和职责；当前仅是 KV 投影教学模块，完整 MLA Attention 尚未完成。"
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

## 六、当前真实状态：只完成投影理解，尚未完成 MLA 验收

第一次运行 `test_v5_mla.py` 时，3 个 MLA 测试全部失败，报错发生在 `v_up` 的 `view` 阶段：输出元素总数与目标形状不一致。

随后检查发现是自己把 `v_up` 写错了。当前代码中的输出宽度已经改回：

```python
n_heads * v_head_dim
```

**但修改后尚未重新运行 `test_v5_mla.py`，因此不能把 MLA 测试写成已通过。**

之后重新运行的 `33 passed` 是此前 MoE、Attention、Block、GPTModelV5 等旧测试，不包含新增的 MLA 测试。这个边界必须保留，不能用旧测试通过替代新功能验收。

当前只完成：

- Latent KV、内容 K/V、RoPE Key 的结构设计；
- 相关维度与共享方式的理解；
- 一个 MLA 风格的 KV 投影教学模块；
- `v_up` 形状错误的定位。

尚未完成：

- MLA 新增测试复跑；
- Q 的 Nope/RoPE 拆分与完整分数计算；
- 历史 Latent Cache 的增量复用；
- 与 V5Attention / GPTModelV5 的集成；
- MLA 与 MHA / GQA 的缓存和性能对照；
- DeepSeek 官方实现或权重兼容。

## 七、下一步

下次继续时，按这个顺序走：

1. 重新运行 `tests/test_v5_mla.py`，先确认 `v_up` 修复后的投影与增量拼接测试；
2. 将 Q 拆成 Nope 与 RoPE 两部分；
3. 合并内容分数与位置分数；
4. 接入完整的 V5Attention 和增量 Decode；
5. 再比较 MLA / GQA 的理论 Cache、实际显存和性能。

今晚只走到这里。它没有交付一个完整的 MLA，但至少把第一层迷雾拆开了：

> **Latent KV 负责压缩内容，RoPE Key 负责保留位置，上投影负责生成各 Head 的内容 K/V。它们不是同一条路径，也不该共享一套含混的维度命名。**
