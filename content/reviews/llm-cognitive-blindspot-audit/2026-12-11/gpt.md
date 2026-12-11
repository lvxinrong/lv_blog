+++
title = "LLM 认知盲区审计｜gpt"
date = 2026-12-11T13:36:39+08:00
draft = false
slug = "llm-cognitive-blindspot-audit-2026-12-11-gpt"
tags = ["LLM", "AI审查", "认知盲区", "学习记录"]
summary = "gpt 基于 squid-llms 源码与个人学习笔记，对现有能力地图、候选认知盲区及待验证问题所做的独立审查。结论未经本人验证，不代表最终学习路线。"
ai_generated = true
verification_status = "unverified"
hiddenInHomeList = true
[cover]
    image = "og-default.jpg"
    alt = "LLM 认知盲区审计｜gpt"
    hiddenInList = true
    hiddenInSingle = true
+++

# LLM 认知盲区审计｜gpt 6.2 sol high

## 一、审查范围与证据边界

- `squid-llms` 的 HEAD 为 `ebdfea406e38566b00094c559ca719b9d986d96f`。我查看了目录结构和 V1～V5 的模型入口，沿注意力、训练与数据、生成与 Cache、评估、性能脚本和对应的测试断言追踪关键路径。开始审查时，代码仓库的工作区状态无改动。
- `lv_blog` 的 HEAD 为 `fa188d6094fd1601abeb5a71c70af95ed6d0f277`。阅读了两仓库的协作规则（博客另有 `Agent.md`）、`content/roadmap.md` 的阶段安排和相关验收边界，以及 `content/llm/` 的相关笔记，重点核对 Forge 笔记 33～37 的推导、错误修正和后续实验。路线图和笔记 37 有既有工作区修改，引用按当时的工作区行号，HEAD 仅作定位基准。
- 路线图第 442～454 行仍将 S1-D 写为尚未开始。当前 V5 入口已能选择 Linear 与 Gated Delta，笔记 36、37 记录二者的最小实现与验收。审计据此将 **S1-D 的最小闭环**列为已有实践，将并行 Prefill、长序列质量及机制组合保留为待验证范围。测试次数和性能结论属于笔记历史记录。
- 本次是静态阅读，未重跑测试、训练、推理或 benchmark，未检查模型权重、原始完整实验日志和私人学习材料，未读取其他模型的审查文件。源码和测试能回答实现及断言的覆盖范围，个人能力主要由第一人称推导、排障轨迹和自述交叉支持。证据强度中的“亲手实现”表示笔记有具体个人实现或默写记录，是否完全脱离协助仍需本人确认。

## 二、现有能力地图

### 模型架构与表示

- **GPT 主干、因果注意力、位置与词表投影。** V1 从 token 与绝对位置嵌入走到逐层前向和词表 logits。V2 将位置处理移到每层 Q/K 的 RoPE。默写笔记第 19～45 行报告独立写出 FFN、Pre-Norm Block 和 GPT 主干，也记录 MHA 形状卡点及 LayerNorm 照抄的细节。笔记 37 第 714～854 行另有混淆 `out_proj` 与 `out_head` 后的纠正，能追到隐藏维与词表维。**证据强度：亲手实现**（主干、FFN）。**能修改排障**（MHA 变形和位置接口）。LayerNorm 的脱稿熟练度仍待确认。
  证据见 `src/squid/model/v1_gpt/gpt.py:8–65`、`src/squid/model/v2_rope/gpt.py:9–34`、`src/squid/model/v2_rope/layers.py:40–91`。
- **现代 decoder 与权重兼容。** V3 将 RMSNorm、SwiGLU、GQA 与权重共享组合成可加载的模型。笔记 17 第 117～185、245～277 行能解释 KV 以较少的头数保存、计算时展开、RoPE 位置偏移与参数对象共享。V4 将 `head_dim` 显式化，在 RoPE 前做逐头 Q/K Norm，加载器按对应键映射权重。**证据强度：亲手实现**（V3 的本地结构，有笔记与源码互证）。**能修改排障**（Qwen 兼容与精度对齐，V4 的个人证据主要来自路线图验收记录）。
  证据见 `src/squid/model/v3_modern/layers.py:75–205`、`src/squid/model/v3_modern/gpt.py:24–44`、`src/squid/model/v4_qwen3/gpt.py:10–75`、`src/squid/model/v4_qwen3/layers.py:67–166`、`src/squid/checkpoints/qwen3.py:67–71`、`content/roadmap.md:214–227`。
- **可替换结构与归纳偏置。** V5 用工厂组装注意力和 FFN。MoE 笔记从 Top-K 路由走到 gather、加权写回，并以稠密参考对照梯度，后续定位了跨层 FFN 对象误共享。MLA 笔记通过 `v_up` 形状修复区分 latent、内容 K/V 与位置 Key。Linear 与 Gated Delta 笔记分别用标量和多维例子解释累加、误差修正和固定状态，保存了可追踪的错误推导。**证据强度：亲手实现**（教学子模块，有实现叙述和实际算例）。**能修改排障**（形状、状态和对象共享）。
  证据见 `src/squid/model/v5_forge/gpt.py:43–96`、`src/squid/model/v5_forge/moe/moe_sparse.py:61–169`、`src/squid/model/v5_forge/attention/mla_attention.py:92–170`、`tests/moe/test_v5_sparse_moe.py:119–171`、笔记 33 第 72～121、253～294 行，34 第 142～236 行，36 第 45～122、277～327 行，37 第 295～397、399～602 行。

### 数据、训练与优化

- **从文本到训练目标。** BPE 实现按顺序重放 merge，笔记能解释为何 UTF-8 字节需先拼回再解码。I1 的 memmap 窗口按需切分并带一位 target 偏移。多轮 SFT 对 Qwen 模板做前缀编码对齐，按 Assistant span 移位监督，右侧 padding 的 target 用 `-100`。**证据强度：亲手实现**（有笔记佐证的教学 BPE）。**能修改排障**（数据窗口和监督边界）。
  证据见 `src/squid/tokenizer/bpe.py:29–55`、`src/squid/data/memmap_dataset.py:5–42`、`src/squid/data/chat_sft.py:8–22,33–74,134–150`、笔记 10 第 76～93 行，18 第 293～377 行，23 第 40～199 行。
- **基础训练循环和后训练目标。** 预训练逐微批反传、按累积边界更新。SFT 以 warmup、余弦学习率和裁剪组织更新。LoRA 冻结原 Linear 并训练低秩旁路。DPO 对比 policy 和 reference 的 chosen/rejected 序列 logprob 差。GRPO 脚本只覆盖最小序列级组更新，笔记记录 ratio 超出裁剪带以及行为回归的局限。**证据强度：能修改排障**（累积、SFT、LoRA 与 DPO 指标）。**仅阅读记录**（完整在线 GRPO）。现有脚本证据集中在序列级单组更新。
  证据见 `src/squid/train/pretrain.py:15–45`、`src/squid/train/sft.py:13–39`、`src/squid/train/common.py:63–74`、`src/squid/model/lora.py:7–47`、`scripts/i4_dpo_train.py:35–50,67–102`、`scripts/i4_grpo_one_update.py:16–49,87–140`、笔记 11 第 150～164 行，25 第 131～301 行，26 第 214～271 行。
- **辅助损失与 MTP 标签语义。** MoE 能区分硬路由分配比例和全专家 softmax 平均概率，后者提供辅助梯度路径。MTP 的当前行用 `h_t` 和 `ids[t+1]` 预测 `ids[t+2]`。笔记明确修正了“重建下一位置的主干表示”的早期直觉。MTP-only 测试追到主干和共享 embedding 的梯度。**证据强度：能修改排障**（目标、切片、梯度连通性）。
  证据见 `src/squid/model/v5_forge/moe/moe_metrics.py:14–45`、`src/squid/model/v5_forge/gpt.py:145–169`、`tests/mtp/test_v5_mtp.py:152–184`、笔记 33 第 193～250 行、35 第 105～155、384～394 行。

### 推理、生成与 Cache

- **能追溯自回归位置、可见范围和会话状态。** 生成先 Prefill 后逐 token 消费。会话用实际 token 前缀判断复用，并单独记录位置进度。笔记 21 用 `q_len=2, k_len=8` 复盘为何 mask 要取偏移行，单 token Decode 旧测试为何漏报。普通双模型贪心投机会裁回双方 Cache。MTP 首次验证吃 `[a,b]`，拒绝只提交 `a`，其草稿模块尚未消费 `b`。线性注意力使用 `(S,z,position)`，Gated Delta 返回固定矩阵状态。**证据强度：能修改排障**（增量 Prefill、会话、两种投机状态机）。**亲手实现**（有推导和形状记录的固定状态核心）。
  证据见 `src/squid/generate/engine.py:7–60,119–141`、`src/squid/generate/chat.py:26–69,185–289`、`src/squid/generate/speculative.py:93–106,239–339`、`src/squid/model/v5_forge/mtp/mtp_decode.py:38–103`、`src/squid/model/v5_forge/attention/linear_attention.py:153–197`、`src/squid/model/v5_forge/attention/gated_delta.py:63–102,197–222`、笔记 21 第 203～276 行，35 第 396～435 行，36 第 373～403 行，37 第 1026～1088 行。

### 评估与实验方法

- **能分开 teacher-forced 能力代理、自由生成行为和工程验收。** M5 同时保留候选答案的总/平均 logprob，生成报告按样本索引续跑。I5 做 AB/BA 坐标还原、长度控制、盲评 held-out、同题配对 bootstrap，并把区间含零保留为未决。I6 用编译和断言分层，发现成对题拆开可得 50%，两题都对的整对指标却是 0%。后续 0.6B/4B 同题对照仍保留共同失败。**证据强度：能修改排障**（评分口径、测试分层与实验范围）。**无法判断**（独立从零实现 I5 统计与门禁，笔记明言大部分实现由 Kimi 提供）。
  证据见 `src/squid/eval/mcq.py:75–140`、`src/squid/eval/generate.py:34–83`、`src/squid/eval/bootstrap.py:14–47,90–151`、`scripts/i5_holdout_export.py:262–329`、笔记 14 第 198～340 行，27 第 123～234、261～290、426～456 行，30 第 1038～1069 行，31 第 360～449 行。
- **能从负结果修改下一轮实验。** 笔记 35 第 467～491 行区分训练不足与训练起点覆盖不足，并指出反复使用的 `20/30/50` 已变成开发集。笔记 33 第 378～410 行说明同 `ffn_dim` 比较的是同专家宽度。笔记 36 第 441～499 行保留 MLA 与 GQA/Linear 内部维度的差异。**证据强度：能修改排障**（受控合成实验与归因边界）。

### 性能、显存与可靠性

- **能建立并解释单请求账本。** 代码同步设备、固定输出预算、分开 TTFT 与后续 Decode，并独立统计逻辑 Cache 张量负载。笔记区分暖身、计时区间、权重加载峰值和实际驻留内存，也报告固定状态在较长 Prefill 的代价与短序列的 Cache 交点。量化笔记保留压缩、质量和速度三个维度，并记录 FP16 RMSNorm 平方溢出与 FP32 累积复测。**证据强度：能修改排障**（测量口径与数值问题）。**仅调用**（SDPA、compile、profiler 本身）。笔记还记录了利用 profiler 分析转换开销的排障过程。
  证据见 `src/squid/generate/benchmark.py:8–25,28–105`、`scripts/s0_generation_benchmark.py:54–63,107–154`、`scripts/v5_generation_benchmark.py:44–78,118–160`、笔记 21 第 754～806、863～925 行，32 第 275～394、434～447 行，36 第 459～499 行，37 第 1190～1289 行。
- **能识别测试共享错误与分支漏测。** MLA 的 Q 侧漏旋转可以同时逃过 shape 与全量/增量回归，修复后用相对位置平移不变量验证。MTP 的初版一致性只命中拒绝分支，随后新增强制接受。会话有中断后 Cache 失效与恢复的测试。**证据强度：能修改排障**（定位测试缺口、补独立预期）。MLA 首次发现由笔记归因给外部审查，独立发现能力 **无法判断**。
  证据见 `tests/attention/test_v5_mla.py:129–185`、`tests/mtp/test_v5_mtp.py:362–455`、`tests/generate/test_chat_session.py:276`、笔记 34 第 346～366 行、35 第 189～248 行。

上述证据最密集的区域是 **小型 decoder 的张量与因果语义、增量生成和状态排障、为教学实现设计反例**。训练基本闭环、单请求测量与实验诊断也已有互证。规模扩展、复杂优化的行为归因，以及独立设计统计验收的证据相对有限。

## 三、已接触但理解深度待确认的区域

| 区域 | 已有证据 | 值得确认的下一道边界 |
| --- | --- | --- |
| 采样与投机语义 | 普通生成支持 `temperature` / `top_k` 抽样。普通投机和 MTP 都以贪心逐 token 一致为判据。I3 已明确记录严格采样投机未实现。 | 同样的 target 分布能产生不同样本。若进入随机投机，能否区分分布正确、固定种子复现和贪心输出相同三种承诺？这是已接触、实现暂缺的扩展。证据见 `src/squid/generate/engine.py:119–141`、`src/squid/model/v5_forge/mtp/mtp_decode.py:44–71`、路线图第 205～212 行。 |
| 训练状态与恢复 | 通用存档写权重、配置、可选 optimizer 和任意元信息。加载函数重建模型。跨序列模块与 MTP 笔记有参数和前向往返验收。 | 如果要求在相同设备和确定性设置下继续得到同一串更新，是否能说明数据顺序、调度步数、随机数状态、累积边界和 optimizer 各影响什么？S5 已规划分布式存档与恢复。证据见 `src/squid/checkpoints/store.py:15–46`、路线图第 609～631 行。 |
| Cache 在组合场景中的正确性 | GQA、MLA、Linear 和 Gated Delta 的状态布局各自清晰。MTP 按 GQA 的时间轴切主 Cache。会话侧也有按 token 轴取长度和裁剪的假设。 | 给一个已消费错误草稿的 Gated Delta State，说明如何恢复到提交点，以及哪些状态需要快照或重放。不同状态的提交协议值得确认，教学实现的组合范围已在笔记注明。证据见 `src/squid/generate/chat.py:81–100,223–289`、`src/squid/model/v5_forge/mtp/mtp_decode.py:11–16,62–94`、笔记 37 第 1281～1289 行。 |
| Serving 与性能迁移 | `HTTPServer` 串行处理请求，已有 SSE 及 Session。S0 有固定长度单请求测量，笔记 34 第 421～443 行已定义 Goodput，并知道大 batch 可能增加排队。 | 在相同流量轨迹下区分计算时间、排队和端到端延迟，并说明团队需要固定怎样的到达过程才能比较 SLO。工作量主要来自生产验证，现有材料已显示这些边界进入知识地图。证据见 `scripts/chat_server.py:131–162,213–230`、路线图第 659～683、840～855 行。 |

### 已规划、未实现或未形成正式闭环

- **架构研究。** S1-E 的 Selective SSM 和 Scan 已安排在 Gated Delta 后。S1-F 的 N-gram/PLE 为后续候选，长上下文混合注意力另列 S3.5。路线图已给出学习问题和验收范围。见路线图第 457～489、571～587 行。
- **训练和推理系统。** DDP/All-Reduce、FSDP/ZeRO、TP/PP/CP、专家并行、Paged KV、连续批处理、生产级 MTP、确定性采样与故障注入已有规划。在本次审阅的链路中，证据覆盖单请求或教学验证。见路线图第 609～723 行。
- **数据和后训练。** 多源语料配比、MinHash 去重、个人中文中间训练和更完整的 RLVR/GRPO 环境交互均已有路线图记录。M7 目前停在语料盘点。见路线图第 148～157、882～902、932～938 行。

## 四、候选认知盲区

### 候选盲区 1：训练与评估的归一化分母

- 一句话解释：一份 loss 里谁拥有同等权重，取决于分母按监督 token、样本、微批还是设备计算。
- 为什么属于行业通用基础：任意变长监督、梯度累积或数据并行都需要定义统计单位和优化目标。聚合方式可以改变结果。
- 与现有能力的关系：笔记 11 第 152～154 行理解微批累积的线性。笔记 18 第 417～436 行和 BPB 脚本已按总量汇总，以免小批被赋予整批权重。多轮 SFT 开始出现变长有效标签。见 `scripts/evaluate_memmap_bpb.py:51–82`、`src/squid/data/chat_sft.py:134–150`。
- 可能造成的限制：在希望每个受监督 token 同权时，等权平均各批均值会使有效标签较少的批次中，每个 token 的权重更大。换 `batch_size` 就可能改变同一套验证样本的 loss。在累积训练或 DDP 中，同类问题会进入更新本身。
- 当前证据：`calc_loss_batch` 对该批有效标签求均值，`calc_loss_loader` 再平均各批，且多轮 SFT 的最终验证直接调用它。预训练另有 `loss / accum_step`。定长、等有效量微批适合这个简化。BPB 的修正是已理解分母问题的正证据，SFT 路径显示的是迁移尚未体现。见 `src/squid/train/common.py:7–32`、`src/squid/train/pretrain.py:24–37`、`scripts/i4_multiturn_sft_train.py:24–46,118–123`。
- 判断类型：代码中的聚合差异是事实。能否迁移到掩码和跨设备目标待确认。
- 置信度：**高**（两个相邻入口用不同聚合方式，且训练与验证都能构造可手算的边界）。个人理解情况仍待本人回答。
- 最小自测问题或小例子：A 批 1 个有效 target，loss 为 4。B 批 3 个有效 target，loss 均为 1。按批与按 token 聚合分别是多少？若两批各在一张卡并由 DDP 平均梯度，目标是四个 token 同权，应该怎样调整各卡局部的 loss？
- 建议处理：**进入主线**。可在已有 SFT 或 S5 学习练习里完成一次纸笔验算。

### 候选盲区 2：文档边界的三种语义

- 一句话解释：EOS 标记序列边界、loss mask 决定监督哪些位置、attention mask 或 State reset 决定历史能否跨过边界。
- 为什么属于行业通用基础：把独立文档或对话装入定长块后，训练目标和可见上下文仍由模型与数据管线共同定义，换架构也需要明确这层契约。
- 与现有能力的关系：I1 用 EOS 串接文本再切窗口。I4 已详细区分 `-100` 和注意力遮挡。Forge 开始有不能沿时间轴裁剪的融合状态。见笔记 18 第 245～313 行、23 第 40～91 行、37 第 192～216 行。
- 可能造成的限制：从预训练流迁移到想要独立样本的 SFT packing 时，单用 EOS 仍允许后段读取前段，单屏蔽跨界 label 也会保留这种依赖。对递推模型，前序样本可以通过 State 影响下一个样本。
- 当前证据：`pack_tokens` 追加 EOS，窗口构造仍按连续序列右移。V3 用因果位置切片限制未来位置。Gated Delta 在无入参时初始化零状态，有入参就继续。连续流是合理的目标。材料显示单个部件已进入地图，缺少把三种边界放在同一例子上的证据。见 `src/squid/data/token_stream.py:4–13,26–32`、`src/squid/model/v3_modern/layers.py:178–205`、`src/squid/model/v5_forge/attention/gated_delta.py:34–45`。
- 判断类型：现有路径的可见性是事实。能否从连续流切换到样本独立目标待确认。
- 置信度：**中**（连续流有明确用途，而迁移边界可用小反例检验）。
- 最小自测问题或小例子：打包 `[a1,a2,EOS_A,b1,b2,EOS_B]`，目标是 B 和单独训练时语义相同。请写出 `b1` 能读哪些位置、`EOS_A → b1` 是否计分、是否需要为 B 单独加 BOS。再说明递推模型在消费哪个 token 前重置 State。
- 建议处理：**后续候选**。优先在需要跨文档 packing 或跨 chunk 携带 State 时验证。

### 候选盲区 3：固定推理状态与跨时间反向传播

- 一句话解释：固定大小的推理 State 在训练时仍有跨时间反向传播（BPTT）的计算图。训练分块时需要决定保留多长的梯度链，以及是否重算激活。
- 为什么属于行业通用基础：RNN、状态空间模型和递推注意力都要通过状态转移传递梯度。分块、重算和截断改变的是计算图或它的保存方式。
- 与现有能力的关系：笔记 36 和 37 已有前向递推、全量/增量对齐、训练 smoke。V3 训练开关又提供了 activation checkpointing 的概念支点。见 `src/squid/model/v3_modern/gpt.py:52–81`、笔记 36 第 373～427 行、37 第 1089～1117 行。
- 可能造成的限制：分块保持同样的 State 数值，仍可因 `detach` 砍掉跨块梯度。把固定推理缓存当成恒定训练激活内存，也会高估可训练长度。重算与截断的学习效果不同。
- 当前证据：Gated Delta 测试把整个序列与逐步状态传入的输出和终态对齐。训练 smoke 回传整条短序列并检查梯度。二者分别验证前向等价和可训练性，没有比较跨块梯度。S1-E 已安排 Scan。这里要验证的是同一递推在切计算图后的训练语义。见 `tests/attention/test_v5_gated_delta.py:129–170`、`tests/train/test_v5_training_smoke.py:284–329`、路线图第 457～468 行。
- 判断类型：当前测试边界是事实。对跨时间梯度的理解待确认。
- 置信度：**中**（可以指出缺哪一类对照，本人是否已独立推导仍未知）。
- 最小自测问题或小例子：设 `S0=0`，`S_t=0.5*S_(t-1)+u_t`，`u1=2, u2=0, L=S2²`。第二步若收到 `S1.detach()`，它的输出、`dL/du1` 和 `dL/du2` 分别如何变化？
- 建议处理：**进入主线**。适合在 S1-E 的纸笔推导里作为一个验收问题。

### 候选盲区 4：配对之外的独立统计单位

- 一句话解释：A/B 配对保留同一题上的模型差异。当题项来自同一规则、模板或请求时，不确定性还要保留这些组内相关性。
- 为什么属于行业通用基础：模板族、同义改写、连续会话和同一请求的多轮 Decode 都会产生相关观测。抽样单位取决于结论要推广到题项、规则族还是请求。
- 与现有能力的关系：I5 已按 case 配对并做去重。I6 的正反 static 成对题已发现独立计分会掩盖失败。MTP 对同一 prompt 记录多个相互依赖的接受轮次。见笔记 27 第 123～155、261～290 行，30 第 1038～1069 行，35 第 437～485 行。
- 可能造成的限制：扩写某个模板就可能主导总体均值。若把同模板改写或同 prompt 的所有轮次当独立样本，区间可能过窄。对 MTP，按轮汇总与先按 prompt 平均也回答不同问题。
- 当前证据：I5 实现按唯一 case 索引配对，再重采样单条 outcome，并明确区间只反映当前样本波动。接受率探针汇总总接受数除以总轮次，这是合理的轮次级描述指标。没有看到把相关组作为抽样单位的区间对照。见 `src/squid/eval/bootstrap.py:14–47,102–151`、`scripts/v5_mtp_acceptance_probe.py:60–83,90–128`。
- 判断类型：抽样和分母是事实。是否已能按结论选择分组和加权待确认。
- 置信度：**中**（I6 已有组级判定，迁移到不确定性估计的证据较少）。
- 最小自测问题或小例子：10 道题各做 4 个改写，改写结果高度相似。若要估计对“新题”的提升，重采样 40 条响应还是 10 道原题？若还要比较对“新任务族”的提升，现有 10 道题在什么情况下依然缺证据？
- 建议处理：**后续候选**。适合下一份含模板复用或多轮观测的评估。

### 候选盲区 5：辅助目标在共享参数上的梯度作用

- 一句话解释：主损失和辅助损失各自的标量和梯度范数，无法直接告诉你它们在共享参数上是协作还是相抵。
- 为什么属于行业通用基础：共享主干和多个目标常见于语言建模、多任务学习和路由正则。梯度加权决定实际更新方向。
- 与现有能力的关系：你已验证 MTP 的辅助梯度能到主干和 embedding，也能读懂 MoE 硬分配与概率项。这里再问同一个共享参数收到主、辅梯度后的方向。见 `tests/mtp/test_v5_mtp.py:152–184`、`src/squid/model/v5_forge/moe/moe_metrics.py:14–45`、笔记 35 第 118～141 行。
- 可能造成的限制：如果只看总 loss 和总梯度范数，可能把辅助任务改善错误归因为主任务改善，或用辅项系数解释本应先检查的数据覆盖和目标权重问题。
- 当前证据：MTP 合成训练把 task、MTP 与 router aux 按固定系数相加并反传，笔记已分别观察任务和辅助指标、区分行为结果。审阅到的实验集中在梯度是否到达、loss 是否下降和数据覆盖，尚无各目标对共享参数更新方向的受控证据。见 `scripts/v5_mtp_smoke_multi_checkpoint.py:36–55,115–129`、笔记 35 第 467～491 行。
- 判断类型：训练目标和现有观察是事实。是否理解梯度间干扰待确认。
- 置信度：**低**（已有梯度诊断与多损失思路，可能只是在小实验里没有需要检查冲突）。
- 最小自测问题或小例子：某共享标量参数的主损失梯度为 `+1`、辅助梯度为 `-4`，辅项权重为 `0.5`。用一个足够小的普通 SGD 步分别回答总损失和主损失的一阶变化，并说明为什么单独看两个 loss 的数值答不出来。
- 建议处理：**后续候选**。先保留为诊断工具，等主辅目标或评价指标实际分歧时再展开。

## 五、当前不需要补的内容

| 类型 | 可以暂缓 | 原因 |
| --- | --- | --- |
| 生产工程 | 完整 Paged KV 引擎、自定义融合 kernel、跨设备池调度 | 单请求的正确性和测量已能问出具体问题。并发和异构收益需要真实负载、硬件及计时契约，路线图已安排 S2/S3/S7 与第五阶段。 |
| 架构研究 | MTP 多深度、Loop/动态深度、Engram/DSpark 及模型家族谱系 | 单层 MTP 和当前 V5 已足以验证目标对齐、状态提交和接受率。具体研究方案的收益需要独立的质量与资源对照，已有规划的可以等前置问题收敛。 |
| 后训练与数据规模 | 大规模 Agentic RLVR、完整在线 GRPO 平台、GB 级去重工程 | 目前最有辨识力的实验仍是监督单位、少量正控与干净的评估。现有 I4 小实验和 M7 路线已经为规模化留了接点。 |
| 通用基础的重复投入 | 从头重学 GPT 组装、再做一个 KV Cache 样例、重做评委位置偏差 | 默写、增量 Prefill 修复、AB/BA 还原已有实质证据。若要复核熟练度，直接用本次边界问题更容易看出能否迁移。 |

## 六、待本人确认的问题

先在纸上作答，给每题标一个状态：“能独立推出”“现在才遇到，给反例能推出”“仍缺前置概念”。能独立推出的答案即使从未写进仓库，也足以降低本文对相应盲区的判断。

1. **分母。** 取同一组带 `-100` 的样本。分别把它们分到两批和合成一批，写出验证 loss 和一次参数更新何时应该相等。再区分 `tokens_seen`、实际算过的 token 和有监督的 token。
2. **边界。** 用两段文档画出一张 6×6 的 attention 允许矩阵和一条 target mask。若 A 的最后一个 token 之后要预测 B 的第一个 token，你会保留哪条 loss？若把方案接到 Gated Delta，状态在何处置零？
3. **计算图与状态。** 对 §四的两步标量递推，画出 `detach` 前后 `L → u1` 的路径。再解释 activation checkpointing 在保持同一计算语义时为何仍可改变峰值内存。
4. **评估。** 10 道题各改写 4 次。一个模型在某道题的四种改写全部获胜。请分别写出“随机抽一个改写”“对一道新题”“对一个新任务族”的统计单位和可以报告的结论。
5. **辅助梯度。** 如果加大 MTP 系数后 MTP loss 降低、主任务 held-out 指标变差，给出一项能区分共享梯度冲突与数据覆盖不足的最小对照，并说明观察哪些量。

## 七、本模型判断的局限与可能的误判

- 连续文档流、小模型中按批平均、固定长度贪心和简化的 checkpoint 都可能是清楚的教学选择。把这些选择读成个人知识缺口会把仓库目的和认知状态混为一谈。候选 2、3、5 尤其依赖本人自测。
- 笔记里的准确解释可能来自本人与协作模型共同修订。现有材料对协作排障的记录多于独立迁移推导的记录。I5 的个人归因已主动下调，无法由提交作者补足。
- 本模型偏向可形式化的错误，例如分母、可见性、梯度和统计依赖。这会提高可手算问题的权重，低估只有访谈或现场工作才能看见的直觉、材料取舍和诊断速度。
- 最值得复核的是实际 SFT 验证是否希望采用 token 同权、切块是否需保留跨块梯度，以及评估的推广对象究竟是哪一级。三者均可先用小反例确认。本文对现有实现的读法以所列行号为据，性能和能力结论仍受原实验模型、数据和设备范围约束。

## 八、证据索引

以下路径相对于各自仓库。正文行号指此次阅读的工作区版本。

| 主题 | `squid-llms` |
| --- | --- |
| 架构版本、权重、分词 | `src/squid/model/v1_gpt/gpt.py`、`src/squid/model/v2_rope/{gpt,layers}.py`、`src/squid/model/v3_modern/{gpt,layers}.py`、`src/squid/model/v4_qwen3/{gpt,layers}.py`、`src/squid/model/v5_forge/gpt.py`、`src/squid/checkpoints/qwen3.py`、`src/squid/tokenizer/bpe.py` |
| 数据、训练、存档 | `src/squid/data/{chat_sft,memmap_dataset,token_stream}.py`、`src/squid/train/{common,pretrain,sft}.py`、`src/squid/model/lora.py`、`src/squid/checkpoints/store.py`、`scripts/{evaluate_memmap_bpb,i4_multiturn_sft_train,i4_dpo_train,i4_grpo_one_update,v5_mtp_smoke_multi_checkpoint}.py` |
| Forge 注意力、专家和草稿 | `src/squid/model/v5_forge/attention/{mla_attention,linear_attention,gated_delta}.py`、`src/squid/model/v5_forge/moe/{moe_sparse,moe_metrics}.py`、`src/squid/model/v5_forge/mtp/{mtp,mtp_decode}.py` |
| 推理、服务、测量 | `src/squid/generate/{engine,chat,speculative,benchmark}.py`、`scripts/{chat_server,s0_generation_benchmark,v5_generation_benchmark,v5_mtp_acceptance_probe}.py` |
| 评估与验收断言 | `src/squid/eval/{mcq,generate,bootstrap}.py`、`scripts/i5_holdout_export.py`、`tests/attention/{test_v5_mla,test_v5_gated_delta}.py`、`tests/moe/test_v5_sparse_moe.py`、`tests/mtp/test_v5_mtp.py`、`tests/train/test_v5_training_smoke.py`、`tests/generate/test_chat_session.py` |

| 主题 | `lv_blog` |
| --- | --- |
| 规则与阶段 | `AGENTS.md`、`Agent.md`、`content/roadmap.md` |
| 主干、分词与数据 | `content/llm/手搓LLM番外-默写GPTModel.md`、`content/llm/手搓LLM笔记10-手写bpe分词器.md`、`content/llm/手搓LLM笔记11-diy_llm pytorch & 资源核算.md`、`content/llm/手搓LLM笔记17-model_v3承接Qwen.md`、`content/llm/手搓LLM笔记18-I1数据管线.md` |
| 推理与系统 | `content/llm/手搓LLM笔记21-I3推理基线.md`、`content/llm/手搓LLM笔记32-S0性能基线与显存账本.md` |
| 训练、评估与对照 | `content/llm/手搓LLM笔记14-M5评估框架.md`、`content/llm/手搓LLM笔记23-I4多轮对话SFT.md`、`content/llm/手搓LLM笔记25-I4-DPO偏好优化.md`、`content/llm/手搓LLM笔记26-I4后训练收官.md`、`content/llm/手搓LLM笔记27-I5评估校准与回归基准自动化.md`、`content/llm/手搓LLM笔记30-I6-3先验证模型会不会Java.md`、`content/llm/手搓LLM笔记31-I6-4B基座对照与边界墙.md` |
| V5 Forge | `content/llm/手搓LLM笔记33-V5-Forge稀疏MoE.md`、`content/llm/手搓LLM笔记34-V5-Forge-MLA.md`、`content/llm/手搓LLM笔记35-V5-Forge-MTP.md`、`content/llm/手搓LLM笔记36-V5-Forge-Linear-Attention.md`、`content/llm/手搓LLM笔记37-V5-Forge-Gated-DeltaNet.md` |
