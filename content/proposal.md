+++
title = "手搓世界 · 第二次立项书"
url = "/proposal/"
date = 2026-12-03T23:57:12+08:00
lastmod = 2026-12-04T03:09:43+08:00
draft = false
tags = ["手搓世界", "Squid", "立项", "AI-Infra", "学习笔记"]
summary = "第一次立项，只想输出第一个属于自己的 Token；第二次立项，要把模型、训练、推理与异构算力连成一套可验证的工程系统。保留初心，更新目标、军规与施工边界。"
ShowPostNavLinks = false
+++

这不是教程，是第二次立项书。

项目名：**手搓世界**。

发起人、执行人、验收人：我自己。

第一次立项时，我只想输出第一个属于自己的 Token。现在，我想知道一条请求从第一个 Token 开始，怎样穿过模型、推理引擎、设备和集群，最后变成一套可以用证据解释的系统。

## 第一次立项，完成了什么

**2026 年 9 月 21 日，我给自己定下了一个目标：跟着一本书，把 GPT-2 的架构搓出来。这个目标现在回头看似乎不大，但在当时，它对我来说并不小。我甚至不确定自己能不能完成，所以才郑重其事地写下了第一份立项书**

那时的我以为，目标实现以后，学习就可以结束了。

后来真的做出了一个可对话的 355M 模型，打通从数据到 WebUI 的链路；又开始承接 RoPE、RMSNorm、SwiGLU、GQA 等现代结构，加载 Qwen 权重，补齐训练、后训练、推理和评估。

第一次立项留下的，不只是一个模型，而是一种确认：**看懂的和造出来的，确实是两种理解。**

## 当时那份目标，其实并不小

现在回头看，第一次立项似乎只是把 GPT-2 的架构搓出来。但对当时的我来说，摆在面前的不是一层陌生，而是三层陌生叠在一起。

第一层是**语言**。Python 一直不是我的主流开发语言，更多时候只是把它当作脚本工具。写不顺，就中途去补 Python 实战，不假装自己已经有基础。

第二层是**数学与张量**。张量是什么、矩阵形状怎样变化、Attention 里的乘法到底在算什么，都需要重新建立直觉。`torch` 也不知道，Transformer 更没有真正理解。

第三层是**LLM 本身**。视频里不断出现各种新名词，听起来都很热闹，却不知道它们之间到底是什么关系，更不知道应该怎样落到一份真正的实现里。

所以，那时的目标不是“完成一个小模型就结束”，而是一次横跨语言、数学和 LLM 的探索。我甚至不确定自己能不能完成，才需要郑重地写下第一份立项书。

但我没有被这些陌生吓住。不会什么就学什么，哪里不懂就拆哪里。每一行主干代码，我都要求自己理解、掌握。源码里很多地方注释比代码还多，不是因为我喜欢堆砌说明，而是因为**那些注释就是我和自己对话的过程：把黑盒一点点翻译成自己的语言，也给未来的自己留下路标。**

所以，第一次立项书的“小”，只是现在回头看时产生的感觉。对当时的我来说，它既是一张学习地图，也是一份面对未知时，仍然没有退缩的决定。

但每完成一层，我也会看到下一层的问题：

- GPT-2 和现代模型差在哪里？
- 模型能力来自结构、数据还是训练？
- 训练之外，推理系统到底在做什么？
- KV Cache 为什么会影响显存、吞吐和调度？
- 一套代码能不能从 CUDA 迁移到国产异构算力？
- 当设备不止一种时，请求应该交给谁？

I6 的真实 Defects4J 稳定最小修复目标也还没有完成。它不是被我写在“已完成”里的成果，而是留在后面、需要用新机制和更严格实验重新打开的问题。

所以，第二次立项不是推翻第一次，而是承认：**目标会生长，地图会扩大，探索没有停在第一个 Token。**

## 新的北极星

以手搓方式持续演进可对话的小模型与推理引擎，贯通数据、训练、后训练、推理、评估与服务，并逐步拓展至国产异构算力；用可复现、可对照、可解释的证据，说明每一代系统的能力、成本、兼容性与边界。

它包含四层目标。

### 一、能造出来

不只调用框架，不只复述名词。关键结构要亲手实现，知道输入输出、张量形状、缓存状态和每个模块的职责。

### 二、能测出来

结构正确和实际提速不是一回事。理论 FLOPs、激活参数、KV Cache、设备显存、TTFT、TPOT 和端到端成本，必须分别测量。

### 三、能迁移出去

不把某一张 NVIDIA 显卡当作天然前提。先在小模型上探雷，再把模型语义和 Serving 主干迁移到昇腾等异构设备。

### 四、能解释为什么

为什么这个机制有效？为什么这台设备更适合这类请求？为什么多一张卡能提升 Goodput，或者只是增加成本？结论必须能够落到真实实验上。

## 三条主线

### squid-llms：模型与能力

继续负责模型结构、数据、训练、后训练、生成和评估。

V4 保留为稳定的 Qwen3 Dense 基线；V5 Forge 作为自由的架构锻造场，按 Mini MoE、MLA、MTP 等方向逐层演进。

不再要求每个版本都必须找到一个完全匹配的开源底座。可以从 Dense 权重做局部初始化，再通过继续训练形成自己的权重。

### squid-serving：推理与运行时

独立承担请求调度、KV 管理、模型执行、采样与流式输出。

不分别复刻 vLLM 和 SGLang，而是在同一套主干上对照它们的关键机制：Paged KV、Continuous Batching、Radix 前缀复用、约束与调度。

仓库已经建立，但当前仍是空白工程。没有提前完成的 Serving 成果。

### 手搓实验室：自由验证

保留那些不属于主干、却值得亲手验证的问题：权重空间、跨设备对照、Loop Transformer、扩层、KV Cache 和新出现的有趣机制。

这里不问“热不热门”，只问“能不能形成一个可证伪的实验”。

## 第二次军规

### 一、主干先行，局部进化，持续验收

先跑通最小闭环，再替换一个局部。每次只推进一个足够小的步骤，不用宏大计划替代真实进展。

### 二、允许 AI 协作，不交出理解

可以讨论、借鉴、粘贴和让 AI 审查，但核心数据流必须自己能解释，关键结果必须亲自运行和验收。

AI 可以放大能力，不能替我写“已理解”和“已通过”。

### 三、保留现场，不伪装正确

错误、返工、负结果和不支持项都可以留下。后续可以追加修正，但不把旧失败改写成从未发生。

### 四、工作日共同实践，周末独立阅读

给自己留下不被 AI 打断的时间。可以慢慢读、自由联想，也可以只保留一个没有答案的问题。

### 五、新想法先进入候选区

允许兴奋，允许幻想，也允许临时改变远期目标。但新想法不能随意打断当前闭环，更不能因为一个新名词出现就重写全部计划。

### 六、不为展示而提前填写成果

规划就是规划，实验就是实验，测试通过就是测试通过。局部通过不等于全量通过，小模型有效不等于生产有效，跑通不等于能力形成。

### 七、量力而行

数据、算力、设备和 Token 都有成本。先用小规模实验验证价值，再决定是否扩大预算；先考虑租用与复用，再考虑购买和建设。

### 八、休息也是长期计划的一部分

不把休息当成偷懒，不让充值和订阅变成进度焦虑。能够长期走下去，比连续几天猛猛干更重要。

## 风险与对策

**目标不断膨胀。** 对策：允许北极星升级，但当前只验收一个最小闭环。远期想法进入 roadmap，不冒充眼前任务。

**对 AI 形成依赖。** 对策：保留独立阅读、独立设计和脱稿解释，让 AI 负责追问、审查和红队，而不是替我完成思考。

**没有足够的数据与算力。** 对策：不从零预训练大模型，优先局部初始化、公开数据、继续训练和小规模对照。需要更大规模时，再单独评估预算。

**新结构越来越复杂。** 对策：不为先进而先进。Dense 有更简单合适的场景，MoE、MLA、MTP 也必须先证明收益大于复杂度。

**硬件和生态差异。** 对策：先建立算子兼容矩阵、Golden Trace 和同口径测量，不把“能加载”写成“已适配”，不把“有显存”写成“成本低”。

**热情可能变化。** 对策：继续公开记录，但不靠公开承诺逼迫自己。允许停下，也允许带着新的理解回来。

## 当前施工现场

此刻的事实是：

- 第一阶段和第二阶段已经阶段收官；
- S0 主干测量与资源账本已经建立；
- V5-A Mini MoE 已完成最小结构、训练与性能验收；
- V5-B MLA 正在推进；
- V5-C MTP 尚未开始；
- Squid-Serving 独立仓库已建立，主体实现未开始；
- 国产异构适配与异构设备池调度仍是后续规划。

这些内容会变化，最新状态以[实现导图](/roadmap/)为准。立项书只负责确定方向，不替 roadmap 提前验收。

## 写给现在的自己：V1 到 V5，究竟走了多远

今天开始拆解 MLA 以后，我又翻到了 9 月 21 日写下的第一次立项书。

从那天写下目标，到 10 月 13 日正式全职在家，再到今天，满打满算 53 天。变化的不只是代码行数，而是我理解 AI 的方式。

最开始，我只是想跟着一本书，把 GPT-2 的架构搓完。后来接触到 RoPE、RMSNorm、SwiGLU、GQA，又开始做 MoE、MLA，并把 MTP 放进了后面的地图。回头看，V1 到 V5 的每一次换版，都不是为了换一个名字，而是在回答一个新的问题。

版本越来越多，还有两层很私人的原因。

第一层是**锻炼手感**。同一个模型，第一次写和第五次写，理解不会一样。第一次可能只是在追逐“先跑起来”，后面才会开始注意张量形状、数值稳定性、参数归属、缓存语义和测试边界。重写不是简单重复，而是在新的问题面前，重新检验自己到底掌握了多少。

第二层是**保留学习现场**。旧版本不是应该被尽快删除的历史包袱，而是当时认知状态的快照。让 V1、V2、V3、V4 各自留在原地，我就能看到自己当时怎样理解、在哪里犯错、后来又是怎样修正的。新版本独立演化，旧版本继续作为基线，也让对照、回退和复盘都有据可查。

所以这些版本不是“一代比一代更正确”的简单排名，而是一条可以回头阅读的学习路径。

| 版本 | 新增了什么 | 为什么需要它 |
| --- | --- | --- |
| V1：先让模型活起来 | 从 GPT-2 主干、绝对位置编码、Attention 和基础生成开始，逐步打通数据、训练、推理与 WebUI | 先确认自己能不能把一个黑盒模型变成可运行、可对话的系统 |
| V2：理解位置怎样进入模型 | 独立实现 RoPE，开始摆脱对绝对位置编码的直觉依赖 | 想理解相对位置为什么能影响 Attention，以及位置信息怎样进入 Q/K |
| V3：从 GPT-2 走向现代架构 | 加入 RMSNorm、SwiGLU FFN、GQA 等现代结构，并承接 Qwen2.5 权重 | 不满足于会写旧模型，开始理解现代 LLM 的组件、权重与完整对话链路 |
| V4：能够承接陌生模型 | 独立实现 Qwen3 配置与权重映射、显式 head_dim、QK RMSNorm、KV Cache 和生成对照 | 想证明面对一个新模型时，我能从 config、权重键和官方语义出发，独立完成兼容性审计与数值验收 |
| V5：开始形成自己的架构 | 新建 V5 Forge，先完成 Mini MoE，再推进 MLA，并把 MTP 留在后续计划中 | 不再只承接别人的模型，开始亲手改变 FFN、Attention 和 Cache，测量每一种设计的收益、成本与边界 |

V1 告诉我，模型是可以被亲手写出来的。但当第一个可对话模型真的跑起来以后，新的不满足也随之出现：GPT-2 和现代模型之间的差距究竟在哪里？绝对位置编码、归一化方式、FFN 和 Attention，又各自被后来的人改进了什么？如果我只停留在 V1，就永远只能理解“旧世界的完整答案”，却看不懂今天模型为什么这样设计。于是，V2 从 RoPE 开始，第一次尝试把模型的一个核心部件单独拆开、替换并重新理解。

V2 和 V3 告诉我，所谓“现代架构”并不是一个整体，它可以被拆成一个个独立部件，逐个理解和替换。V2 先让我看到 RoPE 可以独立替换；但到了 V3，问题已经不再是“会不会写一个 RoPE”，而是 RMSNorm、SwiGLU、GQA、权重映射和对话模板能否一起组成真实可用的模型。只有把这些部件重新组合起来，并真正承接 Qwen2.5 的权重，才能证明这些理解不是停留在孤立练习里的幻觉。V3 因而从“替换一个局部”走向“重建一个现代整体”。

V4 告诉我，面对一个陌生模型，我不必只等框架更新，也可以自己把它的结构和权重读懂。Qwen3 带来了新的配置、显式 head_dim、QK RMSNorm 和新的权重键，继续沿用 V3 的假设很容易变成边改边猜。于是我另起 V4，从 config 和 safetensors 开始审计，对照官方 logits、连续 Cache Decode 和固定生成结果。它要验证的不只是“能不能加载”，而是我能不能在陌生模型面前建立一条可信的承接路径。

V5 则开始让我做另一件事：不只是理解已有结构，而是试着提出、实现并验证自己的结构。因为我逐渐发现，当已经能够读懂并替换模块以后，下一个问题自然会变成：这些模块是不是还有别的可能？FFN 能不能从 Dense 变成 MoE？KV Cache 能不能用 Latent 表示进一步压缩？模型又能不能不只预测下一个 Token？这些问题已经无法靠在别人的模型上继续小修小补来回答，于是有了 V5 Forge——一个允许我自己改 FFN、改 Attention、改 Cache，并用实验检验这些想法是否值得的地方。

这段路，也不只是版本号的变化。

53 天前，我还只是偶尔用 Python 写脚本，不知道 `torch` 是什么，也不知道张量和 Transformer 到底是什么。那时看着视频里的各种 LLM 名词，只觉得它们离自己很远。现在，我已经可以拆开它们，改写成自己的实现，再用测试和实验判断一个想法是否成立。

所以我也会允许自己骄傲一会儿。不是因为现在知道得多了，就可以回头嘲笑当时那个什么都不懂的人，而是因为**那个人虽然不懂，却仍然开始了。**V1 的代码和注释，就是他留下的现场。今天的我不用苛责他，只需要承认：没有他当时的开始，就没有现在这份理解。

我也越来越觉得，能走到 V5，靠的不只是毅力和自制力。毅力能让我开始，但真正让我不断往前的，是热爱。因为好奇，所以追问；因为享受，所以愿意一行一行拆开、重写、验证。33 岁的我，依然会因为一个模型第一次吐字、一个结构第一次跑通、一个想法第一次被证伪或证实而开心。这种快乐很个人，却也很真实。

第一次立项书，是我在不确定中写下的勇气；第二次立项书，则是我已经开始理解之后，愿意继续走向未知的选择。它们不是互相替代的两份文件，而是同一个人在不同阶段留下的两种状态：**那时我敢开始，现在我敢继续。**

最让我开心的，并不是版本号从 V1 走到了 V5，而是现在看到这些名词时，我可以把它们挂回自己的代码里：

```text
RMSNorm → 归一化与数值稳定性
RoPE → Q/K 的位置表示
SwiGLU → FFN 的计算路径
MHA / GQA → Attention Head 的划分与共享
MoE → FFN 的稀疏分工
MLA → KV 的低秩表示与缓存
MTP → 多 Token 的预测与验证
```

它们不再只是书上的概念，而变成了我可以修改、测量和证伪的对象。

所以，今天回头再看第一次立项书，我会觉得当时的自己确实只走了很短的一段路；但正因为那段路真的走过来了，现在才有底气走向更远的地方。

**版本不断升级，真正变化的，是我不再只能看懂世界，也开始能够改造世界。**

## 附录：**V1 荣誉墙 · 梦开始的地方**

这一页不是代码审查，也不是重构指南。它只负责把 V1 的现场留住。

第一次写这套代码时，目标很朴素：把 GPT-2 的主干写出来，让模型真正跑起来。后来才有了 RoPE、现代架构承接、陌生模型兼容，以及 MoE、MLA 和新的推理系统。

这些代码里有不成熟的写法，也有当时尚未完全理解的地方。但它们不是应该被清理掉的旧代码，而是学习确实发生过的证据。**后来每一个版本，都是从这里出发的。**

### `src/squid/model/v1_gpt/gpt.py`

```python
import torch
from torch import nn
from squid.model.v1_gpt.layers import TransformerBlock, LayerNorm

class GPTModel(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        ## nn.Embedding 创建了一个可学习的浮点矩阵。每个元素是随机数，默认从标准正态分布 N(0, 1)
        self.tok_emb = nn.Embedding(cfg["vocab_size"], cfg["emb_dim"])
        self.pos_emb = nn.Embedding(cfg["context_length"], cfg["emb_dim"])

        self.drop_emb = nn.Dropout(cfg["drop_rate"])

        self.trf_block = nn.Sequential(
            *[TransformerBlock(cfg) for _ in range(cfg["n_layers"])]
        )

        self.final_norm = LayerNorm(cfg)

        self.out_head = nn.Linear(cfg["emb_dim"], cfg["vocab_size"], bias=False)

    # (B, T)  (batch, token)
    def forward(self, in_idx, past_kv=None, use_cache=False):
        # (B, T) batch_size = B, seq_len = T
        batch_size, seq_len = in_idx.size()
        # (vocab_size, emb_dim)
        # nn.Embedding(x) 查表 查询每个token在tok_emb 中的词嵌入向量
        # 所以这里的tok_emb.shape(B, T, emb_dim) 相当于在原始词表中查询每个token_id 初始化后的token_embedding
        tok_embeds = self.tok_emb(in_idx)
        # pos_embeds.shape(T, emb_dim)
        # 给每个位置取一个位置向量，位置和token无关，pos是座位，token只是某个批次坐在这个位置上的人，批次更换，位置上的token也会变。所以
        # pos_emb的声明是 nn.Embedding(context_length, emb_dim)
        past_len = 0
        if past_kv is not None:
            past_len = past_kv[0][0].shape[2]
        pos_embeds = self.pos_emb(
            torch.arange(past_len, past_len + seq_len, device=in_idx.device)
        )
        # 把位置信息编织进tok_embeds。x就同时拥有token和位置的信息
        # (B, T, emb_dim)  + (T, emb_dim) 广播，最后一维相同
        x = tok_embeds + pos_embeds
        # 提前接触不完整数据，逼它学鲁棒的语义表示，而不是死记 token 的完整 embedding
        # x.shape (B, T, emb_dim)
        x = self.drop_emb(x)
        # 经过多个trf block
        # x = x + att(norm1(x))    # 残差相加时，分支输出被 norm 过，但 x 本身没被 norm
        # x = x + ffn(norm2(x))
        present = []
        # x = self.trf_block(x)
        for i, block in enumerate(self.trf_block):
            past = past_kv[i] if past_kv is not None else None
            x, present_kv = block(x, past)
            present.append(present_kv)
        # 最终的结果归一化
        # 因为trf block里面 att ffn的norm都是针对shortcut 而不是主干x。这里是针对快捷连接的主干x进行最后一次归一化。
        # 残差主干 x 从头到尾没有被归一化过。它一路只做"原始值 + 分支增量"的叠加，层数一深，数值尺度会越滚越大（方差随深度线性增长）。
        # Pre-Norm 把归一化推迟了 N 层，final_norm 就是最后的"总闸"——不拉这一下，softmax 直接饱和，模型白训。
        x = self.final_norm(x)
        # 转换成
        # out_head.shape (emb_dim, vocab_size)
        # (B, T, emb_dim) @ (emb_dim, vocab_size) ->  (B, T, vocab_size)
        logits = self.out_head(x)
        # logits 记录的是每个T的next-token在整个vocab中的分数，假设vocab_size = 50257, 那最后一维就是记录的某个token的next-token 在词表中的分数分布，50257个词每个词有个分数，这里是分数，还没有到计算概率的时候
        if use_cache:
            return logits, present
        return logits
```

### `src/squid/model/v1_gpt/layers.py`

```python
import torch
from mpmath import norm
from torch import nn



class MultiHeadAttention(nn.Module):
    def __init__(self, d_in, d_out, context_length, dropout, num_heads, qkv_bias=False):

        super().__init__()
        self.d_out = d_out
        self.num_heads = num_heads
        self.head_dim = d_out // num_heads
        self.W_query = nn.Linear(d_in, d_out, bias=qkv_bias)
        self.W_key = nn.Linear(d_in, d_out, bias=qkv_bias)
        self.W_value = nn.Linear(d_in, d_out, bias=qkv_bias)
        self.out_proj = nn.Linear(d_out, d_out)
        self.dropout = nn.Dropout(dropout)
        # 这里没太懂
        self.register_buffer(
            "mask",
            torch.triu(torch.ones(context_length, context_length), diagonal=1)
        )

    # x.shape (B, T, C)
    def forward(self, x, past_kv=None):
        # 获取x 在 q,k,v 上的投影
        b, num_tokens, d_in = x.shape
        queries = self.W_query(x)
        keys = self.W_key(x)
        values = self.W_value(x)
        # out = num_heads * head_dim
        queries = queries.view(b, num_tokens, self.num_heads, self.head_dim)
        keys = keys.view(b, num_tokens, self.num_heads, self.head_dim)
        values = values.view(b, num_tokens, self.num_heads, self.head_dim)

        # 计算每个头的分数，所以需要num_tokens的位置和num_heads置换一下
        # (b, num_tokens, num_heads, head_dim) -> (b, num_heads, num_tokens, head_dim) 我认为这里就是每个头需要关注的 num_tokens和head_dim
        keys = keys.transpose(1, 2)
        values = values.transpose(1, 2)
        queries = queries.transpose(1, 2)

        if past_kv is not None:
            past_k, past_v = past_kv
            keys = torch.cat([past_k, keys], dim = 2)
            values = torch.cat([past_v, values], dim = 2)
        present_kv = (keys, values)
        # 计算 attn_score  q @ key, 计算每个头的点积
        # (b, num_heads, num_tokens, head_dim) @ (b, num_heads, head_dim, num_tokens)
        attn_scores = queries @ keys.transpose(2, 3)
        # attn_scores.shape = (b, num_heads, q_len, k_len)
        # 每一行对应本轮 query，每一列对应历史或本轮 key。

        # q_len=1 时可以看到全部已有 key；多 token 增量 prefill 需要按 past_len 偏移因果掩码。
        q_len = queries.shape[2]
        k_len = keys.shape[2]

        if q_len == 1:
            mask_bool = None
        else:
            past_len = k_len - q_len
            mask_bool = self.mask.bool()[
                past_len:past_len + q_len,
                :k_len,
            ]

        if mask_bool is not None:
            attn_scores.masked_fill_(mask_bool, -torch.inf)

        # 计算 logits = softmax(q@key / sqrt(heads_dim))
        # 为什么要除以 dim ** 0.5 -> Q·K 的点积会让结果的标准差膨胀 √d 倍（随机相加只按根号速度增长），除以 √d 把标准差拉回 1，防止 softmax 因输入过大而饱和。one-shot
        attn_weights = torch.softmax(
            attn_scores / keys.shape[-1] ** 0.5, dim=-1
        )

        attn_weights = self.dropout(attn_weights)
        # 计算value value = logits @ values
        # 之前的张量形状是 (b, num_heads, num_tokens, num_tokens)  @ (b, num_heads, num_tokens, head_dim)
        # (attn_weights @ values) -> (b, num_heads, num_tokens, head_dim)
        # context_vec -> (b,num_tokens, num_heads, head_dim)
        context_vec = (attn_weights @ values).transpose(1, 2)

        # 对context_vec 进行塑形
        # (b,num_tokens, num_heads, head_dim) -> (b, num_tokens, num_heads * head_dim) 但是 2和3维是被拉平了，没有计算，类似一个 (2, 2) 变换成 (1, 4)。 按行序拼成一行
        # 没有计算，只有按行序的"拼接"：原矩阵的每一行，依次变成新行（不是列）的一段。
        context_vec = context_vec.contiguous().view(
            b, num_tokens, self.d_out
        )

        # (b, num_tokens, d_out) @ (d_out, d_out) -> (b, num_tokens, d_out)
        context_vec = self.out_proj(context_vec)

        return context_vec, present_kv

# 前馈网络 FFN层  emb_dim -> 4 * emb_dim -> gelu -> emb_dim
class FeedForward(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        emb_dim = cfg["emb_dim"]
        expansion = cfg.get("ffn_expansion", 4)

        self.layers = nn.Sequential(
            nn.Linear(emb_dim, expansion * emb_dim),
            torch.nn.GELU(),
            nn.Linear(expansion * emb_dim, emb_dim),
        )

    def forward(self, x):
        return self.layers(x)

# 层归一化
class LayerNorm(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        emb_dim = cfg["emb_dim"]
        self.eps = cfg.get("eps", 1e-5)
        self.scale = nn.Parameter(torch.ones(emb_dim))
        self.shift = nn.Parameter(torch.zeros(emb_dim))

    # x -> (B, nums_token, emb_dim)
    # 原始特征 → 减均值除标准差（强制标准化）→ 线性变换 → 输出
    def forward(self, x):
        # 计算最后一维的平均值
        # (B, nums_token, emb_dim) -> (B, nums_token, 1) 1里面就是之前dim维的平均值
        # keepdim=True：保留被压缩的维度 也就是保留最后一个维度，不然就变成 (B, nums_token)
        mean = x.mean(dim=-1, keepdim=True)
        # x.var = ∑ (xi - mean)² / n
        # unbiased=True（默认）：样本方差，除以 N-1， unbiased=False：总体方差，除以 N
        # 计算每个token的dim的方差 每个 token 的特征方差
        var = x.var(dim=-1, keepdim=True, unbiased=False)
        # var有可能为0，所以为了防止除0，加一个很小的eps，保证分母不为0
        # 把每个 token 的特征变成 均值 0、标准差 1 的分布
        norm_x = (x - mean) / (torch.sqrt(var + self.eps))
        # 线性变换 scale和shift也是可以更新的参数
        # r = scale * norm_x + shift "缩放因子"和"偏移量"
        # 而且是每个层都会有独立的缩放因子和偏移量
        result = self.scale * norm_x + self.shift
        return result

# x -> att -> ffn -> return
class TransformerBlock(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.att = MultiHeadAttention(
            d_in = cfg["emb_dim"],
            d_out = cfg["emb_dim"],
            context_length = cfg["context_length"],
            num_heads = cfg["n_heads"],
            dropout = cfg["drop_rate"],
            qkv_bias = cfg["qkv_bias"],
        )
        self.ffn = FeedForward(cfg)
        self.norm1 = LayerNorm(cfg)
        self.norm2 = LayerNorm(cfg)
        # nn.Dropout 受 model.train()和model.eval()控制
        # model.train() Dropout 生效，随机丢神经元
        # model.eval() Dropout 自动关闭，变成恒等映射
        # 随机丢弃的是每个token的嵌入向量中的元素，每个元素丢硬币，按照drop_rate 比例来
        self.drop_shortcut = nn.Dropout(cfg["drop_rate"])
    # x -> norm - > att - drop -> x + shortcut
    # x + shortcut -> norm -> ffn -> drop -> x + shortcut
    def forward(self, x, past_kv=None):
        # 保留x，残差链接是为了保证原始x可以一直传导到最后一层。shortcut 才是每层的计算结果。
        shortcut = x
        # Pre-Norm：先 norm 再进 attention
        x = self.norm1(x)
        #x = self.att(x)
        x, present_kv = self.att(x, past_kv)
        # 随机清零x中的drop_rate% 个元素，然后剩下的元素 放大 1/(1−p) 倍
        x = self.drop_shortcut(x)
        x = x + shortcut

        shortcut = x
        x = self.norm2(x)
        x = self.ffn(x)
        x = self.drop_shortcut(x)
        x = x + shortcut

        return x, present_kv
```

这一页不做“事后最优解”。它只负责把第一版的现场留住。后来写出的每一个新版本，都不是对这一页的否定，而是从这里继续长出来的分支。

## 立项批复

批准人：吕炘嵘。

批复意见：同意第二次立项。

继续拆掉神秘感，继续把未知变成可以亲手验证的东西。可以走得慢一些，但每一步都要算数。

**落子无悔，愿赌服输。**

从第一个 Token，到异构算力集群。

现在，继续开工。
