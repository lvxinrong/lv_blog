+++
title = "LLM 认知盲区交叉体检｜三项优先自测"
date = 2026-12-11
draft = false
slug = "llm-blindspot-crosscheck"
tags = ["LLM", "AI审查", "认知盲区", "学习记录"]
summary = "交叉比对四份 LLM 认知盲区报告，核实共同的证据边界和相互冲突的判断，提炼三个可独立验收的学习目标。"
ai_generated = true
verification_status = "unverified"
[cover]
    image = "og-default.jpg"
    alt = "LLM 认知盲区交叉体检"
    hiddenInList = true
    hiddenInSingle = true
+++

## 1. 高光共识区

四份原报共列出 25 条主候选。本次按**实际在问什么**合并，区分共同发现、单独提出以及报告引用的既有边界。四份报告主要用了同一份代码和笔记，因此交叉一致可以确认材料的边界。个人能否脱稿推出结论，留给自测。下文的代码判断来自静态核对，测试和性能数字沿用原始笔记的实跑口径。[GPT 6.2 Sol]({{< relref "gpt.md" >}}) · [DeepSeek V4.1 Flash]({{< relref "deepseek_v41_flash.md" >}}) · [MiniMax M4]({{< relref "minimax_m4.md" >}}) · [Qwen4 Max]({{< relref "Qwen4-Max.md" >}})

| 交叉结果 | 四份报告实际支持的判断 | 需要补上的问题 |
| --- | --- | --- |
| **4/4 · 固定状态已经跑通，并行与组合仍有证据空白** | 源码与笔记 36、37 记录了 Linear Attention 和 Gated DeltaNet 的最小实现。全量前向和逐 token 都调用顺序递推。两条路径一致，只覆盖已有的前向状态更新。 | 换成分块计算时，哪些前向结果、状态和梯度应该一致？固定 Decode State 能说明多少训练显存问题？ |
| **4/4 · 投机解码的已验收口径是贪心判等** | 普通 Draft/Target 与 MTP 的核心验证按 token ID 判等。Qwen 和 MiniMax 把采样分布列为候选；GPT 和 DeepSeek 明确记为已知或待确认的扩展。两种分类都指向同一份实现边界。 | 随机投机要求输出分布与 target 一致。接入采样前，需要能推出为什么用接受概率 `min(1, p/q)`，以及拒绝后为何从 `max(p−q, 0)` 的归一化分布补采样。 |
| **2/4 · GPT 和 DeepSeek 分别指出了相同的两处训练语义** | 一处是 `calc_loss_loader` 给各批均值等权，有效监督 token 数不同就可能改变验证 loss。另一处是连续数据流只有 EOS，跨文档可见性另由 Attention 或递推 State 决定。 | loss 分母属于当前代码可复核的问题。文档边界要先选训练契约。连续预训练流可以保留跨文档上下文；若要求 packed SFT 与独立样本等价，须分别检查跨界标签、可见性、位置以及递推状态。 |

本地位置可从 `src/squid/train/common.py:7–32`、`src/squid/data/token_stream.py:4–14` 和 `src/squid/model/v5_forge/mtp/mtp_decode.py:44–94` 开始。路线图里 S1-D 的旧状态标签也曾被多份报告指出，应以当时的源码和笔记 37 第十七节作证据。[投机采样原论文](https://proceedings.mlr.press/v202/leviathan23a.html) · [Hugging Face 对梯度累积归一化的修正](https://huggingface.co/blog/gradient_accumulation)

## 2. 激烈分歧区

1. **“从未出现过 top-p”可以被原文推翻。** Qwen 把未检索到写成“从未出现”。MiniMax 引了笔记 21 第 987 行，原文明确写到严格投机还未覆盖 `temperature / top-k / top-p`。源码也确实只有温度与 top-k。结论止于**已有认知记录，现有实现和独立推导证据有限**。MiniMax 另一个自测也有问题。对固定 logits 和正温度，`logits / T` 保持排序，提前或推后做 top-k 通常得到同一组候选。温度会改变归一化概率，进而可能改变 top-p 的候选集。
2. **GDN 初始化该现在补，还是等扩层？** MiniMax 把它排进当前主线；DeepSeek 把残差尺度测试放到扩层或从零训练前。MiniMax 的具体自测还能再修一次。当前 `gated_delta.py` 默认 `attention_bias=False`，所以 `alpha_proj.bias` 是 `None`，全零输入时 `alpha=0.5`。这只说明这个受控输入下的门控值。真实输入的投影、逐步衰减和 Delta 写入共同决定保留什么，现有材料无法推出“整个初始模型只能记 1～2 个 token”。这场分歧落在**测什么、什么时候测**，可以用受控算例先拆开。
3. **I4、I5 的代码是谁独立实现的？** MiniMax 把 DPO 和多项 I5 评估实现标为“亲手实现”，Qwen、GPT 和 DeepSeek 的归因更保守。笔记 26 第 410 行和笔记 27 第 442 行都明确记录 Kimi 提供了大部分实现。因此这里能认定的是实际参与过阅读、运行、修正与分析。独立重建程度要靠一段脱稿复现判断。四份报告的不同定级体现的是归因标准差异。
4. **对齐目标的概括拉得太满。** Qwen 用同一个带参考 KL 的目标概括 DPO、PPO、GRPO。DPO 的推导确实有 KL 正则的奖励最大化起点；PPO、GRPO 的具体目标仍取决于配置。当前 Squid 的 GRPO 单步明确记录 `reference_kl=False`。MiniMax 把这次 DPO 的行为结果归因于“离线、无探索”也超出了实验。现有那组数据只能说明 DPO loss 和 score 改善时，行为正确数仍为 `29/32`，原始模型为 `30/32`。要归因，需固定底座与数据，另做受控对照。[DPO 原论文](https://arxiv.org/abs/2305.18290)

## 3. 意外盲区

- **只有 GPT 单列 · State 数值一样，跨块梯度也可能已经断了。** 这是最容易漏验收的一条。把前一块的 State `detach()`，后一块的前向值仍可完全一致，但后半段的 loss 可能再也训练不到前半段的写入。现有全量/增量一致性测试卡不住它。对下午的 Selective SSM 来说，**同一个递推要看两遍，一遍看信息沿时间怎么走，一遍看梯度沿时间怎么回去**。
- **只有 Qwen 单列 · Attention Sink。** 原报指向 StreamingLLM 观察到的现象，即部分模型的前几个真实 token 会拿到大量注意力，滑窗保留它们可能改善长流生成。公开模型里的进一步做法可在 **OpenAI gpt-oss** 查到。每个头还有一个可学习的 sink logit，先和真实分数一起做 softmax，再丢掉 sink 那一列，不读任何对应的 V。**原报发现的是首 token 锚点，汇总查证补出了一个已经进入模型前向的参数。** 固定保留前几个位置的做法仍需结合模型与任务验证。[StreamingLLM 原论文](https://arxiv.org/abs/2309.17453) · [gpt-oss 参考实现](https://github.com/openai/gpt-oss/blob/main/gpt_oss/torch/model.py#L1393-L1405)
- **只有 DeepSeek 把近重复当作评估污染的单独候选。** 当前精确哈希和 held-out 角色标记可以发现相同文件或完整重复。模板改写、只替换标识符的代码变体仍可能跨集合出现。先审自有训练材料与保留题之间的重叠，再问近重复题和其余题的结果能否分别解释。命中只是污染线索，通过率差也可能来自题目难度；对于外部底座未公开的训练语料，本地审计无法覆盖。
- **只有 MiniMax 把 KV 重新分配单独列成对照。** 固定 State 和 GQA 的 Decode 对比同时改变了状态结构和存储实现。GQA 每步 `torch.cat` 还要写出拼接后的缓存。它在当前跑分里占多少，证据不足。这个问题留到 Serving 时做一组有区分力的对照。权重、输入和 Attention 都固定，只把 `cat` 改成预分配写入，再看原先的差距剩多少。

## 4. Todo List 建议

- [ ] **S1-E 开工时，先用一个两步标量递推验收梯度。** 设 `s0=0`，`s_t=0.5*s_(t-1)+u_t`，令 `u1=2, u2=0, L=s2²`。自己写两个前向，第二个只在两步之间加 `detach()`。**通过条件**是两边 `s2=1、L=1`，保留梯度时 `dL/du1=1`，截断时第一步的梯度路径消失，`dL/du2=2` 在两边都成立。产物是一组手算和一条梯度断言。
- [ ] **在下一次拿 SFT 验证 loss 下结论前，做一个批切分反例。** 用相同四个有效标签让 A 批只有一个损失 `4`，B 批有三个损失 `1`，另外放几个 `-100`。按批均值得到 `2.5`，按有效 token 得到 `1.75`。**通过条件**是把同一批数据改成一批、两批或换切分方式后，按 `loss_sum / valid_token_count` 汇总仍等于 `1.75`，并且 `-100` 从分子和分母都排除。先固定同一组样本和 logits，用一条小测试确定当前指标实际在算什么。
- [ ] **用两条 V 看懂 gpt-oss 的 sink，记入 S3.5 的回看题。** 只写一个头、一个查询。两个真实 logit 都是 `0`，两个 Value 都是 `2`。先做普通 softmax，再加入一个 logit 为 `0` 的 sink，对照官方代码把 sink 权重移除。**通过条件**是正常输出 `2`，加 sink 后输出 `4/3`，并能说明真实 V 相同为什么结果还会变。产物是一页手算，或一条只验证这一步的张量断言。
