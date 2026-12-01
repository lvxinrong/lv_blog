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

>  我好像对Attention公式中，为啥要除以dk 有了新的认识了，刚刚问了一下自己，为什么是除以dk不是dk或者是dv呢。因为要把点积计算后的结果拉回标准差1的范围。所以只能和Q和K有关系。我们一开始v1版本，q和k的dim是相同的。但是到后面的多头注意力机制，GQA等。K的维度和Q的维度并不相同，但是我v4中实现的方式是对K，V进行了expand `expand()`：通常只是返回 **Stride 为 0 的广播视图**，不物理复制数据；。但是公式是Q @ K.T 从公式上理解就是 Q的矩阵和T的转置矩阵进行运算。相当于Q的一行 乘以K的一列，作为第一个元素。那么就因该是除以后面也就是K的dim的根号。为啥不是直接除以 K.dim 因为 Q @ K.T点积是扩大了 根号K.dim 倍，相当于把点积计算带来的膨胀通过除以膨胀倍数压下去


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



## 第二章


vLLM  设计哲学的三大原则
1. 内存即资源，精细化管理
2. 调度即核心，持续优化利用率
3. 性能即目标， 全栈机制优化

---
vLLM在架构层面做出最重要的认知变化，将内存提升到与计算同等重要的战略地位。并明确指出，在大模型推理场景中，真正稀缺的资源是显存而不是算力。

vLLM中，调度决策必须同时考虑当前可用显存块的数量与布局情况，是否允许新请求进入当前批次，是否可以执行prefill阶段或者继续decode 都取决于内存状态。

vLLM将调度从 请求排队机制 升级为 资源利用优化引擎。通过连续批处理，动态批次重组，以及阶段分离调度等机制。系统能够持续压缩GPU空闲周期，提升利用率

vLLM设计理念中，性能并非附属性指标，而是贯穿全栈架构的核心目标。


---

 PagedAttention核心概念
 1. 逻辑块和物理块
 2. 按需分配，零碎片
 3. 写时复制 - 针对前缀共享，类似 linux中fork子线程的思路一样，cow，引用计数，统计每个块被共享的次数。(kv cache索引，即使共享 也不会出现循环引用，只可能子引用父，不可能出现父引用子，因为自回归式生成)
针对1 引发的逻辑上连贯，物理上不连贯的解决方案是 块级批处理，vLLM 的实现，巧妙的将非连续访问转换成为块级处理。

---

连续批处理的核心设计
1. 迭代级调度
	 ```python
	 def sechdeule(self):
		 self.running_batch = [r for r in self.running_batch if not r.is_finished()]
		 while(len(self.running_batch) < MAX_BATCH_SIZE and not self.waiting_queue.empty() and self. has_available_memory()):
		 req = self.waiting_queue.get()
		 self.running_batch.append(req)
	
		for r in self.running_batch:
			r.decode_one_step()
	 ```
2. Prefill(处理输入提示词) 与 Decode(逐token生成) 分离。Prefill 属于计算密集型，适合较大批次，对延迟高度敏感(直接影响TTFT)。 Decode阶段属于内存密集型，适合较小的批次。
3.  抢占与重计算 内存不足时，vLLM通过抢占机制暂停低优先级请求，释放对应的kv 缓存，内存充足后再重新计算

---

vLLM的内存管理 三层架构
1. 应用层 包含请求级管理和序列级管理。核心目标是以请求语义为中心进行资源组织，使内存管理能够紧密服务于调度逻辑
2. 逻辑层 块级分配，引用计数 写时复制。内存共享与隔离能够并存，从而在性能与安全之间取得平衡
3. 物理层 GPU内存池 GPU Memory Pool 直接管理实际的显存资源。负责物理块的真实分配与回收操作，是与硬件资源直接交互的部分。

---

张量并行 & 流程并行

当模型规模超过单卡GPU的容量时，分布式并行是必然的。vLLM实现了两种主流的模型并行方式，张量并行(Tensor Parallelism, TP) 和流程并行 (Pipeline Parallelism, PP) 

我理解的张量并行

在ffn层 参考如下代码:
所谓的张量并行，这里的张量个人理解更偏向于权重张量，而非输入X
```python
class SwiGLUFFN(nn.Module):  
    def __init__(self, cfg):  
        super().__init__()  
  
        self.gate_proj = nn.Linear(cfg["emb_dim"], cfg["ffn_dim"], bias = cfg.get("ffn_bias", False))  
        self.up_proj = nn.Linear(cfg["emb_dim"], cfg["ffn_dim"], bias = cfg.get("ffn_bias", False))  
        self.down_proj = nn.Linear(cfg["ffn_dim"], cfg["emb_dim"], bias = cfg.get("ffn_bias", False))  
        self.act = nn.SiLU()  
  
    def forward(self, x):  
        return self.down_proj(  
            self.act(self.gate_proj(x)) * self.up_proj(x)  
        )  
  
class SwiGLUFFN2(nn.Module):  
    def __init__(self, cfg):  
        super().__init__()  
  
        self.gate_proj = nn.Linear(cfg["emb_dim"], cfg["ffn_dim"], bias = cfg.get("ffn_bias", False))  
        self.up_proj = nn.Linear(cfg["emb_dim"], cfg["ffn_dim"], bias = cfg.get("ffn_bias", False))  
        self.down_proj = nn.Linear(cfg["ffn_dim"], cfg["emb_dim"], bias = cfg.get("ffn_bias", False))  
        self.act = nn.SiLU()  
  
        half = cfg["ffn_dim"] // 2  
        # (emb_dim, ffn_dim // 2)  
        self.gate_proj_1 = self.gate_proj[:half, :]  
        # (emb_dim, ffn_dim // 2)  
        self.up_proj_1 = self.up_proj[:half, :]  
        # (ffn_dim // 2, emb_dim)  
        self.down_proj_1 = self.down_proj[:, :half]  
        # (emb_dim, ffn_dim // 2)  
        self.gate_proj_2 = self.gate_proj[half:, :]  
        # (emb_dim, ffn_dim // 2)  
        self.up_proj_2 = self.up_proj[half:, :]  
        # (ffn_dim // 2, emb_dim)  
        self.down_proj_2 = self.down_proj[:, half:]  
  
    def forward(self, x):  
        down_value_1 = self.foward_1(x)  
        down_value_2 = self.foward_2(x)  
        down_value = down_value_1 + down_value_2  
        return down_value  
  
    def foward_1(self, x):  
        return self.down_proj_1(  
            # x = (1, 1024)  
            # self.gate_proj_1(x)) (1, 1024) @ (1024, 2048)  -> (1, 2048)            # self.up_proj_1(x) (1, 1024) @ (1024, 2048) -> (1, 2048)            # self.act(self.gate_proj_1(x)) * self.up_proj_1(x)  (1, 2048) * (1, 2048) -> (1, 2048)            self.act(self.gate_proj_1(x)) * self.up_proj_1(x)  
            # down_proj_1((1, 2048)) -> (1, 2048) * (2048, 1024) -> (1, 1024)  
        )  
    def foward_2(self, x):  
        return self.down_proj_2(  
            self.act(self.gate_proj_2(x)) * self.up_proj_2(x)  
        )
```

---
投机解码

在书中提到的依然是小模型作为草稿模型。但是个人在实际本地代码中，个人觉得大模型 + 小模型并不是一种可靠的技术选择，反而个人比较看好deepseek v4.1 在最后三层上做投机解码的方式，相当于**使用目标模型已有层的表示，交给额外训练的轻量草稿模块，再由完整目标模型验证。**而不是用一个更小的模型来作为外置草稿。

gpt对上述描述的点评如下:
> 我觉得你看好的方向有道理。**DSpark 更值得学的地方，是让草稿模块复用目标模型已经算出的信息，并根据置信度决定值得验证多长的草稿。** 你说的「最后三层」有个关键细节。

>在 DeepSeek V4.1 Flash 的配置里，`dspark_target_layer_ids = [37, 38, 39]` 指的是**从目标模型最后三层取隐藏状态**。这些状态投影后，交给**另外三层、有自己权重的 DSpark 草稿模块**。草稿模块还共享主模型的 Embedding 和输出头。实际流程是「主模型最后三层提供特征 → 草稿模块提议一串 token → 完整主模型验证」。未知 token 的最后三层状态还没算出来，能复用的是**已有上下文**的状态。[官方配置](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/main/inference/config.json) · [官方推理代码](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash/blob/main/inference/model.py)

>你说外置小模型「不可靠」，结合你自己的 I3，我会具体说成**提速收益不稳定**。只要验证和拒绝逻辑正确，外置草稿也可以保持目标模型的贪心输出。真正可能亏的是时间：小模型先逐 token 起草，大模型再验证。如果很早就拒绝，前面的草稿计算和后面一截验证计算都很难赚回来。这也解释了你当时为什么能做到 token 对齐，实测却没提速。[I3 推理实验笔记](/Users/lv/lv_repo/lv_blog/content/llm/手搓LLM笔记21-I3推理基线.md)

>DSpark 同时改了这笔账的两头：**草稿侧**先并行算整块，再用轻量的 Markov head 根据前一个草稿 token 修正预测；**验证侧**结合置信度和系统负载决定验证多长，少验那些大概率会被丢掉的尾部。它仍然要为起草付成本，最后还是看**每轮花了多少时间，以及这一轮实际推进了几个 token**。[DSpark 论文](https://arxiv.org/html/2607.05147v1)

>所以你从本地实验里得到的直觉，我会写成一句更精确的话：**我更看好为目标模型专门训练、能复用它已有表示的草稿模块；它的收益要在起草、验收和真实负载上一起算。**