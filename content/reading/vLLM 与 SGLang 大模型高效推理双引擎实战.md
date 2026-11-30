+++
title = "《vLLM 与 SGLang 大模型高效推理双引擎实战》"
slug = "vllm-sglang-inference-engines"
date = 2026-11-29T20:00:00+08:00
lastmod = 2026-11-29
draft = false
tags = ["LLM", "读书笔记", "书单"]
summary = "BroadView《vLLM 与 SGLang 大模型高效推理双引擎实战》单篇持续追加笔记：随读随记，把手搓 LLM 与推理引擎实践对照进调度、KV Cache 与前缀复用的理解。"
[cover]
    image = "covers/vllm-sglang-inference-engines.jpg"
    alt = "《vLLM 与 SGLang 大模型高效推理双引擎实战》"
    hiddenInList = true
    hiddenInSingle = true
+++

> 这本书不拆系列，只维护这一篇 Markdown，读到哪就往下追加到哪。
> 手搓完 LLM 主干、正筹备 Squid-Serving 推理引擎时翻这本 BroadView 双引擎实战：以前看调度与 KV 管理是“认名词”，现在对照自己写过的生成与 KV Cache 是“对图纸”。

## 第一章

在生产环境中，推理阶段的计算开销往往远超训练阶段

---

推理的三重约束
1. 硬件资源的物理限制 内存带宽和容量无法与计算能力同步增长
2. 延迟与吞吐量的内在矛盾
3. 多样化部署场景的适配需求

---

为什么Softmax 要除以sqrt(dk)

>  我好像对Attention公式中，为啥要除以dk 有了新的认识了，刚刚问了一下自己，为什么是除以dk不是dk或者是dv呢。因为要把点积计算后的结果拉回标准差1的范围。所以只能和Q和K有关系。我们一开始v1版本，q和k的dim是相同的。但是到后面的多头注意力机制，GQA等。K的维度和Q的维度并不相同，但是我v4中实现的方式是对K，V进行了expand，保证了形状的一致(物理复制多份K，V)。但是公式是Q @ K.T 从公式上理解就是 Q的矩阵和T的转置矩阵进行运算。相当于Q的一行 乘以K的一列，作为第一个元素。那么就因该是除以后面也就是K的dim的根号。为啥不是直接除以 K.dim 因为 Q @ K.T点积是扩大了 根号K.dim 倍，相当于把点积计算带来的膨胀通过除以膨胀倍数压下去


---
KV cache 内存开销分析

核心计算公式
M_kv = 2 * L *  n * d * sizeof(dtype)

按照我的理解这个公式是 
KVcache的占用空间是每个trf层中，attn组件中 key = self.W_k(x)  + k = apply_rope(k) 之后的计算结果。所以每层的占用就是 self.n_kv_heads  * self.head_dim
也就是 M_kv = 2(k和v分别保存)  * n_layers(整个模型有多少层) * seq_len(序列长度) * emb_dim （hidden dim ）*   sizeof(dtype, 也就是每个元素存储类型)
fp32 占用4个字节， fp16 占用2个，bf16也是2个字节。
所以 LLaMA-2 70B模型为例子， L = 80层， hidden_dim = 8192, 使用fp16存储，当处理长度是2048 token的时候，M_kv占用 大概5 GB。

---
在实际部署中，KV缓存的内存占用往往成为推理系统的瓶颈。基本上可以说vLLM和SGLang都是在围绕着kv cache而展开的。但是一开始两者的技术方向略不同， vLLM侧重与缓存页管理，讲缓存划分成更小的逻辑页。SGLang侧重与  共享前缀的kv 缓存。但目前二者逐渐感觉是你中有我，我中有你了。因为两个方向不冲突，不互斥。

vLLM通过PagedAttention 实现了近乎零碎片的内存管理，SGLang则通过RadixAttention(基数树的前缀缓存)大幅提升多轮对话场景的效率，两者在KV缓存优化上采用了不同但互补的技术路线

---
连续批处理(Continuous Batching)  
为了防止一个批次中，某些请求过早结束，导致一直填充pading。就从之前的静态批次，改成连续批次。连续的意思是，已经结束的，就可以出批次，然后让新的请求进来。有点类似，线程池中的核心线程数，通过这个来限定批次的大小，但批次变成了一个逻辑上的概念。

连续批吹相比静态批处理可提升2-10倍吞吐量，同时显著降低平均延迟(这不就是把单线程阻塞 IO 变成了 IO 多路复用吗？把等待的时间全部拿去干活了)

vLLM和SGLang都实现了连续批处理，但是调度策略不同，vLLMC采用了先来先到。 SGlang采用了更灵活的调度策略，优先级、服务级别目标、进行调度。类似在排队的队列中建立一个优先级队列

---
书中提到 实验显示，原生PyTorch 推理的吞吐量仅为专用推理引擎的10% ~ 20%, 延迟则高出 3 ~ 5 倍。

---

vLLM技术定位
核心创新是PagedAttention 机制。设计哲学是借鉴了操作系统的虚拟内存管理的思想，将KV Cache划分成固定大小的 Page 通过是16或者32个token，并通过页表管理这些页的物理内存位置。

实验显示 PagedAttention 相比较传统方式 可节省 50% - 80%的KV 缓存。

---
SGLang 定位可编程的推理框架，核心创新是 RadixAttention Radix Tree 结构自动识别和共享请求间的公共前缀。在多轮对话，批量推理等场景中，RadixAttention 能显著嫌少重复计算。

1. 结构化生成语言，提供声明式的DSL 用于简化复杂生成逻辑
2. RadixAttention机制
3. 灵活的调度策略

标准API，批量推理等场景，vLLM是更简单高效的选择。
复杂生成逻辑，多智能体协作，精细调度控制的场景中， SGLang提供了更强大的能力

