+++
title = "LLM 认知盲区审计｜Qwen4-Max"
date = 2026-12-11T13:58:39+08:00
draft = false
slug = "llm-cognitive-blindspot-audit-2026-12-11-Qwen4-Max"
tags = ["LLM", "AI审查", "认知盲区", "学习记录"]
summary = "Qwen4-Max 基于 squid-llms 源码与个人学习笔记，对现有能力地图、候选认知盲区及待验证问题所做的独立审查。结论未经本人验证，不代表最终学习路线。"
ai_generated = true
verification_status = "unverified"
hiddenInHomeList = true
[cover]
    image = "og-default.jpg"
    alt = "LLM 认知盲区审计｜Qwen4-Max"
    hiddenInList = true
    hiddenInSingle = true
+++

# LLM 认知盲区审计｜Qwen4-Max

## 一、审查范围与证据边界

### 1.1 审查对象与版本

- 代码仓库：`squid-llms`，commit `ebdfea4`（"新增v5 delta rule 实现"），工作区干净。
- 博客仓库：`lv_blog`，commit `fa188d6`；审查读取的是**工作区当前状态**，包含未提交的笔记 37 追加内容（2026-12-11 的 Mac/CUDA 验收）与 roadmap 当前版本。
- 协作规则：已读 `squid-llms/AGENTS.md`（学习模式、代码由用户落入、测试由用户执行、未运行不得写通过）与 `lv_blog/agents.md`（roadmap 由 Gemini 专职修改，本审查不改）。

### 1.2 实际阅读范围

**本人（审查模型）直接通读**：

- roadmap 第一、二阶段全部卡片与第三阶段 S0～S1 全部子卡片，S2～S9 摘要；
- V5 全部核心源码：`gpt.py`、`block.py`、`attention/attention.py`、`attention/mla.py`、`attention/mla_attention.py`、`attention/linear_attention.py`、`attention/gated_delta.py`、`moe/moe.py`、`moe/moe_sparse.py`、`moe/moe_metrics.py`、`moe_params.py`、`mtp/mtp.py`、`mtp/mtp_decode.py`；
- 推理与训练核心：`generate/engine.py`、`generate/speculative.py`、`generate/benchmark.py`、`train/common.py`、`train/pretrain.py`、`train/sft.py`、`model/lora.py`、`quantize/int4.py`、`eval/bootstrap.py`、`eval/mcq.py`（结构）、`data/chat_sft.py`（mask 关键行）；
- 笔记 37《Gated DeltaNet》全文（1289 行）；
- v1/v3 layers 的关键结构抽查（LayerNorm/GELU/SDPA/checkpointing 位置），测试目录结构（121 个测试文件），全库 grep 核实 AdamW/autocast/GradScaler/top_p/初始化/top-k 等概念的出现情况。

**委托研究代理全文通读**（代理逐篇读完并返回带行号的原文引用，本人未逐行复核全部引文）：

- 笔记 00～17 及三篇番外（GPT 细节问答、默写 GPTModel、Embedding 形状问答），共 22 篇；
- 笔记 18～32、DeepSeekV4.1-Flash 配置解读番外、0.6B Java 微调复盘，共 15 篇；
- 笔记 33（MoE）、34（MLA）、35（MTP）、36（Linear Attention），共 4 篇；
- 脚本抽查：`i4_grpo_one_update.py`、`i4_grpo_group_probe.py`、`i4_dpo_train.py`、`i5_regression.py`、`s0_generation_benchmark.py`、`scaling_budget.py`。

### 1.3 没有覆盖的内容

- `web/` 前端、`checkpoints/` 加载器细节、`eval/judge.py`、`eval/pairwise.py`、`tokenizer/` 各实现、`quantize/` 其余文件、绝大多数 scripts 与 tests 的正文未逐行阅读；对这些模块的判断只基于 roadmap/笔记记载与目录结构，证据强度相应降低。
- 未运行任何训练、测试或 benchmark；所有性能数字均转述自笔记与 roadmap 的记载，未独立复测。
- 未读取其他模型的审查文件。

### 1.4 必须先声明的一个事实性发现

roadmap 第三阶段状态写着 "S1-D Linear Attention / Gated DeltaNet 为下一项（尚未开始）"（`content/roadmap.md:315`、`:332`、`:442`），但源码中 `linear_attention.py`、`gated_delta.py` 已存在并接入 `make_attention`（`src/squid/model/v5_forge/gpt.py:67-71`），笔记 36 已记录 Linear Attention 完整验收，笔记 37 已记录 Gated DeltaNet 最小实现、308 passed 全量回归与 MPS/CUDA 对照，并明确写下 "S1-D 的两个最小子阶段均已完成，下一步为 S1-E"（笔记 37:1287）。**roadmap 状态滞后于实际进度**。本审计以源码与笔记为准，不把 S1-D 当作未接触区域；roadmap 的更新留给 Gemini 与本人决定，本审查不修改。

### 1.5 证据分级约定

- **亲手实现**：笔记记录了本人推导、手敲/落入代码、出错与修正轨迹，且源码注释呈现本人语言。
- **能修改排障**：代码可能由 AI 提供（AGENTS.md 允许粘贴），但笔记记录了本人定位 bug、设计对照、修复复测。
- **仅调用**：使用现成 API/库完成实验，未深入内部。
- **仅阅读记录**：概念整理、配置解读、对照表，无实验或推导。
- **无法判断**：证据不足以定级。

注意：AGENTS.md 规定代码由用户落入项目，但笔记 26:410 本人自述 "I4 大部分实现代码由 Kimi 提供……独立实现能力尚未被充分验证"。因此"源码存在"一律不等于"已掌握"，定级以笔记中的推导与排障证据为准。

## 二、现有能力地图

### 2.1 模型架构与表示 —— 整体最强区域

| 能力 | 证据 | 强度 |
|---|---|---|
| GPT-2 全结构（LayerNorm/GELU/MHA/因果掩码/weight tying） | `src/squid/model/v1_gpt/layers.py:104,112`；笔记 04 位置标量被 LayerNorm 减掉的推导（04:67-71）、163M−124M 推出 weight tying（04:175-177）；番外 B 默写主干 | 亲手实现 |
| 注意力数学：√d_k 方差链、−inf 掩码、softmax 数值稳定 | 笔记 02:40-46 完整推导；03:40 填 0 反例算出 87.6% 权重；05:65-69 max 减法与 e^100 溢出 | 亲手实现（推导） |
| RoPE 实现与性质验证 | 笔记 14:43-87 三函数实现＋模长/相对距离验收 2.38e-07；`v5_forge/rope.py` 被四种注意力复用 | 亲手实现 |
| RMSNorm/SwiGLU/GQA/QK-Norm 与 Qwen2.5/Qwen3 权重承接 | `v3_modern/layers.py`、`v4_qwen3/layers.py`；笔记 17:41-157 手写、17:628-674 SDPA vs eager 零误差定位；roadmap I3 番外 CPU/FP32/eager 下 logits 最大差 4.1e-05 | 亲手实现＋能修改排障 |
| FP32 累积的 RMSNorm（FP16 溢出修复） | `v5_forge/block.py:22-35`；笔记 21:743-795 定位 619²>65504 | 能修改排障（修复后成为各版本标配） |
| MoE：Top-2 路由、Shared Expert、真稀疏分发、Switch 型 aux loss | `moe/moe_sparse.py:53-172`（index_select/index_add 分发）；`moe/moe_metrics.py:35-45`（E·Σ f_i·P_i）；笔记 33:108-118 A0/A1 梯度逐项对照、33:255-293 跨层 FFN 共享 bug 修复、33:363-368 显存字节精确对账 | 亲手实现（核心语义）＋能修改排障 |
| MLA：Latent KV、decoupled RoPE、显式上投影、Cache 布局 | `attention/mla.py:25-31,56`、`mla_attention.py:117-166`；笔记 34:98-140 `[B,1,T,R]` 三重职责推导、34:346-366 红队抓 Q 侧 RoPE 漏旋转并补位置平移不变量测试 | 亲手实现＋能修改排障 |
| MTP：训练融合语义、标签偏移、投机解码与 Cache 回滚 | `gpt.py:152-158`（hidden[:, :-2] / ids[:,1:-1]）；`mtp/mtp.py:11-22` 本人理解注释；`mtp/mtp_decode.py:19-109`；笔记 35:40-50 "11 不是预测出来的，是标准答案"、35:199-247 发现接受分支从未走到并设计 OracleDraft 桩 | 亲手实现（语义推导）＋能修改排障 |
| Linear Attention：φ=ELU+1、S/z 状态、direct/recurrent 等价 | `attention/linear_attention.py:13-92`；笔记 36:99-153 分配律推导（"公共底数不等于公共乘数"）、36:204-220 混叠反例、36:313-326 float64 等价验证 | 亲手实现 |
| Gated DeltaNet：Delta Rule 定向纠错、alpha/beta 门控 | `attention/gated_delta.py:16-102`；笔记 37:399-602 保留完整错误推导与修正轨迹（error 写回 v、k.T@k 混淆等）、37:1093-1119 测试与 308 passed | 亲手实现 |
| LoRA 全生命周期：零初始化、α/r、merge 等价、剂量扫描 | `model/lora.py:7-47`；笔记 07-3:23-27 识破假结果、07-3:93-99 merge 后差 9.16e-05 | 亲手实现 |
| BPE 手写与压缩率/BPB 实验 | 笔记 10:24-74 三函数手写、10:130-144 九档扫描、10:155-171 BPB 推导 | 亲手实现 |
| Embedding/out_head 语义（查表 vs 可学习打分） | 笔记 37:714-947 从卡点到自行重建 | 亲手实现（推导重建） |

### 2.2 训练与优化

| 能力 | 证据 | 强度 |
|---|---|---|
| 预训练循环、梯度累积、BPB | `train/pretrain.py:27-37`；笔记 11:152-158 三坑实操、11:277 accum_step>批次数排障 | 亲手实现 |
| warmup+cosine 调度、grad clip | `train/common.py:63-74`、`train/sft.py:29-31`；笔记 08:73 三锚点断言测试、07-3:34-38 warmup 平方 bug | 亲手实现 |
| completion-only / 多轮 Assistant-only loss mask（−100） | `data/chat_sft.py:8-12,137-148`；笔记 23:44-75 −100 vs −inf 与错位推导 | 亲手实现（语义）；多轮实现代码部分 AI 提供（26:410 自述） |
| AMP fp16/bf16 对照、SDPA、torch.compile、激活重计算 | scripts/train_*_baseline.py；`v3_modern/gpt.py:60-70` checkpointing 注释；笔记 19 三轮中位数对照、CUDA 番外 compile +17.27% | 仅调用（API 层）＋实验方法论扎实 |
| DPO：序列 logprob、logsigmoid、β、单步动力学 | scripts/i4_dpo_train.py:88-92（代理核实）；笔记 25:146-161 链式推导、25:113-127 初始 ln2 实测、25:318-331 "提升主要来自压低 Rejected" | 能修改排障；**loss 未从 KL 约束目标推导**（见候选盲区 3） |
| GRPO：组内优势、ratio clip、单组单步更新 | scripts/i4_grpo_one_update.py:38-47,204（代理核实，reference_kl=False）；笔记 26:219-224 数值演算 | 仅调用＋单步实验；无 KL、无多步（本人自认 26:271） |
| CoT-SFT、数据审计、lr 对照 | 笔记 24:94-127 Qwen 模板剥离历史 think 的发现与修复、24:199-203 loss 最低≠行为最好 | 能修改排障 |
| 领域微调（Java/Defects4J）方法/样本量/轮数/rank 对照 | 笔记 28～31；30:343-356 评估器写死 reference 的假 3/6 修正 | 能修改排障＋实验设计 |

### 2.3 推理、生成与 Cache

| 能力 | 证据 | 强度 |
|---|---|---|
| 三层 KV Cache、位置偏移、贪心逐字一致验收 | `generate/engine.py:7-61`；笔记 12:23-62（3.6x 实测） | 亲手实现 |
| 增量 prefill 掩码修复、矩形 mask 切片 | `v5_forge/attention/attention.py:115-122`；笔记 21:203-321、17:189-209 | 能修改排障 |
| 会话级 Cache、滑动裁剪、多会话 LRU、SSE 流式 | scripts/i3_session_cache_probe.py:1-5；笔记 21:994-1048；roadmap I3 | 能修改排障；滑窗细节自认不扎实（21:400） |
| 贪心投机解码：Draft/Target、bonus、双 Cache 回滚 | `generate/speculative.py:10-43,93-107,134-345`；笔记 21:957-981 k=2/4/8 负收益归因 | 亲手实现（贪心版）；采样版未实现（见候选盲区 2） |
| MTP 投机：权威 token/草稿/验证/截断 | `mtp/mtp_decode.py`；笔记 35:427-435 "污染哪个回滚哪个" | 亲手实现 |
| INT8/INT4 PTQ、packing、W8A16/W4A16 对照 | `quantize/int4.py:4-64`；笔记 21:614-640；roadmap I3 INT4 质量损失显著如实记录 | 亲手实现（per-row absmax 教学版）；校准/group-wise 未做（21:657,718 自认） |
| 采样：temperature、top-k | `generate/engine.py:119-141`；笔记 05:107-112 温度实测 | 亲手实现（**仅这两种**；top-p/penalty 全库未出现，见候选盲区 1） |
| TTFT/Decode TPS/KV 字节测量、设备同步 | `generate/benchmark.py:8-13,28-105`；笔记 32:277-303 host/device 异步差异 | 亲手实现 |

### 2.4 评估与实验方法 —— 第二强区域，且是稀缺能力

| 能力 | 证据 | 强度 |
|---|---|---|
| MCQ 字母 logits、条件似然、选项打乱对照 | `eval/mcq.py:7-23,76-95`；笔记 14:228-232 识破"永远选A"位置基线 | 亲手实现 |
| LLM-as-judge、断点续跑、AB/BA 位置校准、长度控制、双评委 | 笔记 27:60-83,240-257；roadmap I5 | 能修改排障（工程链路部分 AI 提供，27:442 自认） |
| paired bootstrap 置信区间、三态回归门禁 | `eval/bootstrap.py:90-152`；scripts/i5_regression.py:45-57（代理核实）；笔记 27:263-318 全 inconclusive 如实记录 | 亲手实现（统计语义理解到位） |
| loss≠行为、exposure bias、污染自认、能力分层 | 笔记 30:999-1001,1030；29:126-171 正控先行；31:241-267 地板效应 | 方法论内化（多篇独立复现同一纪律） |
| 控制变量、中位数、负结果如实记录 | 笔记 07-2、19:652-665、33:353、35:584-612、37:1247-1273 | 方法论内化 |

### 2.5 性能、显存与 Serving

| 能力 | 证据 | 强度 |
|---|---|---|
| Roofline、算术强度、MFU 2N 粗估、prefill 计算受限/decode 带宽受限 | 笔记 32:311-333,518-539（GFLOPS/TFLOPS 千倍错误自纠）、556-565；roadmap S0 MFU 口径 | 推导过＋实验过 |
| allocated/reserved、加载峰值污染修复、KV 理论 vs 实测 | 笔记 32:436-474；`generate/benchmark.py:15-25`；roadmap S0-C | 能修改排障 |
| 跨设备（MPS/CUDA）同口径对照与结论边界 | 笔记 37:1190-1273（Linear 的 MPS 收益不延续到 CUDA，如实记录） | 实验过 |
| 总参/激活参数账本 | `moe_params.py:11-67`；笔记 33:363-368 | 亲手实现 |
| HTTP/SSE 服务、多会话隔离 | roadmap M6/I3；`generate/chat.py`（未逐行读） | 能修改排障（据笔记）；串行非并发（roadmap 自认） |
| Paged KV / Continuous Batching / 前缀复用 | roadmap squid-serving M1-M3 详细规划；笔记 32:573-584 仅阅读计划 | **已规划、未实现**（不是新盲区） |

### 2.6 可靠性与工程验证

| 能力 | 证据 | 强度 |
|---|---|---|
| 121 个测试文件、全量 308 passed（笔记 37:1116 记载） | tests/ 目录结构；AGENTS.md 验收纪律 | 测试由本人执行（AGENTS.md 规定） |
| 与 HF 官方实现受控数值对齐、固定行为回归 | 笔记 17:628-711；roadmap I0/I3 番外（限定 CPU/FP32/eager） | 能修改排障 |
| 红队流程（位置平移不变量、TTFT 交付顺序、OracleDraft 桩） | 笔记 34:346-366、35:199-247,616-627 | 测试设计能力真实 |
| checkpoint 往返、config 重建、梯度有限性检查 | 笔记 37:1102-1110 | 实验过 |
| 独立复现能力 | 笔记 26:422-465 清单未勾选（本人自认） | **无法判断**（这是本人明确标记的待验证项） |

## 三、已接触但理解深度待确认的区域

以下区域**不是"不懂"**：源码或笔记证明已接触，但现有证据只能证明"做过/记录过"，不能证明"离开参考能重建"。多数本人已在笔记中自我标记。

1. **DPO/GRPO 的独立实现与目标函数来源**。代码大量 AI 提供（26:410），独立复现清单未勾选（26:422-465）。DPO 验证了 logistic 形式与 ln2 起点，但未从 KL 约束目标推导（见候选盲区 3）。值得确认：这是"没写进仓库的已理解"还是"只跟上了解释"。
2. **Online Softmax / FlashAttention 的分块思想**。本人自述"数学推导和代码细节仍然比较晕"（19:642）。S3 已规划，但其数学核心（分块 max/sum 的增量合并）与笔记 36 已推导的线性注意力状态递推在代数上同构——这个连接是否已建立，值得确认。
3. **MoE 路由的梯度路径**。`moe_metrics.py:22` 注释表明知道 aux loss 只对 mean_router_probs 保留梯度，笔记 33:108-118 做过梯度对照；但 topk 选择本身不可导、梯度经 softmax 权重回传这条路径没有显式推导（代理核查：33 篇中未出现）。z-loss、capacity factor 未出现（后者在 roadmap S1-A 学习内容中列出但未实现）。
4. **循环模型的训练并行化（chunkwise）**。当前 Linear/Gated Delta 的全序列前向就是 Python for 循环（`linear_attention.py:71-89`、`gated_delta.py:45-88`），训练也走递推（36:385）。"全量 vs 增量一致"验证的是递推对递推，不是并行形式对递推。本人已列为待做（36:516、37:1185），S1-E 会覆盖 Mamba 侧的 scan 并行——但**自己这两个实现的并行训练没有任何里程碑承接**。
5. **MLA 矩阵吸收**。结合律已亲手推导（34:464-467），未实现未验证（34:494-496 自认"不能只凭公式相同就宣称优化成功"）。"RoPE 为什么阻碍吸收"这一深层动机未显式推导。
6. **滑动窗口裁剪与 INT4 pack 细节**。自认不扎实（21:400,640）。滑窗与候选盲区 6 直接相关。
7. **BF16 投机输出不一致**。未定位根因（21:969,1218），已正确地不作为正确性验收通过。这是一个现成的排障练习题。
8. **MTP 多深度与期望加速解析式**。接受率公式推导过（35:336-339），但期望加速只有实测没有解析式；多深度仅单层（35:47 自述"采纳率未知，必须实测"）。
9. **φ 特征映射对任务质量的影响**。36:350,499 自认未回答；"为什么需要非负特征映射"只有部分回答（分母稳定），核函数近似视角仅一句（36:153）。
10. **GQA/MLA 长序列 KV 主导拐点**。34:411-417 待 L=8192 验证；36:493 已算出理论交点（约 17/363 token）但未实测。

## 四、候选认知盲区

筛选标准：行业通用基础（不是某模型私有技巧）、与已有代码/笔记相邻、未被 roadmap 任何里程碑实质承接、且不是"教学实现 vs 生产实现"的差距。共 6 项，按建议优先级排序。

### 候选盲区 1：采样解码的分布语义（top-p、penalty 与"正确性"的第二种定义）

- **一句话解释**：temperature/top-k 之外，top-p（核采样）按累积概率截断并重归一，repetition/frequency penalty 在 logit 空间修改分布；它们共同定义了"非贪心生成"的行为空间。
- **为什么属于行业通用基础**：所有推理引擎与 API（HF generate、vLLM、OpenAI 兼容接口）都暴露 top_p 与 penalty；这是生成语义的标准词汇，不是任何模型的私有技巧。
- **与现有能力的关系**：`generate/engine.py:119-141` 的 `sample_next` 只有 temperature+top-k；笔记 05:107-112 做过温度实验。全库 grep 无 top_p/nucleus/repetition_penalty；代理对 37 篇笔记的核查确认 top-p 从未出现。
- **可能造成的限制**：本人的整个验收体系建立在"贪心逐 token 一致"上（笔记 12、17、35 都是）。一旦进入采样模式，"正确"不再是 token 相等而是分布性质——没有这层概念，I3 的"严格采样投机"、S9 的"确定性采样"、以及任何真实对话质量评估都缺少语义地基。top-p 也是理解"为什么小模型采样会胡说"（05:112 已观察到现象）的工具。
- **当前证据**：全库与全部笔记未出现（事实）；但本人长期用商业 API，可能"用过没写"（待确认）。
- **判断类型**：未接触为事实；是否构成理解缺口为待确认。
- **置信度**：高（缺失证据是 grep 级确凿）；价值判断为中高。
- **最小自测问题**：logits=[2.0, 1.0, 0.5, 0.1]，top_k=3 且 top_p=0.8：手算保留集合与重归一化概率。再答：先 top-k 后 top-p 与先 top-p 后 top-k 结果一定相同吗？temperature 作用在截断前还是截断后，会改变保留集合吗？
- **建议处理**：进入主线（成本极低：在 `sample_next` 加 top-p 并写一个分布性质测试，半天量级；它是候选盲区 2 的前置）。

### 候选盲区 2：投机采样的分布保持（接受-拒绝 + 残差分布修正）

- **一句话解释**：采样模式下投机解码不能逐 token 比对，而要以 min(1, p/q) 接受草稿、拒绝时从归一化的 max(p−q, 0) 残差分布重采样，可证明最终输出分布与 target 模型完全一致。
- **为什么属于行业通用基础**：这是 speculative decoding 的原始定义（Leviathan et al. / Chen et al. 2023），vLLM 等所有支持采样投机的引擎都实现它；贪心版只是其特例。
- **与现有能力的关系**：这是离本人已有能力**最近**的一项：`generate/speculative.py:10-43` 的 `verify_greedy_draft` 与 `mtp/mtp_decode.py` 都是贪心版；笔记 35:177 明确只做 argmax 严格比 id。代理核查：接受-拒绝修正分布在全部笔记中完全未出现。
- **可能造成的限制**：本人两套投机实现的验收标准都是"与贪心基线逐 token 一致"。真实模型几乎都在采样模式下服务；不掌握分布保持，就无法回答"投机解码会不会改变模型行为"这个该领域的第一个问题，也无法设计验收（需要统计检验而非逐字比对）。roadmap I3 边界已写"严格采样投机尚未实现"（roadmap.md:207），但 S0～S9 没有任何里程碑承接它——S8 的草稿-验证链路以现有贪心实现为衔接点。
- **当前证据**：概念未出现（事实）；"未实现"已被本人标记（不是新发现的未实现，新发现的是**其背后的正确性判据**）。
- **判断类型**：未接触为事实；限制为推断。
- **置信度**：高（缺失确凿；与已有代码的相邻性由源码直接证明）。
- **最小自测问题**：两个 token 的词表，draft q=(0.5, 0.5)，target p=(0.7, 0.3)。草稿采出 token 1：接受概率是多少？拒绝后从什么分布重采样？手算验证最终 P(token 1)=0.7。再答：为什么"拒绝就取 target argmax"（贪心修正）在采样模式下会改变分布？
- **建议处理**：进入主线（与候选盲区 1 合并为一个"采样语义"小专题，正好落在 I3 已标记的欠账上，不新增方向）。

### 候选盲区 3：对齐方法的共同目标函数（KL 约束奖励最大化与 on-policy 语义）

- **一句话解释**：RLHF/DPO/PPO/GRPO 都在优化同一个目标 E[r(x,y)] − β·KL(π‖π_ref)；DPO 是该目标闭式解的重参数化，PPO/GRPO 的 clip 是信赖域代理，reference KL 防漂移，on-policy 采样保证梯度估计有效。
- **为什么属于行业通用基础**：这是后训练的教科书级统一框架（Rafailov et al. 2023 的推导是 DPO 论文正文），不是某模型的私有技巧；理解它才能解释 β、reference model、clip、KL 这些所有对齐方法共有的旋钮。
- **与现有能力的关系**：DPO 已做批量训练（笔记 25），但代理核查明确指出"DPO loss 未从 RLHF/KL 目标推导，只验证 logistic 形式"；GRPO 单组单步、无 reference KL（26:239；scripts/i4_grpo_one_update.py:204 `reference_kl=False`）；on-policy/off-policy、entropy collapse 在 37 篇笔记中均未出现。本人已观察到症状：DPO 提升主要来自压低 rejected（25:318-331）、ratio 超裁剪区间（26:255-259）、GRPO 后视角混淆（26:326-344）——这些正是该框架能解释的现象。
- **可能造成的限制**：I6 复入计划要"形成可证伪的训练假设"（roadmap.md:308），第六阶段规划 Agentic 后训练；没有共同目标函数，DPO/GRPO 的每个超参都只能试错，"val score 22.8 意味着什么"无法回答，也无法判断 reward hacking 与能力退化。这是把已有三块实验（SFT/DPO/GRPO）从"做过"升级为"懂"的钥匙。
- **当前证据**：推导缺失（事实，代理逐篇核查）；第六阶段已规划 Agentic 后训练（事实）——本项是其**前置基础**，不是与规划重复的新方向。
- **判断类型**：未接触为事实；限制为推断。
- **置信度**：高（缺失确凿）；"本人可能已从论文读懂但没写"为待确认。
- **最小自测问题**：从 KL 约束目标的闭式最优策略 π*(y|x) ∝ π_ref(y|x)·exp(r(x,y)/β) 出发，推导 DPO 的 logsigmoid 形式（本人已实测初始 loss=ln2，正好是 σ(0) 的验证点）。再答：β→0 与 β→∞ 时最优策略各变成什么？GRPO 去掉 reference KL 后，什么机制在阻止策略漂移？
- **建议处理**：进入主线（纸笔推导为主，不需要 GPU；建议在第六阶段启动前完成，也可作为 I4 独立复现清单的第一项）。

### 候选盲区 4：训练显存账本的另一半（优化器状态与 loss scaling）

- **一句话解释**：AdamW 为每个参数维护 m/v 两份状态（fp32 下各 4 字节），混合精度还有 master weights；fp16 训练需要 GradScaler 防梯度下溢，bf16 通常不需要——训练显存与数值保护的大头在优化器侧，不在前向。
- **为什么属于行业通用基础**：任何训练框架的显存估算（ZeRO 论文的分类、HF Trainer、DeepSpeed 配置）都以"参数/梯度/优化器状态"三分法为前提；loss scaling 是 fp16 训练的标准件。
- **与现有能力的关系**：本人的**推理侧**显存账本极其精细（KV 字节账 21:143-175、allocated/reserved、加载峰值污染修复 32:436-474），但训练侧只有一句"显存=参数+梯度+优化器状态"（11:51），无逐项数字；全库 grep 无 GradScaler；初始化方案除 LoRA 的 kaiming（`model/lora.py:13`）外未出现。已具备的相邻能力：fp16/bf16 位分配推导（19:264-276）、RMSNorm fp16 溢出排障（21:743-795）、残差方差 1.25^24 推导（04:131）——说明数值直觉的地基已在，缺的是优化器这一块。
- **可能造成的限制**：S5 规划 ZeRO/FSDP（roadmap.md:609 附近）——ZeRO-1/2/3 分别切分优化器状态/梯度/参数，不知道优化器状态是什么就无法理解 ZeRO 在切什么；I6 复入要在云端做 4B 微调（roadmap.md:308），4B 的 AdamW 状态约 32GB，远超 4070 Ti 12GB——这个账不算清，云端预算与 LoRA/全参决策就没有依据。
- **当前证据**：未接触为事实（grep＋代理核查）；限制为推断（但有明确的下游依赖）。
- **置信度**：高。
- **最小自测问题**：0.6B 参数、bf16 autocast＋fp32 master weights＋AdamW：手算参数/梯度/m/v/master 各占多少字节，总计多少？ZeRO-1 切走哪一项？再答：fp16 下梯度为什么会下溢而 bf16 通常不会（用你自己 19:264-276 的位分配推导回答）？GradScaler 乘 S 再除 S 为什么不改变更新方向？
- **建议处理**：进入主线（一次纸笔核算＋一个可选的 GradScaler 小实验；是 S5 与 I6 复入的共同前置，成本半天）。

### 候选盲区 5：量化误差的结构理论（outlier、group-wise 与校准）

- **一句话解释**：LLM 权重/激活存在少数幅值远超同侪的 outlier 通道，per-row absmax 量化会被单个 outlier 撑大 scale、压碎其余权重；group-wise 量化与校准集（GPTQ/AWQ/SmoothQuant 的共同直觉）就是为处理这种结构设计。
- **为什么属于行业通用基础**：这是 LLM 量化区别于传统 CNN 量化的核心事实（LLM.int8()、GPTQ、AWQ 论文的出发点），所有主流量化方案共享，不是某框架私有。
- **与现有能力的关系**：`quantize/int4.py:10-11` 是 per-row absmax；roadmap I3 如实记录"INT4 减少 63.31%，但当前逐行实现质量损失显著"（roadmap.md:196）；笔记 21:657,718 自认校准集/group-wise/QAT 未做；GPTQ/AWQ 在全部笔记未出现（代理核查）。**本人已经观察到了症状（INT4 质量损失显著），但缺少解释症状的标准理论**——这是"相邻盲区"的最典型形态。
- **可能造成的限制**：S7 规划量化 Kernel 部署；若不理解误差来源，后续量化实验只能停留在"换 dtype 测 PPL"，无法回答"为什么 INT8 损失小而 INT4 损失大""该按什么粒度分组""校准集在修什么"。这也直接影响 I3 已标记欠账的复盘质量。
- **当前证据**：未接触为事实；"已观察到症状"为事实（roadmap 记载）；限制为推断。
- **置信度**：高（缺失确凿）；价值为中高（取决于是否走量化路线，S7 已规划故成立）。
- **最小自测问题**：某行权重 128 个值，127 个在 ±0.1，1 个是 10.0。per-row absmax INT4 的 scale 是多少？那 127 个普通值量化后还剩几个有效级别？若按 group=32 分组，结果如何变化？再答：校准集为什么能改善量化质量——它在统计什么？
- **建议处理**：后续候选（先做上面的纸笔题＋用现有 INT4 代码统计一次真实权重的 outlier 分布，即可把"症状"与"理论"接上；完整 GPTQ/AWQ 复现不必做，见第五节）。

### 候选盲区 6：Attention Sink 与流式长上下文的锚定

- **一句话解释**：softmax 注意力需要一个"泄压阀"：初始若干 token（尤其第一个）会吸收大量注意力权重，即使语义上无关；滑动窗口若把它们裁掉，生成质量会崩溃，保留最初 3～4 个 token 即可大幅恢复（StreamingLLM 的核心发现）。
- **为什么属于行业通用基础**：这是所有流式/无限长生成系统（StreamingLLM、各 serving 框架的 sink 处理）共享的机制性事实，源于 softmax 归一化本身，与具体模型无关。
- **与现有能力的关系**：本人实现了会话级 Cache 滑动裁剪（scripts/i3_session_cache_probe.py，笔记 21），且自认"滑窗不扎实"（21:400）；探针明确"第三轮有意删除历史，回答允许变化"——即裁剪后质量变化被当作预期而非问题。全部笔记无 attention sink/StreamingLLM（grep 确证，命中均为无关词）。roadmap S3.5 选修覆盖 YaRN/DSA/Hybrid，未覆盖 sink；S8 覆盖记忆协同，也未显式承接。
- **可能造成的限制**：多轮对话是本人的主线产品形态（M6→I3→squid-serving）。不理解 sink，滑动裁剪的"回答允许变化"就无法区分"正常遗忘"与"机制性崩溃"；squid-serving M3 的前缀复用也涉及"哪些历史不可丢弃"的语义。这是一个能立刻改善已有实现判断力的小概念。
- **当前证据**：未接触为事实；是否构成理解缺口为待确认（本人可能从别处了解）。
- **置信度**：缺失为高；价值为中（概念小、杠杆明确，但依赖长对话场景才显现）。
- **最小自测问题**：为什么 softmax 注意力"必须"把权重分完，会导致无关的首 token 成为高权重目标？（提示：从注意力权重和恒为 1、且没有"什么都不看"的选项出发。）再答：你的会话裁剪如果保留 system prompt 但裁掉它之后的前几个 token，与保留最前 4 个 token，预期差异是什么？设计一个能区分二者的最小实验。
- **建议处理**：后续候选（一张纸推导＋一次现有 0.6B 对话探针即可验证；可并入 S3.5 或 squid-serving 会话适配，不必单独立项）。

## 五、当前不需要补的内容

以下方向行业内真实存在，但**当前不值得立即投入**，理由逐条给出，防止路线膨胀：

1. **PPO 完整工程实现与 reward model 训练**。先完成候选盲区 3 的目标函数推导；在 0.6B＋合成数据规模上复现完整 PPO 的工程成本远超认知收益，第六阶段启动前不需要。
2. **GPTQ/AWQ/SmoothQuant 算法复现**。候选盲区 5 的 outlier/group-wise 直觉已够支撑 S7 前的所有决策；复现算法是量化研究方向的事，不是当前主线。
3. **MoE 生产技巧：z-loss、expert-choice routing、Grouped GEMM、DeepEP/EPLB、capacity factor 实现**。z-loss 是训练稳定性技巧（S5 阶段再遇不迟）；其余依赖多卡与真实规模，S6 已规划。当前 4 专家教学 MoE 上加 capacity 只会引入与学习目标无关的复杂度。
4. **FlashAttention/Triton/CUDA kernel 手写**。S3 已按顺序规划；online softmax 的数学（第三节第 2 项）可以先于 kernel 补，但不必现在写 kernel。
5. **DDP/FSDP/TP/PP 动手实验**。S5 已规划且硬件未到位；但候选盲区 4（优化器状态账本）是其认知前置，应先做纸笔部分。
6. **Mamba/SSM 完整复现**。S1-E 已排在 S1-D 之后（笔记 37:1287 确认下一步），按序推进即可，不提前加码。
7. **分词器家族（Unigram/WordPiece/SentencePiece）实现**。BPE 已手写到甜点区实验水平（笔记 10），家族概念级了解（笔记 09）已够用；换分词器不是任何当前里程碑的依赖。
8. **best-of-n / pass@k 大规模采样评估**。本人已区分 pass@1/pass@k 概念（29:361）；当前小样本＋贪心＋paired bootstrap 的评估纪律是正确选择，采样评估等候选盲区 1/2 补上后再谈。
9. **前沿研究名词（superposition/可解释性、Muon、FP8、Engram、DSpark、Hyper-Connections）**。番外已做配置级解读并诚实标注"待源码确认"（番外:513-524）；保持阅读级，不进入实现。S5/S8 已分别承接 Muon 与 DSpark 方向。
10. **生产级高可用/鉴权/多租户 Serving**。squid-serving 第一版范围已明确排除（roadmap.md:531），边界正确，不要自行扩围。

## 六、待本人确认的问题

以下问题用于区分"真不会 / 没遇到过 / 已理解但没写进仓库"。都能落到具体计算或语义，不需要跑实验即可先纸笔作答：

1. **（采样）** logits=[2.0, 1.0, 0.5, 0.1]，top_k=3、top_p=0.8：手算保留集合与重归一化概率；先 top-k 后 top-p 与反过来一定等价吗？
2. **（投机采样）** draft q=(0.5,0.5)、target p=(0.7,0.3)，草稿采出 token 1：接受概率？拒绝后的重采样分布？手算验证最终分布等于 p。你的 `verify_greedy_draft` 直接改成采样版，哪一行语义会错？
3. **（DPO）** 从 π* ∝ π_ref·exp(r/β) 推到你已实现的 logsigmoid loss；β→0 与 β→∞ 各发生什么？你实测的初始 loss=ln2 对应哪个中间量？
4. **（GRPO）** 你的单步更新里 ratio 超出 [0.8, 1.2] 时（26:255-259 已观察到），clip 在保护什么？去掉 reference KL 后，什么在阻止策略漂移？"on-policy"对你的 `i4_grpo_sample.py` 采样-更新流程意味着什么约束？
5. **（显存）** 0.6B、bf16 autocast＋fp32 master＋AdamW：参数/梯度/m/v/master 各多少字节？ZeRO-1 切哪一项？4B 全参 AdamW 为什么装不进 12GB？
6. **（数值）** fp16 梯度下溢的机制，用你 19:264-276 的位分配推导解释；为什么你在 RMSNorm 里做的 FP32 累积（block.py:22-35）与 GradScaler 解决的是两个不同的问题？
7. **（MoE 梯度）** topk 选择不可导，你的 router 权重靠哪条路径收到梯度？若 aux loss 只用 assignment_fractions（离散计数）不用 mean_router_probs，还能反传吗？为什么？
8. **（量化）** 一行权重 127 个 ±0.1 加 1 个 10.0：per-row absmax INT4 下普通值还剩几个有效级别？这能否解释你 I3 实测的"INT4 质量损失显著"？
9. **（循环模型并行）** 你的 Linear Attention 全序列前向是 T 步 for 循环。不改变任何输出，训练能否并行？依据你已经推导过的哪条代数性质？chunk 切分后跨 chunk 的状态怎么传？
10. **（滑窗）** 滑动裁剪把最早 4 个 token 裁掉后回答质量下降，如何区分"正常遗忘旧信息"与"注意力机制性崩溃"？设计一个最小对照。

## 七、本模型判断的局限与可能的误判

1. **"未实现"与"未理解"的边界**：本审计以笔记中的推导/排障证据定级，但笔记 37 第十四节本人已区分"跟上解释"与"主动重建"两种理解。即使我标为"亲手实现"的区域，也可能存在"当时推导过、现在不能脱稿"的衰退——这不是本审计能测出的，只有第六节的纸笔题能测。
2. **AI 提供代码的归属模糊**：AGENTS.md 规定代码由用户落入，但 26:410 自述 I4 代码多由 Kimi 提供。我对 I4 相关能力一律降级为"能修改排障/仅调用"，这可能**低估**了本人在粘贴过程中的真实消化程度。
3. **代理阅读的可靠性**：37 篇笔记中 33 篇由研究代理全文通读并返回行号引用，本人只直接读了笔记 37 与 roadmap。代理报告内部一致、且与源码抽查（GRPO 脚本、DPO 脚本、aux loss、sample_next）相互印证，但个别行号与引文未逐条复核。若某条关键引用失实，对应判断应作废重查。
4. **模型自身偏好**：我的训练分布可能让我高估 RL 对齐理论（候选 3）与量化理论（候选 5）的"通用基础"地位——它们确实是通用基础，但"对你当前主线的优先级"是我的推断，不是事实。本人完全可能判断候选 5/6 暂缓而无损主线。
5. **roadmap 滞后的连带风险**：已发现 S1-D 状态滞后（1.4 节）。其他"已规划/未实现"的判定同样依赖 roadmap 文本，若另有滞后，第三节与第四节的归类可能需要调整。
6. **未覆盖模块**：web/、checkpoints/、eval/judge.py、eval/pairwise.py、tokenizer/ 未逐行读；对这些区域"无盲区"的沉默不代表审查通过。
7. **最需要本人复核的结论**：候选盲区 3（DPO 是否真的没从 KL 目标推导过——可能推导过但没写进笔记）；候选盲区 1（top-p 是否早已会用只是没实现）；第三节第 4 项（chunkwise 是否已在别处理解）。

## 八、证据索引

### 源码（本人直接阅读）

- `squid-llms/src/squid/model/v5_forge/gpt.py`（全文）
- `squid-llms/src/squid/model/v5_forge/block.py`（全文）
- `squid-llms/src/squid/model/v5_forge/attention/attention.py`、`mla.py`、`mla_attention.py`、`linear_attention.py`、`gated_delta.py`（全文）
- `squid-llms/src/squid/model/v5_forge/moe/moe.py`、`moe_sparse.py`、`moe_metrics.py`、`moe_params.py`（全文）
- `squid-llms/src/squid/model/v5_forge/mtp/mtp.py`、`mtp_decode.py`（全文）
- `squid-llms/src/squid/generate/engine.py`、`speculative.py`、`benchmark.py`（全文）
- `squid-llms/src/squid/train/common.py`、`pretrain.py`、`sft.py`（全文）
- `squid-llms/src/squid/model/lora.py`、`quantize/int4.py`、`eval/bootstrap.py`（全文）
- `squid-llms/src/squid/eval/mcq.py`、`data/chat_sft.py`（关键行）
- `squid-llms/src/squid/model/v1_gpt/layers.py`、`v3_modern/layers.py`、`v3_modern/gpt.py`、`v4_qwen3/gpt.py`（grep 定位抽查）
- `squid-llms/scripts/i3_session_cache_probe.py`（头部）
- `squid-llms/AGENTS.md`（全文）；tests/ 目录结构；全库概念 grep（AdamW/autocast/GradScaler/top_p/初始化等）

### 源码（代理核实关键行）

- `squid-llms/scripts/i4_grpo_one_update.py:38-47,204`、`i4_grpo_group_probe.py`、`i4_dpo_train.py:88-92`、`i5_regression.py:45-57`、`s0_generation_benchmark.py`、`scaling_budget.py`

### 笔记（本人直接通读）

- `lv_blog/content/llm/手搓LLM笔记37-V5-Forge-Gated-DeltaNet.md`（全文 1289 行）
- `lv_blog/content/roadmap.md`（第一、二阶段全文，第三阶段 S0～S1 全文，S2～S9 摘要）

### 笔记（代理全文通读，行号引自代理报告）

- 笔记 00～17（含 07-2、07-3）、番外 GPT 细节问答/默写 GPTModel/Embedding 形状问答
- 笔记 18、19、21、23、24、25、26、27、28、29、30、31、32
- 番外 DeepSeekV4.1-Flash 配置解读、0.6B Java 微调复盘
- 笔记 33、34、35、36

### 版本锚点

- squid-llms：`ebdfea406e38566b00094c559ca719b9d986d96f`（工作区干净）
- lv_blog：`fa188d6094fd1601abeb5a71c70af95ed6d0f277`＋未提交的笔记 37/roadmap 工作区改动（本审计读取的是工作区状态）

---

*本审查为只读审计：未修改任何源码、笔记、roadmap 或其他模型的审查文件；未运行训练、测试或 benchmark。所有"已验收/已通过"数字均转述自笔记记载，未独立复测。结论待本人按第六节问题自测后确认或推翻。*