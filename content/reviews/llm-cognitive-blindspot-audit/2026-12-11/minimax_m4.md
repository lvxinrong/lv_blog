+++
title = "LLM 认知盲区审计｜MiniMax-M4"
date = 2026-12-11T13:40:00+08:00
draft = false
slug = "llm-cognitive-blindspot-audit-2026-12-11-minimax-m4"
tags = ["LLM", "AI审查", "认知盲区", "学习记录"]
summary = "MiniMax-M4 基于 squid-llms 源码与个人学习笔记，对现有能力地图、候选认知盲区及待验证问题所做的独立审查。结论未经本人验证，不代表最终学习路线。"
ai_generated = true
verification_status = "unverified"
hiddenInHomeList = true
[cover]
    image = "og-default.jpg"
    alt = "LLM 认知盲区审计｜MiniMax-M4"
    hiddenInList = true
    hiddenInSingle = true
+++

# LLM 认知盲区审计｜MiniMax-M4 default

> 本文件是模型独立审查的初稿：`draft = true`、`verification_status = "unverified"`。
> 文中“已展示能力”只说明**证据里能看见什么**，不等于本人已掌握；“未接触”只说明**仓库与笔记里查不到**，不等于本人不会。
> 第四节每一个候选盲区都附了最小自测问题，请以自测结果而不是本文结论为准。

## 一、审查范围与证据边界

### 1.1 审查了什么

| 仓库 | 路径 | commit / 状态 |
| --- | --- | --- |
| 代码 | `/Users/lv/lv_repo/squid-llms` | `ebdfea4`（2026-12-11 12:45:33 +0800，“新增v5 delta rule 实现”），branch `main`，工作区干净 |
| 博客与笔记 | `/Users/lv/lv_repo/lv_blog` | `fa188d6`（2026-12-10 20:11:53 +0800，“新增笔记”），branch `main`，工作区有未提交修改 |

lv_blog 的未提交修改包括 `content/roadmap.md`、`content/llm/手搓LLM笔记37-V5-Forge-Gated-DeltaNet.md` 和 `content/.obsidian/workspace.json`。本审查读的是**工作区当前内容**，因此本文引用的这两个文件的行号与 `fa188d6` 可能不一致。

实际读取的代码（`src/squid/` 共约 6600 行 Python）：

- `model/v1_gpt/`、`model/v2_rope/`、`model/v3_modern/`、`model/v4_qwen3/` 全部文件；
- `model/v5_forge/` 全部文件（`gpt.py`、`block.py`、`rope.py`、`moe_params.py`、`attention/{attention,mla,mla_attention,linear_attention,gated_delta}.py`、`moe/{moe,moe_sparse,moe_metrics}.py`、`mtp/{mtp,mtp_decode}.py`）；
- `generate/{engine,text,speculative,benchmark}.py`；
- `train/{common,pretrain,sft,classify}.py`、`model/lora.py`；
- `eval/{bootstrap,pairwise,judge,mcq,arithmetic}.py`；
- `quantize/{linear,int4}.py`、`tokenizer/bpe.py`、`data/{chat_sft,memmap_dataset}.py`、`checkpoints/qwen3.py`；
- `HANDOFF.md`、`README.md`、`AGENTS.md`；
- `tests/attention/test_v5_gated_delta.py`；`tests/` 其余子包只看了文件清单；
- `scripts/` 中的 `v5_generation_benchmark.py`、`v5_mtp_smoke_checkpoint.py`、`v5_mtp_acceptance_probe.py`、`i4_dpo_train.py`、`i4_grpo_one_update.py`、`scaling_budget.py`、`evaluate_memmap_bpb.py`；其余脚本只做了关键词检索。

实际读取的笔记：

- `content/roadmap.md`（1010 行）：读了 front matter、全部 `roadmap_progress` / `milestone` 标记行（第 51–964 行的结构与状态），以及首尾正文；中间大量里程碑正文只读到摘要级；
- `content/llm-backlog.md`（全文）；
- `content/llm/手搓LLM笔记36-V5-Forge-Linear-Attention.md`（全文）；
- `content/llm/手搓LLM笔记37-V5-Forge-Gated-DeltaNet.md`（全文，含未提交修改）；
- 其余 `content/llm/*.md` 只做**带行号的关键词检索**，本文只引用检索命中的行。

### 1.2 没有覆盖的内容

- `tests/` 下除 `test_v5_gated_delta.py` 外的测试**没有逐个阅读**，因此“某个行为有没有测试覆盖”只在 `HANDOFF.md` 已记录的范围内有据；
- `data/` 下的权重、token store、报告 JSON **没有打开**（`data/` 被 gitignore），所有性能与 loss 数字都来自笔记与 `HANDOFF.md` 的转述，未独立复核；
- `content/ai/`、`content/craft/`、`content/scan-skill/`、`content/incident-skill/`、`content/diy-llm/`、`content/nanochat/`、`content/proposal.md` 未读；
- `content/reading/`、`content/source/`、`content/experiments/`、`content/inference-systems/` 只看了文件清单与少量检索命中；
- **没有运行**任何训练、benchmark、pytest 或推理脚本；所有“通过”“提速”均为笔记或交接文档中的历史记录。

### 1.3 证据不足的判断

- 笔记 33 / 34 / 35（MoE / MLA / MTP）的正文我没有逐行读，本文对这三块的能力判断**主要来自源码注释与 `HANDOFF.md`**，笔记侧只有检索命中；
- `scripts/` 中大量 `i6_*` 领域后训练脚本只做了关键词检索，没有判断其实现质量；
- 笔记里引用的行号，凡本文未标注行号的引用，都是“文件级证据”，不是逐行核对过的结论。

## 二、现有能力地图

证据强度口径：**亲手实现**＝代码在仓库里且逻辑可读、有对应测试或验收记录；**能修改排障**＝笔记或交接文档记录了真实定位与修复过程；**仅调用**＝只作为库/接口使用；**仅阅读记录**＝只有笔记或配置解读；**无法判断**＝证据不足以区分。

### 2.1 模型架构与表示

| 已展示的能力 | 证据 | 强度 |
| --- | --- | --- |
| GPT-2 式 MHA + LayerNorm + GELU FFN + 绝对位置嵌入，含 KV Cache 增量路径与多 token 增量 prefill 的掩码偏移 | `src/squid/model/v1_gpt/layers.py:26-93`、`gpt.py:23-66` | 亲手实现 |
| RoPE 的 inv_freq / cos-sin / 前后半维旋转，以及“为什么只旋转 Q/K 不旋转 V”的判断 | `src/squid/model/v2_rope/rope.py:4-43`；`v5_forge/attention/attention.py:97-100` | 亲手实现 |
| RMSNorm（FP32 中间态再回转）、SwiGLU FFN、GQA 的 `expand_kv` 广播复制、eager / SDPA 双实现切换 | `src/squid/model/v3_modern/layers.py:11-30, 33-61, 114-121, 188-215` | 亲手实现 |
| Qwen3 的 QK RMSNorm（head 维归一化）与权重绑定，并能把 HF `safetensors` 键名映射到自研模块 | `src/squid/model/v4_qwen3/layers.py:88-97`；`src/squid/checkpoints/qwen3.py:11-82, 132-176` | 亲手实现 + 能修改排障 |
| 权重绑定（`out_head.weight = tok_emb.weight`）与激活重计算 | `src/squid/model/v3_modern/gpt.py:41-44, 58-79` | 亲手实现 |
| MLA：Latent KV 低秩压缩 + 独立共享 RoPE Key + 显式上投影，Cache 只存 `(latent, k_rope)` | `src/squid/model/v5_forge/attention/mla.py:25-31, 42-105`；`mla_attention.py:117-180` | 亲手实现 |
| Linear Attention：线性核直接计算与逐 token 递推两套实现互相校验，固定状态 `(S, z)` | `src/squid/model/v5_forge/attention/linear_attention.py:13-92, 153-197` | 亲手实现 |
| Gated Delta Rule：先衰减 → 读旧预测 → 算误差 → 外积写回 → 当前 q 读取 | `src/squid/model/v5_forge/attention/gated_delta.py:16-102, 201-206` | 亲手实现 |
| 手写 BPE（`count_pairs` / `merge` / `train_bpe` / 存取） | `src/squid/tokenizer/bpe.py:3-81` | 亲手实现 |
| 对 MLA 的“位置分支 Q 也要旋转”这一实现缺口的**自我发现** | `src/squid/model/v5_forge/attention/mla_attention.py:83-96`（源码内保留的红队批注与随后补上的 `apply_rope(q_rope, ...)`） | 能修改排障 |

### 2.2 训练与优化

| 已展示的能力 | 证据 | 强度 |
| --- | --- | --- |
| 交叉熵损失、train/val 评估、loss 曲线绘图 | `src/squid/train/common.py:7-60` | 亲手实现 |
| 线性 warmup + 余弦退火调度函数 | `src/squid/train/common.py:63-74` | 亲手实现 |
| 梯度累积（按 `accum_step` 缩放损失、跨 epoch 不重置 `global_step`） | `src/squid/train/pretrain.py:15-54` | 亲手实现 |
| SFT 训练循环里的 warmup + 梯度裁剪 | `src/squid/train/sft.py:21-33` | 亲手实现 |
| 分类微调：冻结主干、替换输出头、只训最后一块 + final_norm | `src/squid/train/classify.py:3-19` | 亲手实现 |
| LoRA：低秩旁路、B 零初始化、`merged_weight` 折回 | `src/squid/model/lora.py:7-47` | 亲手实现 |
| DPO：参考模型序列 logprob、`score = (πc−refc) − (πr−refr)`、`-logsigmoid(β·score)` | `scripts/i4_dpo_train.py:57-103` | 亲手实现 |
| GRPO：序列级 ratio、clip、优势加权的一次更新 | `scripts/i4_grpo_one_update.py:16-49` | 亲手实现 |
| MoE 负载均衡辅助损失，并**明确处理了“只有 `mean_router_probs` 保留梯度”** | `src/squid/model/v5_forge/moe/moe_metrics.py:3-45` | 亲手实现 |
| MTP 多损失组合（task + 0.1·mtp + 0.01·aux） | `scripts/v5_mtp_smoke_checkpoint.py:45-64` | 亲手实现 |
| 混合精度 / SDPA / `torch.compile` / 激活重计算的对照实验 | `scripts/train_fp16_baseline.py`、`train_bf16_baseline.py`、`train_checkpointing_fp32.py`、`i2_environment_probe.py`（仅检索确认存在与注释） | 亲手实现（实验脚本） |
| 对 warmup 步数被平方、导致 cosine 从未生效的**自我推翻** | `content/llm/手搓LLM笔记07-3-LoRA剂量实验.md:31-38` | 能修改排障 |
| 对“梯度裁剪不能代替降学习率控制 Adam 更新幅度”的判断 | `content/llm/手搓LLM笔记25-I4-DPO偏好优化.md:333-350` | 能修改排障 |
| weight decay 的“比例税”语义（纠正三次） | `content/llm/手搓LLM笔记05-预训练与生成.md:83` | 能修改排障 |
| Chinchilla 量级测算与 tokens/参数口径 | `scripts/scaling_budget.py:38-62` | 亲手实现（口径受限） |

### 2.3 推理、生成与 Cache

| 已展示的能力 | 证据 | 强度 |
| --- | --- | --- |
| 带 Cache 的生成循环、流式生成、无 Cache 基线 | `src/squid/generate/engine.py:7-157` | 亲手实现 |
| temperature + top-k 采样与贪心 | `src/squid/generate/engine.py:119-141` | 亲手实现 |
| 双模型投机解码：草稿、验证、接受/拒绝、Cache 截断回滚、bonus token、统计 | `src/squid/generate/speculative.py:10-43, 93-107, 134-345` | 亲手实现 |
| 单层 MTP 投机解码（主 head 出权威 token、MTP 出草稿、主模型一次前向验证、拒绝时截断 Cache） | `src/squid/model/v5_forge/mtp/mtp_decode.py:11-109` | 亲手实现 |
| 固定长度生成测量：TTFT / decode 秒 / decode TPS / prefill 后 Cache 字节 / 设备同步 | `src/squid/generate/benchmark.py:15-105` | 亲手实现 |
| 多轮对话的 Assistant-only 掩码（`ignore_index=-100`、按 token 区间定位） | `src/squid/data/chat_sft.py:8-22, 33-112` | 亲手实现 |
| memmap token 数据集（按 stride 切窗、input/target 错一位） | `src/squid/data/memmap_dataset.py:5-62` | 亲手实现 |
| INT8 / INT4 权重量化与打包解包 | `src/squid/quantize/int4.py:4-68`；`quantize/linear.py:25-61` | 亲手实现 |
| MTP 接受率探针（near / OOD 分组、`rounds` / `accepted` / `tokens_per_round`、逐轮 trace） | `scripts/v5_mtp_acceptance_probe.py:19-129` | 亲手实现 |

### 2.4 评估与实验方法

| 已展示的能力 | 证据 | 强度 |
| --- | --- | --- |
| 配对 case bootstrap 置信区间（重采样单位是 case、百分位区间、`decisive_win_rate` 未定义时单独计数） | `src/squid/eval/bootstrap.py:90-152` | 亲手实现 |
| LLM 评委的 AB/BA 位置交换与一致性判定（`consistent` / `position_sensitive` / `decisive_flip`） | `src/squid/eval/pairwise.py:20-38, 155-216` | 亲手实现 |
| 选择题三种口径：字母 logits、完整答案条件似然（sum / mean logprob）、选项打乱对照 | `src/squid/eval/mcq.py:7-23, 76-163` | 亲手实现 |
| 自由生成打分 + 断点续跑 + 分数分布统计 | `src/squid/eval/judge.py:38-149` | 亲手实现 |
| 算术任务按运算符分层的准确率与格式合规率 | `src/squid/eval/arithmetic.py:17-80` | 亲手实现 |
| BPB（bits per byte）换算与“先累计 nats 再平均”的口径处理 | `scripts/evaluate_memmap_bpb.py:47-90` | 亲手实现 |
| 对“小样本 bootstrap 不能把 32 题变成大样本”的自觉 | `content/llm/手搓LLM笔记27-I5评估校准与回归基准自动化.md:261-290` | 能修改排障 |

### 2.5 性能、显存与 Serving

| 已展示的能力 | 证据 | 强度 |
| --- | --- | --- |
| 架构对照基准：dense / MoE 参数逐位对齐后同协议测量、warmup + 5 次取中位数、输入 hash 记录 | `scripts/v5_generation_benchmark.py:44-197` | 亲手实现 |
| 激活参数 / 总参数分账（MoE 每 token 激活参数） | `src/squid/model/v5_forge/moe_params.py:11-67` | 亲手实现 |
| 算术强度与 Roofline 判断、MFU 口径、P50/P95 的边界 | `content/llm/手搓LLM笔记32-S0性能基线与显存账本.md:305-341, 486-541` | 亲手实现（笔记记录） |
| 跨设备（MPS / CUDA）复测并**主动推翻自己上一轮的加速结论** | `content/llm/手搓LLM笔记37-V5-Forge-Gated-DeltaNet.md:1190-1273` | 能修改排障 |
| 量化“教学实现没有提速”的如实结论 | `content/llm/手搓LLM笔记21-I3推理基线.md:900`（检索命中） | 能修改排障 |
| Serving / 连续批处理 / PagedAttention | `content/inference-systems/` 仅开篇，无实现 | 无法判断（未实现） |

### 2.6 可靠性与工程验证

| 已展示的能力 | 证据 | 强度 |
| --- | --- | --- |
| Gated Delta 的**定向纠错 / 先衰减后纠错 / 门控边界**用手算期望值断言 | `tests/attention/test_v5_gated_delta.py:18-61, 64-116, 173-228` | 亲手实现 |
| 全序列与逐 token 增量的一致性（核心、模块、GPT 主干三层） | `tests/attention/test_v5_gated_delta.py:129-170, 269-362` | 亲手实现 |
| 因果性测试（改未来 token 不影响过去输出） | `tests/attention/test_v5_gated_delta.py:251-266` | 亲手实现 |
| checkpoint 往返一致（含 config 能重建同构模型） | `tests/attention/test_v5_gated_delta.py:365-416` | 亲手实现 |
| 显式的“已验证 / 仍未验证”台账，含未跑回归、未测守卫、样本量不足等条目 | `HANDOFF.md:100-134` | 能修改排障 |
| 自建“知识债”清单（脱稿默写、修正旧笔记里的数学错误） | `content/llm-backlog.md:26-171` | 能修改排障 |
| 对旧笔记里 `1.25^24` 方差推导的**自我推翻 + 可复现实测** | `content/llm-backlog.md:105-171` | 能修改排障 |

### 2.7 能力地图的整体形状（推断）

证据显示的强项集中在**“结构语义 + 逐 token 形状推演 + 增量/全量一致性 + 测量口径”**这一条线上：从 v1 到 v5 的每一层都能在源码注释里看到对形状、广播、索引的逐行推演，且注释里保留了“我理解错了”“这里理解出现偏差”的原话（例：`v5_forge/attention/gated_delta.py:47-49, 55-58`；`attention.py:130-134`）。

笔记侧同样如此：笔记 37 有整节“原始推理与修正轨迹”（`content/llm/手搓LLM笔记37-V5-Forge-Gated-DeltaNet.md:399-596`），把“把 error 写回 v”“混淆 `k@k.T` 与 `k.T@k`”“把 State 说成保存每个 KV”“把 p 说成干扰”“主动忽略 beta”分成五类，并区分“记错公式”与“有意简化”。这不是摘抄能产生的文本。

相对薄弱的区域在**训练动力学**（初始化、优化器内部定量模型、稳定性诊断）与**解码分布语义**（采样族、分布保持）两侧——见第三、四节。

## 三、已接触但理解深度待确认的区域

以下区域**有证据表明接触过**，但证据不足以判断深度。它们不是“不懂”，而是“无法从仓库与笔记判断掌握到什么程度”。

### 3.1 权重初始化与层间尺度

- 当前证据：全仓库**没有任何自定义权重初始化**，唯一一处 `nn.init` 是 LoRA 的 `kaiming_uniform_`（`src/squid/model/lora.py:13`）；所有 `nn.Linear` / `nn.Embedding` 走 PyTorch 默认初始化。笔记侧，`llm-backlog.md:105-171` 已经明确写下“管层间尺度的是权重初始化（GPT-2 用 `std=0.02`）”，并附了 12 层 pre-LN / 无 norm 的实测表（残差流 std 1.596 vs 2.306）。
- 待确认的具体问题：`std=0.02` 这类常数、以及随深度缩放的残差初始化（`1/√(2L)` 一类），在**自研 28 层 V5** 上意味着什么？笔记里的实测是 12 层 768 维单支路，V5 默认是 28 层、两条支路、还叠了 MoE 与 MTP。
- 为什么值得确认：这是第四节候选 1 的直接前置——没有初始化的定量模型，就无法判断 V5 的训练 smoke 结果反映的是机制还是初始化。

### 3.2 优化器内部（AdamW 的 β / ε / decoupled weight decay）

- 当前证据：`weight decay` 的“比例税”语义（笔记 05:83）；“梯度裁剪对 Adam 整体缩放不敏感”（笔记 25:333-350）；多处脚本固定 `AdamW(..., weight_decay=0.0)` 或 `0.1`（`scripts/sft_train.py:88, 114`、`i4_dpo_train.py:178-182`）。
- 待确认的具体问题：能否定量说出“单步参数更新量 ≈ `lr × m̂ / (√v̂ + ε)`”，并用它解释三件已发生的事——DPO 用 `lr=1e-7` 的“温和更新”、LoRA 需要比全参大 1～2 个数量级的 lr（笔记 07-3）、warmup 的作用。
- 为什么值得确认：这三条经验目前是**分别记住的结论**，尚未被同一套定量模型统一；下一轮调参时容易再次靠试。

### 3.3 多损失训练（task + MTP + aux）的相互作用

- 当前证据：`scripts/v5_mtp_smoke_checkpoint.py:61` 把权重写死为 `task + 0.1·mtp + 0.01·aux`；`HANDOFF.md:81-86` 记录 50 步 smoke 中三条损失都下降；`mtp.py:21` 的作者注释明确写着“多深度需要独立权重或共享权重递归；**采纳率未知，必须实测**”。
- 待确认的具体问题：`0.1` 与 `0.01` 是怎么选出来的？如果 `aux` 系数调大到主导梯度，路由会怎样？MTP 损失权重与草稿接受率之间有没有可测的因果关系？
- 为什么值得确认：MTP 的“系统收益”层（`HANDOFF.md:133` 记为“只有 1 条 prompt、3 轮、5 个 token；没有计时”）目前无法回答“训练目标 → 草稿质量 → 接受率”这条链。

### 3.4 V5 各 Attention 变体的“质量”维度

- 当前证据：笔记 37 明确写出边界——“随机小模型的计时也没有回答模型质量、检索能力或训练效果是否更好”（`笔记37:1176`），并在 16.6 节列出未完成项（`笔记37:1182-1188`）。
- 待确认的具体问题：Linear / Gated Delta 相对 GQA 的**混叠代价**（笔记 36:200-229 已给出混叠的构造例子）在真实任务上有多大？固定状态模型在“需要精确回溯”的任务上会不会系统性失败？
- 为什么值得确认：当前四架构对照只有速度与 Cache 字节两维；如果质量维度一直空着，S1 之后的所有架构取舍（roadmap 第六阶段的 V4 Pro vs Flash 四问）都会缺一条腿。

### 3.5 采样策略族与解码分布

- 当前证据：`src/squid/generate/engine.py:119-141` 只有 temperature + top-k；笔记 21 明确记“当前只实现贪心投机，不支持 temperature / top-k / top-p 的严格分布保持”（`笔记21:987`），且所有评估与基准都用 `temperature=0.0`。
- 待确认的具体问题：top-p（核采样）与 top-k 在**截断顺序与归一化位置**上的差别是什么？重复惩罚在什么位置介入才不会破坏分布？
- 为什么值得确认：这是第四节候选 2 的直接前置。

### 3.6 数据工程中的去重与配比

- 当前证据：`roadmap.md:156` 把“GB 级实测、多源语料配比、MinHash 近似去重”明确列为“不作为当前阻塞项”；笔记 18 把 MinHash 列为后续选修。
- 待确认的具体问题：为什么 MinHash 适合近似去重（而非精确哈希）？小语料（`117,890` 训练 token 量级）上去重的收益是否本来就接近零？
- 为什么值得确认：这一项在 roadmap 里已是**已规划、未实现**，本节只记录“理解深度未验证”，不列入第四节。

## 四、候选认知盲区

筛选原则：必须是**行业通用基础**（不是某个模型的私有技巧）、与已写代码或笔记**有明确相邻关系**、且能设计一个**可自测的最小问题**。已规划未实现的项目（分布式、Serving、长上下文、数据去重）不在此列，见第五节。

### 候选盲区 1：权重初始化与门控/路由的初始语义

- 一句话解释：模型训练开始时各层权重与门控的数值设定，决定了训练初期的信号尺度、状态衰减速度与路由分布，是训练能否稳定起步的前提。
- 为什么属于行业通用基础：从 GPT-2 的 `std=0.02` 到随深度缩放的残差初始化，再到门控/路由层的偏置初始化，属于所有从零训练或大幅改动结构的工作都要面对的问题，与具体模型无关。
- 与现有能力的关系：
  - `llm-backlog.md:105-171` 已经把“层间尺度由权重初始化负责”写清楚，并做过 pre-LN 12 层实测，但该条被标为**未完成的回炉待办**；
  - 代码侧全仓库无自定义初始化（仅 `src/squid/model/lora.py:13` 一处 `kaiming_uniform_`）；
  - V5 的门控直接吃默认初始化：`gated_delta.py:201-206` 用 `sigmoid(alpha_proj(x))` / `sigmoid(beta_proj(x))`，默认 `nn.Linear` 初始化下 x≈0 时 **alpha ≈ beta ≈ 0.5**；
  - MoE router 同样是默认初始化（`moe_sparse.py:44`），初始路由接近均匀。
- 可能造成的限制：
  - `alpha ≈ 0.5` 意味着 Gated Delta 的状态在训练第 0 步就**每 token 衰减一半**，有效记忆长度只有 1～2 个 token。此时跑出来的 5 步 / 50 步 smoke（`tests/train/test_v5_training_smoke.py:262-329`、`scripts/v5_mtp_smoke_checkpoint.py`）证明的是“能收敛”，不是“Delta 机制在起作用”；
  - V5 默认 `n_layers=28`（`v5_forge/gpt.py:27`），而笔记里的尺度实测是 12 层；层数翻倍后残差流尺度、warmup 需求都会变；
  - 后续 M7 个人语料 midtrain（roadmap `m7`，尚未开始）会在真实层数上训练，届时初始化问题会直接变成训练稳定性问题。
- 当前证据：只能证明**未系统接触**——仓库无实现、llm 笔记无 Xavier / Kaiming / 残差缩放讨论。但 `llm-backlog.md:128, 145` 说明“知道存在这件事”，所以不是“完全不知道”，而是**知道名词、未建立定量模型**。
- 判断类型：事实（仓库无实现、笔记无系统讨论）＋ 推断（alpha≈0.5 的后果）。
- 置信度：**高**（未系统接触）／**中**（理解缺口程度）。理由：代码与笔记两侧都能直接验证“无”；但作者在 backlog 里已写出正确的归因，说明缺口更可能在定量与工程化，而不是概念。
- 最小自测问题或小例子：
  1. 用 `V5GatedDeltaAttention` 默认初始化，喂一个全零输入，`alpha` 的实际数值是多少？把 `alpha_proj.bias` 手动设为 `logit(0.99)` 后，同一输入的 `alpha` 变成多少？
  2. 令 `S` 为单位阵、`v` 为全 1、`beta=1`、`k` 为 L2 归一化后的 `[1,0]`，在 `alpha=0.5` 与 `alpha=0.99` 下各跑 5 个 token，最后一层的 `S` 范数分别还剩多少？
  3. 若把残差分支输出方差固定为 `σ²`，28 层两条支路的残差流 std 约等于多少？与你笔记里 12 层的 `≈2.0` 相比是多少？
- 建议处理：**进入主线**（成本极低，且直接决定 S1-D / S1-E 的 smoke 结论是否可信）。

### 候选盲区 2：解码分布语义与“分布保持”的投机接受准则

- 一句话解释：温度、top-k、top-p 等采样改变了输出分布；而投机解码要在非贪心下仍输出**与目标模型完全相同的分布**，必须改用拒绝采样式的接受准则，而不是逐 token 比相等。
- 为什么属于行业通用基础：采样族是所有生成系统的通用接口；投机解码的“分布保持”是该技术的正确性前提（不是可选优化），属于该领域的公共知识。
- 与现有能力的关系：
  - `src/squid/generate/engine.py:119-141` 只实现 temperature + top-k，**先 top-k 截断再除温度**；
  - `src/squid/generate/speculative.py:10-43` 的 `verify_greedy_draft` 逐 token 判等，`mtp_decode.py:71` 用 `torch.equal(a_prime, b)`；
  - 笔记 21 已自己写下“不支持 temperature / top-k / top-p 的严格分布保持”（`笔记21:987`）；
  - 全部评估与基准走 `temperature=0.0`（`scripts/v5_generation_benchmark.py:156`、`v5_mtp_acceptance_probe.py:46-52`）。
- 可能造成的限制：
  - 他们的 paired bootstrap 置信区间（`src/squid/eval/bootstrap.py:90-152`）目前只覆盖 **case 抽样方差**；一旦解码引入随机性，“同一模型同一 case 两次结果不同”会成为新的方差来源，而现有 CI 口径不会自动覆盖它；
  - MTP 的接受率结论（`HANDOFF.md:96-97`：3 轮 2 接受）只在贪心下成立；换成采样后接受准则本身要重写，现有 `truncate_cache` 回滚逻辑（`mtp_decode.py:11-16`）也要重新验证；
  - roadmap 的 S8（草稿—验证链路可验证、可对照）会直接踩到这个问题。
- 当前证据：**部分未接触 + 明确的理解缺口**。`笔记21:987` 说明作者已经知道“贪心投机不支持采样”，但没有证据表明他理解“为什么必须换成拒绝采样准则”。
- 判断类型：事实（代码只有贪心路径）＋ 推断（CI 口径的方差来源）。
- 置信度：**高**（未实现）／**中**（理解缺口）。理由：笔记 21 主动写出了限制，说明不是没遇到过；但笔记中 top-p、重复惩罚、beam search 在 llm 目录零命中，公式层面没有记录。
- 最小自测问题或小例子：
  1. 目标模型在某个位置给出 `p(b) = 0.7`、`p(c) = 0.3`，草稿模型给出 `q(b) = 0.4`、`q(c) = 0.6`。若草稿采出 `b`，贪心判等法在 `temperature>0` 下会接受还是拒绝？若要保证最终分布等于 `p`，接受概率应是多少？
  2. 在 `sample_next` 里，如果把“除以 temperature”提到 top-k 截断之前，`temperature < 1` 时被截掉的 token 集合会变大还是变小？为什么？
  3. 用同一批 32 个 case、`temperature=0.8`，同一模型跑两次，胜率差多少？现有 `paired_bootstrap` 的 CI 会不会因此变宽？
- 建议处理：**进入主线**（不必立刻实现 top-p；先能把上面三个问题说清，就能避免把贪心结论外推到采样场景）。

### 候选盲区 3：多损失 / 深层的训练稳定性诊断

- 一句话解释：训练出现 loss 突增、发散或 NaN 时，需要一套按层、按损失项、按数值精度定位原因的排查顺序，而不是靠调学习率试。
- 为什么属于行业通用基础：loss spike 与数值不稳定是所有大规模训练的常见故障，诊断方法（梯度范数分布、逐项损失归因、精度回退二分）与具体模型无关。
- 与现有能力的关系：
  - 已经具备零件：`torch.nn.utils.clip_grad_norm_` 出现在 `train/sft.py:31`、`scripts/i4_dpo_train.py:214`、`scripts/i4_grpo_one_update.py:135`、`tests/train/test_v5_training_smoke.py:65`；DPO / GRPO 脚本**记录了裁剪前的 grad norm**；
  - 已经做过一次精度故障定位（FP16 下 RMSNorm 平方溢出，笔记 21）；
  - 但没有跨层 / 跨损失项的归因工具，smoke 测试只断言“有限且下降”（`tests/train/test_v5_training_smoke.py:311-312`）。
- 可能造成的限制：
  - V5 的三损失组合（`scripts/v5_mtp_smoke_checkpoint.py:61`）在 28 层、bf16 下正是 spike 的高发区；
  - 现在如果出现发散，只能看到“total loss 变差”，无法区分是 aux 主导、mtp 主导、路由塌缩还是精度问题；
  - roadmap S5 的“分布式训练与训练稳定性”是**已规划未实现**，但其规划文本偏向分布式（`roadmap.md:609`），单卡稳定性诊断并不在规划内。
- 当前证据：**未接触**（无 loss spike / 发散排查专题；无逐层梯度统计代码）。
- 判断类型：事实（无相关代码与笔记专题）＋ 推断（多损失组合的风险）。
- 置信度：**中**。理由：零件齐全（裁剪、grad norm 记录、精度故障经验），说明不是完全空白；缺的是成体系的诊断流程，而这类流程是否在作者脑中，仓库无法证明。
- 最小自测问题或小例子：
  1. 对 `total = task + 0.1·mtp + 0.01·aux` 分别 backward 三项，各自的 `‖∇task‖`、`‖∇mtp‖`、`‖∇aux‖`（对 router 参数与对主干参数分别算）是多少？哪一项在第 0 步就主导？
  2. 如果把 `aux` 系数从 `0.01` 提到 `1.0`，跑 50 步，`assignment_fractions` 会更均匀还是更不均匀？为什么“更均匀”未必是好事？
  3. 训练中途某层输出出现 `inf`，你会按什么顺序排查（精度、lr、裁剪、初始化、损失项）？每一步要看到什么数字才能排除？
- 建议处理：**后续候选**（等 S1-D / S1-E 出现真实训练需求时进入；当前 smoke 规模小，收益有限）。

### 候选盲区 4：KV Cache 的“分配问题”视角

- 一句话解释：当前每步用 `torch.cat` 把新 K/V 拼到旧 Cache 上，等于每生成一个 token 就重新分配并复制整段历史；缓存的**内存行为**（重分配、碎片、复制带宽）本身就是性能的一部分，不只是“存了多少字节”。
- 为什么属于行业通用基础：从“每步重分配”到“预留缓冲区”再到“分页管理”，是所有自回归推理系统都要走的路；理解它才能解释为什么 PagedAttention 这类方案解决的是分配与碎片问题，而不只是省内存。
- 与现有能力的关系：
  - 代码事实：`v1_gpt/layers.py:45-46`、`v3_modern/layers.py:169-170`、`v5_forge/attention/attention.py:104-105` 都是 `torch.cat([past, new], dim=2)`；`speculative.py:103-104` 的 `truncate_past_kv` 还带 `.clone()`，每轮回滚都会整份复制；
  - 他们已经测量了 Cache 字节（`generate/benchmark.py:15-25`）并在笔记 36/37 给出四架构对照表（笔记 37:1160-1167）；
  - 笔记 37 的结论是“当前总耗时不能只用 Big-O 或 Cache 大小解释，还强烈依赖设备上的矩阵算子、循环与调度开销”（`笔记37:1269`）——这个判断是对的，但**没有把 `cat` 重分配单列为一个开销来源**。
- 可能造成的限制：
  - 笔记 36/37 里 Linear / Gated Delta 的 Decode TPS 优势（笔记 37:1146-1147、1205-1206）是在“每步重分配”的 Cache 上测得的；不把重分配成本单独拆出来，就无法判断这个优势来自状态固定，还是来自“KV 变短后复制量变小”；
  - roadmap S7 规划了 Paged KV Cache（`roadmap.md:659`），若不理解分配问题，它会看起来像“省内存的技巧”，而不是“解决碎片与复制”；
  - `truncate_past_kv` 的 `.clone()` 注释（`speculative.py:103`）说明作者已意识到切片视图会钉住旧 Cache，但只解决了“释放”，没解决“复制”。
- 当前证据：**已接触但未单列**。有代码、有测量、有正确的整体结论，但没有把“分配/复制”作为独立成本项分析。
- 判断类型：事实（代码形态）＋ 推断（对测量结论的影响）。
- 置信度：**中**。理由：Cache 字节、TTFT、TPS 都已测量，说明作者关心资源账本；但“分配行为”这一维度在两仓库中都没有出现，可能只是没往这个方向想。
- 最小自测问题或小例子：
  1. 预分配一个 `(B, H, context_length, D)` 的缓冲区，每步写入而不是 `cat`，在 512 token prompt、16 新 token 下，Decode TPS 相差多少？
  2. `torch.cat` 每步的复制量是多少字节？512 token 时单步复制量与一次 attention 计算的 FLOPs 之比（算术强度）大约是多少？用笔记 32 的 Roofline 口径判断它是带宽受限还是计算受限。
  3. `truncate_past_kv` 的 `.clone()` 在投机解码里每轮发生几次？一次回滚要复制多少字节？
- 建议处理：**后续候选**（S0-E 回填四架构基线时顺手做第 1 问即可；不必现在展开）。

### 候选盲区 5：MoE 路由塌缩与专家利用率的可观测性

- 一句话解释：负载均衡辅助损失只提供“往均匀推”的梯度，**不保证**不塌缩；需要独立观测专家分配分布、token 丢弃与路由熵，才能判断路由是否健康。
- 为什么属于行业通用基础：路由塌缩、专家利用率不均、token dropping 是所有 MoE 训练与部署的共同问题，与具体模型无关。
- 与现有能力的关系：
  - 已实现：`src/squid/model/v5_forge/moe/moe_metrics.py:3-45` 的 `moe_router_stats` 返回 `assignment_counts` / `assignment_fractions` / `mean_router_probs`，并正确处理了“只有 `mean_router_probs` 保留梯度”；
  - 已接线：`tests/train/test_v5_training_smoke.py:54-60`、`scripts/v5_mtp_smoke_checkpoint.py:53-59` 都在总损失里加了 `0.01·aux`；
  - 但 smoke 测试只断言 `assignment_fractions.sum() == 1` 与 `mean_router_probs.sum() == 1`（`tests/train/test_v5_training_smoke.py:97-104`），**没有断言分布是否均衡**，也没有记录训练过程中的分配演化。
- 可能造成的限制：
  - “aux loss 稳定在 1.05 附近”（`HANDOFF.md:81-86`）只能说明没有爆炸，不能说明路由健康；`aux` 接近 1 本身就是“接近均匀”的弱证据，但单看一个标量无法区分“均匀”与“振荡”；
  - roadmap S6 规划了专家并行与 Capacity Factor（`roadmap.md:639`），届时“分配不均 → 通信与负载问题”会直接出现，而当前没有诊断口径；
  - roadmap 第六阶段的“路由塌缩”验收（`roadmap.md:1007`）需要的就是这套观测。
- 当前证据：**已实现度量、缺诊断口径**。
- 判断类型：事实（测试只查归一化）＋ 推断（aux 标量的信息量不足）。
- 置信度：**中**。理由：度量函数已经写对且带梯度路径测试，说明理解不浅；缺的是“用它诊断什么”，这更像未展开而非误解。
- 最小自测问题或小例子：
  1. 把 `aux` 系数设为 0，训练 200 步，`assignment_fractions` 会变成什么样？此时 `aux` 的数值是多少（提示：完全塌缩时 `aux` 反而可能很大）？
  2. `aux = 1.0` 与 `aux = 1.05` 分别对应什么样的分配分布？能否构造一个“`aux` 数值相同但分配完全不同”的例子？
  3. 如果某个专家的 `assignment_fraction` 长期为 0，它的参数还会更新吗？`mean_router_probs` 呢？
- 建议处理：**后续候选**（S1-A 已验收，此项可在 S4 稀疏架构或 S6 专家并行前补）。

### 候选盲区 6：AdamW 更新幅度的定量模型

- 一句话解释：把“单步参数实际移动多远”写成 `Δw ≈ lr · m̂ / (√v̂ + ε)`，并用它统一解释 warmup、学习率量级、梯度裁剪与 weight decay 的作用边界。
- 为什么属于行业通用基础：Adam/AdamW 是当前几乎所有 LLM 训练的默认优化器，其更新规则是公共知识；不建立这个模型，调参只能靠试。
- 与现有能力的关系：
  - 已有定性结论：weight decay 的“比例税”（`笔记05:83`）；梯度裁剪对 Adam 不敏感（`笔记25:333-350`）；LoRA 的 lr 要比全参大 1～2 个数量级（笔记 07-3）；warmup 平方 bug 导致“全程低 lr”（`笔记07-3:31-38`）；
  - 已有定量零件：`train/common.py:63-74` 的 warmup + cosine；`scripts/sft_train.py:88` 的 `weight_decay=0.1`；
  - 但没有一处把 `β₁/β₂/ε` 的含义、decoupled weight decay 与 L2 正则的差别、以及 `m̂/√v̂` 的量级写出来。
- 可能造成的限制：
  - 四条经验目前是四条独立结论；下一次遇到“loss 不降 / 行为不变”时，仍然要重新试；
  - DPO 用 `lr=1e-7` 得到“行为正确数 29/32，没有超过原始模型的 30/32”（笔记 27 记录的结论）这一现象，用更新幅度模型可以先验判断“更新太小”还是“方向不对”，而现在只能事后解释。
- 当前证据：**已接触定性、未建立定量模型**。
- 判断类型：事实（笔记有定性结论、无定量推导）。
- 置信度：**中**。理由：笔记 25 的那段分析说明作者已经在往这个方向想；缺的是把 `β`、`ε`、decoupled 三件事说清。
- 最小自测问题或小例子：
  1. `β₂ = 0.999` 时，`v̂` 的有效记忆窗口约是多少步？warmup 步数取 `0.1 × total_steps` 与这个窗口相比是长还是短？
  2. `weight_decay=0.1`、`lr=3e-4`，无梯度时单步衰减比例是多少？与笔记 05 里的 `(1 − lr × wd)` 是否一致？
  3. 梯度整体放大 100 倍后被裁剪到 `max_norm=1.0`，Adam 的 `m̂/√v̂` 会变多少？为什么 `ε` 的大小在梯度极小时才重要？
- 建议处理：**后续候选**（成本低，但优先级低于候选 1、2）。

### 候选盲区 7：DPO 相对“PPO + reward model”放弃了什么

- 一句话解释：DPO 把偏好学习改写成对策略与参考模型 logprob 差的分类损失，从而**不需要显式 reward model、不需要在线采样**；代价是失去了探索与在线分布适配。
- 为什么属于行业通用基础：RLHF 的两条路线（PPO + RM、DPO 及其变体）是后训练领域的公共框架；理解取舍才能判断什么时候该用哪条。
- 与现有能力的关系：
  - 已亲手实现 DPO（`scripts/i4_dpo_train.py:57-103`）与序列级 GRPO（`scripts/i4_grpo_one_update.py:16-49`）；
  - `scripts/i4_dpo_train.py:285` 自己写下边界：“仅验证 DPO 小批量训练链路，**不代表行为已经改善**”；
  - `scripts/i4_grpo_one_update.py:204` 明确 `"reference_kl": False`；
  - 笔记 27 记录的 DPO 结果是 val loss 从 0.628 降到 0.156、score 从 1.38 升到 22.81，但行为正确数没有超过原始模型。
- 可能造成的限制：
  - “loss 降了、score 升了、行为没变好”是 DPO 的已知失效模式（离线数据 + 无探索 + 参考模型约束）；没有 PPO/RM 的对照框架，容易把它归因为“数据不够”或“训练步数不够”，而不会想到“这条路线本身放弃了什么”；
  - roadmap 第六阶段规划了 RLVR、自我评价奖励（`roadmap.md:896-897`），那条路线会重新碰到 reward 与探索的问题。
- 当前证据：**未接触**。两仓库中 RLHF / PPO / reward model 在 llm 笔记零命中（仅 roadmap 与读书笔记出现）。
- 判断类型：事实（未接触）＋ 推断（对已有实验结论的解释力）。
- 置信度：**中**。理由：作者已实现 DPO 与 GRPO，说明偏好优化的核心语义不陌生；缺的是“与 PPO+RM 的取舍对照”这一层，属于框架性而非实现性缺口。
- 最小自测问题或小例子：
  1. DPO 的 `score` 在 `π = π_ref` 时等于多少？为什么这意味着“训练起点 loss 恒为 `ln 2`”？
  2. 如果偏好数据里的 `rejected` 是模型自己几乎不会生成的文本，DPO 的梯度会推它更不可能生成——这对模型行为有什么影响？PPO + RM 在同样数据下会怎样？
  3. `"reference_kl": False`（`i4_grpo_one_update.py:204`）在多轮更新后会带来什么风险？把 KL 项加回来的话，损失该怎么写？
- 建议处理：**后续候选**（不必实现 PPO；能说清上面三问即可，且它会反过来解释 I4 的实验结论）。

## 五、当前不需要补的内容

以下方向在行业里确实存在，但当前投入产出比低，或已在 roadmap 中有明确位置。列出是为了**防止路线无限膨胀**。

| 方向 | 当前不值得立即投入的原因 |
| --- | --- |
| 分布式训练细节（DDP / All-Reduce / FSDP / ZeRO / TP / PP / CP） | 已在 roadmap S5 完整规划（`roadmap.md:609`），且当前实验规模是单卡小模型；在没有多卡需求前学这些，只会变成名词积累。 |
| PagedAttention / Continuous Batching / 调度器实现 | 已在 roadmap S7 规划（`roadmap.md:659`），且 `content/inference-systems/` 明确“尚无实现”。在 Squid-Serving 开工前学调度细节，缺少可验证载体。 |
| 长上下文外推（YaRN / 位置插值 / DSA / Hybrid Attention） | 已在 roadmap S3.5 标为**选修**（`roadmap.md:571`）；当前所有实验 `context_length` 为 8～1024，长度外推没有用武之地。 |
| AWQ / GPTQ / group-wise 量化 / 校准集 / QAT | 笔记 21 已明确列为未完成，但 INT8/INT4 教学实现已经得出关键结论——“没有融合低精度 kernel 时，额外开销超过存储与带宽收益”（`笔记21:900`）。再深入会变成 kernel 工程，而不是认知问题。 |
| Beam search | 教学价值低、生产中基本被采样取代；且与当前的贪心基线 / 投机解码主线没有交集。 |
| 知识蒸馏（teacher-student） | 当前主线是“手搓架构 + 推理系统”，蒸馏属于能力形成阶段（roadmap 第六阶段）的议题；且它与已有的 SFT / 偏好优化主线不冲突，可以等需要时再进。 |
| 完整 RLHF 链路（reward model 训练 + PPO 实现） | 与候选盲区 7 不矛盾：**需要能说清 DPO 相对它放弃了什么**（概念层面），但**不需要现在就实现**。实现价值远低于说清取舍。 |
| 多模态 | roadmap 已明确“保持选修，不为补清单改变当前主线”（`roadmap.md:902`）。 |
| 扩层后训练（Block Expansion / Net2Net / LLaMA Pro / SOLAR） | roadmap 已标为“后续选修，不阻塞主线”（`roadmap.md:901`）。 |
| FP8 / FP4 kernel、昇腾 / CANN 适配、27B 单卡验收 | roadmap 第四阶段规划（`roadmap.md:756-805`），且依赖硬件到位；在 0.6B 探雷之前学这些没有落点。 |
| 训练数据去重（MinHash）与多源配比 | roadmap I1 已把它列为“不作为当前阻塞项”（`roadmap.md:156`）；当前语料规模（约 11.8 万训练 token）下去重收益接近零。 |

## 六、待本人确认的问题

这些问题都能落到具体计算、形状、状态或训练/推理语义上。**请先自己回答，再对照代码**；回答不上来的那一条，才是真正的盲区。

1. **门控初始值**：用默认初始化构造 `V5GatedDeltaAttention`，输入全零张量，`alpha` 与 `beta` 的数值各是多少？把 `alpha_proj.bias` 改成 `logit(0.99)` 之后，5 个 token 之后状态 `S` 的范数是变大还是变小？（对应候选 1）

2. **残差流尺度**：若每个残差分支输出的方差固定为 `σ²`，28 层、每层两条支路，残差流 std 约等于多少？与你 `llm-backlog.md` 里 12 层的实测 `≈2.0` 相比是更大还是更小？（对应候选 1）

3. **采样与投机**：目标模型在某个位置 `p(b)=0.7, p(c)=0.3`，草稿模型 `q(b)=0.4, q(c)=0.6`，草稿采出 `b`。在 `temperature>0` 下，`verify_greedy_draft` 会接受还是拒绝？要保证输出分布等于 `p`，接受概率应写成什么？（对应候选 2）

4. **top-k 与温度的顺序**：把 `sample_next`（`generate/engine.py:119-141`）里的“除以 temperature”提到 top-k 截断之前，`temperature=0.5` 时被截掉的 token 会变多还是变少？为什么？（对应候选 2）

5. **多损失归因**：对 `total = task + 0.1·mtp + 0.01·aux` 分别 backward，三项对 router 参数与对主干参数的梯度范数各是多少？第 0 步时哪一项主导？（对应候选 3）

6. **Cache 重分配**：512 token prompt、16 新 token、单请求下，`torch.cat` 每步复制多少字节？与一次 attention 的 FLOPs 相比，它的算术强度落在笔记 32 的 Roofline 哪一侧？（对应候选 4）

7. **路由健康度**：`aux` 系数设为 0 训练 200 步后，`assignment_fractions` 会变成什么样？此时 `aux` 的数值是大还是小？为什么“`aux` 数值小”不能推出“路由均衡”？（对应候选 5）

8. **AdamW 更新量**：`β₂=0.999` 时 `v̂` 的有效记忆窗口约多少步？`warmup_steps = 0.1 × total_steps` 相对这个窗口是长还是短？（对应候选 6）

9. **DPO 起点**：`π = π_ref` 时 DPO 的 `score` 与 loss 分别是多少？为什么这决定了“训练前 loss 一定是同一个常数”？（对应候选 7）

10. **自证边界**：以上 1～9 题中，哪几题你其实早就知道答案、只是没写进仓库？哪几题是第一次意识到需要想？哪几题是“知道名词但说不出计算过程”？

## 七、本模型判断的局限与可能的误判

### 7.1 可能把“未实现”误判为“未理解”

- **权重初始化（候选 1）**：仓库没有自定义初始化，可能只是因为“加载 Qwen 预训练权重”这条主线下初始化用不上，而不是不懂。`llm-backlog.md:128, 145` 已经证明作者知道 `std=0.02` 与“层间尺度由初始化负责”。
- **采样（候选 2）**：全部评估用 `temperature=0` 可能是**刻意的口径选择**（贪心可复现，便于做回归与 CI），而不是不会用采样。笔记 21 已经主动写下了这个限制。
- **分布式、Serving、长上下文、量化进阶（第五节）**：这些在 roadmap 里都有明确位置，属于“已规划、未实现”，不能算盲区。
- **MTP 多深度、Linear 的分块并行 Prefill、MLA 矩阵吸收**：作者在源码与笔记里都明确写了“未实现 / 采纳率未知 / 需实测”，属于**有意识的边界**，不是不知道。

### 7.2 可能受模型自身训练偏好影响

- 本模型倾向于把“训练动力学 / 优化器内部 / 数值稳定性”列为高价值项，因为这类话题在公开资料里被反复强调；但对**当前实际规模**（2～4 层 smoke、8～1024 上下文、单卡）而言，这些问题的紧迫性可能被高估。候选 3、6 因此标为“后续候选”。
- 本模型也倾向于把“数学严格性”当成理解深度的代理。笔记 37 显示作者会用标量例子 + 形状推演建立理解，这与本模型的偏好一致，因此本模型可能**高估**了“能推公式＝已掌握工程语义”。
- 本模型无法评估 `content/ai/`、`content/craft/` 等未读目录里的观点，那些内容可能已经覆盖了本文列出的某些盲区。

### 7.3 最需要本人通过代码或实验复核的结论

1. “V5 门控在默认初始化下 alpha≈0.5”——需要实际打印数值确认（本模型只读了 `gated_delta.py:201-206` 的代码形态，未运行）。
2. “笔记 36/37 的 Decode TPS 优势可能受 Cache 重分配影响”——这是推断，需要用预分配缓冲区实测对照。
3. “`aux` 标量不足以判断路由健康”——需要构造反例验证。
4. 第三节列出的“已接触但深度待确认”全部是**证据不足**，不是结论；最可靠的验证方式是第六节的 10 个问题。
5. 本文引用的所有性能与 loss 数字都来自笔记与 `HANDOFF.md` 的转述，**未独立运行复核**。

## 八、证据索引

### 8.1 源码（`/Users/lv/lv_repo/squid-llms`，commit `ebdfea4`）

**模型架构**
- `src/squid/model/v1_gpt/layers.py`（MHA / FFN / LayerNorm / TransformerBlock，含 KV Cache 与掩码偏移）
- `src/squid/model/v1_gpt/gpt.py`
- `src/squid/model/v2_rope/rope.py`、`layers.py`、`gpt.py`
- `src/squid/model/v3_modern/layers.py`（RMSNorm / SwiGLU / GQA / SDPA 切换）、`gpt.py`（权重绑定、激活重计算）
- `src/squid/model/v4_qwen3/layers.py`（QK RMSNorm）、`gpt.py`、`rope.py`
- `src/squid/model/v5_forge/gpt.py`、`block.py`、`rope.py`、`moe_params.py`
- `src/squid/model/v5_forge/attention/attention.py`、`mla.py`、`mla_attention.py`、`linear_attention.py`、`gated_delta.py`
- `src/squid/model/v5_forge/moe/moe.py`、`moe_sparse.py`、`moe_metrics.py`
- `src/squid/model/v5_forge/mtp/mtp.py`、`mtp_decode.py`
- `src/squid/model/lora.py`

**训练与优化**
- `src/squid/train/common.py`、`pretrain.py`、`sft.py`、`classify.py`
- `scripts/sft_train.py`、`i4_dpo_train.py`、`i4_grpo_one_update.py`、`v5_mtp_smoke_checkpoint.py`、`scaling_budget.py`
- `scripts/train_fp16_baseline.py`、`train_bf16_baseline.py`、`train_checkpointing_fp32.py`、`train_sdpa_fp32_baseline.py`、`i2_environment_probe.py`（仅关键词检索）

**推理、生成与 Cache**
- `src/squid/generate/engine.py`、`text.py`、`speculative.py`、`benchmark.py`
- `src/squid/quantize/linear.py`、`int4.py`、`weight.py`（未逐行读）
- `src/squid/data/chat_sft.py`、`memmap_dataset.py`、`instruct.py`（未逐行读）
- `scripts/v5_generation_benchmark.py`、`v5_mtp_acceptance_probe.py`、`evaluate_memmap_bpb.py`

**评估**
- `src/squid/eval/bootstrap.py`、`pairwise.py`、`judge.py`、`mcq.py`、`arithmetic.py`
- `scripts/i5_*.py`（仅文件清单）

**分词器与权重加载**
- `src/squid/tokenizer/bpe.py`
- `src/squid/checkpoints/qwen3.py`、`store.py`（仅检索命中）

**测试**
- `tests/attention/test_v5_gated_delta.py`（逐行读）
- `tests/{train,eval,generate,benchmark,quantization,moe,mtp,model}/`（仅文件清单）

**文档**
- `AGENTS.md`、`README.md`、`HANDOFF.md`

### 8.2 笔记（`/Users/lv/lv_repo/lv_blog`，commit `fa188d6` + 工作区修改）

**全文读取**
- `content/llm-backlog.md`
- `content/llm/手搓LLM笔记36-V5-Forge-Linear-Attention.md`
- `content/llm/手搓LLM笔记37-V5-Forge-Gated-DeltaNet.md`（工作区有未提交修改）

**结构与状态读取**
- `content/roadmap.md`（1010 行；里程碑标记行 51–964；工作区有未提交修改）

**关键词检索命中（带行号引用）**
- `content/llm/手搓LLM笔记21-I3推理基线.md`（:82, :987, :900）
- `content/llm/手搓LLM笔记32-S0性能基线与显存账本.md`（:215, :250, :305-341, :486-541）
- `content/llm/手搓LLM笔记25-I4-DPO偏好优化.md`（:261, :333-350）
- `content/llm/手搓LLM笔记27-I5评估校准与回归基准自动化.md`（:34, :261-290, :493-501）
- `content/llm/手搓LLM笔记05-预训练与生成.md`（:83）
- `content/llm/手搓LLM笔记07-3-LoRA剂量实验.md`（:31-38）

**仅文件清单 / 主题检索（未逐行引用）**
- `content/llm/` 其余笔记（含 33 / 34 / 35 等）
- `content/inference-systems/`、`content/experiments/`、`content/proposals/`、`content/reading/`、`content/source/`

### 8.3 未读取

- `content/ai/`、`content/craft/`、`content/scan-skill/`、`content/incident-skill/`、`content/diy-llm/`、`content/nanochat/`、`content/proposal.md`
- `squid-llms/data/` 下的全部权重、token store 与报告 JSON
- `squid-llms` 中 `scripts/` 的多数 `i6_*` 与 `i3_*` 脚本（仅关键词检索）
