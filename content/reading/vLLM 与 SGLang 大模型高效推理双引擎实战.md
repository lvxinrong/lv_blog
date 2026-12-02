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


## 第三章


推理引擎解决的问题是如何高效的将一段文本送入模型并取回输出
SGLang解决的是如何以工程化的方式描述和执行由多次推理调用构成的复杂程序。

---

在绝大多数生产场景中，相邻请求之间存在大量可复用的前缀内容，如果在运行时系统能够自动识别这些公共前缀并保留其kv缓存，就可以将重复计算的开销大幅度降低。

RadixAttention的核心数据结构是基数树(Radix Tree, 压缩前缀树)

在RadixAttention的实现中，基数树的每个节点存储的不是字符，而是一段token序列片段。

当一个新的请求到达时，系统在基数树中查找最长匹配前缀，对于匹配部分直接复用已有的kv 缓存，仅对新增部分执行prefill计算

```
假设一开始Radix Tree 是空
来了一个1000token的请求。在完成计算后，radix tree会创建一个1000序列的单一子节点

第二个1000token的请求，里面包含前500token和第一个请求相同。radix tree会复用前500的kv cache，在完成第二个请求后。Radix Tree 会分叉
类似之前是 Raidx Tree -> 1000
之后变成

请求 1：A(500) + B(500)
请求 2：A(500) + C(500)
Root
└─ A(500) ← 共享前缀
	├─ B(500) → 请求 1 结束
	└─ C(500) → 请求 2 结束
```

---

> **Prefill 负责为还没有可用 KV 的输入建立状态，Decode 负责基于这些状态继续生成。**

---

那为啥需要保存整个kv cache呢，我保存最后一个token的kv cache不就好了？

为什么这么思考？因为在decode时候，next token 就是从当前token的logits中找出来的。这里是可以理解为当前token已经看过之前的所有token信息了。而且如果只存当前token的kv和当前token的相对存所有之前token的kv cache肯定在空间上更加节省。

但是反过来想，当前token虽然是包含了之前所有token的信息，但是这个信息是通过当前token的Q和过去所有token的K得到的。意味着当前token只查询了自己需要的部分。至于next-token的Q需要看所有的k，这个不能说只需要看C的K就可以了。

> C 融合了 AB”不等于“C 可以替代 AB 的 Cache \
> **C 可能“知道一些”AB 的信息，但未来的 D 仍然需要能够分别注意 A、B、C**
> **C 当时的 Query 和模型权重，从 A、B 中读取了对 C 当前计算有用的信息**
> **C 根据自己的需求，从历史中形成的一份有损摘要。**

**C 保存的是当时从 A、B 中读取并融合后的信息；但 D 有新的 Query，仍需要重新对 A、B、C 做 Q/K 匹配和 V 加权读取，不能用 C 替代这段过程。**

---

SGLang 倡导的程序化提示工程范式，是对传统提示工程的一次范式级别的革新。

提示工程在过去的演进轨迹
1. 单轮固定模版
2. 引入示例的Few-shot学习
3. 引导模型分步思考的思维链(Chain-of-Thought)提示


SGLang把提示词模板从文本字符串提升为一等公民-程序函数。vLLM是把内存提升为一等公民，翻转了架构设计上围绕算力来设计，**显存不再只是模型加载后的剩余空间，而是决定请求准入、批次组成、调度和执行的核心资源。**


---

约束解码

核心思想 将格式约束从生成后的验证环节前移到生成过程本身，在模型生成每个token之前，约束解码器根据当前已生成的序列状态和目标格式规则，计算出当前位置合法的token集合，并将不合法的token的logits值设置为-inf,使其在softmax归一化后概率为零。

思路我能理解，但这样做 岂不是模型的生成方向在某种程度上 受约束解码器制约了，那约束解码器又怎么确定自己是对的呢

**约束解码器负责让答案满足形式规则；模型、数据与任务评估负责让答案值得信任。**

> 我不喜欢这种方式，我认为模型满足格式，可以通过预训练和后训练来获得这个能力，而不是通过在trf中加一层约束，思路不就是认为在生成格式内容的时候每个token都会经过约束解码器，并把下一个token中，会导致格式不合法的token都排除了么


```
最后一个 Transformer Block
→ Final Norm
→ LM Head / Out Head，得到整词表 logits
→ 约束 Logits Processor，将非法 Token 置为 -inf
→ Softmax / 采样或贪心
→ 生成 Token
→ 更新约束状态机
→ 进入下一次 Decode
```

在我的model v4中，不是加在GPTModelV4中，因为 V4的forward返回的是logits和kv cache。所以加的话，是要加在generate中。

```
GPTModel
→ 只负责根据上下文计算 logits
generate / Sampler / Logits Processor
→ 负责约束、屏蔽、采样和停止判断
```

**模型负责表达倾向，生成链路负责执行约束**

---

多轮对话上下文管理优化

1. 滑动窗口策略 只保留最近N轮对话历史
2. 重要性选择策略 在滑动基础上引入内容感知的判断维度：根据每轮对话内容的重要性评分来决定保留哪些轮次
3. 分层摘要策略 对历史对话长且历史信息具有持续参考价值的场景。

将上下文策略与RadixAttention结合，能够产生乘数效应。上下文压缩减少了每轮需要处理的token总数量，RadixAttention则对压缩后仍然保留的token序列自动执行前缀缓存。结合的效果是:
	在保持回答质量的前提下，即控制了KV缓存的绝对规模，又最大化了已有KV缓存的复用率

---

从宏观角度来看，SGLang声明式API与函数式编程接口的设计共同构成了一套完整的大模型应用工程方法论。声明式表达降低了开发门槛，在表达业务逻辑的时候不需要再深入了解底层推理引擎的实现细节。函数式设计提升了代码质量，使每个组件可以独立测试和服用。类型约束机制减少了运行时错误，是系统行为更加可预测。 fork并发原语将并发能力内建为语言特性。开发者无需手动管理线程就可以获得良好的性能。


## 第四章

kv 缓存管理的两种哲学 
1. vLLM的PagedAttention 消除内存碎片
2. SGLang的RadixAttention 将缓存视为共享资源

PagedAttention 优化的是但请求内部的内存碎片问题， RadixAttention优化的是跨请求之间的重复计算。

---

随着GPU算力的持续提升，CPU端的调度开销 在总体延迟中的占比在增大。

vLLM的解决思路：
	1. EngineCore移入独立进程并使用zeroMQ进行低延迟进程间通信。消除API服务与推理核心之间的阻塞。
	2. 引入Persistent Batch 技术，缓存输入张量并在每步只传递差量更新而非重建全量，大幅减少CPU端的内存操作
	3. 广泛使用 NumPy向量化操作替代Python原生循环，减少逐请求处理的循环开销。

SGLang的调度器从设计之初就将控制CPU开销作为核心目标。
	- 零开销的CPU调度器 核心是调度逻辑与GPU执行行程流水线。在GPU处理当前批次时，CPU调度器并行完成下一批次的准备工作。

更新一个之前的误区
	之前以为某些LLM产品在对话的时候拥有了跨会话的记忆能力，这个能力是来自于RadixAttention。但了解了SGLang之后发现不是的， **RadixAttention 解决的是“已有前缀能不能少算一遍”；跨会话记忆解决的是“下次见面时，模型还能不能获得以前的信息”。**

SGLang github仓库 Issue#21061 提供了一个反例。使用一张NVIDIA L4 GPU, qwen2.5 0.5B模型，在150配置下，SGLang的cpu利用率被锁定在127% 接近单个CPU的核心满载上限。

vLLM的CPU利用率能扩展到多个核心(250%)
	根源- python的全局解释器锁 GIL。 SGLang的路由调度逻辑在Python层实现，GIL使任一时刻只有一个Python线程能够执行字节码。无法充分利用多核CPU的能力。调度逻辑也无法利用多核并行。

	但是vLLM的PagedAttention核心通过c++扩展实现，c++在执行期间可以主动释放GIL，使多个线程能够真正并行处理不同请求调度工作。

SGLang已经用Rust重新实现路由层。哈哈哈哈哈(Python虽然简单，但是真的工程化中终究感觉还是差点意思，不过AI时代带来的，不止是知识获取的门槛，也降低了之前很多语言的门槛，比如erlang， rust 突然觉得，这种门槛降低，会让这些语言反而发挥第二春)

---

TTFT 首词延迟 重点是评估prefill的性能

TPOT (Time per output Token)  decode阶段每个词的平均耗时。重点是关注内存带宽。 前者更多是计算密集型，后者更多内存密集型。decode虽然需要处理的词没有prefill集中，但该使用的权重并不会少。

E2E 端到端延迟 从请求提交到完整响应返回的总时间。

vLLM在TTFT方面的优势来自于 调度器对于prefill和decode请求的处理有关系。 V1调度器会把正在decode的请求的优先级设置的高于新到达的prefill请求，确保已有响应不被新请求的prefill计算抢占GPU资源。

SGLang 在TPOT稳定方面更有优势，与RadixAttention对Prefill计算量的系统性消减直接相关，其实就是和缓存命中率有关系，命中率越高，计算量越少。但是在多轮对话中，这种优势就会很明显了。

---

第四章重点是对比了SGLang和vLLM各自的优劣，并介绍了混合部署。但是个人理解混合部署更多是一种折中之举，两套技术栈对于运维，开发，和技术实现的难度上而言，和单一技术栈比较，并不是 1+1=2的线性累加，再考虑到每个集群需要预留扩容buffer等，这种成本和收益是否匹配是需要设计者重点考量的。

但是整个看下来，为什么会出现混合部署，因为vLLM和SGLang在技术路线上，非但不是互斥，反而非常的互补。所以个人认为，说不准以后会出现vLLM吞并SGlang的的场景发生。（因为vLLM更偏向从底层做起而且专注于推理层，SGLang给个人感觉是生成层，推理层， 应用层都在做）一个是在推理层持续拓宽，一个是在垂直领域。但个人理解上层应用相比较底层 护城河更小一点，更容易被突破。当然SGLang的函数式，声明式的提示词哲学，把提示词从神奇魔法往工程化推进了很大的一步。

本书后续都是基本上是实战项目和环境准备了，这些可以作为番外继续阅读，但不在是主线了。不过第十三章和第十四章会找个周末来阅读，因为十三章是性能调优实战指南。十四章是技术演进趋势与未来展望。