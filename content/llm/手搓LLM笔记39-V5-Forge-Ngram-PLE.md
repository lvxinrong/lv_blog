+++
title = "手搓 LLM 笔记 39：V5 Forge——N-gram / PLE 从哈希查表到残差注入"
date = 2026-12-14T11:06:52+08:00
lastmod = 2026-12-14
draft = false
slug = "llm-39-v5-forge-ngram-ple"
tags = ["LLM", "V5 Forge", "N-gram", "PLE", "Embedding", "学习笔记"]
summary = "N-gram 哈希查表与 PLE 残差注入的最小实现：shift、乘法、XOR、取模和 head 偏移生成查表 ID，经 key/value 投影和 hidden 门控注入指定 V5 Block。完成增量历史、训练、checkpoint 与嵌套 Cache 统计，Mac 全量 330 passed，S1-F 最小实现与验收完成；掌握程度不如前几项，保留后续回看。"
+++

今天进入 **S1-F：N-gram / PLE**。

这一阶段研究查表式记忆与逐层表示注入：怎样把当前及前几个 Token 的组合映射成可学习向量，再通过 PLE 门控注入 hidden。它不改变 Linear Attention / Delta Rule / SSM 的状态递推，而是提供另一种局部组合表示。

本文先记录 N-gram 哈希查表核心与概念修正，后文再追加 PLE 门控注入、V5 接入、增量 Decode、训练与 checkpoint 验收。

## 一、N-gram 到底在做什么

N-gram 是连续 N 个 Token 的组合：

```text
bigram：连续两个 Token
trigram：连续三个 Token
```

例如：

```text
[1, 2, 3]
```

第三个位置的局部组合为：

```text
bigram  = [2, 3]
trigram = [1, 2, 3]
```

N-gram Embedding 的目标是：

> **把当前 Token 和前几个 Token 的组合，转换成一组查表编号，再从可学习 Embedding 表中取出向量。**

哈希规则固定，Embedding 内容通过训练学习。

## 二、为什么不能直接为所有短语建表

如果词表有几万个 Token，所有 bigram、trigram 的组合数量会非常大，无法直接给每种组合分配一行。

因此这里不建立显式短语词典，而是：

```text
短语 → 确定性哈希 → 有限范围内的行号
```

不同短语可能映射到同一行，这就是哈希碰撞。表大小固定，以碰撞换取可控的存储成本。

## 三、shift_right：为每个位置对齐历史 Token

原始输入：

```text
[1, 2, 3]
```

构造：

```text
shifted[0] = [1, 2, 3]    当前 Token
shifted[1] = [0, 1, 2]    前一个 Token
shifted[2] = [0, 0, 1]    前两个 Token
```

`pad_id=0` 表示序列开头之前没有更多历史。

按位置看：

```text
位置 0：当前=1，前一个=0，前两个=0
位置 1：当前=2，前一个=1，前两个=0
位置 2：当前=3，前一个=2，前两个=1
```

这样每个位置都能直接组成自己的局部窗口，同时不会读到未来。

我的原始理解是：

> 类似滑动窗口，把每个窗口都保留下来了。

更准确的修正是：`shift_right` 本身只构造一条历史序列，三条 shifted 序列合起来，才把每个位置的滑动窗口材料准备好。代码没有显式保存窗口列表，而是把它们按位置对齐，随后立即哈希成查表 ID。

## 四、mixed：构造短语的原始哈希值

`hash_ngrams` 先放入当前 Token：

```python
mixed = shifted[0] * multipliers[0]
```

再按 n-gram 阶数加入历史：

```text
bigram：
mixed = 当前*3 ^ 前一个*5

trigram：
mixed = 当前*3 ^ 前一个*5 ^ 前两个*7
```

例如第三个位置：

```text
bigram_mix = 3*3 ^ 2*5
           = 9 ^ 10
           = 3

trigram_mix = 3 ^ 1*7
            = 4
```

不同位置使用不同乘子，使 Token 顺序参与哈希。XOR 提供确定性的混合，但不保证无碰撞。

我的原话是：

> mixed 看起来是在构造这个 hash 表的 key。

这里需要补充：`mixed` 是原始哈希值，不是最终合法行号；还需要取模和加偏移。

## 五、取模与 head 偏移

每个 head 有自己的表大小：

```text
head_vocab_sizes = [17, 19, 23, 29]
head_offsets = [0, 17, 40, 63]
```

取模把哈希值限制到每个 head 的局部范围：

```text
bigram head 0：3 % 17 = 3
bigram head 1：3 % 19 = 3
trigram head 2：4 % 23 = 4
trigram head 3：4 % 29 = 4
```

再加偏移，映射到共享大表的不同区域：

```text
head 0：3 + 0  = 3
head 1：3 + 17 = 20
head 2：4 + 40 = 44
head 3：4 + 63 = 67
```

第三个位置最终得到：

```text
[3, 20, 44, 67]
```

我的原话曾经是：

> 偏置其实就是 hash 冲突后，再找一个位置放进去。

后来修正为：**偏移是提前给不同 head 分配不同的表区域，不是碰撞后的重新探测。**同一个 head 内部仍可能发生碰撞，偏移不会解决这种碰撞。

## 六、多头查表与输出形状

当前配置：

```text
bigram：2 个 head
trigram：2 个 head
总计：4 个 head
每个 head 的向量维度：3
```

哈希结果：

```text
ngram_ids：[B, T, 4]
```

查 Embedding 后：

```text
[B, T, 4, 3]
```

再执行：

```python
.flatten(-2)
```

得到：

```text
[B, T, 12]
```

每个 Token 最终得到一个由多个 head 拼接而成的局部组合表示。

我的原话是：

> 那我现在对于 ngram 的理解，就是一个 hidden 的聚合张量。

更准确的版本是：**N-gram 输出是每个 Token 位置上，由多个 head 的查表向量拼接而成的局部组合表示张量。它还不是完整 hidden，只有经过 PLE 注入后才成为 hidden 的一部分。**

## 七、N-gram 表会在训练或推理时膨胀吗

我曾经这样理解：

> 训练的时候，词表逐渐膨胀；推理时 hash 一下，如果有的话就拿来用，没有就算了。

这不适用于当前哈希实现。

真实流程是：

```text
训练开始前：
固定表大小、每个 head 的行数、哈希乘子和偏移

训练过程中：
只更新被查到的行的 Embedding 向量
不新增短语，也不增加行数

推理时：
每个 N-gram 都必然哈希到某一行并取出向量
不做成员检查，也没有“没有就算了”
```

即使训练时没见过某个 N-gram，推理时也不会新建一行，而是映射到现有表行。不同 N-gram 可能共用同一行。

因此，哈希表与显式短语词典不同：它不记录短语原文，也不判断短语是否出现过。

## 八、哪些部分可学习，哪些部分固定

固定配置或缓冲区：

```text
head_vocab_sizes：每个 head 的表大小
multipliers：哈希乘子
head_offsets：每个 head 的行号偏移
pad_id：历史不足时补的 ID
```

可学习参数：

```python
self.embedding = nn.Embedding(
    total_vocab_size,
    self.head_dim,
)
```

`embedding.weight` 默认在训练时更新，普通推理时像其他权重一样只读使用。`.eval()` 不是永久冻结，`torch.no_grad()` 也只是本次前向不建图。

因此：

> **哈希空间和行号规则由配置固定；Embedding 内容在训练时学习，普通推理时不更新，但之后仍可继续训练或主动冻结。**

## 九、实现中的两处错误与修正

第一处是把位置乘子数量误当成每阶 head 数：

```text
multipliers 的数量 = ngram_size
每阶 head 数 = head_vocab_sizes 总数 / (ngram_size - 1)
```

当前配置：

```text
4 / (3 - 1) = 2
```

第二处是测试期望值的 XOR 手算错误。第三个 trigram 的最后一个乘子应使用 `1*7`，不是 `2*7`：

```text
3 ^ 7 = 4，不是 13
```

修正后，N-gram 的三条测试通过：手算哈希一致、确定性一致、修改未来不影响过去。

## 十、PLE 的 key / value 与标准 Attention KV 不同

N-gram 表行本身只是普通可学习向量，不是标准 Attention K/V，也不是 MLA 式低秩 latent。

查表并拼接多个 head 后，PLE 使用两个独立投影：

```text
embeddings → key_proj   → key
embeddings → value_proj → value
```

其中：

- `key` 与当前 hidden 匹配，产生门控；
- `value` 是实际需要注入 hidden 的内容。

哈希 key 与 PLE key 也不是同一个 key：

```text
哈希 key：用于查 N-gram 表
PLE key：用于和当前 hidden 匹配，计算门控
```

当前实现没有 MLA 式低秩分解，也没有把 K/V 压入共享 latent。

## 十一、PLE 使用残差流融合，不直接拼到 KV Cache

我的问题是：

> 计算 att_score 的时候，key 和 value 是不是 cat 到 KV Cache 后面？

当前 PLE 的设计不是这样做，而是：

```text
N-gram Embedding
→ key_proj / value_proj
→ key 与当前 hidden 计算门控
→ value 按门控注入 hidden
→ hidden' = hidden + injection
→ 再由 hidden' 生成标准 Attention 的 Q/K/V
```

所以标准 KV Cache 保存的是从注入后的 hidden 计算出的 Attention K/V，不是 PLE 的 key/value。

如果直接拼接 PLE key/value，会改变 Attention 可见序列长度、Softmax 分配、Cache 布局和增量 Decode 契约，那将是另一种架构设计。

当前 PLE 的数据流是：

```text
hidden
→ PLE 门控注入
→ hidden'
→ Attention Q/K/V 投影
→ att_score 与 KV Cache
```

## 十二、推理侧的会话 N-gram Side Cache 脑暴

我还提出过一个后续想法：

> N-gram 也可以用在推理侧。针对长会话，除了 KV Cache，也可以建立一个高阶 KV Cache 的 N-gram 表。

这和当前模型内置 N-gram Embedding 不同：

```text
当前 N-gram 表：
属于模型权重，训练时学习，推理时只读，所有请求共享

会话 N-gram Side Cache：
属于每个用户或会话，随请求更新，保存局部组合或压缩模式，后续再读取
```

KV Cache 保存逐 Token 的显式表示；Side Cache 可以保存局部模式或压缩表示，但会碰撞、混合和遗忘。

仅有哈希表不会自动得到高阶信息，还需要可学习的编码、聚合、读取、淘汰和会话隔离机制。它可以作为未来长会话记忆实验，不属于当前 PLE 的已实现能力。

## 十三、概念阶段停点

到这里，已经完成：

- N-gram 哈希查表核心；
- shift、乘法、XOR、取模、偏移与多 head 查表理解；
- 固定表大小与可学习 Embedding 的区分；
- N-gram / PLE key/value 与标准 KV Cache 的边界；
- N-gram 基础测试通过。

当时尚未开始 PLE 门控注入、N-gram 增量历史上下文、V5 接入、训练 smoke、checkpoint 与完整验收。

## 十四、PLE 最小实现与 V5 验收（2026-12-14 追加）

### 14.1 PLE 门控注入

新增：

```text
src/squid/model/v5_forge/ngram/ple.py
tests/ngram/test_ple.py
```

`PLELayer` 的计算流程：

```text
N-gram Embedding
→ key_proj / value_proj
→ key 与当前 hidden 分别做 RMSNorm
→ 点积 / sqrt(hidden_dim)
→ Sigmoid 得到 gate
→ injection = gate * value
→ hidden' = hidden + injection
```

这不是把 PLE key/value 拼到标准 KV Cache 后面，而是先修改当前 hidden，再由修改后的 hidden 生成标准 Attention Q/K/V。

一个自然的疑问是：hidden / KV Cache 已经可能包含局部组合信息，再次注入是否重复？答案是可能存在冗余，但不一定是简单重复。N-gram 提供显式局部模式，hidden 则来自各层上下文计算。门控让模型学习注入多少，但是否真的有补充价值，仍需质量消融实验验证。

把随机初始化的 PLE 直接插入已训练模型，也可能破坏原有 hidden 分布；当前最小实现只验证从零训练时的链路和梯度，不宣称可直接增强现有模型。

### 14.2 N-gram 增量历史上下文

逐 Token Decode 时，N-gram 需要保留前 `N-1` 个 Token ID。`NGramEmbedding.forward` 新增：

```text
past_ids：前 N-1 个 Token
return_context=True：返回更新后的 Token 上下文
```

每次计算：

```text
past_ids + 当前 input_ids
→ 在拼接历史上计算哈希
→ 只保留当前输入对应的输出
→ 返回最近 N-1 个 Token 作为下一次 past_ids
```

因此，bigram / trigram 在增量 Decode 时仍能使用正确的左侧历史。当前 `ngram_size=3`，上下文始终保留最近两个 Token ID。

### 14.3 V5 接入与嵌套 Cache

`V5TransformerBlock` 新增可选 `ple` 模块和 `input_ids` 参数。启用 PLE 时：

```text
PLE 残差注入
→ Attention / FFN
→ Cache 返回 (attention_cache, ple_token_context)
```

未启用 PLE 的 Block 保持原 Cache 布局。

`GPTModelV5.forward_features` 保留原始 input_ids，并传给需要 PLE 的 Block。`make_ple` 根据 `ple_layer_ids` 决定哪些层启用 PLE，每个 PLE 有自己的 N-gram 表与投影。

通用 `kv_cache_nbytes` 改为递归统计 Tensor，支持：

- GQA / MLA 的 tuple；
- Linear 的 `(S,z,position)`；
- Gated Delta / Selective SSM 的 Tensor；
- PLE 的嵌套 `(attention_cache, ple_token_context)`；
- Python position 等元数据仍不计入设备张量字节。

### 14.4 真实测试与训练、checkpoint

推进记录：

```text
7 passed：N-gram 基础测试 + PLE 形状、残差、因果性与梯度
8 passed：加入 PLE 全量 / 增量一致
9 passed：加入 GPTModelV5 + PLE 全量 / 增量一致
49 passed：tests/attention 与 tests/model 相关回归
20 passed：PLE 训练 smoke、checkpoint、Cache 字节与相关训练 / benchmark 回归
```

训练 smoke 使用 dense FFN，检查 Loss 有限且下降，并验证以下参数均有有限、非零梯度：

```text
ngram_embedding.embedding.weight
key_proj.weight
value_proj.weight
```

checkpoint 往返验证 config 能重建 PLE 模型，恢复后 logits、Attention Cache 和 PLE Token 上下文一致。

小规模 GPT + PLE 的 Cache 字节测试还确认：

```text
两层 GQA Attention Cache：512 B
第一层 PLE 的两个 int64 Token：16 B
合计：528 B
```

Mac 最新全量回归：

```text
MPLBACKEND=Agg uv run pytest -q tests
330 passed, 2 warnings in 490.44s (0:08:10)
```

两条 warning 仍来自 `plt.show()` 在 Agg 非交互后端中的提示，不影响测试通过。

### 14.5 当前边界

本次只完成教学最小实现，不包含：

- 官方完整 PLE 的 short convolution、Hyper-Connections 和完整门控细节；
- 官方哈希种子、压缩 Tokenizer 和巨大质数词表的兼容实现；
- CPU / SSD Offload、生产级查表 Kernel 或分布式存储；
- PLE 对模型质量、冗余信息和残差尺度的系统消融；
- 巨大 N-gram 表的总参数与实际查表内存账本；
- 会话级 N-gram Side Cache。

**S1-F 最小实现与验收完成，下一阶段回到 S2：建立 DeepInfer 请求链路与源码地图。**

## 十五、学习边界：这次没有前面学得扎实

最后如实留下自己的判断：

> ngram和ple掌握程度不如之前的，坦然而言没有好好学，只是暂时理解了一些基本的机制，后续有机会，这块可以再回头看看

这不影响最小实现和测试已经通过的事实，但也不能用测试通过代替掌握程度。N-gram 哈希查表、PLE 门控注入和 V5 增量链路已经跑通；更深入的直觉、官方完整结构与独立复现能力，留待以后重新回看。