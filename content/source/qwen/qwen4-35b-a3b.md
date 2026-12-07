+++
title = "Qwen4-35B-A3B 源码研读：config.json 第一遍"
slug = "qwen4-35b-a3b"
date = 2026-12-05T14:20:04+08:00
lastmod = 2026-12-07
draft = false
tags = ["源码图谱", "Qwen", "MoE", "Gated DeltaNet", "N-gram", "MTP", "RoPE"]
summary = "Qwen4-35B-A3B 第一遍 Text config 通读笔记：从 35B/A3B、30 层 Gated DeltaNet 与 10 层 QSA，到 HyperConnection、N-gram/PLE、MoE、Partial RoPE 与单层 MTP。多模态配置暂缓，具体实现仍待源码复核。"
[cover]
    image = "covers/qwen4-35b-a3b.jpg"
    alt = "Qwen4-35B-A3B 源码研读"
    hiddenInList = true
    hiddenInSingle = true
+++

> 这是 Qwen 源码图谱的第一篇开工笔记，不是源码逐行读完后的最终结论。
>
> - 2026-12-05：核对官方模型卡与配置入口。
> - 2026-12-07：完成 `text_config` 第一遍通读，保留原始疑问，并补入 MiniMax / Kimi 的辅助解释。
> - 暂未逐行核对官方实现与全部权重 key；涉及具体算子、索引和默认分支的细节，仍以源码复核为准。
> - `vision_config` 与图像、视频专用字段暂时跳过。

Qwen 系列确实给个人研究 LLM 提供了很多好的基础模型。上次读的是 DeepSeek V4.1 Flash 的 `config.json`，当时感受到的是工程化上的狂野；这次换成 Qwen4，我选择先从配置入手，不急着假装自己已经理解整个模型。

配置与模型卡入口：

- [官方 config.json](https://huggingface.co/Qwen/Qwen4-35B-A3B/raw/main/config.json)
- [ModelScope 配置页](https://www.modelscope.cn/models/Qwen/Qwen4-35B-A3B/file/view/master/config.json)
- [官方模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B)

## 一、35B、A3B 与额外参数

从名字先读出两件事：

- `35B`：主语言模型的参数规模。
- `A3B`：每个 Token 前向时激活约 3B 参数。

官方还单独列出：

- 约 `20B` N-gram Embedding。
- 约 `2B` MTP 模块。

所以 **A3B 不等于只需加载 3B 权重，35B 也不是整个仓库全部参数的简单总和**。

### 激活参数到底是什么

它指一个 Token 走一遍前向时真正参与计算的权重，不只是专家：

1. Attention / GDN、归一化、残差等公共路径要计算。
2. 每个 MoE 层只计算被选中的 8 个 Routed Experts，另有 Shared Expert 路径。
3. Router 本身也参与计算。

当时我还留下了一个直觉：FFN 专家占了主模型参数的绝大多数，因此 `2048 → 512` 可能比一开始就是 512 更有表达潜力。

现在给这个直觉补上边界：**单个专家内部有低秩瓶颈，但整个 MoE 不是一张固定的低秩矩阵，而是按 Token 动态选择多个非线性子空间。高维输入侧拥有更高上限，也不等于实际效果必然更好。**

## 二、架构入口与基础配置

### `architectures`

```json
"architectures": [
  "Qwen4MoeForConditionalGeneration"
]
```

在 Transformers 适配体系中，它声明用于承载这套原生多模态 MoE 权重的模型类。

### `language_model_only: false`

表示当前配置不是纯语言模型形态，包含多模态能力。具体加载时如何裁掉 Vision 部分，要看运行时实现。

### `model_type`

- 外层：`qwen4_moe`
- Text 内部：`qwen4_moe_text`

分别标识多模态外层架构和文本模型类型。

### `attention_bias: false`

Attention 投影默认不使用偏置。`false` 不代表整个模型所有 Linear 都没有 bias，具体仍看各模块构造。

### `attention_dropout: 0.0`

Attention 路径不施加 Dropout。Dropout 是训练正则化手段，推理时本来也应处于关闭状态。

### `bos_token_id` 与 `eos_token_id`

二者在这份配置中都是 `248044`。这看起来有点反常，先如实记录：**它们是配置值相同，不代表语义上“开始”和“结束”完全等价；实际如何使用，要对照 Tokenizer、Chat Template 与生成停止逻辑。**

### `dtype: bfloat16`

权重和主要计算口径使用 BF16，但部分状态与累积可以使用 FP32。

我原来写“BF16 不需要考虑溢出”，这句话太满了。更准确地说：

- BF16 保留接近 FP32 的指数范围，因此通常比 FP16 更不容易出现上溢。
- 但 BF16 尾数更短，精度损失仍然需要关注。
- FP16 的风险也不只溢出，还包括有限精度下的累积误差。

### `initializer_range: 0.02`

常见解释是使用标准差为 0.02 的零均值正态分布初始化相应权重。约 95% 样本落在均值正负两个标准差内，但具体哪些模块使用它，以初始化代码为准。

## 三、40 层主干：30 层 GDN + 10 层 QSA

`layer_types` 明确列出 40 层，排列为：

```text
10 × [linear_attention × 3 + full_attention × 1]
```

因此：

- 30 层 Gated DeltaNet（GDN）线性注意力。
- 10 层 Qwen Sparse Attention（QSA）。

`full_attention_interval: 4` 与这个排列对应：每 4 层出现一个配置名为 `full_attention` 的位置。

### Full Attention 不能只看名字

在通用语境里，稠密 Full Attention 会为每个位置计算其对全部可见历史的注意力；但 Qwen4 的 `full_attention` 位置采用 QSA / Indexer 路径，不能直接理解成“每个 Query 永远读取全部历史”。

通用对比可以先记成：

| 路径 | 历史组织方式 | 随序列长度增长的状态 |
|---|---|---|
| 稠密 Full Attention | 保存逐 Token K/V，Query 直接检索历史 | KV Cache 线性增长 |
| Linear / GDN | 把历史写入固定大小的循环状态 | 状态不随长度线性增长 |

但“能访问全部历史”不等于“保证精确检索”，固定状态也不等于无损保存全部历史。

### GDN 相关配置

```json
"linear_conv_kernel_dim": 4,
"linear_key_head_dim": 128,
"linear_num_key_heads": 16,
"linear_num_value_heads": 32,
"linear_value_head_dim": 128
```

当前理解：

- Q/K 各 16 个头，每头 128 维。
- V 有 32 个头，每头 128 维。
- 短卷积窗口为 4，当前位置可结合自己与之前的局部信息。

按这些数字估算，Q、K、V 投影通道合计为：

```text
Q：16 × 128 = 2048
K：16 × 128 = 2048
V：32 × 128 = 4096
总计：8192 通道
```

MiniMax 给出的辅助解释是：短卷积用于补足紧邻上下文，GDN Cache 除循环状态外还需保存卷积状态。具体通道布局、`groups` 和 Cache 形状，留给 GDN 源码精读复核。

### `mamba_ssm_dtype: float32`

这里的 `mamba` 命名不等于 Qwen4 使用了标准 Mamba 层。GDN 与 Mamba 都使用递推状态，但更新规则不同。

`float32` 表示相关 SSM / 循环状态采用较高精度保存或累积：

- 循环状态会反复更新，微小误差可能逐步积累。
- FP32 的尾数精度高于 BF16。
- 输入输出和主要权重仍可使用 BF16，状态累积则保留 FP32。

Mamba 主线学习时再单独处理 Selective SSM；这里先不把 GDN 与 Mamba 混称。

## 四、HyperConnection：四条残差流

```json
"hc_count": 4,
"hc_lowrank": 256
```

`hc` 是 HyperConnection：

- `hc_count = 4`：四条并行残差流。
- `hc_lowrank = 256`：可学习输入 Mixer 的低秩瓶颈维度。

它改变的是残差信息的组织方式，不是 Attention Head 数，也不是把 Batch 复制成四份。

我之前在 DeepSeek 配置里也见过类似多路残差结构，但两者具体混合机制不能凭名字互相套用。HyperConnection 的读写门、流形状和低秩映射，留到源码与最小实现阶段。

## 五、QSA Indexer：先选历史，再算主注意力

```json
"indexer_budget": 2048,
"indexer_compress_ratio": 4,
"indexer_head_dim": 128,
"indexer_kv_heads": 1,
"indexer_n_heads": 4
```

当前直觉：Indexer 像数据库索引，先用较便宜的方式挑出值得读取的历史块，再让主注意力处理这些候选。

根据辅助解释，流程暂记为：

1. 用 4 个 Q 头、1 个共享 K 头构造轻量检索器，每头 128 维。
2. 将连续 4 个 Token 的 K 压缩为一个块表示。
3. Query 对块打分。
4. 按预算选择约 2048 个 Token，对应约 512 个块。
5. 主注意力只处理候选历史。

一个直观例子：上下文只有 8 个 Token 时，预算远大于实际长度，稀疏选择基本没有效果；当上下文远大于预算时，Indexer 才会显著减少主注意力需要读取的历史。

这里的 ReLU、具体归一化、块平均方式与 Top-k 细节，均标记为**待源码复核**。预算为 2048 也不等于短上下文一定会丢失历史。

## 六、N-gram 与 PLE：20B 参数主要花在查表上

### `ngram_size: 3`

最大使用到 3-gram，即同时使用：

- Bigram：两个 Token 的组合。
- Trigram：三个 Token 的组合。

它不会把三个 Token 合并成一个 Token，也不会缩短原 Token 序列；它只是利用局部组合查询额外 Embedding。

### `heads_per_ngram: 8`

每一种 N-gram 阶使用 8 张独立哈希表：

```text
Bigram：8 张
Trigram：8 张
合计：16 张
```

每张表查询出约 128 维，16 份拼成：

```text
16 × 128 = 2048 维
```

多表与不同取模方式的意义，是让同一个 N-gram 获得多份独立表示，并降低单次哈希冲突的影响。具体素数选取、XOR 混合和 EOS 边界处理，待源码复核。

### `ngram_vocab_size_base: 10000000`

表示每张 N-gram 哈希表的基础行数规模约为 1000 万，不是 Tokenizer 词表大小，也不是所有表的总行数。

参数规模粗估：

```text
16 张表 × 约 1000 万行 × 128 维 ≈ 20B 参数
```

这解释了官方为什么把约 20B N-gram Embedding 单独列出。

### `make_ngram_vocab_size_divisible_by: 512`

用于将相关 N-gram 表行数向 512 的倍数对齐，便于存储、切分和硬件友好访问。具体按单表还是汇总表执行补齐，待源码确认。

### `split_ngram_parts: 128`

逻辑上仍是同一套 N-gram 表，物理上拆成 128 份，便于：

- 权重存储与加载。
- 分片内存管理。
- CPU / SSD Offload。
- 分布式读取。

它不是 128 个 N-gram 头，也不表示一次查询要读取全部 128 份。

### PLE 的三个配置

PLE 是 Per-Layer Embedding：

```json
"ple_conv_kernel_size": 4,
"ple_embed_dim": 2048,
"ple_layer_ids": [2]
```

- `ple_embed_dim`：PLE 特征宽度为 2048，与主干 Hidden Size 一致。
- `ple_conv_kernel_size`：PLE 中膨胀深度卷积的 Kernel Size，用于局部特征混合。
- `ple_layer_ids: [2]`：在第 2 个 Decoder Layer 注入；HF 配置口径为 1-based，对应代码索引 1。

完整流程可以先记成：

```text
最近的 Token
→ 计算 Bigram / Trigram 哈希
→ 查询 16 张 N-gram 表
→ 拼成 2048 维 PLE 特征
→ 门控与局部深度卷积
→ 在第 2 层注入主干
```

**N-gram 负责查表，PLE 负责加工并注入。**

## 七、MoE：总容量与每 Token 激活分开

```json
"moe_intermediate_size": 512,
"num_experts": 256,
"num_experts_per_tok": 8,
"shared_expert_intermediate_size": 512
```

- 每个 MoE 层有 256 个 Routed Experts，不是整个模型总共只有 256 个专家。
- 每个 Token 在每个 MoE 层选择 8 个 Routed Experts。
- 另有 Shared Expert 路径。
- Routed 与 Shared Expert 的中间维度这里都为 512，但参数相互独立。

### `output_router_logits: false`

表示默认不把各层 Router Logits 附加到返回结果中，**不是关闭 Router 或 MoE**。

开启它通常用于：

- 训练时配合负载均衡辅助损失。
- 分析专家选择、负载和专家塌缩。

### `router_aux_loss_coef: 0.001`

MoE 负载均衡辅助损失的权重。训练时可简化理解为：

```text
total_loss = task_loss + 0.001 × router_aux_loss
```

它用于约束专家使用分布，避免热门专家长期过载、其他专家得不到训练。是否实际计算，还受 `output_router_logits` 与训练实现控制。

## 八、Attention Head、输出门控与 Cache

```json
"head_dim": 256,
"num_attention_heads": 16,
"num_key_value_heads": 2
```

- 主 Full / QSA Attention 有 16 个 Q 头，每头 256 维。
- K/V 各 2 个头，每组 K/V 服务 8 个 Q 头，属于 GQA。
- Indexer 的 4 Q / 1 KV 头与 GDN 的 16 QK / 32 V 头是各自独立配置。

### `output_gate_type: sigmoid`

表示输出门控使用 Sigmoid，先简化为：

```text
输出表示 × sigmoid(gate)
```

Sigmoid 将门控压到 `(0,1)`，控制信息放行多少。RMSNorm 负责数值尺度，Output Gate 负责门控，二者不是一回事。

具体挂载在 GDN / Attention 输出的哪个位置，待源码消费点确认；它也不是 MoE Router Gate。

### `num_hidden_layers: 40`

主语言模型有 40 个 Transformer Block，不包括额外的单层 MTP，也不包括 Vision Encoder。

### `use_cache: true`

默认允许增量生成使用 Cache，调用方仍可覆盖为 `false`。

Qwen4 是混合架构，运行时 Cache 不一定只有标准 KV，还可能包含 GDN 循环状态、卷积状态和 PLE 相关状态。

## 九、Partial RoPE 与 mRoPE 配置

```json
"partial_rotary_factor": 0.25,
"rope_parameters": {
  "mrope_interleaved": true,
  "mrope_section": [11, 11, 10],
  "partial_rotary_factor": 0.25,
  "rope_theta": 10000000,
  "rope_type": "default"
}
```

主注意力 `head_dim = 256`，因此：

```text
256 × 0.25 = 64 维参与 RoPE
其余 192 维不施加 RoPE
```

两处 `partial_rotary_factor` 是同一口径，不是连续乘两次。

### `mrope_section: [11, 11, 10]`

mRoPE 用多个位置轴组织旋转分量，通常对应：

- 时间 / 序列轴 T。
- 图像高度轴 H。
- 图像宽度轴 W。

RoPE 每对旋转向量占 2 维，所以：

```text
T：11 对 → 22 维
H：11 对 → 22 维
W：10 对 → 20 维
合计：32 对 → 64 维
```

这正好与 Partial RoPE 的 64 维对上。

### `mrope_interleaved: true`

这些位置轴对应的旋转分量采用交错排布，而不是三个完整连续块。它描述旋转维度排列，不是 Token 或 Head 交错。

### `rope_type: default`

不启用 YaRN 等额外上下文缩放策略。由于同时存在 `mrope_section`，仍要考虑多模态位置分段逻辑。

### `rope_theta: 10000000`

RoPE 的 θ 基数，控制旋转频率。

当前只读 Text，因此到这里即可；T/H/W 位置 ID 如何生成，留给多模态部分。

## 十、单层 MTP

```json
"mtp": {
  "hybrid": true,
  "layer_types": ["full_attention"],
  "mtp_use_hidden_state_from_layer": null,
  "num_hidden_layers": 1,
  "rope_theta": 10000000
},
"mtp_num_hidden_layers": 1,
"mtp_use_dedicated_embeddings": false
```

当前理解：主干 40 层之外有一个单层 MTP 模块，复用主模型输入 Embedding，使用默认 Hidden State 来源，生成候选 Token 后交给主模型验证。

- `hybrid`：使用 Qwen4 Hybrid 配置体系，不表示 MTP 内同时有 GDN 与 QSA。
- `layer_types`：唯一 MTP 层配置为 `full_attention`；是否复用 QSA / Indexer 待源码确认。
- `mtp_use_hidden_state_from_layer: null`：没有显式指定中间层，`null` 不是第 0 层，默认来源待实现确认。
- `num_hidden_layers = 1`：一个 Transformer Block，不是只能预测一个 Token。
- `mtp_num_hidden_layers = 1`：扁平兼容配置，不与上面的 1 相加。
- `mtp_use_dedicated_embeddings = false`：输入 Embedding 复用主模型；LM Head 是否共享需继续看实现。
- `rope_theta`：MTP 层的 RoPE 基数，与候选 Token 数无关。

```text
主模型提供上下文表示
→ 单层 MTP 多步生成候选
→ 主模型验证
→ 接受候选或拒绝错误部分
```

**MTP 负责猜，主模型负责验。猜错需要回滚，草稿不能直接当最终答案。**

## 十一、其余字段

### `pad_token_id: null`

没有指定 Padding Token ID，不是用 `null` 补齐序列。实际框架可能回退到 EOS 或要求调用方设置；Batch=1 且无需长度对齐时通常用不到。

### `rms_norm_eps: 1e-06`

RMSNorm 的数值稳定项，避免归一化时分母过小。与 DeepSeek 配置的大小对比先保留为阅读印象，具体影响需要结合实现和数值实验，不直接推出“越大越好”。

### `tie_word_embeddings: false`

控制输入 `tok_emb / embed_tokens` 与输出 `out_head / lm_head` 是否共享底层矩阵，与 Attention 的 `out_proj` 无关。

- Qwen3-0.6B：我之前使用过共享形式。
- Qwen4：这里为 `false`，输入与输出词表矩阵独立。

### `vocab_size: 248320`

输入 Embedding 与输出 LM Head 使用的词表行数，包括特殊 Token、控制 Token 与可能的 Padding 行。

相比 Qwen3 的 15 万级词表显著扩大，但**不能仅凭 config 把增长全部归因于多模态**。文本 BPE、多语言覆盖、特殊控制符分别贡献多少，需要比较 Tokenizer 实际词表。

词表变大也有代价：Embedding / LM Head 参数和输出计算都会增加，不是越大越好。

## 十二、第一遍读完以后，我看到的 Qwen4

刚开始看到“每种 N-gram 各用 8 张哈希表”时，我确实有点挫败：学了快两个月，怎么还是看不懂？

现在第一遍 Text Config 读完，当然不能说这些部件都掌握了，但至少它们已经不再是毫无关系的名词。

我目前看到的是几条共同主线：

1. **MoE**：把总参数容量与每 Token 激活计算分开。
2. **GDN + QSA**：大多数层使用固定状态处理历史，少量层保留更强的稀疏检索路径。
3. **N-gram / PLE**：用约 20B 查表参数补充局部组合特征，把部分成本从计算转向存储。
4. **HyperConnection**：重新组织残差流，让信息不只有一条通道。
5. **Partial RoPE / mRoPE**：只对部分 Q/K 维度施加位置旋转，并为多模态位置轴预留结构。
6. **MTP**：把解码调度也变成可优化对象。
7. **混合精度**：主要权重使用 BF16，循环状态等累积路径保留 FP32。

它们都在回答一个相似的问题：**在算力、HBM、长上下文和推理成本受限时，参数、状态、计算与存储应该怎样重新安排？**

这次第一遍通读最大的收获，不是“我已经会 Qwen4 了”，而是知道了这些名词分别位于哪一层，也知道了下一步该去哪里验证。

近期主线回到最小 MTP 实现；Linear Attention / Gated DeltaNet 与 Mamba 已加入后续 S1-D / S1-E。Qwen4 官方实现、权重 key 与多模态配置，留给后续源码精读继续追加。

## 十三、追加：我从架构演进里看见了什么（2026-12-07）

### 从“模块化、小型化”到“精细化”

把 Qwen4 与我的 V4 放在一起，最直观的感受是变化很大。

V4 的 Block 很统一：单残差流、GQA、Dense FFN、逐 Token KV Cache。Qwen4 则把设计继续往下拆：这一层用 GDN 还是 QSA，Indexer 读取哪些历史，Router 选择哪些专家，PLE 是否在这里注入，多路残差怎样读写，状态使用什么精度。

我最初把这种趋势理解成“模块化、小型化”：在 Transformer 整体骨架不变的情况下，把原来的大节点换成更小的专用模块，甚至用小 Transformer 替代原来的一个节点。

现在更准确的说法应该是**精细化**：

- 模型宏观上仍在变大：更多总参数、更多专家、更多 N-gram 表和状态类型。
- 单 Token 的计算路径更受控：只激活部分专家、只读取部分历史、部分层使用固定状态。
- 架构设计单位从整个 Transformer Block，下沉到 Block 内部的子模块和状态路径。

QSA Indexer 和 MTP 确实有“小型 Transformer 模块”的感觉，但 MoE 专家是小 FFN，GDN 是带门控的循环状态模块，PLE 是查表、门控与卷积。它们并不都是缩小版 Transformer。

所以我现在更愿意这样总结：

> **Transformer 的进化，不再只是把同一套积木堆得更深、更宽，而是在原有骨架内，把高成本的通用节点替换为更专门的计算图，再用路由、门控、状态和查表把它们组织起来。**

### 复合矿：从粗犷开挖到分选与回收

我想到一个复合矿的比喻。

早期为了挖掘速度，会把矿石统一开挖、统一破碎、统一运输，就像模型早期更容易依靠增加层数、加宽隐藏维度，让每个 Token 都走同一套计算路径。

并不是说大规模扩张已经走到了尽头，而是继续粗犷处理的边际成本越来越高。后来发现，不同矿石的成分和价值差异很大：不是每个 Token 都需要全部专家，不是每段历史都值得主注意力读取，也不是所有状态都需要同一种精度。

于是开始进入精细化运营：

- **MoE 像分选**：让不同 Token 进入不同专家，不再全部经过同一个大 FFN。
- **QSA / Indexer 像预筛**：先挑高价值历史块，再送入主注意力。
- **MLA / 量化像压缩运输**：减少搬运体积，需要时再计算或恢复。
- **GDN 像连续浓缩**：把历史持续写入固定状态，而不是永久堆放全部原矿。
- **N-gram / PLE 像回收伴生矿**：局部组合里已有可用信息，不必全靠更重的 Attention 重新计算。
- **MTP 像利用副产物**：主模型已有 Hidden State，就让小模块顺便生成候选，再由主模型验收。

“从垃圾堆里继续挖”也不是说以前的东西真是废物，而是过去的中间表示、历史状态和被丢弃的信息，可能在有了新的低成本工具以后，重新变得值得利用。

但选矿厂本身也耗电。Router、Indexer、状态管理和调度都有成本。如果分选成本高于回收价值，精细化就只是增加复杂度，最后仍要用 Goodput 验收。

> **早期关注“把矿挖得更多”，现在越来越多设计开始关注“把每吨矿处理得更值钱”。**

### 为什么演进过程比最新架构更值得学

对一个学徒来说，只看最新架构，很容易只记住“大厂又发布了什么新名词”。但最新架构更像答案，演进过程才会逐渐露出题面、约束和被放弃的方案。

注意力这条线尤其明显：MHA → MQA / GQA → MLA → QSA / GDN，并不是简单的新替旧。Qwen4 最后采用 GDN + QSA 混合，说明演进更像分岔、取舍和重新组合，而不是一条谁淘汰谁的直线。

这能给未来的架构决策提供参照：我面对的问题，是否和催生某个新组件的约束相同？

我自己的 MLA 实验已经给过提醒：KV Cache 少了约 95%，但在小模型、短上下文的实验里，峰值 allocated 反而上升。新组件解决的是特定问题，不是天然在所有场景都更先进。

当然，“揣摩研究员为什么这样改”不能变成替别人编决策史。以后分析时需要分开：

1. 官方明确说明的设计理由。
2. 我根据源码与系统约束作出的工程推断。
3. 我通过最小实验实际验证过的收益与成本。

每学一个新组件，可以留一张简短的变更卡：前身是什么、遇到什么瓶颈、替换了什么、保留了什么、成本转移到哪里、证据是什么、什么场景可能不划算。

最终目标不是盲目预测下一个热点，而是知道**什么时候该采用新架构，什么时候不该采用**。

### 留给后续的一次收官对照

等 MTP、Linear Attention / Gated DeltaNet、Mamba 等最小实现逐步完成后，我想重新做一次 Qwen3-0.6B / V4 → Qwen4-35B-A3B 的架构变迁分析。

不是只列“新增了什么”，而是逐项回答：改了什么、怎样改、解决什么问题、付出了什么成本，哪些解释有证据，哪些仍是我的推断。

这件事是后续源码图谱的收官方向，不是当前开始 MTP 前的新门槛。

**最新架构告诉我“现在可以这样做”；演进过程告诉我“为什么当时要这样做，以及我什么时候可以不这样做”。**后者才是我真正想留下的架构判断力。
