+++
title = "Qwen4-35B-A3B 源码研读"
slug = "qwen4-35b-a3b"
date = 2026-12-05T14:20:04+08:00
lastmod = 2026-12-05T14:20:04+08:00
draft = false
tags = ["源码图谱", "Qwen", "MoE", "线性注意力"]
summary = "Qwen 源码图谱第一篇开工笔记：Qwen4-35B-A3B（2026-12-04 开源）的模型卡口径已核对录入，源码与 config 尚未逐行读；混合注意力、256 专家 MoE、n-gram embedding 与 MTP 列为今日阅读计划，结论随源码证据追加。"
[cover]
    image = "covers/qwen4-35b-a3b.jpg"
    alt = "Qwen4-35B-A3B 源码研读"
    hiddenInList = true
    hiddenInSingle = true
+++

> 本篇是 Qwen 源码图谱的第一篇开工笔记，不是已读结论。
> 模型卡口径于 2026-12-05 核对页面后录入；源码、config 与权重 key 尚未逐行读，本文不预写任何源码结论，也不把模型卡宣传口径当成实现事实。


Qwen系列家族确实在小参数模型上很强，作为个人想研究LLM其实Qwen体系是非常好的基础模型，上次阅读的是deepseek v4.1 flash的config.json，通过上次阅读已经初步感受到了deepseek在工程化上的狂野，但是我的Kimi伙伴告诉我，Qwen反而是最学术的实现方式，所以本篇就仅仅从Qwen4-35B-A3B的config.json读起来

---

Qwen4-35B-A3B
https://www.modelscope.cn/models/Qwen/Qwen4-35B-A3B/file/view/master/config.json

从名字就可以看到，模型家族是Qwen4系列。35B是权重参数，A3B是激活参数3B

> 从名字就可以看到，模型家族是Qwen4系列。35B是权重参数，A3B是激活参数3B 对了，Qwen4-35B-A3B 35B我应该理解的没有问题，这个A3B是激活参数3B 但激活参数到底是什么？Moe里面的专家么？也就是每次激活的专家参数规模是3B？也不对，那还有ffn前面的att呢。还是说全部加起来是3B。那att占比好像又很低，除非FFN占35B很大部分

好吧，确认了，就是FFN占了很大的规模

主干 35B ffn专家权重是32.34B 占比 93.5%~94.2%。等等，也就是说，等等，我这里突然想到，moe应该是稠密模型的等效降维(过于垄断) 假设把所有的专家看成一个FFN，每次都激活的话，是不是就是标准的稠密模型，那moe带来的并不是激活的时候参数量小，而是在同等参数规模下(训练 + 推理) Moe 可以认为是稠密模型等一个低秩向量(投影) 但是这样的好处是，每次激活的专家也是在大参数规模下训练出来的。直觉认知就是 2048 -> 512  > 512 

所以 什么是激活参数: 
	指一个 token 走一遍前向时真正参与计算的权重。它不只是专家
	1. **attention 是稠密的**，每层的 q/k/v/o 对每个 token 都要全算。
	2. **MoE 层只用到被选中的 8 个 routed 加 1 个 shared 专家**，router 本身也算。


官方的描述中 - Number of Parameters: 35B with 3B activated, plus 20B n-gram embedding and 2B MTP


```
"architectures": [
    "Qwen4MoeForConditionalGeneration"
  ]
```
用哪个类来实例化 ，针对transformer中的适配类而言，可以使用Qwen4MoeForConditionalGeneration来承载权重

---

"image_token_id": 248056 
这个过，暂时对多模态没兴趣

---

"language_model_only": false,
应该是表示不仅仅是语言模型，感觉和多模态有关系，但具体需要看官方实现代码确认用处。

---

"model_type": "qwen4_moe",
模型架构家族表示 这里就表示是qwen4家族 moe架构

---

## text_config


"attention_bias": false,
嗯，偏置，我基本是在接触了大模型后，几乎没见过这个是打开的，这种传统机器学习的手段因为思维惯性的方式被带到了新的领域中，和drop_rate一样

"attention_dropout": 0.0,
刚说呢，就来了。传统机器学习中用来防止过拟合的手段

"bos_token_id": 248044,
特殊占位符，应该是begin的占位符 不过这一代的词表比起来qwen3 大了不少，qwen3我记得是15万来着，qwen4就干到快25万了。(因为多模态么?)

"eos_token_id": 248044,
特殊占位符， edn的占位符。等等，bos_token_id 和 eos_token_id 怎么用的是同一个token

"dtype": "bfloat16",
嗯，我比较喜欢bf16，因为fp32 降低到bf16不需要考虑溢出，fp16就溢出个屁的了，而且这种溢出之后还比较隐秘。实验过程中如果不特殊查找，只看输出其实很难。

---


"full_attention_interval": 4,

应该是full_attention的循环出现，看下面的layer_types 每隔三个linear_attention 就会有一个full_attention

full_attention应该就是标准的注意力分数: 每个 token 对它之前的所有 token 算注意力分数，softmax 后对 V 加权求和。

「full」这个词是相对于 `linear attention` 说的：

|       | full attention                | linear attention |
| ----- | ----------------------------- | ---------------- |
| 历史怎么存 | 每个 token 的 K/V 都留下来（KV Cache） | 压成一个固定大小的状态      |
| 缓存随长度 | 线性增长                          | 不变               |
| 计算量   | prefill O(L²)，decode 每步 O(L)  | O(L)             |
| 能力    | 能精确检索任意一个历史 token             | 有损压缩，远距离细节容易丢    |

linear attention  
目前理解为注意力att的一种变形，比起full attention，好像是不在逐token存kv，而是把kv压缩成一个固定大小的状态 (是不是有点像MLA中的把 k v head都压进一个低秩矩阵了？)，现在就记住是一种注意力计算的变体。

---


"hc_count": 4,
"hc_lowrank": 256,

`hc` 是 **hyper-connections**（超连接）：
- `hc_count`：Number of residual streams used by the hyper-connections（默认 4）。
- `hc_lowrank`：Rank of the learned hyper-connection input mixer（默认 320，这份 config 写的是 256）
好吧，这个还没实现过，当初在看deepseek v4.1的配置里面也出现过。
这个是在针对残差流的优化  不过和deepseek还不一样，deepseek应该是 多路残差流与 Sinkhorn 混合


---

"head_dim": 256
多头注意力里面tou的dim

---


"heads_per_ngram": 8,

`heads_per_ngram: 8` 的意思是：每一种 n-gram 阶各用 8 张独立的哈希表。官方代码里：

python

```
self.ngram_heads = (ngram_size - 1) * heads_per_ngram      # (3-1) × 8 = 16head_dim_per_ngram = embedding_dim // self.ngram_heads    # 2048 // 16 = 128
```

`ngram_size: 3` 表示用到 bigram 和 trigram 两种（`context_len = 2`，要往前看 2 个 token），所以一共 16 张表：8 张查 bigram、8 张查 trigram，每张表约 1000 万行、128 维。

**为什么用多个头**：每张表用不同的素数做取模（`_find_nth_prime_after(ngram_vocab_size_base - 1, i)`，第 i 张表取第 i 个素数），同一个 n-gram 在 8 张表里落到不同的行。这样单张表的哈希冲突被摊薄，是经典的多哈希表做法。

**参数核对**：16 × 约 1000 万行 × 128 维 ≈ 20.5B，正好是模型卡说的「20B n-gram embedding」。所以那 20B 不是一张 1000 万 × 2048 的表，而是 16 张约 1000 万 × 128 的表拼起来。

**怎么查**：对每个位置取当前 token 和前 1、前 2 个 token（不跨 EOS），用逐层乘数做乘法再 XOR 混成一个 id，对每张表的素数取模得到行号；16 个查出来的 128 维向量拼成 2048 维。

---

"hidden_act": "silu",
ffn中的激活函数 silu

"hidden_size": 2048,
残差流维度

---

"indexer_budget": 2048,
"indexer_compress_ratio": 4,
"indexer_head_dim": 128,
"indexer_kv_heads": 1,
"indexer_n_heads": 4,


这应该就是属于 layer_typer里面的full_attention的，但是据Minimax M4说代码中的实现名字叫 indexed_attention。


### indexer到底是啥
一句话：**在真正算注意力之前，先用一个很便宜的办法挑出「哪几千个 token 值得看」的那一步**。

名字来自数据库的索引。查 `WHERE id = 5` 不会扫全表，而是先查索引定位到那一行。indexer 干的是同一件事：1M 个历史 token 里，先挑出和当前 token 最相关的 2048 个，主注意力只在这 2048 个上算。

####  为什么需要它
full attention 的代价：每个 token 的 K/V 都要存（KV Cache 随长度线性增长），decode 时每生成一个 token 都要把全部历史读一遍。这个模型即使只有 10 层是 full attention，1M token 也要 20 GiB 缓存，每步还要读 20 GiB——读显存带宽就撑不住。

#### 它是怎么挑的
它其实就是一个很小的注意力：
1. **投影**：从隐藏状态线性投影出 q 和 k，q 是 4 个头、k 是 1 个头（MQA），每头 128 维。主注意力是 16 头、256 维——indexer 小得多，所以便宜。
2. **压缩历史**：把连续 4 个 token 的 k 平均成 1 个「块 k」。1M 个 token 就变成 25 万个块。打分在块上做，不在单个 token 上做。
3. **打分**：`q · k_块`，过 relu，把 4 个头的分数相加，再除以 √128。
4. **选 top**：按分数排序，取前 512 块，也就是 2048 个 token（`indexer_budget`）。
5. **交给主注意力**：主注意力只在这 2048 个 token 上做 softmax。
一个具体的小例子：上下文 8 个 token，按 4 个一块分成 2 块；当前 query 对块 0 的分数是 1.5、对块 1 是 0.2。预算 2048 远大于 8，所以两块都选——这时它和普通全注意力没区别。只有当上下文远大于预算时（比如 1M token、25 万块、只留 512 块），才会真正丢掉 99.8% 的历史。这就是「稀疏」的来源。

indexer_n_heads 4 索引检索的Q头4
indexer_kv_heads: 1, 索引检索的KV头1
非常标准的MQA(所有 Q 头共享同一个 KV 头)  **MQA**（Multi-Query Attention，Shazeer 2019）：多个 query 头共享**一个** key/value 头。
indexer_head_dim  索引检索头的维度 128维度
indexer_compress_ratio: 4  第二步中的压缩历史比例 这里就是把4个token的k 平均成1个 「块 k」。 
`indexer_budget: 2048` 是第 4 步的预算。

---


"initializer_range": 0.02  **标准差** 权重初始值从正态分布 N(0, 0.02²) 里随机抽——也就是一堆接近 0 的小随机数，绝大多数落在 ±0.04 以内

```
"layer_types": [
      "linear_attention",
      "linear_attention",
      "linear_attention",
      "full_attention",
      "linear_attention",
      "linear_attention",
      "linear_attention",
      "full_attention",
      "linear_attention",
      "linear_attention",
      "linear_attention",
      "full_attention",
      "linear_attention",
      "linear_attention",
      "linear_attention",
      "full_attention",
      "linear_attention",
      "linear_attention",
      "linear_attention",
      "full_attention",
      "linear_attention",
      "linear_attention",
      "linear_attention",
      "full_attention",
      "linear_attention",
      "linear_attention",
      "linear_attention",
      "full_attention",
      "linear_attention",
      "linear_attention",
      "linear_attention",
      "full_attention",
      "linear_attention",
      "linear_attention",
      "linear_attention",
      "full_attention",
      "linear_attention",
      "linear_attention",
      "linear_attention",
      "full_attention"
    ],
```



---

"linear_conv_kernel_dim": 4,
"linear_key_head_dim": 128,
"linear_num_key_heads": 16,
"linear_num_value_heads": 32,
"linear_value_head_dim": 128,

线性注意力层的相关配置

linear_num_key_heads Q和K各16个头
linear_key_head_dim  每个Q/K头128维 

linear_num_value_heads V有32个头
linear_value_head_dim 每个V头128维度
linear_conv_kernel_dim 短卷积的窗口：每个位置能看到自己 + 前 3 个 token|
```
循环状态是历史的「有损摘要」，对紧邻的上下文反而不敏感。短卷积让每个位置先看一眼前 3 个 token，把局部信息补上。官方实现是深度可分离卷积：通道数 8192（Q 2048 + K 2048 + V 4096），`groups=8192`，所以每个通道自己卷自己，参数只有 8192 × 4 = 32,768。这也是为什么 GDN 的缓存除了状态还要存一个 conv state（3 个历史位置 × 8192 通道）。
```

线性注意力层已加入到主干学习计划中。

---

"make_ngram_vocab_size_divisible_by": 512,

 n-gram 那张表**总行数怎么取整**
官方代码里，16 张表各有自己的行数，加起来得到总行数，然后：
padded_vocab_size = ceil(total_vocab_size / 512) * 512
也就是把总行数向上补齐到 512 的倍数。
### 为什么要补齐
让矩阵维度对硬件友好：GPU 的矩阵计算按 8 / 16 / 128 / 512 这样的块切，维度是块的整数倍时不会浪费算力；分布式切分时也更整。


---
"mamba_ssm_dtype": "float32",

- **SSM** = State Space Model，状态空间模型：一类「带一个状态、每步更新状态」的序列模型。最简单的形式是 `h_t = A·h_{t-1} + B·x_t`，`y_t = C·h_t`。可以理解成一个有记忆的滤波器，或者一个线性的 RNN。
- **Mamba** = 这一族里最有名的一个（Gu & Dao 2023）。它让 A/B/C 随输入变化，所以叫「selective」，在长序列上效果好，同时保持线性时间。

共同点只有一句：**不存每个 token 的 K/V，只存一个固定大小的状态**。计算量随长度线性，缓存是常数——这正是 GDN 那一层在做的事。

### 为什么状态要 FP32
状态是「历史累加器」，1M token 就要累加 1M 次。BF16 只有 7 位尾数，反复乘加后误差会累积、漂移；FP32 有 23 位尾数，稳得多。**中间累积用高精度，输入输出保持低精度**。

---

"model_type": "qwen4_moe_text",
模型类型，qwen4 moe text

"moe_intermediate_size": 512,
**每个 MoE 专家内部 FFN 的中间维度为 512。**


---

"mtp": {
  "hybrid": true,
  "layer_types": [
	"full_attention"
  ],
  "mtp_use_hidden_state_from_layer": null,
  "num_hidden_layers": 1,
  "rope_theta": 10000000
},
"mtp_num_hidden_layers": 1,
"mtp_use_dedicated_embeddings": false,


