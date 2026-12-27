+++
title = "手搓世界 · Squid 实现导图"
subtitle = "从第一个 Token 到能交付任务的 Agent"
motto = "主干先行，局部进化，持续验收"
slug = "roadmap"
aliases = ["/llm/lvchat-roadmap/", "/nanochat/lvchat-roadmap/"]
date = 2026-10-19T19:10:00+08:00
lastmod = 2026-12-28T00:54:58+08:00
draft = false
series = "llm"
hiddenInRss = true
ShowBreadCrumbs = false
ShowPostNavLinks = false
tags = ["LLM", "nanochat", "lvchat", "diy-llm", "AI-Infra", "学习笔记"]
summary = "九个阶段，从手搓 LLM 到多模型协作。前两阶段已收官，I6 未见缺陷修复仍待复验。当前在第三阶段用 Squid-Serving 做推理系统，S0、S2 施工中，S1 已验收（1/11）。第四阶段规划手搓 Squid-Training（0/10），两阶段都从单卡走到单机多卡和多机实测，分别验证线上请求与训练作业的故障恢复，再做异构适配。第五阶段单独研究强化学习（Squid-RL）。第六至第九阶段依次研究后训练与能力形成、Agent 运行时、信息检索、长期记忆与多模型协作。"
[cover]
    image = "covers/lvchat-roadmap.jpg"
    alt = "手搓世界 · Squid 实现导图"
    hiddenInSingle = true
    hiddenInList = true
+++

{{< roadmap_overview
    north_star="给我一个真实问题、明确的质量要求和有限的预算，我能否从模型训练、推理部署到工具协作，亲手搭出一套能交付结果的系统？每一步都留下可复现的对照，讲清能力、成本和适用边界。"
    north_star_evolution="第一阶段｜手搓可对话模型::done::以纯 PyTorch 手搓模型、训练与推理链路，交付一个可对话的 355M 模型，并打通从数据到 WebUI 的完整闭环。::https://github.com/lvxinrong/lv_llms | 第二阶段｜手搓现代架构与白盒实验体系::closed::在手搓主干上实现 RoPE、RMSNorm、SwiGLU、GQA 等现代结构，承接 Qwen2.5 / Qwen3 权重，并补齐数据、训练、推理、后训练与评估链路，形成可复现、可对照、可解释的白盒实验体系。I6 真实 Defects4J 稳定最小修复目标留待后续复入，不影响第二阶段施工收官。::https://github.com/lvxinrong/squid-llms | 第三阶段｜Squid-Serving · 手搓推理引擎::active::从单请求、组批走到单机多卡和多机推理。固定流量比较副本与切分，实测跨机通信、尾延迟和故障切流，再验证异构设备池的容量与成本。::https://github.com/lvxinrong/squid-serving | 第四阶段｜Squid-Training · 手搓训练框架::planning::从一次参数更新走到单机多卡和多机训练。对齐分片与梯度，演练节点失联和集群恢复，再做异构迁移与作业调度，最后把权重交给推理引擎。 | 第五阶段｜Squid-RL · 强化学习理论与系统::planning::一次尝试结束后，模型怎样根据得到的奖励调整下一次选择？ | 第六阶段｜后训练与模型能力形成::planning::重试 I6 的未见缺陷，分开测量训练、上下文与工具对修复的贡献。 | 第七阶段｜Skill 工程与可审计 Agent Runtime::planning::用系统扫描和生产排查验证工具执行、权限、审计与恢复。 | 第八阶段｜信息检索与表示学习::planning::从博客原文建立检索基线，逐步区分索引、召回、排序、上下文与生成的误差。 | 第九阶段｜长期记忆、多模型协作与 Agent 产品化::planning::用长期交互和软件交付两个场景，比较单模型与团队的质量、成本和人工介入。"
    phases="phase-01::STAGE 01 · 第一阶段::从零手搓 LLM::done::2026.10.13 → 2026.11.04 (M0～M6 已完成) | phase-02::STAGE 02 · 第二阶段::现代架构与模型承接::done::2026.11.04 → 2026.11.27 · I0～I6 施工收官 (I6 真实修复未验收、暂缓待复入) | phase-03::STAGE 03 · 第三阶段::Squid-Serving · 分布式推理系统::active::S0～S10 · S0、S2 施工中 · S1 已验收 · 1/11 | phase-04::STAGE 04 · 第四阶段::Squid-Training · 分布式训练框架::planning::TR0～TR9 · 规划中 · 0/10 | phase-05::STAGE 05 · 第五阶段::Squid-RL · 强化学习理论与系统::planning::学习内容待定 | phase-06::STAGE 06 · 第六阶段::后训练与模型能力形成::planning::T0～T9 · Java 修复与能力迁移 | phase-07::STAGE 07 · 第七阶段::Skill 工程与可审计 Agent Runtime::planning::R0～R9 · 可靠执行与故障恢复 | phase-08::STAGE 08 · 第八阶段::信息检索与表示学习::planning::IR-0～IR-9 · 从倒排索引到 RAG 验收 | phase-09::STAGE 09 · 第九阶段::长期记忆、多模型协作与 Agent 产品化::planning::A0～A8 / B0～B8 / C1～C3 · 两个应用验收场景"
>}}

{{< roadmap_progress
    id="phase-01"
    season="STAGE 01 · 第一阶段（已完成）"
    title="从零手搓 LLM：自造 lvchat v1（M0 ～ M6）"
    phase_state="done"
    start_date="2026年10月13日"
    end_date="2026年11月04日"
    duration="历时 23 天"
    repo="squid-llms"
    proposal_title="nanochat 立项书"
    proposal_url="/llm/nanochat-proposal/"
    rules="核心交付::完成从 tokenizer、模型、预训练、KV cache、SFT、评估到 CLI/Web UI 的完整工程闭环 | 工程策略::M0 重写底座，M1 起同仓生长，不另起新工程 | 推进铁律::nanochat 当“标准答案”不当教材，开工顺序即依赖顺序"
    done="7"
    total="7"
    current="M6 · 对话界面"
    delivered="第一季核心链路已交付"
    next="第二阶段 I0～I6 已收官（I6 真实修复目标暂缓待复入），当前阶段第三阶段"
    steps="m0:M0:重写底座:done, m1:M1:手写 BPE:done, m2:M2:预训练闭环:done, m3:M3:KV Cache:done, m4:M4:SFT 微调:done, m5:M5:评估框架:done, m6:M6:对话界面:done"
>}}

{{< phase_drawer summary="已归档 · 点击展开第一阶段 M0 ～ M6 全部 7 张验收卡片与实录笔记（点击上方 M0～M6 节点可直接跳转）" >}}

{{< milestone id="m0" code="M0" title="重写底座" status="done" date="2026-10-26" note1_title="笔记 08：重写 lvllm" note1_url="/llm/llm-08-rewrite-lvllm/" >}}
- **核心实现**：按工程结构重写《从零构建大模型》全书代码（`tokenizer` / `model` / `data` / `train` / `generate` / `eval` / `checkpoints` 七层解耦、单一 `config` 与 `device` 入口、checkpoint 三层标准化）
- **验收实绩**：13 个单元测试全绿；355M LoRA 回归评测 **23.6 vs 旧仓库 23.9**（分布一致），欠账注释清单归零
{{< /milestone >}}

{{< milestone id="m1" code="M1" title="手写 BPE" status="done" date="2026-10-27" note1_title="笔记 09：分词器全景" note1_url="/llm/llm-09-diy-llm-tokenizer/" note2_title="笔记 10：手写 BPE 与甜点区" note2_url="/llm/llm-10-handwritten-bpe/" >}}
- **核心实现**：纯 Python 手写 `count_pairs` / `merge` / `train_bpe` 训练与编解码，封装为 `MyBPETokenizer`，不调 `tiktoken`
- **验收实绩**：编解码往返一字不差（无损）；完成压缩率曲线与微型模型固定 500 步 BPB 扫描，锁定博客语料合并甜点区在 **4000 merges（BPB 3.315）**
{{< /milestone >}}

{{< milestone id="m2" code="M2" title="预训练闭环" status="done" date="2026-10-28" note1_title="笔记 11：资源核算与预训练" note1_url="/llm/llm-11-pytorch-resource-accounting/" >}}
- **核心实现**：token 流打包（`pack_tokens`）、流式 dataloader、梯度累积（小批立即 backward + 跨轮 `global_step`）、BPB 指标与带 `config` 的 checkpoint 存档
- **验收实绩**：完成容量与深度扫描，定位小语料甜点 **emb_dim=256、n_layers=2（BPB 3.10）**，复现 512 维过拟合拐点，模型成功咿呀学语
{{< /milestone >}}

{{< milestone id="m3" code="M3" title="KV Cache" status="done" date="2026-10-29" note1_title="笔记 12：KV Cache 与第一次说人话" note1_url="/llm/llm-12-kv-cache/" >}}
- **核心实现**：给 `generate`、`GPTModel.forward`、`MHA.forward` 三层装上无状态 KV Cache 接力，处理增量步位置偏移 `arange(past_len, past_len + seq_len)` 与显式 `use_cache` 开关
- **验收实绩**：贪心采样下输出与朴素版**逐字一致**；512 tokens 生成从 **36.10s 降至 10.00s（实测提速 3.6x）**，第一次看到自己手搓的模型流畅说人话
{{< /milestone >}}

{{< milestone id="m4" code="M4" title="SFT 微调" status="done" date="2026-10-30" note1_title="笔记 13：SFT，从续写机到指令跟随" note1_url="/llm/llm-13-sft-instruction-following/" >}}
- **核心实现**：将第七章 SFT 数据与训练管道移植至自训底座，打开 completion-only 掩码（只对 response 答卷位置计分）
- **验收实绩**：套指令模板稳定作答；base 全 0 分 vs SFT 均分 31.2（110 条 test，接近旧仓库全参 33.5 基线）；cache 与朴素版输出一致，提速 1.6x
{{< /milestone >}}

{{< milestone id="m5" code="M5" title="评估框架" status="done" date="2026-11-04" note1_title="笔记 14：M5，让评估能够中断后继续" note1_url="/llm/llm-14-eval-resume/" >}}
- **核心实现**：选择题评测（字母 logits、完整答案条件似然与选项打乱对照）+ DeepSeek LLM-as-judge 自由生成自动打分与双端断点续跑流水线
- **验收实绩**：
  - 完成选择题字母 logits、完整答案条件似然和选项打乱对照；
  - 完成 DeepSeek 自由生成评分；
  - 生成与评分分离，双方均支持断点续跑；
  - 110 条 held-out test 全部完成，`valid_scores=110/110`；
  - 生成结构化 JSON 报告，包含均分、中位数、分布和逐题明细；
  - 相关回归 `17 passed`。
{{< /milestone >}}

{{< milestone id="m6" code="M6" title="对话界面" status="done" date="2026-11-04" note1_title="笔记 16：给 355M 模型装上对话界面" note1_url="/llm/llm-16-chat-web-ui/" >}}
- **核心实现**：命令行多轮对话 CLI + Python 标准库 HTTP 推理服务 + 纯 HTML/CSS/JavaScript Web 对话页，打通从浏览器输入到本地自训 355M 模型回答的完整应用链路
- **验收实绩**：
  - 完成 `ChatSession`、原始问答 history 和最近 5 轮滑动窗口；
  - 完成 CLI 多轮输入、`/clear` 和 `/exit`；
  - 使用 Python 标准库完成 HTTP 推理服务；
  - 完成纯 HTML/CSS/JavaScript Web UI；
  - 真实浏览器中输入问题并收到本地 355M 模型回答；
  - CLI、HTTP 服务与 Web UI 工程链路均已跑通。
- **能力边界**：当前 355M SFT 模型没有经过可靠的多轮对话训练，连续对话会复制旧回答，因此可靠多轮语义能力未通过。工程验收完成不等于模型多轮能力合格。
{{< /milestone >}}

{{< /phase_drawer >}}

---

{{< roadmap_progress
    id="phase-02"
    season="STAGE 02 · 第二阶段（已收官）"
    title="现代架构与模型承接（全量展开 I0 ～ I6）"
    phase_state="done"
    start_date="2026年11月04日"
    end_date="2026年11月27日"
    repo="squid-llms"
    proposal_title="diy-llm 立项书"
    proposal_url="/llm/diy-llm-proposal/"
    theory_title="DataWhale diy-llm 教程"
    theory_url="https://datawhalechina.github.io/diy-llm/%E5%89%8D%E8%A8%80.html"
    rules="阶段定位::证明结构写对了——I0～I3 最小结构验证、I4 后训练与 I5 评估校准里程碑收官，I6 领域后训练收官（真实 Defects4J 修复目标暂缓待复入）；系统级性能、分布式与 Serving 留待第三阶段 | 装备来源::剥离自第一阶段的全部工业级选修项 + 第一阶段实测暴露的工程与模型边界 | 理论蓝本::以 DataWhale diy-llm（CS336 中文本土化 16 章 + 6 作业）为系统理论蓝本，按需调用 | 进化目标::新建独立 model_v3 / v4 承接现代架构与 Qwen 权重，并按 I0～I6 主线逐件升级数据、训练、推理与后训练"
    done="7"
    total="7"
    unit="阶段施工里程碑已收官（非最终研究验收）"
    delivered="I0～I5 主线及 CUDA、ModelV4 / Qwen3 番外已交付；I6 的 Defects4J 全链路、方法 / 样本量 / 轮数 / rank 对照、0.6B 收官、4B 基座复测与 120 题同题基线施工收官；真实 Defects4J 稳定最小修复未验收、暂缓待复入（施工收官与最终验收分开记录，不互相覆盖）。"
    next="第三阶段 S0 · GPU 系统基础与性能基线（I6 真实修复目标暂缓待复入，见 I6 卡片）"
    steps="i0:I0:现代架构:done, i1:I1:数据与流式IO:done, i2:I2:训练与算子加速:done, i3:I3:量化与投机推理:done, i4:I4:CoT与偏好对齐:done, i5:I5:评委校准CI:done, i6:I6:领域后训练打榜:done"
>}}

## 第二阶段施工流水线：现代架构承接与 AI-Infra 全量里程碑（I0 → I6）

> 第一阶段解决“**有没有一辆自己造的车**”，第二阶段以 [DataWhale `diy-llm`](https://datawhalechina.github.io/diy-llm/%E5%89%8D%E8%A8%80.html) 为系统理论蓝本，解决“**怎么把 GPT-2 时代的老爷车改装成现代工业级大模型**”。每一站都直接改造 `squid-llms` 里的对应模块，用前后对照实验说话。

{{< milestone id="i0" code="I0" title="现代架构与模型承接（model_v3：RoPE + RMSNorm + SwiGLU + GQA + Qwen 权重加载）" status="done" date="2026-11-06" note1_title="笔记 14：RoPE 先行闭环" note1_url="/llm/llm-14-eval-resume/" note2_title="笔记 17：model_v3 承接 Qwen" note2_url="/llm/llm-17-model-v3-qwen/" summary="新建独立 `model_v3` 并完成 `Qwen2.5-0.5B` Base/Instruct 权重承接、chat template、Chat Server 与本地实验台；Qwen 专项 `7 passed`、全量 `46 passed`（已严格限定受控对齐与 GQA 理论存储边界）。" >}}
- **版本演进策略**：
  - 新建独立的 `model_v3`（`v3_modern`）模型版本，不持续修改旧模型；
  - 旧版本保持独立，体现学习演进和版本差异：
    - `v1_gpt`：GPT-2 绝对位置 + KV cache；
    - `v2_rope`：独立 RoPE 模型；
    - `v3_modern`：现代架构（RMSNorm + SwiGLU + GQA + RoPE + Weight Tying）与 Qwen2.5 权重承接；
  - 能复用的底层组件直接复用，不能复用的组件在新版本中重写；每个版本独立测试、独立验收。
- **已完成成果（2026-11-06，详见[笔记 14](/llm/llm-14-eval-resume/) 与[笔记 17](/llm/llm-17-model-v3-qwen/)）**：
  1. **架构组件与 Qwen2.5 Base / Instruct 权重承接**：完成 `RoPE`（先行闭环见[笔记 14](/llm/llm-14-eval-resume/)）、`RMSNorm`、`SwiGLU`、`GQA`（14 Q 头 / 2 KV 头）与输入输出权重绑定，严格承接 `Qwen2.5-0.5B` 与 `Qwen2.5-0.5B-Instruct` 官方 `.safetensors` 权重；
  2. **分词、模板与本地实验台**：完成 `QwenTokenizerAdapter`、`chat template` 多轮消息组装、`Chat Server` 与单 Session 本地实验台 Web UI；
  3. **参考实现对照、固定行为回归与测试评估方法**：建立与 Hugging Face 官方参考实现的同输入对照、固定行为回归与测试评估方法；**Qwen 专项 `7 passed`**，**当前测试套件全量 `46 passed`**（包含本地训练、旧模型评估和 DeepSeek 外部评估）。
- **结论限定与能力边界**：
  - **数值对齐限定条件**：中文、英文和代码输入通过 CPU `float32` 的 logits 容差对照；`124-token` 多轮 prompt 在官方 `eager` 路径下全量 logits 零误差；`prefill` 与连续三次单 token cache decode 在官方 `eager` 路径下零误差。**仅限上述受控条件，不代表任意输入、任意设备、`SDPA` 或任意生成过程都逐 token 完全一致**；
  - **多轮对话边界**：仅证明固定代表性用例通过，**不代表 `0.5B Instruct` 在任意自然提问下都稳定**；
  - **GQA 存储边界**：KV Cache 降至 `1/7` 目前是理论存储关系（2 KV 头 vs 14 Q 头），**实际字节数与设备占用尚未测量**；
  - **性能对照拆分（未在 I0 完成）**：`BPB` 对照归入 `I1`，`训练吞吐`对照归入 `I2`，`KV 实际占用`测量归入 `I3`。
- **diy-llm 结合**：[diy-llm](https://datawhalechina.github.io/diy-llm/%E5%89%8D%E8%A8%80.html) 第 4 章（现代 Transformer 架构演进）+ 作业 2
{{< /milestone >}}

{{< milestone id="i1" code="I1" title="工业数据工程与流式 IO（Data Pipeline & Scaling）" status="done" date="2026-11-10" note1_title="笔记 18：I1，让语料从文本流向可训练数据" note1_url="/llm/llm-18-i1-data-pipeline/" summary="完成 38+2 文档隔离、JSONL + `uint32` token store、`np.memmap` 按需切片（Python 分配降至 `1,766` bytes）、5 步训练冒烟及 held-out `BPB=4.9495` 与 Chinchilla 基线测算。" >}}
- **进化部位**：改造 `squid/data/` 与 `squid/tokenizer/`
- **已完成成果**：
  1. **可追溯语料管线**：建立 42 条源文档清单与类型区分，保留 39 篇 article + 1 篇 profile 为 40 个候选，固定 38 条训练候选与 2 篇 held-out；最小 Markdown 清洗通过 `5 passed`；
  2. **JSONL 与 uint32 token store**：一行一篇文档，标题 + 正文进入编码，逐篇追加 EOS，记录正文与实际编码文本 hash、offset 和 length；生成 train `117,890` tokens、held-out `5,485` tokens；
  3. **memmap 按需读取**：token 二进制与旧 `pack_tokens()` 逐元素一致，新旧 Dataset 在 stride 64/128 下样本一致；同输入 117,890 tokens、921 窗口时，Python 当前分配由旧版 `2,004,496` bytes 降为 memmap `1,766` bytes；
  4. **训练与指标基线**：完成 5 步小模型训练、checkpoint 保存重载与前向一致性；算出 held-out 冒烟 `BPB=4.9495`，完成参数量、token 量与 Chinchilla 参考基线测算。
- **diy-llm 结合**：[diy-llm](https://datawhalechina.github.io/diy-llm/%E5%89%8D%E8%A8%80.html) 第 2 章（分词器进阶）+ 第 11 章（数据工程）+ 第 9 章（Scaling Laws）+ 作业 1 & 作业 5
- **边界与后续扩展**：本次为自有博客的小语料最小闭环；GB 级实测、多源语料配比、MinHash 近似去重、清洗前后及 GPT-2 / model_v3 的完整 BPB 对照留待真实数据需求与后续实验，不作为当前阻塞项。
{{< /milestone >}}

{{< milestone id="i2" code="I2" title="训练加速与显存压榨（AMP + SDPA + Compile + Checkpointing）" status="done" date="2026-11-10" note1_title="笔记 19：I2，训练加速与显存压榨" note1_url="/llm/llm-19-i2-environment-probe/" summary="在 Mac/MPS 完成 FP32/FP16/BF16、SDPA、`torch.compile`（`+7.27%`）与 Activation Checkpointing（驱动分配降 `8 MiB`）三轮对照；收官回归 `16 passed`。" >}}
- **进化部位**：改造 `squid/train/` 与注意力算子
- **已完成成果**：
  1. **混合精度（AMP）**：完成 FP32 / FP16 / BF16 探针与三轮训练对照；中位数分别为 `11001.65 / 9892.09 / 9942.47` tokens/s，当前 Mac/MPS 小模型未体现混合精度吞吐收益，loss 无 NaN/Inf；
  2. **SDPA**：增加可切换的 eager/SDPA 路径并保留 causal mask 语义；小模型 CPU prefill/decode 对照通过，MPS 训练吞吐中位数 `10613.57` tokens/s，未体现收益；FlashAttention 不预设已使用；
  3. **torch.compile**：稳态训练吞吐中位数 `11801.10` tokens/s，相对 eager FP32 基线约提升 `7.27%`；首次编译成本不计入稳态测量；
  4. **Activation Checkpointing**：logits、loss 与反向梯度对照通过；吞吐中位数下降约 `5.36%`，驱动分配内存减少 `8 MiB`，当前分配内存不变，体现用计算换显存的代价与收益。
- **收官回归**：相关测试 `16 passed in 33.02s`，覆盖 Qwen 专项、SDPA、checkpointing、Markdown、token store 与 memmap Dataset，不调用外部评估 API。
- **diy-llm 结合**：[diy-llm](https://datawhalechina.github.io/diy-llm/%E5%89%8D%E8%A8%80.html) 第 3 章（混合精度与算术强度）+ 第 6～7 章（GPU 架构与算子优化）+ 作业 3
- **边界与后续对照**：当前结果仅适用于 Mac/MPS、小模型和已记录的测量配置；Windows + RTX 4070 Ti 的 CUDA 硬件对照与峰值显存统计已于下方 `I2 番外` 完成，MFU 与经典 GPT-2 / `model_v3` 的额外吞吐对照留待第三阶段 `S0` 深入。
{{< /milestone >}}

{{< milestone id="i2-windows" code="↳ I2 番外" title="I2 番外：Windows + RTX 4070 Ti CUDA 对照复测" status="done" status_label="✓ 已验收（番外）" sub="true" date="2026-11-11" note1_title="笔记 20：CUDA 对照" note1_url="/llm/llm-20-i2-windows-cuda/" question="在 Windows 台式机的 RTX 4070 Ti 上复跑同一批 I2 训练实验，作为 Mac/MPS 之外的 CUDA 硬件对照（比较不同硬件与计算后端下的性能、显存与正确性表现，非推翻 Mac 结果）。" summary="打通 SSH + WSL2 + RTX 4070 Ti 远程链路并根除 `typing` 遮蔽编译崩溃；完成 6 组 CUDA 三轮对照（`compile` 稳态 `+17.27%`）及 `allocated/reserved` 峰值显存与 MPS 横向观察。" >}}
- **环境与排障闭环**：打通 `Mac → SSH → Windows → WSL2 (Ubuntu 24.04) → RTX 4070 Ti (12 GB, PyTorch 2.14.1+cu130)` 远程实验链路，锁定同一代码提交、Python `3.12.12` 与同一份 token store（train `117,890` / held-out `5,485` tokens）；通过 Inductor worker 日志定位并根除 `matplot → pyloco → typing 3.10.0.0` 遮蔽标准库导致的并行 `torch.compile` 崩溃，补齐 CUDA 同步计时与 `allocated / reserved`（`current / peak`）显存口径。
- **CUDA 三轮正式对照**（同 2 层小模型、`batch=2`、`context=128`、2 步 warmup + 10 步测量，取三轮中位数）：
  1. `FP32 / eager`：吞吐中位数 `21614.87` tokens/s，峰值分配 `691.67 MiB`，峰值预留 `854 MiB`；
  2. `BF16 / AMP` vs `FP16 / AMP`：BF16 吞吐 `22002.51` tokens/s（`+1.79%`），峰值分配降至 `635.55 MiB`（`-56.12 MiB / -8.11%`），但缓存分配器峰值预留升至 `876 MiB`（`+22 MiB`）；FP16 吞吐 `20954.75` tokens/s（`-3.05%`）；
  3. `SDPA + FP32`：吞吐 `21588.02` tokens/s（`-0.12%`，基本持平），峰值分配 `690.81 MiB`、峰值预留 `852 MiB`（仅验证调用 SDPA，未确认实际落入 FlashAttention kernel）；
  4. `compile + FP32`：稳态吞吐中位数 `25346.90` tokens/s（相对 FP32 基线提升约 **`17.27%`**），峰值分配 `690.85 MiB` 基本持平，峰值预留首轮 `778 MiB`、后两轮 `852 MiB`；
  5. `checkpointing + FP32`：吞吐中位数 `17140.50` tokens/s（下降约 `20.70%`），峰值分配 `687.53 MiB`（仅减少 `4.14 MiB / 0.60%`），当前小模型无显存瓶颈，重算代价大于显存收益。
- **MPS / CUDA 横向观察与边界**：同一配置下 RTX 4070 Ti 吞吐约为 Mac/MPS 的 `1.6x ～ 2.2x`，`compile` 在两边均体现稳态收益（MPS `+7.27%` vs CUDA `+17.27%`）；结果仅代表当前两台设备的小模型短步测量（首次编译成本未摊入稳态吞吐，不伪造跨设备峰值显存对照），更大模型/长上下文、SDPA 具体后端确认、MFU 及 GPT-2 / `model_v3` 额外吞吐对照尚未覆盖。
{{< /milestone >}}

{{< milestone id="i3" code="I3" title="高性能推理与服务引擎（量化 + 投机解码 + 流式 Serving）" status="done" date="2026-11-13" note1_title="笔记 21：I3 推理与服务" note1_url="/llm/llm-21-i3-inference-baseline/" summary="完成推理基线、增量 prefill 掩码修复、会话级 KV Cache 与滑动裁剪、INT8 / INT4 权重量化、贪心投机解码、SSE 流式输出与多会话隔离，并实测 MHA / GQA KV 占用与 CUDA 同口径复测；量化与投机当前均未提速，保留教学路径边界。" >}}
- **进化部位**：承接 M3 / M6 遗留的服务层进阶项，改造 `squid/generate/` 与对话服务层
- **已完成成果（2026-11-11 → 2026-11-13，详见[笔记 21](/llm/llm-21-i3-inference-baseline/)）**：
  1. **推理基线**：拆分 Prefill / Decode，实测 TTFT、decode tokens/s、KV Cache 实际字节数与设备内存；
  2. **增量 prefill 修复**：修复 v1 / v2 多 token 增量 prefill 的掩码偏移；
  3. **会话级 KV Cache**：token 预算管理、v3 滑动裁剪与位置进度；
  4. **INT8 / INT4 权重量化**：packing / unpacking，W8A32 / W4A32 与 W8A16 / W4A16 对照；
  5. **贪心投机解码**：Draft / Target 接受、修正、bonus 与双方 cache 回滚同步；
  6. **SSE 流式输出**：连接中断状态失效与浏览器流式渲染；
  7. **多会话管理**：状态隔离与有界 LRU，新建会话、切换会话与历史恢复入口；
  8. **MHA / GQA 实测**：实际 KV 占用、量化叠加投机与 TTFT、CUDA 同口径复测。
- **真实结果与结论**：
  - KV Cache decode 提速 Mac 基线约 `1.73x`，CUDA 当前短 prompt 约 `1.06x`，收益依设备而变；
  - GQA 实际 KV Cache 为 MHA 的 `1/7`（减少 `85.71%`），张量字节数与设备增量一致；
  - INT8 持久张量减少 `54.26%`，当前 heldout PPL 损失较小；INT4 减少 `63.31%`，但当前逐行实现质量损失显著；
  - 当前量化路径在 Mac / CUDA 上均未提速，CUDA 的相对反量化开销通常更小；
  - 贪心投机在 FP32 下保持 Target 逐 token 一致，但 k=2 / 4 / 8 均为负收益，接受率依次为 `48.48% / 33.93% / 20.41%`；
  - BF16 在 Mac k=2 与 CUDA k=4 上出现输出不一致，严格数值等价性尚不稳定，相关性能结果不作为正确性验收通过；
  - FP16 PPL 异常定位为 RMSNorm 的 FP16 平方溢出，改为 FP32 累积后 PPL 与生成恢复正常；
  - SSE、多轮对话、多会话新建 / 切换与历史恢复已由用户真实验收。
- **收官回归**：当前学习范围相关回归由用户实际运行达到 `44 passed`；不同阶段的测试数字不累加为一次全量回归。
- **diy-llm 结合**：[diy-llm](https://datawhalechina.github.io/diy-llm/%E5%89%8D%E8%A8%80.html) 第 10 章（推理加速：KV Cache 进阶、量化、投机解码）
- **边界与后续**：
  - 当前量化与投机实现均为教学路径，不代表生产 kernel 或生产 Serving；
  - 预分配 KV Cache 后移，动态 `torch.cat` 尚未消除；
  - 严格采样投机、自适应 lookahead、融合量化 kernel 尚未实现；
  - 多会话请求当前串行，不是并发模型推理；
  - 实际量化文件大小、多任务质量评测尚未覆盖；
  - 滑动窗口细节与 INT4 pack / unpack 仍需独立复盘；
  - 功能跑通不等于所有内容已经吃透。
{{< /milestone >}}

{{< milestone id="i3-model-v4" code="↳ I3 番外" title="I3 番外：模型兼容性审计与 ModelV4（面向 Qwen3）" status="done" status_label="✓ 已验收（番外）" sub="true" date="2026-11-13" note1_title="笔记 22：Qwen3 兼容性" note1_url="/llm/llm-22-qwen3-compatibility/" question="面对一个陌生模型时，如何系统判断当前代码能否加载、还缺哪些结构与工程能力，并以 Qwen3-0.6B Dense 为最小案例在隔离的 V4 中实现 ModelV4？" summary="选修番外（已验收，不计入主线）：完成 config / safetensors / 官方 forward 兼容性审计，从零实现完全隔离的 V4（显式 head_dim=128、QK RMSNorm、Qwen3 配置 / 权重映射）；Qwen3-0.6B Dense 在 CPU / FP32 / eager 下通过官方 logits、连续 cache decode 与固定生成对照，并接通本地 thinking 对话与流式修复。结论限定单模型与受控环境，不代表 Qwen3 全系列。" >}}
- **定位说明**：面向模型承接能力的选修番外，已验收；不计入第二阶段 `I0～I6` 主线完成度（主线 `7/7` 收官，I6 真实修复目标暂缓待复入）。`V3` 继续作为 Qwen2.5-0.5B / 0.5B-Instruct 的稳定对照，`V4` 独立承接 Qwen3-0.6B。
- **已完成成果（详见[笔记 22](/llm/llm-22-qwen3-compatibility/)）**：
  1. **V4 独立实现**：新建 `src/squid/model/v4_qwen3/`、独立加载器 `src/squid/checkpoints/qwen3.py`、独立测试 `tests/test_qwen3/`；RMSNorm、SwiGLU、RoPE、Attention、TransformerBlock、GPTModelV4 全部重新实现，没有复制或 import V3 的模型实现；RMSNorm 带入 FP32 累积修复，避免重新引入 FP16 平方溢出。
  2. **Qwen3-0.6B 兼容性审计**：完成 config、safetensors 权重键、形状与官方 forward 语义审计，新增可复用检查能力 `src/squid/checkpoints/inspect.py`（只读元数据，最小回归 `1 passed`）；支持显式 `head_dim=128`、16 Q heads、8 KV heads、QK RMSNorm；checkpoint 中 embedding 与 lm_head 虽重复保存，实测逐元素完全一致（`torch.equal=True`），加载后共享一份参数。
  3. **官方数值与生成验收**：条件为 Qwen3-0.6B、CPU、FP32、eager、固定英文 prompt；最大 logit 差异 `4.1008e-05`、平均 `4.3524e-06`，`allclose(1e-4)=true`、top-1 一致；连续 3 次 cache decode 与官方 token 一致；固定 8-token 贪心生成的 token IDs 与文本完全一致。
  4. **本地对话与流式修复**：`chat_server` 与 Web UI 切换到 V4 / Qwen3-0.6B（后训练对话模型，非 Base）；支持 thinking 开关、思考区折叠与正式回答分离；修复流式中思考区跑到正文下方（明确 DOM 顺序）与临时 `U+FFFD` 被提前推送导致的中文乱码（不稳定前缀暂缓推送）；默认 `context_size=8192`、`max_new_tokens=1024`，保留 `LVCHAT_CONTEXT_SIZE` / `LVCHAT_MAX_NEW_TOKENS` 覆盖；SSE done 事件新增 `finish_reason` / `generated_tokens` / `max_new_tokens`，`finish_reason=length` 时页面明确提示回答可能不完整；1024 下同一注意力机制问题完整生成到总结，清理后历史回答重新编码为 `585` tokens；临时 16-token 实验已真实验证截断提示。
- **本轮回归与边界**：本轮对话修复相关指定回归 `10 passed`，JavaScript `node --check` 通过；这只是本轮指定回归集合，不是全量测试，不与早期 `13 passed` 或 I3 主线收官 `44 passed` 相加，也不覆盖 I3 主线原有记录。
- **能力边界**：
  - 当前只验收 `Qwen3-0.6B Dense`，不代表 Qwen3 全系列；不包含 MoE、GGUF、NVFP4 或 27B；
  - 数值对齐结论限定于当前输入及 CPU / FP32 / eager，不扩大为所有设备、dtype 或任意生成过程；
  - 本地对话功能通过不等于模型回答质量稳定（小模型仍有算错、重复耗尽预算等情况），不用工程测试替模型能力背书；
  - 当前服务仍不是生产级并发推理系统；上下文与生成预算是本地实验配置，因果掩码平方级开销与 KV Cache 增长尚未做长上下文性能优化。
{{< /milestone >}}

{{< milestone id="i3-qwen-lineage" code="↳ 番外子任务" title="Qwen 谱系表：建立自己的技术脉络坐标系" status="planning" status_label="规划中 · 选修子任务（不阻塞主线）" sub="true" question="看到某个 Qwen 模型的 config、权重键和 tokenizer 时，能否判断它位于哪一代、继承了什么、新增或删除了什么，以及这些变化服务于什么目标？" summary="I3 番外下的规划中选修子任务：建立 Qwen 技术演进的个人坐标系（非对外展示或营销）。以 Qwen2.5-0.5B（V3 已验证）与 Qwen3-0.6B Dense（V4 已验收）为锚点，逐代扩充覆盖结构、规范化、位置编码、模板与 thinking 的谱系表并保留官方来源；当前只建立谱系与学习计划，不宣称已下载、已加载或已实测所有模型。" >}}
- **定位说明**：`i3-model-v4` 下的规划中选修子任务，目的是建立个人技术坐标系而非对外展示或营销——看到某个模型的 config、权重键和 tokenizer 时，能知道它位于哪一代、继承了什么、新增或删除了什么，以及这些变化服务于什么目标；不计入第二阶段 `I0～I6` 主线完成度，不阻塞主线推进。
- **表格字段（每代 / 每个代表模型至少覆盖）**：
  - 世代 / 代表模型与参数规模；
  - 层数；
  - Q heads、KV heads、head_dim；
  - Dense / MoE（若为 MoE，补充 experts 与激活专家数）；
  - 最大上下文（单位明确为 tokens，不是字符）；
  - 规范化方式：RMSNorm、Pre-Norm、是否存在 QK RMSNorm；
  - 位置编码：RoPE、rope_theta、rope scaling / 其他变体；
  - chat template、特殊 token、是否支持 thinking 及其开关；
  - 相对上一代新增 / 删除了什么；
  - 为什么这样变化。
- **内容组织要求**：
  1. 不只按“代”给一行就掩盖同代不同尺寸的差异；层数、head 配置与上下文可能随具体型号变化，应注明代表模型或给出明确范围；
  2. 优先使用 Qwen 官方模型卡、官方 `config.json`、官方源码与发布说明，并保留来源链接；
  3. 当前已知学习锚点：`Qwen2.5-0.5B / 0.5B-Instruct`（V3 已验证）、`Qwen3-0.6B Dense`（V4 已验收）；视频中的“Qwen3.8 27B”属于社区 / 定制模型内容，不能未经官方证据写成 Qwen 官方新世代；
  4. 某代若同时包含 Dense 与 MoE，应分开标注，不把 MoE 当成整代所有模型的统一结构；
  5. “新增 / 删除 / 为什么”必须区分三类证据：官方明确说明的设计动机、从 config / 源码可确认的结构事实、尚无官方解释的推测；没有证据的“为什么”写“官方未说明”，不编造设计意图；
  6. 上下文长度、模板与 thinking 要区分：模型结构支持的上下文、当前本地实验使用的上下文、官方生成配置或 chat template 默认行为；
  7. 当前只建立谱系与学习计划，不虚构已下载、已加载或已实测所有模型。
- **希望形成的学习产出**：
  - 一张可逐代扩充的 Qwen 谱系表；
  - 每个代表模型的官方来源；
  - 一段“从 Qwen 到 Qwen3 的演进主线”；
  - 一组与 ModelV4 兼容性审计直接相关的观察点：head_dim、QK RMSNorm、GQA / MoE、RoPE、权重绑定、chat template / thinking。
- **官方来源入口（建表时逐一核对并扩充）**：
  - [Qwen Hugging Face 组织](https://huggingface.co/Qwen)；
  - [Qwen2.5-0.5B 模型卡](https://huggingface.co/Qwen/Qwen2.5-0.5B)（V3 锚点）；
  - [Qwen3-0.6B 模型卡](https://huggingface.co/Qwen/Qwen3-0.6B)（V4 锚点）；
  - [QwenLM Qwen3 仓库](https://github.com/QwenLM/Qwen3)。
{{< /milestone >}}

{{< milestone id="i4" code="I4" title="后训练深水区：多轮对话 SFT、CoT 思维链与 DPO / GRPO 对齐" status="done" date="2026-11-17" note1_title="笔记 26：I4 后训练收官" note1_url="/llm/llm-26-i4-post-training-recap/" summary="完成多轮 Assistant-only mask、SFT 与训练干预、CoT-SFT、DPO 批量训练、LoRA / 全参对照、RLVR / GRPO 单组更新、同题规则胜率与真实 Web UI 回归。I4 作为学习里程碑收官，但没有证明任何方法全面优于原始模型。" >}}
- **进化部位**：承接 M4 与 M6 暴露的“多轮旧答案复制”边界，升级 `squid/data/instruct.py` 与 `squid/train/`
- **已完成成果（详见[笔记 23](/llm/llm-23-i4-multiturn-sft/)、[笔记 24](/llm/llm-24-i4-cot-sft/)、[笔记 25](/llm/llm-25-i4-dpo-preference/) 与[笔记 26](/llm/llm-26-i4-post-training-recap/)）**：
  1. **多轮非 CoT SFT**：完成多轮 Assistant-only loss mask、Qwen 模板编码、Dataset 与 Batch padding；128 train / 32 val 合成数据；v2 冻结行为基线 `6/6`、独立验证 `30/32`；v1 出现名字与偏好能力回退，已完成同题对照与训练量干预。
  2. **CoT-SFT**：完成 CoT 数据协议与 Qwen 历史 CoT 可见性修复；160 条 CoT 数据、272 条显式算式审计；原始模型最终答案 `30/32`、完整 CoT `32/32`；`peak_lr=1e-6` 的 v2 为 `29/32` 正确、`32/32` 完整 CoT，数值更新 `16/16`、输出缩短但整体正确率未超原始模型；高学习率版本出现 CoT 丢失或结构性退化。
  3. **DPO**：完成 chosen / rejected、序列 logprob、score、loss、beta 与梯度更新；32 train / 8 val 合成偏好对、四类 rejected 均衡；16 个 Batch、`beta=0.1`、`LR=1e-7`、grad clip 1.0；val loss `0.628564 → 0.155683`、val score `1.3776 → 22.8115`；行为 `29/32` 正确、`32/32` 完整 CoT，输出缩短、推理算式错误减少但整体正确率未超原始模型。
  4. **LoRA / 全参数**：`rank=8`、`alpha=16`；可训练参数 `6,269,952`（约 1.05%）；adapter 约 25.2 MB、全参数 checkpoint 约 2.38 GB；LoRA 独立行为验证 `29/32`、全参数 v2 `30/32`；LoRA 体现明显参数效率与不同的能力保持取舍，不宣称 LoRA 全面更好或 rank=8 为最佳配置。
  5. **RLVR / GRPO**：完成可验证分层奖励、组内均值 / 标准差、相对优势、概率比裁剪与一次参数更新；使用 shaped reward v2；仅一组、一次序列级 GRPO 更新，未加入参考模型 KL；更新后最终答案 `30/32`、完整 CoT `32/32`、自然结束 `32/32`；不宣称 GRPO 已稳定提升能力。
  6. **总对照与回归**：同一 32 条 CoT 样本上原始模型 `30/32`、CoT-SFT v2 `29/32`、DPO v1 `29/32`、GRPO 单组更新 `30/32`；完成同题规则 win / tie / loss 及 `win_rate_all` / `decisive_win_rate`；相关回归实际运行 `30 passed`；这些不是 I5 校准后的 LLM 评委胜率。
  7. **真实 Web UI**：`chat_server` 支持 `LVCHAT_CHECKPOINT` 加载训练后模型；非 CoT SFT v2 两轮 Assistant 完全同文，非同文复制验收未通过；GRPO checkpoint 第二轮含正确历史名字且未复制第一轮，但存在“我叫小吕”的说话视角混淆；当前验收仅针对 V4 / Qwen3 Web UI，M6 旧 355M 模型未重新回归。
- **收官回归**：相关测试实际运行 `30 passed`；不与其它阶段测试数字累加为一次全量回归。
- **diy-llm 结合**：[diy-llm](https://datawhalechina.github.io/diy-llm/%E5%89%8D%E8%A8%80.html) 第 13 章（Pre-training / SFT / DPO 全流程）+ 第 14 章（GRPO / RLVR 强化学习）
- **能力边界（里程碑完成 ≠ 能力全面达成）**：
  - 这是学习里程碑完成，不是所有能力目标全面达成；实验主要基于 Qwen3-0.6B 与受控合成数据；
  - 没有证明 SFT、DPO 或 GRPO 全面提升通用能力；loss / score 改善不等于行为改善；
  - GRPO 只有一组、一次更新，未加入参考 KL；DPO 偏好数据不是人工标注；
  - 规则胜率不是校准后的 LLM 评委胜率（`I5` 已完成位置校准与多评委对照，见笔记 27，仍非普遍评委排名）；
  - Web UI 多轮表达仍有视角混淆；M6 旧 355M 模型未重新回归，不写成旧模型已彻底修复。
{{< /milestone >}}

{{< milestone id="i5" code="I5" title="评估校准与回归基准自动化（Judge Calibration）" status="done" date="2026-11-18" note1_title="笔记 27：I5 评估校准与回归基准" note1_url="/llm/llm-27-i5-judge-calibration-regression/" summary="完成人工盲评与三层评价协议、AB/BA 位置交换校准、无效填充与有效信息的长度控制、DeepSeek / Qwen4 Max 双评委对照、10 对独立 held-out、paired bootstrap 置信区间、I4 回归门禁，以及 I0～I4 当前注册范围的一键总报告；全量回归 173 passed。工程里程碑完成，但小样本与 inconclusive 边界保留。" >}}
- **进化部位**：承接 M5 评估流水线，升级 `squid/eval/`
- **已完成成果（详见[笔记 27](/llm/llm-27-i5-judge-calibration-regression/)）**：
  1. **人工评价与盲评协议**：建立 correctness / instruction / reasoning / clarity 四类原因编码；人工评价整理为任务结果 → 推理质量 → 信息密度三层递进；首批 8 对开发盲评保留匿名公开文件、私密 key、源哈希与标签写保护；新增 10 对独立 held-out 覆盖正确性、有效验算、无效填充、实质等价与指令遵循。
  2. **成对评委与位置校准**：完成 AB/BA 双顺序调用、结果坐标还原、严格解析、逐次落盘与断点续跑；区分 consistent / position_sensitive / decisive_flip / unresolved；接入 DeepSeek 与 Qwen4 Max 并保存原始结果与配置；双顺序稳定不等于与人工一致，未决样本不自动算平局或从总体描述中隐藏。
  3. **长度控制**：完成完全重复、无效填充变长、有效验算变长、错误且冗长四类控制条件；当前实验中没有双顺序共识选择更长回答；有效验算变长与无效填充变长分别解释，不把信息增量误判为长度偏见。
  4. **独立 held-out 与多评委**：DeepSeek 4 对人工一致 / 2 对稳定分歧 / 4 对未决；Qwen4 Max 6 对一致 / 4 对分歧 / 0 对未决；双方都有共识的 6 对结论全部相同；这些是少量合成样本的原始计数，不是普遍评委准确率或模型排名。
  5. **paired bootstrap 与 I4 门禁**：按 case 配对重采样 2000 次，生成 95% 区间与 6 组胜率矩阵；original / CoT-SFT v2 / DPO v1 / GRPO 单组更新共用同一 32 题；六组 net_win_rate 对照全部 inconclusive；I4 门禁 artifact_status=pass、regression_detected=False、evidence_status=inconclusive；不把「未检测到回退」写成「已经证明无回退」或「模型等效」。
  6. **I0～I4 注册范围一键报告**：为 I0 新增受控数值对齐 JSON（4/4 完整 logits、首末层 KV、3/3 cache decode 通过，固定 CPU / FP32 / eager 下受控张量最大差异为 0）；建立 8 组注册产物覆盖清单与统一总报告；缓存版与 --refresh-controlled 版均实际运行；受控刷新只重跑 I0/I4，I1～I3 始终读取历史测量；full_live_refresh=False；总状态 artifacts_valid_capability_inconclusive。
  7. **全量回归**：学习项目实际运行 `uv run pytest -q`，结果 `173 passed in 594.64s`；`git diff --check` 通过；笔记 27 的内容检查、Hugo 构建与封面生成均已通过。
- **diy-llm 结合**：[diy-llm](https://datawhalechina.github.io/diy-llm/%E5%89%8D%E8%A8%80.html) 第 12 章（评估与基准）+ 作业 6
- **能力边界**：
  - 主要是小模型、算术与多轮数值更新的受控合成样本；8 对开发样本与 10 对 held-out 都较小，不支持普遍评委排名或统计显著结论；
  - 人工标签来自单一标注者，代表当前个人评价口径；尚未进行有统计意义的人机相关系数分析，不为满足原规划硬算相关指标；
  - Qwen 与 DeepSeek 的推理方式及输出预算不同，行为差异不能全部归因于模型本身；没有同批 v1 / v2 对照，不宣称 v2 prompt 的因果提升；
  - 一键报告只覆盖当前注册范围（registered_scope_only），不等于 I0～I4 所有历史实验已完整接入；I1～I3 在总报告中仍是历史缓存，不是完整 live 回归；
  - I5 工程里程碑完成不代表已经独立掌握评估工程；后续独立复现、现成框架对照和更多任务评估属于回顾任务，不新增里程碑、不阻塞 I6。
- **与 I6 衔接**：I6 已按该边界定义 Java 缺陷定位与最小修复的评估协议（数据隔离、定位正确、编译成功、测试通过、基线与通用能力保持）并收官；loss 下降没有替代可验证的行为提升，真实 Defects4J 修复目标暂缓待复入（见 I6 卡片）。
{{< /milestone >}}

{{< milestone id="i6" code="I6" title="领域后训练与可复现打榜：Java 缺陷定位与修复" status="done" status_label="✓ 收官 · 真实修复暂缓待复入" date="2026-11-27" note1_title="笔记 31：I6-4 4B 基座对照" note1_url="/llm/llm-31-i6-4b-capability-boundary/" note2_title="0.6B Java 修复三天复盘" note2_url="/llm/llm-06b-java-three-day-repair-retro/" summary="第二阶段主线 capstone 收官（2026-11-27）：建立 Defects4J 数据、训练、结构化局部编辑、补丁应用、javac、触发测试与回归评估全链路，完成方法 / 样本量 / 轮数 / rank 对照与 0.6B / 4B 同题基线。收官不等于完成——真实 Defects4J 未见缺陷的稳定最小修复尚未达成；暂停本地高成本加码，目标暂缓待复入：第三阶段学习形成可证伪假设后，在云端或其他合适算力上重新评估 4B 微调。" >}}
- **收官范围**：建立 Defects4J 数据、训练、结构化局部编辑、补丁应用、javac、触发测试与回归评估链路；完成完整方法、结构化局部编辑、样本量（8/16/32）、训练轮数与 LoRA rank 对照；把输出契约、原文引用、补丁可应用、编译、行为通过和未见样本迁移分层区分，用真实行为而不是 loss 判断能力（见[笔记 28](/llm/llm-28-i6-java-defect-repair/)、[笔记 29](/llm/llm-29-i6-capability-layers-loss-boundary/)、[笔记 30](/llm/llm-30-i6-3-java-basics/)）。
- **0.6B 收官**：0.6B 当前路线收官，后续主要用于低成本管线 CI 与基础设施探针；不再为修复通过率在本地继续加 epochs 或样本成本。
- **4B 基座复测（不加载微调）**：J0 Java 基础生成从 0.6B 的 2/6 提升到 4B 的 5/6；static 开发集与最终集成对规则均为 4/4；Thermostat 微型修复通过合法 JSON、唯一替换、javac 编译与运行断言。0.6B / 4B 的 120 题同题基线（相同 Prompt、BF16、贪心解码、128 token 预算）人工能力矩阵：0.6B 核心正确 24 / 部分正确 34 / 关键错误 62，4B 核心正确 71 / 部分正确 24 / 关键错误 25；该结果只用于开发能力画像，不包装成通用 Java benchmark 排名，且 4B 是显著净收益、不是逐题严格更优。
- **资源分工**：0.6B 做管线 CI、4B 做能力假设验证、真实 Defects4J 做最终行为验收。
- **能力边界（收官 ≠ 完成）**：真实 Defects4J 未见缺陷的稳定最小修复目标尚未完成；微调路线证明的是契约学习与局部行为证据，不是修复泛化，也不是“微调路线全部失败”；公开排行榜提交仍只作可选后续，不以公开名次代替本地可复现验收。
- **暂缓待复入（长期目标保留）**：暂停当前本地高成本加码。复入顺序：第三阶段学习 → 积累新的机制、工具与实验方法 → 形成可证伪的 I6 训练假设 → 在明确预算下评估云端 4B 微调 → 用真实 Defects4J 做行为验收 → 将成功或失败证据带回学习与下一轮实验。云端 4B 微调尚未执行、也未验证有效，不预设分数或结论。
{{< /milestone >}}

---

## 第三阶段 · Squid-Serving 推理系统与分布式推理（S0 → S10 · 11 个主里程碑）

> **阶段定位**　沿一条请求追踪 Prefill、Decode 和 KV Cache，再把多请求、多卡与异构设备放到同一套负载下比较；在自己的工程中完成最小机制实现，再对照 [DeepSeek `DeepInfer`](https://github.com/deepseek-ai/DeepInfer) 理解生产级系统设计。**本阶段为当前阶段（2026-11-27 I6 收官后切入；S0 施工中——主干 A～D 已闭环、S0-E 待 MoE / MLA / MTP 接入同口径基线后回填、主里程碑暂不验收；S1 已验收——S1-A～S1-E 五个必修子任务均为教学级最小实现并逐一验收（2026-12-11 S1-E 收官，含 Mac 最新全量回归 319 passed），S1-F N-gram / PLE 候选后续最小实现与验收完成（2026-12-14，含 Mac 最新全量回归 330 passed；掌握程度不如前几项，保留后续回看）；S2 施工中（Squid-Serving 主线的推理引擎专题：S2-0～2 已验收、S2-3 已验收、S2-4 已验收、S2-5 已验收、S2-6 已验收，S2-7 施工中，真实 Qwen 分页读写已验证；DeepInfer / vLLM / SGLang 源码对照贯穿），S3～S10 尚未启动；不设固定排期，也不承诺学习周期；DeepInfer 尚未在本机部署或跑通）。**
>
> **进度口径**　[第 08～10 篇](/inference-systems/squid-serving-10-chunked-prefill/)依次记录动态加入、动态运行时和 Token 预算 / Chunked Prefill。2026-12-24，S2-0～6 已全部验收，T01～T10 全部完成，全量 121 项；真实 Qwen 整段 / 分块输出与 KV 一致。S2 主里程碑仍在施工，S2-7 施工中，真实 Qwen 分页读写已验证。
>
> **课程对照**　[斯坦福 CS349D 的四份作业与 Squid-Serving](#cs349d)。先按自己的设计实现，再用同一批请求检验差异。
>
> **推进顺序**　`I4 → I5 → I6 领域后训练与可复现打榜（已收官，真实修复暂缓待复入）→ S0 GPU 系统基础与性能基线 → S1 架构进阶（Mini MoE → MLA → MTP → Linear Attention / Gated DeltaNet → Mamba / Selective SSM，主线必修）→ S2（Squid-Serving 主线）→ S3 算子优化 → S4 长上下文与高效注意力架构→ S5 稀疏架构与低秩表示 → S6 单机多卡与跨机切分 → S7 多卡专家并行 → S8 多机 Serving 与故障演练 → H 异构推理适配 → P 设备池路由 → S9 长上下文记忆与推理协同 → S10 综合验收 → 第四阶段 Squid-Training → 第五阶段 Squid-RL → 第六阶段后训练与模型能力形成`。先建立可信的显存、吞吐与性能测量口径（S0），再验证 MoE / MLA / MTP 与 Linear Attention / Gated DeltaNet / Mamba（S1），避免把结构正确、缓存收益和实际性能混为一谈；MTP 改变解码调度与 Token 接受方式，Linear Attention / Gated DeltaNet / Mamba 改变历史状态的表示与计算，两类优化相互独立、未来可以组合，S1-A～S1-E 均已验收、S1-F 候选最小实现与验收完成，当前推进 S2；Squid-Serving 是 S2 的实践载体（mini-vllm 为实践证据卡），不另行计数；S0～S10 共 11 个主里程碑，S2、S3、S4 各自的子任务均合计为一个主里程碑。I6 暂缓目标的复入回路：第三阶段学习 → 积累新的机制、工具与实验方法 → 形成可证伪的 I6 训练假设 → 在明确预算下评估云端 4B 微调 → 用真实 Defects4J 做行为验收 → 将证据带回学习与下一轮实验（见 I6 卡片）。

{{< roadmap_progress
    id="phase-03"
    season="STAGE 03 · 第三阶段（当前阶段）"
    title="Squid-Serving · 推理系统与分布式推理（S0 ～ S10）"
    phase_state="active"
    repo="squid-serving / squid-llms"
    theory_title="DeepSeek DeepInfer"
    theory_url="https://github.com/deepseek-ai/DeepInfer"
    rules="阶段定位::证明系统真的有效——性能基线、S1 架构进阶（Mini MoE / MLA / MTP / Linear Attention / Gated DeltaNet / Mamba 主线必修，计一个主里程碑，置于 S0 之后）、手搓推理引擎专题（S2 以 Squid-Serving 为主线、工业源码对照贯穿）、S3 算子优化、S4 长上下文与高效注意力架构、单机多卡、跨机推理、专家并行、生产 Serving 与异构设备池路由，并以 S5 稀疏架构与低秩表示、S9 长上下文记忆与推理协同完成正式版本演进；在自己的工程中完成最小机制实现，再对照 DeepInfer / vLLM / SGLang 理解生产级系统设计 | 课程对照::Stanford CS349D（2026 春），用 MiniEngine 作业检查 S2 的调度与缓存、S3 的执行优化及 S9 的扩展实验。 | 前置依赖::第二阶段 I0～I5 相关基础已完成，具备 Python / PyTorch / Transformer 与训练推理链路知识，Linux GPU 实验环境按阶段需要继续扩展；S1-A Mini MoE 为 S5 与 S7 专家并行的必要前置；S4 复用 S1-D 的递推状态、S2 的 KV 管理与 S3 的单卡基线，S5 承接 S1 的 MoE / MLA 与 S0～S3 的测量和实现，S9 承接 S4 / S8 / Squid-Serving / I3 | 分布式验收::S6～S8 先用单机双卡和双机各一卡实测同构推理，完成跨机故障演练，再进入 H / P 异构专项。 | 硬件与验收边界::Mac + MPS 不作为 DeepInfer 部署验收环境；DeepInfer 要求 NVIDIA SM100 或 Ascend 950，源码研读不依赖本机部署，官方部署验证仅作匹配硬件后的选修"
    done="1"
    total="11"
    unit="主里程碑已验收"
    current="S0 主干 A～D 已闭环，S1-A～S1-F 已验收（S1 主里程碑已验收，S1-F 为候选最小验收），S2 施工中（S2-0～2 已验收、S2-3 已验收、S2-4 已验收、S2-5 已验收、S2-6 已验收，S2-7 施工中，真实 Qwen 分页读写已验证；S0 主里程碑暂不验收）"
    delivered="S0 主干 A～D 已闭环：生成测量脚本固化、Qwen3-0.6B / 4B 短长 Prompt 对照、Model V3 / Qwen2.5-0.5B-Instruct 同口径基线与性能 / 显存账本；S0-E 待 MoE / MLA / MTP 接入同口径基线后回填，S0 主里程碑暂不验收；S1-A Mini MoE 已验收（2026-12-03，笔记 33）：Top-2 路由 + Shared Expert + 负载均衡辅助损失、Dense 同数据对照与同 ffn_dim 参数 / 延迟 / 显存账本，MoE 当前更慢如实记录；S1-B MLA 已验收（2026-12-04，笔记 34）：Latent KV + RoPE 兼容 + 显式上投影、GQA / MLA Cache 与显存对照、V5 相关 44 passed；S1-C MTP 已验收（2026-12-09，笔记 35）：h_t 与下一 Token Embedding 融合（enorm / hnorm / eh_proj + 单层 V5TransformerBlock）、主 head 权威 Token + MTP 草稿 + 主模型验证、接受 / 拒绝 / Cache 截断与贪心输出一致，合成 +1 任务 MPS / CUDA 实测 Decode TPS +17.6%～+37.2%、总耗时 -10.2%～-21.6%，TTFT 与 Cache 成本增加；单层单草稿教学级，不外推自然语言或生产，最新完整回归未运行；S1-D Linear Attention / Gated DeltaNet 已验收（2026-12-11，笔记 36 / 37）：最小 Linear Attention 与 Gated DeltaNet 门控 / Delta Rule、V5 接入与固定 State Cache、全量 / 增量一致、训练与 checkpoint，Mac 全量 308 passed、WSL / CUDA 专项 16 passed，MPS / CUDA 对照保留 Decode 收益与顺序 Prefill 成本边界；S1-E Mamba / Selective SSM 已验收（2026-12-11，笔记 38）：标量递推与历史权重展开、离散化、输入相关 Δ / B / C、最小 Selective SSM 核心与 V5 接入、全量 / 增量 Decode 一致、训练梯度与 checkpoint，WSL / CUDA 专项 15 passed、Mac 最新全量回归 319 passed（2 warnings 为 Agg 后端 plt.show() 提示），MPS / CUDA 同协议性能与 Cache 对照；S1-F N-gram / PLE 最小实现与验收完成（2026-12-14，笔记 39）：哈希查表、PLE 门控残差注入、V5 接入与全量 / 增量 Decode 一致、训练梯度与 checkpoint、嵌套 Cache 字节统计，相关 20 passed、tests/attention 与 tests/model 回归 49 passed、Mac 最新全量回归 330 passed（2 warnings 为 Agg 后端 plt.show() 提示），掌握程度不如前几项、边界已记录待回看。S1 主里程碑据此验收（1/11），S1-F 候选最小验收不改变主计数；S2 已重定位为 Squid-Serving 主线的推理引擎专题（施工中）：S2-0～2 已验收、S2-3 已验收、S2-4 已验收、S2-5 已验收、S2-6 已验收，S2-7 已启动，块账本与真实块读写初版完成；S2-8～9 待做。Squid-Serving 真实 Qwen3-0.6B HTTP SSE、跨轮 KV 复用、FIFO 单槽调度、KV 预算与手动释放重算落地（2026-12-15，笔记 02，当时 34 passed 为历史推进）；请求状态机与真实 HTTP 终态、TTL 闲置过期、取消与背压最小闭环落地（笔记 03）。排队和生成超时、提交保护已验证（笔记 04，65 项全量基线）。等长与变长 Batch、固定组 HTTP 已验证（笔记 05～07）。真实 Qwen 动态 Runner、在线准入、Worker / Dispatcher、双客户端 HTTP SSE 和 Chunked Prefill 均已验收（笔记 08～10），全量 121 项。性能与生产就绪待验收；S3～S10 尚未启动。"
    next="S2-7 已验证块账本、增量 Append、完整模型 KV 后缀包装，以及真实 Qwen 单请求 / Chunked Prefill 分页读写；下一步先替换 Continuous Runner 跨 Step Chunked Prefill 的连续 KV，再处理活跃 Batch Decode 的 Padding 拆除与逐行写回，并承接容量前进保证、LRU / 内存压力 / Continuous 已有 Session 复用与预算；随后 S2-8 Prefix Sharing 和 S2-9 综合性能、故障与显存验收。DeepInfer / vLLM / SGLang 源码对照贯穿（版本待固定 / 待研读），S0-E 继续单独回填 MoE / MLA / MTP 同口径基线。"
    planning_note="当前阶段 · 已启动；S0 施工中（A～D 闭环、E 待 MoE / MLA / MTP 接入同口径基线回填，主里程碑暂不验收）；S1 已验收（S1-A～E 必修子任务逐一验收，S1-F 候选最小实现与验收完成、掌握待回看）；S2 施工中（S2-0～2 已验收、S2-3 已验收、S2-4 已验收、S2-5 已验收、S2-6 已验收，S2-7 施工中，真实 Qwen 分页读写已验证；Squid-Serving 为 S2 实践载体、mini-vllm 为证据卡），S3～S10 尚未启动；按 S0 → S1 → S2（Squid-Serving 主线）→ S3 → S4 → S5 → S6 → S7 → S8 → S9 → S10 推进；I6 真实修复目标待本阶段形成可证伪假设后在云端 4B 复入（见 I6 卡片）"
    steps="s0:S0:性能基线:next, s1:S1:架构进阶:done, s2:S2:推理引擎:next, s3:S3:算子优化:planning, s3-long-context:S4:长上下文与高效注意力架构:planning, s4:S5:稀疏架构与低秩表示:planning, s5:S6:多卡与跨机推理:planning, s6:S7:多卡专家并行:planning, s7:S8:多机服务与异构设备池:planning, s8:S9:记忆与推理协同:planning, s9:S10:稳定性验收:planning"
>}}

{{< phase_drawer open="true" variant="planning" summary="施工蓝图（当前阶段 · S0 施工中、S1 已验收、S2 施工中） · 点击收起/展开第三阶段前置依赖、S0～S10 共 11 个主里程碑、S2 推理引擎专题、S3-0～S3-9 算子实验、S4-0～S4-9 长上下文实验、S8 下的 H1～H5 与 P1～P6 专项及总交付目标（点击上方节点可直接跳转）" >}}

{{< milestone id="s-pre" code="前置条件" title="第三阶段前置依赖与硬件环境边界" status="planning" question="研究推理系统之前，必须先满足哪些基础与硬件边界？" note1_title="DeepInfer 仓库" note1_url="https://github.com/deepseek-ai/DeepInfer" summary="明确 `I0～I5` 前置基础、Linux GPU 实验环境、Mac/MPS 非部署环境边界，以及 DeepInfer 对 SM100 / Ascend 950 的硬件约束。" >}}
1. **第二阶段 `I0～I5` 的相关基础（均已完成）**：
   - 现代模型结构与 Qwen 权重承接（`I0` 已完成）；
   - 数据与流式 IO（`I1` 已完成，见[笔记 18](/llm/llm-18-i1-data-pipeline/)）；
   - 训练加速与资源核算（`I2` 及 RTX 4070 Ti CUDA 番外已完成，见[笔记 19](/llm/llm-19-i2-environment-probe/) 与[笔记 20](/llm/llm-20-i2-windows-cuda/)）；
   - KV Cache、量化、投机解码和基础推理指标（`I3` 已完成，见[笔记 21](/llm/llm-21-i3-inference-baseline/)）；
   - 多轮 SFT、CoT-SFT、DPO、LoRA / 全参对照与 RLVR / GRPO 最小更新（`I4` 已完成，见[笔记 26](/llm/llm-26-i4-post-training-recap/)）；
   - 人工盲评、位置校准、多评委对照、paired bootstrap 与注册范围一键回归报告（`I5` 已完成，见[笔记 27](/llm/llm-27-i5-judge-calibration-regression/)）。
2. **知识储备**：具备 Python、PyTorch、Transformer 和基础训练/推理链路知识。
3. **实验环境**：已打通 Windows + WSL2（Ubuntu 24.04）+ RTX 4070 Ti 单卡 CUDA 实验环境（见[笔记 20](/llm/llm-20-i2-windows-cuda/)），作为单卡参考。S6 起按[多卡环境与通信基线](#s5-fabric)准备 Linux 同构 GPU，S8 完成[跨机服务演练](#s7-cluster)后再接入异构设备。
4. **本地环境边界**：当前 Mac + MPS 环境不作为 [DeepInfer](https://github.com/deepseek-ai/DeepInfer) 部署验收环境。
5. **DeepInfer 硬件边界说明**：[DeepInfer](https://github.com/deepseek-ai/DeepInfer) 官方目前要求特定的 NVIDIA SM100 或 Ascend 950 环境，因此：
   - **源码研读不依赖本机部署**；
   - **官方部署验证只作为具备匹配硬件后的选修**；
   - **不把普通 GPU 上无法运行 DeepInfer 写成学习失败**。
{{< /milestone >}}

{{< milestone id="s0" code="S0" title="GPU 系统基础与性能基线" status="next" status_label="◎ 施工中 · 主干 A～D 闭环，待 S0-E 回填验收" question="优化之前，能不能先建立一张可信的性能与资源账本？" summary="第三阶段起点里程碑（施工中，主里程碑暂不验收）：主干 A～D 已闭环——生成测量脚本固化（warmup、中位数与显存统计）、Qwen3-0.6B / 4B 短长 Prompt 对照、Model V3 / Qwen2.5-0.5B-Instruct 同口径基线、Host/Device / Roofline / profiler / P50/P95 / MFU 粗估口径；S0-E 待 MoE / MLA / MTP 接入同口径基线后回填（三者均已实现并验收，尚未回填）。区分 FLOPs 与实际耗时、理论 KV 与设备占用、总参 / 激活参数与显存。" >}}
- **已闭环主干（S0-A～D）**：
  - **A**：固化生成测量脚本 `scripts/s0_generation_benchmark.py` 与测试 `tests/test_s0_generation_benchmark.py`，warmup、中位数与显存统计；
  - **B**：Qwen3-0.6B / 4B 短长 Prompt 对照（BF16、单请求、KV Cache、固定 64 tokens、2 次 warmup + 5 次正式测量），记录 TTFT / Decode TPS / 总耗时 / KV / allocated/reserved；20 轮波动观察 + `torch.profiler` + nvidia-smi；慢段根因尚未确定，不写成过热降频，也不宣称环境已完全稳定；
  - **C**：Model V3 正式 V2 基线（`GPTModelV3` / `squid.model.v3_modern.gpt`，Qwen2.5-0.5B-Instruct，494,032,768 参数，BF16，537 tokens Prompt，KV 开启）：TTFT 中位数 21.632 ms、Decode 55.941 tokens/s、总耗时 1.167223 s、peak reserved 1583.35 MB；已修复“先在 GPU 加载 FP32 再转 BF16”的加载峰值污染（dtype 前移到模型上 GPU 之前）；
  - **D**：口径覆盖 Host/Device、Roofline、`torch.profiler`、P50/P95、环境波动、MFU 粗估与总参数 / 激活参数。
- **对照边界**：V3 相对 Qwen3-0.6B 的 38.46 tokens/s 两次报告约 +45.5%，但参数量、模型实现与 Prompt token 数均有差异，不得将差值全部归因于 V3 架构。
- **MFU 口径**：RTX 4070 Ti 采用 BF16 稠密峰值 80.18 TFLOPS（不采用稀疏翻倍口径）；基于 2N 的 4B Decode 粗估 MFU 约 0.283%、Prefill 约 50.1%；仅用于理解 Prefill 偏计算、Decode 偏带宽的数量级，不是精确硬件验收值。
- **测试边界**：Mac 16 passed（32.01s）；WSL 首轮因缺 Base 权重与 HF 本地缓存出现 5 个资源解析失败（非数值断言失败），补齐资源后原样重跑 16 passed（46.94s）；此为 S0 分支局部回归，不是最新全量测试套件；历史 224 passed 属于此前固化脚本阶段，不冒充新增分支后的全量回归。
- **待回填（S0-E）**：Mini MoE / MLA / MTP 均已实现并验收（MTP 见[笔记 35](/llm/llm-35-v5-forge-mtp/)）；三者接入同一套性能基线后 S0-E 才回填，S0 主里程碑暂不验收。
- **记录与决策**：实录见[笔记 32《S0 性能基线与显存账本》](/llm/llm-32-s0-performance-baseline/)（已发布）；GPT-2 旧实验不为凑完整性重跑。
{{< /milestone >}}

{{< milestone id="s1" code="S1" title="架构进阶：Mini MoE + MLA + MTP + Linear Attention / Gated DeltaNet + Mamba / Selective SSM + N-gram / PLE（候选后续）" status="done" status_label="✓ 已验收 · S1-A～E 必修闭环，S1-F 候选最小验收（掌握待回看）" date="2026-12-11" note1_title="笔记 33：V5 Forge Mini MoE" note1_url="/llm/llm-33-v5-forge-mini-moe/" note2_title="笔记 34：V5 Forge MLA" note2_url="/llm/llm-34-v5-forge-mla/" summary="第三阶段主线必修节点（计一个主里程碑，内部 S1-A～E 五个子任务均必修、不分别计数；S1-F N-gram / PLE 为候选后续，非必修、最小实现与验收完成 2026-12-14，不改变主里程碑计数）：在 S0 建立可信测量口径后，按 S1-A Mini MoE → S1-B MLA → S1-C MTP → S1-D Linear Attention / Gated DeltaNet → S1-E Mamba / Selective SSM 顺序逐一验证现代结构写对了；S1-D / S1-E 为理解 Qwen4 混合架构所必需的基础，不是追逐新名词；S1-A 为 S5 与 S7 的必要前置；不预设小模型提速，不在 S1 内提前引入分布式或生产 Serving。S1-A～S1-E 于 2026-12-03～2026-12-11 逐一验收，S1 主里程碑 2026-12-11 验收（按当前口径计 1/11）；S1-F 于 2026-12-14 最小实现与验收完成（掌握程度不如前几项，保留后续回看）；各子卡保留教学级最小实现与未完成边界。" >}}
- **定位说明**：第三阶段主线必修（不再作为第二阶段遗留选修）：计一个主里程碑，置于 S0 之后、S2 / S5 之前；先建立可信的显存、吞吐与性能测量口径，再验证 MoE / MLA / MTP 与 Linear Attention / Gated DeltaNet / Mamba，避免把结构正确、缓存收益和实际性能混为一谈。
- **五个必修子任务（依次推进）+ 一个候选后续**：
  1. **S1-A Mini MoE（已验收 2026-12-03，[笔记 33](/llm/llm-33-v5-forge-mini-moe/)）**：Top-K 路由、Shared Expert 与负载均衡，验证路由正确、负载可观察；
  2. **S1-B MLA（已验收 2026-12-04，[笔记 34](/llm/llm-34-v5-forge-mla/)）**：KV 低秩压缩进 Cache、上投影与 RoPE 兼容，对照 MHA / GQA；
  3. **S1-C MTP（已验收 2026-12-09，[笔记 35](/llm/llm-35-v5-forge-mtp/)）**：h_t 与下一 Token Embedding 融合预测下一位置 Token（enorm / hnorm / eh_proj + 单层 V5TransformerBlock），主 head 出权威 Token、MTP 出草稿、主模型验证，接受 / 拒绝 / Cache 截断与贪心输出一致；单层单草稿教学级，合成 +1 任务实测收益不外推自然语言或生产；
  4. **S1-D Linear Attention / Gated DeltaNet（已验收 2026-12-11，[笔记 36](/llm/llm-36-v5-forge-linear-attention/) / [笔记 37](/llm/llm-37-v5-forge-gated-deltanet/)）**：最小 Linear Attention 与 Gated DeltaNet 门控 / Delta Rule、V5 接入与固定 State Cache、全量 / 增量一致；
  5. **S1-E Mamba / Selective SSM（已验收 2026-12-11，[笔记 38](/llm/llm-38-v5-forge-mamba-selective-ssm/)）**：最小 Selective SSM 核心递推与 V5 接入，固定状态、历史压缩与精确检索能力的取舍；
  6. **S1-F N-gram / PLE（候选后续，最小实现与验收完成 2026-12-14，[笔记 39](/llm/llm-39-v5-forge-ngram-ple/)）**：查表式记忆与逐层表示注入——确定性 N-gram 哈希查表与可学习多 head Embedding、PLE key/value 投影与 hidden 门控、经残差流注入 hidden、V5 接入与全量 / 增量一致；非必修，与 Linear Attention / Delta Rule / SSM 形成对照而非前置依赖；掌握程度不如前几项，保留后续回看。
- **为什么新增 S1-D / S1-E（不是追逐新名词）**：这是理解 Qwen4 混合架构所必需的基础。[Qwen4 官方模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B)给出的 40 层结构为 **10 × [3 × Gated DeltaNet + 1 × Qwen Sparse Attention]**，即 30 层 Gated DeltaNet 线性注意力 + 10 层 Qwen Sparse Attention（本地 config 核对记录见[《Qwen4-35B-A3B 源码研读》](/source/qwen/qwen4-35b-a3b/)，`full_attention_interval: 4`）。必须准确区分：
  - Qwen4 直接使用的是 **Gated DeltaNet**，不是标准 Mamba 层；
  - Linear Attention / Gated DeltaNet 与 Mamba 都使用递推状态组织历史，但更新规则、训练方式和工程实现不同，不写成同一架构；
  - 固定大小状态是对历史的有损压缩，**不是无损保存全部历史**；
  - 不预设线性注意力或 Mamba 一定比 GQA / MLA 更快、更强。
- **施工顺序与 MTP 的关系**：MTP 改变解码调度与 Token 接受方式；Linear Attention / Gated DeltaNet / Mamba 改变历史状态的表示与计算。两类优化相互独立，未来可以组合。S1-A～S1-E 均已验收，当前推进 S2；S1-D / S1-E 不改变 S0-E 的既有验收范围，也不影响 Loop Transformer 等支线候选。S1-F N-gram / PLE 为候选后续，不改变必修顺序，最小实现与验收完成 2026-12-14。
- **前置关系**：S1-A Mini MoE 是 S5 稀疏架构与 S7 专家并行的必要前置；S1-B～E 同样不得默认为可跳过。必修化不意味着先做分布式、生产部署或性能优化。S1-F 为候选后续、非必修，不构成 S1-D / S1-E 的前置依赖，也不被它们依赖。
- **diy-llm 结合**：[diy-llm](https://datawhalechina.github.io/diy-llm/%E5%89%8D%E8%A8%80.html) 第 5 章（MoE 混合专家模型）；MLA / MTP 结合官方论文与源码按需调用；Linear Attention / Gated DeltaNet / Mamba 以官方论文、Qwen4 模型卡与参考实现为学习入口。
- **边界**：本节点只做结构最小验证，不要求小模型提速，不在此引入分布式；第一版只要求最小、正确、可对照，不要求生产级 CUDA / 并行 Kernel；推理副本与专家并行见 [S6](#s5) / [S7](#s6)，训练同步与分片见 [TR4](#tr4) / [TR5](#tr5)，生产部署见 `S8`。
{{< /milestone >}}

{{< milestone id="s1-moe" code="↳ S1-A" title="Mini MoE：从稠密 FFN 到稀疏专家" status="done" status_label="✓ 已验收 · 结构 / 训练 / 同口径性能闭环" sub="true" date="2026-12-03" note1_title="笔记 33：V5 Forge Mini MoE" note1_url="/llm/llm-33-v5-forge-mini-moe/" question="怎样在总参数量放大的同时，让单 token 只激活部分专家？" summary="S1 架构进阶第一步（主线必修，已验收）：Top-2 Router + 4 Routed Experts + Shared Expert 与负载均衡辅助损失落地，最小 GPTModelV5 全量 / 增量前向与 Dense 同数据训练对照跑通，跨层 FFN 共享修复复测；同 ffn_dim 下总参约 Dense 2.41 倍、peak reserved 仅 +4%，MoE 当前更慢如实记录（同宽度对照，非同计算预算）；不引入分布式。" >}}
- **施工与验收（已闭环）**：保持 Attention 主干不动，只替换 Norm2 后面的 Dense FFN；Router + Top-2 Routed Experts + Shared Expert 已实现，路由统计与负载均衡辅助损失接入模型；最小 GPTModelV5 全量与增量前向、Dense / MoE 对照训练跑通，跨层 FFN 共享问题修复并复测；总参数与每 Token 激活参数分开记录，Top-2 不等于只驻留两个专家；同口径延迟 / 显存基线完成，MoE 当前更慢不掩饰；未引入分布式、专家并行或生产 Serving。
- **学习内容**：
  - Router、Top-K 门控路由；
  - Shared Expert（共享专家）；
  - 负载均衡辅助损失（Load Balancing Loss）；
  - Capacity Factor 与 Token Dropping；
  - 总参数量与激活参数量的区别。
- **最小验收**：
  - 路由结果正确（token 被路由到正确专家）；
  - 专家负载可观察（能看出是否失衡）；
  - 与 Dense FFN 做同数据收敛对照；
  - 不要求小模型提速；
  - 不在此阶段引入分布式（Expert Parallel 留待 `S7`）。
- **验收结论（2026-12-03）**：上述最小验收已达成（见笔记 33）；这是教学级最小实现，不是生产级专家并行或 Grouped GEMM；更长序列、真实权重与真实数据长期收敛对照仍缺，不冒充已完成；同 ffn_dim 对照回答的是同宽度成本，不是所有 MoE 配置的普遍结论。
- **diy-llm 结合**：[diy-llm](https://datawhalechina.github.io/diy-llm/%E5%89%8D%E8%A8%80.html) 第 5 章（MoE 混合专家模型）
{{< /milestone >}}

{{< milestone id="s1-mla" code="↳ S1-B" title="MLA：KV 低秩压缩与缓存" status="done" status_label="✓ 已验收 · Latent KV / RoPE / 上投影闭环" sub="true" date="2026-12-04" note1_title="笔记 34：V5 Forge MLA" note1_url="/llm/llm-34-v5-forge-mla/" question="KV 低秩压缩如何进入 KV Cache，又怎样与 RoPE 兼容？" summary="S1 架构进阶第二步（主线必修，已验收）：MLAKVProjector 与 V5MLAAttention 实现 Latent KV 缓存、RoPE Key 与显式上投影，attention_type=mla 接入 GPTModelV5 并通过模型级 Cache / 增量 Decode 对照；Q 侧 RoPE 漏旋转经红队发现并以位置平移不变量测试补齐；V5 相关 44 passed、训练冒烟 loss 16.2813 → 14.6668；GQA / MLA Cache、显存与性能对照完成，理论缓存与实测占用分开；未做矩阵吸收与真实权重验证。" >}}
- **施工与验收（已闭环）**：Latent KV 与 RoPE Key 缓存、显式上投影已实现；模型级 Cache 与增量 Decode 对照通过；Q 侧 RoPE 漏旋转由红队发现并补齐位置平移不变量测试；训练冒烟通过，任务损失 16.281300 → 14.666806；GQA / MLA 的 Cache、显存与性能对照完成。
- **学习内容**：
  - KV 低秩压缩（low-rank KV compression）；
  - 压缩表示如何进入 KV Cache；
  - 上投影与 RoPE 的兼容；
  - MLA 与 MHA、GQA 的缓存和计算差异。
- **最小验收**：
  - mini MLA 前向、Cache 与生成对照；
  - 理论缓存大小与设备实测占用分开报告；
  - 不要求下载或加载 DeepSeek-V3。
- **验收结论（2026-12-04）**：上述最小验收已达成（见笔记 34）；矩阵吸收优化、真实权重、更长序列与长期训练收敛尚未验证，不代表兼容 DeepSeek 官方 MLA 实现或权重。
{{< /milestone >}}

{{< milestone id="s1-mtp" code="↳ S1-C" title="MTP：从训练目标到投机解码" status="done" status_label="✓ 已验收 · 训练 / 推理 / 接受率 / 系统收益四层证据" sub="true" date="2026-12-09" note1_title="笔记 35：V5 Forge MTP" note1_url="/llm/llm-35-v5-forge-mtp/" question="MTP 头怎样融合主干 hidden 与下一 Token Embedding 预测下一位置 Token，又怎样与 I3 的 Draft / Target 投机解码区分？" summary="S1 架构进阶第三步（主线必修，已验收）：V5MTPModule 以 enorm / hnorm / eh_proj + 单层 V5TransformerBlock 融合 h_t 与下一 Token Embedding，预测下一位置 Token；主 head 出权威 Token、MTP 出草稿、主模型验证，接受 / 拒绝 / Cache 截断与贪心输出逐 Token 一致；训练语义、推理语义、接受率与系统收益四层证据齐备（合成 +1 任务 MPS / CUDA 实测 Decode TPS +17.6%～+37.2%、总耗时 -10.2%～-21.6%，TTFT 与 Cache 成本增加）。当前为单层、单草稿教学级 MTP，不是完整生产级投机解码框架；接受率与收益不外推自然语言或生产环境；最新完整回归未运行。" >}}
- **施工与验收（已闭环）**：`V5MTPModule` 结构为 enorm（token embedding 路）/ hnorm（主干 hidden 路）/ `eh_proj`（2D→D 融合投影）/ 单层 `V5TransformerBlock`；h_t 与下一 Token Embedding 融合后预测下一位置 Token（训练侧下一 Token 来自标签，推理侧来自主 head 权威输出）；主 head 出权威 Token、MTP 出草稿、主模型验证；接受 / 拒绝 / Cache 截断后输出与贪心基线逐 Token 一致，拒绝回滚与逐轮 trace 有实现与测试。
- **四层证据**：
  1. 训练语义：多步预测目标、标签偏移、因果性、梯度路径与 checkpoint；
  2. 推理语义：候选生成、主模型验证、接受 / 拒绝、Cache 截断、与贪心基线一致；
  3. 接受率：合成 +1 任务 near / OOD 均 100%，`tokens_per_round = 2`；
  4. 系统收益：MPS 与 CUDA 同口径 benchmark（见下）。
- **性能证据（作者当前合成 +1 任务上的实测，4 warmup + 20 measure，中位数，FP32、贪心、max_new_tokens=16）**：

| 指标 | MPS near | MPS OOD | CUDA near | CUDA OOD |
|---|---|---|---|---|
| Decode TPS（baseline → MTP） | 205.39 → 241.46（+17.6%） | 192.69 → 232.14（+20.5%） | 338.91 → 464.97（+37.2%） | 335.84 → 458.66（+36.6%） |
| 总耗时（baseline → MTP） | 84.88 → 76.26 ms（-10.2%） | 89.97 → 79.91 ms（-11.2%） | 51.80 → 40.60 ms（-21.6%） | 51.75 → 41.08 ms（-20.6%） |

- **成本与显存边界（同表保留）**：TTFT 增加（MPS near 6.26 → 13.72 ms、CUDA near 3.38 → 7.92 ms 量级）；Cache 理论估算增加约 21.1%（布局估算，非峰值实测）；baseline 与 MTP 的真实 `peak_allocated` 均为 8.641024 MB、`peak_reserved` 均为 23.068672 MB——真实峰值相同不等于零开销：当前模型太小，Cache 差异低于可观测粒度，且 baseline 同样加载了 MTP 模块权重，比较的是“是否使用投机解码”而非“有无 MTP 模块”。
- **接受率口径边界**：near / OOD 100% 接受率来自当前合成 +1 任务；这些 Prompt 已参与方案选择，应视为开发集，不得称为 untouched 最终泛化证明；不接受把合成任务接受率直接外推为自然语言或生产环境收益。
- **S1-C 完成后保留的边界与后续优化项（不是 S1-C 失败）**：最新完整回归未执行（历史 282 passed 属于此前阶段，不冒充当前全量验收）；MLA + MTP decode 未验证；`generate_with_mtp` 两个 decode 守卫未测试；真实 MTP 自身 Cache 的接受后续路径仍需专项验收；自然语言与真实大模型训练未验证；最终 untouched holdout 未执行；生产级 kernel、调度与多候选深度未实现。
- **与 I3 的区别**：I3 是独立 Draft / Target 双模型投机解码；S1-C 是同一模型内的 MTP 辅助头出草稿、主模型验证，权重与主干共享，不引入第二个独立模型。
{{< /milestone >}}

{{< milestone id="s1-linear-attn" code="↳ S1-D" title="Linear Attention / Gated DeltaNet：从注意力历史到固定状态递推" status="done" status_label="✓ 已验收 · Linear Attention / Gated DeltaNet 两个最小子阶段闭环" sub="true" date="2026-12-11" note1_title="笔记 36：V5 Forge Linear Attention" note1_url="/llm/llm-36-v5-forge-linear-attention/" note2_title="笔记 37：V5 Forge Gated DeltaNet" note2_url="/llm/llm-37-v5-forge-gated-deltanet/" question="历史能否从逐 Token KV Cache 改为固定大小的递推状态？门控与 Delta Rule 怎样保留、修正与遗忘？" summary="S1 架构进阶第四步（主线必修，已验收 2026-12-11）：最小 Linear Attention 全序列前向与逐 Token 状态递推、Gated DeltaNet 门控 / Delta Rule 与保留 / 修正 / 遗忘，V5 接入与固定 State Cache；定向修正、门控边界、因果性、全量 / 增量一致、训练 Loss 与门控投影梯度、checkpoint 闭环；Mac 全量 308 passed、WSL / CUDA 专项 16 passed；MPS / CUDA 同协议对照：Gated Delta 固定 Cache 与 Decode 收益两设备成立，但顺序 Prefill 使 CUDA 总耗时未领先，Linear Decode 收益具明显设备差异。完整 Block、并行 Prefill、质量与长序列检索、MTP 组合与生产级实现仍未覆盖。" >}}
- **定位说明**：新增主线必修子任务，计入 S1 的一个主里程碑、不分别计数；置于 S1-C MTP 之后。动机来自理解 Qwen4 混合架构所必需的基础（40 层 = 10 × [3 × Gated DeltaNet + 1 × Qwen Sparse Attention]，见 S1 主卡与[官方模型卡](https://huggingface.co/Qwen/Qwen4-35B-A3B)），不是追逐新名词。
- **施工与验收（已闭环）**：
  1. **最小 Linear Attention（[笔记 36](/llm/llm-36-v5-forge-linear-attention/)）**：从 QK^T 与逐 Token KV Cache 出发理解线性注意力的状态表示；全序列前向与逐 Token 状态递推一致；
  2. **Gated DeltaNet（[笔记 37](/llm/llm-37-v5-forge-gated-deltanet/)）**：门控、Delta Rule、保留 / 修正 / 遗忘；V5 接入与固定 State Cache；定向修正、alpha / beta 门控边界、因果性、全量 / 增量一致；训练 Loss、门控投影梯度与 checkpoint。
- **验收实绩（2026-12-11，笔记 37 十六 / 十七节）**：Mac 全量 `308 passed, 2 warnings`；WSL / CUDA 专项 `16 passed`；MPS / CUDA 同协议（FP32、64 / 512 Prompt、16 新 Token、2 warmup + 5 测量取中位数）完成 Cache / Prefill / Decode / 总耗时对照。
- **性能结论（简短，详见笔记 37）**：Linear / Gated Delta 的固定 State Cache 不随 Prompt 增长（34,816 B / 32,768 B，CUDA 复核与 MPS 一致）；Gated Delta 的 Decode 收益在 MPS / CUDA 都成立（CUDA 64 / 512 较 Linear +32.6% / +30.8%），但 Prefill 为四组最慢、CUDA 总耗时未领先；Linear 在 MPS 的 Decode 优势未延续到 CUDA；总耗时不能只用 Big-O 或 Cache 大小解释。
- **保留边界（笔记 37 §16.6 / §17.3）**：论文完整 Block 的 short convolution、输出门控等结构；分块或并行 Prefill；模型质量、检索能力与长序列泛化评估；Gated Delta + MTP 组合验收；生产级 kernel、分布式与真实大模型验证。固定大小状态是对历史的有损压缩，不是无损保存全部历史；不预设线性注意力一定比 GQA / MLA 更快、更强；Gated DeltaNet 与 Mamba 更新规则、训练方式和工程实现不同，不写成同一架构（Mamba / Selective SSM 见 `S1-E`）。
{{< /milestone >}}

{{< milestone id="s1-mamba" code="↳ S1-E" title="Mamba / Selective SSM：选择性状态空间模型与 Scan" status="done" status_label="✓ 已验收 · 最小实现与学习验收（非完整 Mamba）" sub="true" date="2026-12-11" note1_title="笔记 38：V5 Forge Mamba / Selective SSM" note1_url="/llm/llm-38-v5-forge-mamba-selective-ssm/" question="连续状态空间模型怎样离散化进入序列计算？Selective SSM 如何让参数依赖输入，顺序 Scan 又怎样对应高效并行训练？" summary="S1 架构进阶第五步（主线必修，已验收 2026-12-11）：标量状态递推与历史权重展开、连续 SSM 与离散化、输入相关 Δ / B / C 参数化、最小 Selective SSM 核心递推、V5SelectiveSSM 模块与 GPTModelV5 接入；全序列与逐 Token 增量 Decode 一致，训练 Loss 与 delta_proj / B_proj / C_proj / out_proj / A_log 梯度、checkpoint 往返闭环；WSL / CUDA 专项 15 passed，Mac 最新全量回归 319 passed（2 warnings 为 Agg 后端 plt.show() 提示）；MPS / CUDA 同协议性能与 Cache 对照。完成仅指最小实现与学习验收：完整 Mamba Block、Chunkwise / Parallel Scan、模型质量与长序列泛化、SSM + MTP 组合与生产级实现仍未覆盖。" >}}
- **定位说明**：新增主线必修子任务，计入 S1 的一个主里程碑、不分别计数；置于 S1-D 之后。Qwen4 直接使用的是 Gated DeltaNet，不是标准 Mamba 层；本节点用于理解 SSM 路线并与 S1-D 形成对照，不宣称 Qwen4 使用 Mamba。
- **施工与验收（已闭环，2026-12-11，详见[笔记 38](/llm/llm-38-v5-forge-mamba-selective-ssm/)）**：
  1. 标量状态递推与历史权重展开；
  2. 连续 SSM 与离散化的基本理解；
  3. 输入相关的 Δ、B、C 参数化；
  4. 最小 Selective SSM 核心递推；
  5. V5SelectiveSSM 模块与 GPTModelV5 接入；
  6. 全序列与逐 Token 增量 Decode 一致；
  7. 训练 Loss、delta_proj / B_proj / C_proj / out_proj 与 A_log 梯度；
  8. checkpoint 往返；
  9. MPS / CUDA 同协议性能与 Cache 对照。
- **真实测试结果**：WSL / CUDA 专项 `15 passed`；Mac 最新全量回归 `319 passed, 2 warnings in 466.05s`；两条 warning 来自 `plt.show()` 在 Agg 非交互后端中的提示，不影响测试通过。
- **性能结论（简短，详见笔记 38 §13）**：
  - Selective SSM Cache 在 MPS / CUDA 的 64 / 512 Token 下均固定为 2,048 B；
  - MPS 上，当前最小 Selective SSM 在两种 Prompt 下取得最快 Decode TPS 和总耗时；
  - CUDA 上，Selective SSM 在 512 Token 时取得五组最高 Decode TPS，但总耗时仍未超过 GQA / MLA；
  - Selective SSM 的向量递推具有 Decode 收益，但当前顺序 Prefill 仍是主要成本，收益具有明显设备差异；
  - 当前结果只适用于教学随机小模型、FP32、单请求和当前 Python 递推实现，不能推广为生产环境普遍加速结论。
- **未完成边界（完成 ≠ 完整 Mamba / 生产级）**：完整 Mamba Block 与内部状态扩展；short convolution、输出门控等结构；Chunkwise / Parallel Scan；模型质量、检索能力与长序列泛化；Selective SSM + MTP 组合验收；生产级 Kernel、分布式与真实大模型验证。当前 Selective SSM 的状态为 `[B,state_dim]`，不要将其与 Gated Delta 的 `[B,H,Dk,Dv]` 直接等同，也不要把 Cache 差异全部解释为 SSM 天然更省（笔记 38 §13.6）。固定状态不是无损保存全部历史；长上下文混合架构实验见 [S4-6](#s4-6)。
{{< /milestone >}}

{{< milestone id="s1-ngram-ple" code="↳ S1-F" title="N-gram / PLE：查表式记忆与逐层表示注入" status="done" status_label="✓ 已验收 · 最小实现与学习验收（掌握待回看）" sub="true" date="2026-12-14" note1_title="笔记 39：V5 Forge N-gram / PLE" note1_url="/llm/llm-39-v5-forge-ngram-ple/" question="Token Embedding 之外，怎样用确定性 N-gram 哈希查表与逐层嵌入表（PLE）为模型额外注入局部短语或逐层表示？" summary="S1 架构进阶候选后续（非必修、不分别计数；最小实现与验收完成 2026-12-14）：N-gram 哈希查表核心（shift 对齐当前与历史 Token，乘法 / XOR / 取模 / head 偏移生成查表 ID）、可学习多 head N-gram Embedding、PLE key_proj / value_proj 与当前 hidden 门控、经残差流注入 hidden 而非拼接标准 KV Cache、N-gram 增量历史上下文、V5 Block 接入；全量与逐 Token 增量 Decode 一致，训练 Loss 与 N-gram 表 / key/value 投影梯度、checkpoint 往返、嵌套 Cache 张量字节统计闭环；相关 20 passed、tests/attention 与 tests/model 回归 49 passed、Mac 最新全量回归 330 passed（2 warnings 为 Agg 后端 plt.show() 提示）。掌握程度不如前几项：基本机制已理解，后续需要回看；官方完整 PLE、官方哈希 / 词表兼容、Offload 与生产级查表、系统消融、巨大表内存账本与会话级 Side Cache 仍未覆盖。" >}}
- **定位说明**：候选后续阶段（最小实现与验收完成 2026-12-14，非必修、不分别计数），置于 S1-E Mamba / Selective SSM 之后；不新增顶层主里程碑，不改变第三阶段 S0～S10 共 11 个主里程碑的口径，S1 仍计一个主里程碑。S1-A～E 主要研究历史如何进入 State、如何更新和读取；S1-F 研究如何通过查表，为模型额外注入局部短语或逐层表示。N-gram / PLE 与 Linear Attention、Delta Rule、SSM 可以形成对照，但不是它们的前置依赖。
- **学习目标（立项时）**：
  1. 理解 Token Embedding 之外的 N-gram 表示学习；
  2. 实现确定性的 2-gram / 3-gram 哈希查表与嵌入投影；
  3. 实现一个简单的逐层嵌入表及残差注入；
  4. 验证 N-gram 构造不使用未来 Token，保持因果性；
  5. 完成形状、确定性、因果性、训练 smoke 与 checkpoint 验收；
  6. 对比总参数、实际查表参数、内存成本，以及与 SSM 递推状态记忆的差异；
  7. 理解 PLE 如何为不同层提供额外嵌入信号，以及它与 tok_emb / out_head 可学习表示的关系。
- **验收记录（2026-12-14，[笔记 39](/llm/llm-39-v5-forge-ngram-ple/)）**：
  - N-gram 哈希查表核心：shift 对齐当前与历史 Token，乘法、XOR、取模和 head 偏移生成查表 ID；可学习多 head N-gram Embedding；
  - PLE key_proj / value_proj 与当前 hidden 门控，通过残差流注入 hidden，而不是拼接到标准 KV Cache；N-gram 增量历史上下文；V5 Block 接入；
  - 全量与逐 Token 增量 Decode 一致；训练 Loss 与 N-gram 表、key/value 投影梯度；checkpoint 往返；嵌套 Cache 张量字节统计；
  - N-gram / PLE、训练、checkpoint 与相关回归 20 passed；tests/attention 与 tests/model 相关回归 49 passed；Mac 最新全量回归 330 passed，2 warnings（plt.show() 在 Agg 非交互后端中的提示，不影响测试通过）。
- **掌握边界**：最小实现与验收完成，基本机制已理解，但掌握程度不如前几项，后续需要回看；不能用测试通过代替掌握程度。
- **边界**：
  - 只做教学最小实现，不涉及巨大 N-gram 词表；
  - 不实现 CPU / SSD Offload、生产级查表 kernel 或分布式存储；
  - 不把查表式记忆写成 Linear Attention / Delta Rule / SSM 的替代品；
  - 不提前宣称模型质量、参数效率或生产性能收益；
  - 仍未覆盖：官方完整 PLE 的 short convolution、Hyper-Connections 和完整门控细节；官方哈希种子、压缩 Tokenizer 和巨大质数词表的兼容实现；CPU / SSD Offload、生产级查表 Kernel 或分布式存储；PLE 对模型质量、冗余信息和残差尺度的系统消融；巨大 N-gram 表的总参数与实际查表内存账本；会话级 N-gram Side Cache。
{{< /milestone >}}

{{< milestone id="s2" code="S2" title="从单请求推理到多请求推理引擎" status="next" status_label="◎ 施工中 · S2-0～6 已验收，S2-7 施工中，真实 Qwen 分页读写已验证" question="模型能生成之后，系统怎样让一条请求从到达到结束都处于可解释的状态，并同时接住多条请求？" note1_title="手搓推理系统 04 · 重读一次请求的生命周期" note1_url="/inference-systems/squid-serving-04-request-path-review/" note2_title="手搓推理系统 10 · Token 预算与 Chunked Prefill" note2_url="/inference-systems/squid-serving-10-chunked-prefill/" summary="第三阶段推理引擎专题（施工中，计一个主里程碑）：S2-0～S2-6 已于 2026-12-24 全部验收，T01～T10 全部完成。当前已覆盖单请求、多轮 Session、KV 复用、FIFO、预算 / TTL、取消 / 超时 / 背压、静态与变长 Batch、Continuous 动态 Runner、真实 HTTP SSE、Token 预算和 Chunked Prefill，全量 121 项。真实 Qwen 整段 / 分块输出与 KV 一致。S2-7 的真实 Qwen 单请求与 Chunked Prefill 分页读写已验证，下一步接入 Continuous Runner；随后 S2-8 Prefix Sharing 和 S2-9 综合验收。" >}}
- **定位与主线**：Squid-Serving 是 S2 的实践载体（`mini-vllm` 卡为其实践与证据卡，不另计数）；按“主干先行，局部进化，持续验收”：先跑通单请求与多轮 Session 主干，再逐局部进化调度、KV 管理与前缀复用。保留正确性、状态、资源、性能四本账，允许得出“当前规模下机制开销大于收益”的结论，不预设提速。
- **四个学习单元 · 十个子阶段**：
  1. **推理正确性（S2-0～S2-2，已验收）**：单请求生成与停止边界；多轮 Session 与完整历史重算；KV 复用、前缀校验与失效回退。
  2. **请求与资源生命周期（S2-3～S2-5，已验收）**：FIFO / Scheduler / 请求状态、V1 时间线与分段指标；KV 预算、Session 释放、TTL 惰性与主动巡检；SSE、取消、超时、慢客户端背压与提交竞争。生产级调优明确归 S2-9，不再作为本单元开放式尾巴。
  3. **多请求推理机制（S2-6～S2-8，施工中）**　[S2-6](#s2-6) A～D 已全部验收；S2-7 施工中，真实 Qwen 分页读写已验证，随后 S2-8 前缀共享。各子阶段的 A～D 步骤不另计数。
  4. **综合验收（S2-9，未开展）**：四组实现对照、故障与资源验证、三方源码总结与能力边界。
- **源码研读贯穿（非启动前置）**：每个单元先手搓最小机制，再对照相应工业源码并总结差异——
  - S2-0～2：DeepInfer 请求入口、Engine、Worker、ModelExecutor、Sampler（待研读）；
  - S2-3～5：vLLM V1 Scheduler、请求状态、输出与资源生命周期（版本待固定 / 待研读）；
  - S2-6：vLLM V1 调度步、batch 构造与变长处理（版本待固定 / 待研读）；
  - S2-7：vLLM V1 KV Cache Manager / Block Pool（版本待固定 / 待研读）；
  - S2-8：SGLang Radix Cache（版本待固定 / 待研读）；
  - S2-9：DeepInfer / vLLM / SGLang 三方综合对照与差异总结。
  - 版本纪律：记录实际研读的 tag / commit，未固定一律标“待固定 / 待研读”；区分已阅读 / 已理解 / 已手搓 / 已验证四层，设计层阅读不算源码研读，源码研读不算手搓验证。当前仅有设计层阅读（版本未固定），逐项源码研读均待固定 / 待研读。
- **设计与证据分工**：[手搓推理系统 01 · 架构设计与验收清单](/inference-systems/squid-serving-01-architecture/) 为设计参考；[02 · 第一次 HTTP SSE](/inference-systems/squid-serving-02-first-sse/) 为生成与 KV 基线证据；[03 · 请求状态机与 TTL 惰性淘汰](/inference-systems/squid-serving-03-request-state-ttl/) 记录状态机、TTL、取消与背压。[04 · 重读一次请求的生命周期](/inference-systems/squid-serving-04-request-path-review/)复核超时与提交边界，沿用 65 项测试基线。[05～08 的组批证据](#mini-vllm)和 [CS349D 作业对照](#cs349d)分开记录。
- **可观测性（S2-3 已完成 V1 基线，后续按机制扩展）**：保留 `reused_token_count`、`num_computed_tokens`、`kv_cache_bytes`、`budget_available_bytes`、`request_id / session_id`、`finish_reason` 和状态迁移历史；V1 FIFO 已具备到达 / 入队 / 开始 / 首 Token / 完成时间线、排队 / Prefill / Decode、TTFT / TPOT 与输出吞吐。S2-6D 已补逻辑调度步与 `input_tokens` 对照；Continuous 墙钟分段、实际 GPU 显存、KV 分配 / 峰值、块利用率 / 碎片 / 前缀命中率随 S2-7、S2-8 和 S2-9 扩展，不再把已完成的 V1 指标写成待补。`reused_token_count` 是逻辑跳过计数，不是实测加速。
- **保留的阅读目标（非启动前置）**：按 `examples/offline_inference.py` → `engine/llm_engine.py` → `worker` → `model_executor` → `models / layers / sampler` → `distributed` → `tests` 顺序研读 DeepInfer；重点理解 entrypoint / engine / worker / model executor 职责、prefill 与 decode 调用关系、DP / CP / EP 参数位置、Scheduler / KV Cache / Kernel 职责与衔接、MoE / MLA / MTP 如何接入推理引擎、日志 / 指标 / 断言 / 测试如何进入主链路、DeepInfer 与 vLLM / SGLang / TensorRT-LLM 的继承与借鉴关系。阅读交付物：一张 DeepInfer 请求链路图、一张源码目录与职责地图、一条 prefill/decode 调用链、一份 MoE / MLA / MTP 接入方式对照说明、一份“它已经解决什么、开源版没有包含什么”的边界说明；阅读验收：能从一次 `llm.generate()` 讲到模型执行与输出，不把底层算子、推理框架和完整生产集群混为一谈，不虚构未实际阅读过的源码细节。S2 内不要求实现这些工业能力或部署 DeepInfer。
- **计数与依赖**：S2 计一个主里程碑；S2-0～S2-9 与各 A～D 步骤不计数；S0-E 为独立回填项、不作 S2 前置；S1 已验收不回退，也不以“精通”作为 S2 启动前提；严格 Batch Invariance 留到 S10，Paged Attention Kernel 留到 S3 或后续。
- **版本与阶段衔接**：`S3` 的真正 Paged Attention 与融合 Kernel 属后续优化，不阻塞 Block Manager 与调度验收；`S8` 与生产级 vLLM / SGLang 对照，分析 Continuous Batching / Paged KV / Prefix Cache / 背压与生产实现的差距，不用教学实现冒充生产能力；`S10` 将随机到达 / 混合长度 / 取消 / 异常 / Cache 耗尽 / 共享前缀 / 恢复与严格 batch invariance 纳入综合验收。
{{< /milestone >}}

{{< milestone id="s2-0" code="S2-0" title="单请求生成与停止边界" status="done" status_label="✓ 已验收 · T01/T02 映射完成" date="2026-12-24" sub="true" question="Prefill 采样的首个 Token，是否和 Decode 一样检查 EOS 与长度上限？" note1_title="手搓推理系统 02 · 第一次 HTTP SSE" note1_url="/inference-systems/squid-serving-02-first-sse/" note2_title="手搓推理系统 01 · 架构设计与验收清单" note2_url="/inference-systems/squid-serving-01-architecture/" summary="推理正确性单元已验收：固定模型、输入、dtype 与解码参数，对照 V4 串行贪心基线；单请求生成、EOS / 长度停止、SSE 增量和实际 Forward 次数均已核对。T01 覆盖首步 EOS 的零 Decode、无 EOS 文本、单次 done 与 Session 提交；T02 覆盖长度上限 1 的单次 Forward、长度停止和真实 KV。2026-12-24 验收映射见架构清单。" >}}
- **T01 证据**：`test_first_token_eos_has_no_decode`、`test_first_token_eos_http_commits_session_with_single_done` 和空文本 / EOS 输出测试共同覆盖运行时与 HTTP 提交边界。
- **T02 证据**：`test_length_one_does_not_run_extra_decode` 验证一次 Forward、`finish_reason=length` 和 KV 数量；HTTP `max_new_tokens=1` 的提交路径保留在 Session 并发回归中。
- **验收边界**：本子阶段 T01 / T02 已闭环；Continuous 后加入请求的严格 `max_new_tokens=1` 语义也已随 S2-6C 于 2026-12-24 验收，不影响单请求 V1 的独立结论。
{{< /milestone >}}

{{< milestone id="s2-1" code="S2-1" title="多轮 Session 与完整历史重算" status="done" status_label="✓ 已验收 · T03/T09/T10 映射完成" date="2026-12-24" sub="true" question="done 之后立即追问，能否读到完整问答？关闭跨轮复用后，第二轮是否与串行基线一致？" note1_title="手搓推理系统 02 · 第一次 HTTP SSE" note1_url="/inference-systems/squid-serving-02-first-sse/" note2_title="手搓推理系统 01 · 架构设计与验收清单" note2_url="/inference-systems/squid-serving-01-architecture/" summary="推理正确性单元已验收：网关从 Session 快照构造本轮输入，done 后立即追问可读到完整问答，历史只追加一次；关闭跨轮 KV 复用后，完整历史重算与独立串行基线逐 Token 一致；A/B 双 Session 交替准备与 KV 归属均有回归。T03 / T09 / T10 映射于 2026-12-24 完成。" >}}
- **T03 证据**：真实 `smoke_session_recompute.py` 中 40 个 Prompt Token 生成 16 个 Token，与独立基线完全一致，`num_computed_tokens=55`、真实 KV 为 55；无缓存回退由 `test_missing_cache_returns_full_input` 覆盖。
- **T09 / T10 证据**：双 Session 历史与 `past_kv` 隔离、下一轮完整快照、HTTP done 后继续请求且不重复追加均有定向测试。
- **真实复用复核**：`smoke_session_cache_reuse.py` 复用 23 个 Token、增量输入 17 个，复用与完整重算输出一致，两条路径计算数量和真实 KV 均为 55；该证据同时服务 S2-2，但不提前关闭 T04～T07。
{{< /milestone >}}

{{< milestone id="s2-2" code="S2-2" title="KV 复用、前缀校验与失效回退" status="done" status_label="✓ 已验收 · T04～T07 与排队失效完成" date="2026-12-24" sub="true" question="打开复用后，如何证明结果一致、计算确实减少？缓存失效后能否回退完整重算？" note1_title="手搓推理系统 02 · 第一次 HTTP SSE" note1_url="/inference-systems/squid-serving-02-first-sse/" note2_title="手搓推理系统 01 · 架构设计与验收清单" note2_url="/inference-systems/squid-serving-01-architecture/" summary="推理正确性单元已验收：跨轮复用 23 个 Token、增量计算 17 个，与完整重算的 16 个输出 Token 一致，两条路径计算数量和真实 KV 均为 55；前缀中间变化会放弃整段旧 KV，从位置 0 完整重算；历史裁剪后 33 个 Prompt Token 与独立基线一致，计算数量和 KV 均为 48；末 Token 未入 KV 时按实际缓存长度补算。排队期间缓存删除的真实 FIFO 场景已验证执行时重新读取缓存并回退完整输入。" >}}
- **T04～T07 证据**：真实复用 Smoke、前缀失配生成对照、历史裁剪真实 Smoke、末 Token 补算单元测试均通过，逐项映射见架构清单。
- **排队失效证据**：`test_cache_invalidated_while_waiting_recomputes_full_input` 让第二请求在 FIFO 等待期间删除旧 KV；获得执行槽后返回 `reused_token_count=0`、位置 0 和完整输入，文本历史只追加一次，新 KV 与计算数量一致。
- **验收边界**：本子阶段覆盖连续 KV 的 V1 复用与失效回退；Paged KV、Prefix Sharing 和更复杂容量淘汰分别归 S2-7 / S2-8，不在此提前扩张。
{{< /milestone >}}

{{< milestone id="s2-3" code="S2-3" title="FIFO、Scheduler 与请求状态" status="done" status_label="✓ 已验收 · V1 状态机与分段指标完成" date="2026-12-24" sub="true" question="两条请求同时到达，谁先执行？状态迁移与分段耗时是否可解释？" note1_title="手搓推理系统 03 · 请求状态机与 TTL 惰性淘汰" note1_url="/inference-systems/squid-serving-03-request-state-ttl/" note2_title="手搓推理系统 04 · 重读一次请求的生命周期" note2_url="/inference-systems/squid-serving-04-request-path-review/" summary="请求与资源生命周期单元已按 V1 范围验收：RequestStateTracker 状态机接入真实 FIFO 与 HTTP，每个 request_id 保留完整迁移历史；release / finish / fail 分离，真实终态与 FIFO 顺序有证据。done 新增到达→入队→开始→首 Token→完成相对时间线，以及 queue / Prefill / Decode / TTFT / TPOT / 输出吞吐。HTTP 17 项、全量 108 项通过。" >}}
- **状态证据**：合法 / 非法迁移、终态不可重入、真实 HTTP 正常完成、并发提交与预算拒绝终态均保留；FIFO 单槽顺序有真实请求证据。
- **时间线证据**：`test_generate_done_contains_request_timing` 验证字段非负、enqueue ≤ start ≤ first_token ≤ finish、TPOT 和输出吞吐；字段口径见笔记 04 的 2026-12-24 追加。
- **验收边界**：本卡关闭 V1 FIFO 的状态与最小可观测性；Continuous 的逻辑调度步指标已随 S2-6C 策略对照验收，墙钟逐步指标、完整并发分布与性能调优归 S2-9。
{{< /milestone >}}

{{< milestone id="s2-4" code="S2-4" title="KV 预算、Session 占用与释放" status="done" status_label="✓ 已验收 · T08 与 TTL 主动巡检完成" date="2026-12-24" sub="true" question="预算不足时请求是否被明确拒绝？释放之后预算是否真的归还？" note1_title="手搓推理系统 03 · 请求状态机与 TTL 惰性淘汰" note1_url="/inference-systems/squid-serving-03-request-state-ttl/" note2_title="手搓推理系统 04 · 重读一次请求的生命周期" note2_url="/inference-systems/squid-serving-04-request-path-review/" summary="请求与资源生命周期单元已按明确 V1 范围验收：KV 专用预算与真实 tensor 字节账本保留；新请求及已有 Session 的输入超预算均明确 503 / FAILED，历史和旧 KV 不变、无预留泄漏。TTL 惰性过期继续有效，并新增可启停后台巡检，无需 get 即删除过期 KV、归还 Session 预算、保留文本历史。T08 定向 4 项、生命周期 4 项及全量 110 项通过。" >}}
- **T08 证据**：新 Session 与已有 Session 两条 HTTP 超预算路径均验证拒绝、终态、历史 / KV 不变和预算账本；MemoryBudgetManager 单元测试覆盖拒绝与异常释放。
- **主动巡检证据**：`test_background_sweeper_evicts_without_lazy_get` 通过后台 Event 等待真实删除，直接检查底层 CacheManager 与预算，证明不是惰性 get 触发；`serve.py` 接入可配置巡检间隔和关闭清理。
- **验收边界**：LRU、内存压力触发与连续请求容量准入明确迁移至 S2-7 C 容量管理，不作为本卡永久尾巴；本卡验收 V1 预算、释放和 TTL 生命周期。
{{< /milestone >}}

{{< milestone id="s2-5" code="S2-5" title="SSE、取消、超时与背压" status="done" status_label="✓ 已验收 · V1 与 Continuous 最小生命周期完成" date="2026-12-24" sub="true" question="客户端断开或读得太慢时，服务端是否还在继续计算和写？" note1_title="手搓推理系统 03 · 请求状态机与 TTL 惰性淘汰" note1_url="/inference-systems/squid-serving-03-request-state-ttl/" note2_title="手搓推理系统 04 · 重读一次请求的生命周期" note2_url="/inference-systems/squid-serving-04-request-path-review/" summary="请求与资源生命周期单元已按 V1 + Continuous 最小范围验收：V1 主动取消、断连、排队 / 生成超时、提交互斥和有界背压保留；Continuous 取消携带 cancelled / timeout 原因，活跃 Forward 超时不提交 Session / KV，准备阶段异常会清理 Timer / Worker / Writer。慢 Writer、队列超时、每请求溢出取消和 TCP RST on_error 均有组合回归，39 项定向、全量 111 项通过。" >}}
- **V1 证据**：等待 / 执行取消、CANCELLING→CANCELLED、重复与终态取消拒绝、COMMITTING 后超时失效、错误事件背压和 Writer 原始异常分类均保留。
- **Continuous 证据**：`test_continuous_http_timeout_cancels_without_commit` 验证 Timer 在阻塞 Forward 期间请求 timeout，释放后不继续 Decode、不提交；TCP RST 由 SSEWriter.on_error 立即传播取消；准备阶段异常保护已复核。
- **背压证据**：慢 Writer 不静默丢弃、StreamEventBuffer 写入超时、Dispatcher 每请求有界溢出只取消对应请求，取消 / 背压组合 39 项通过。
- **验收边界**：生产级超时 / 背压参数调优、输出队列性能与完整负载曲线明确移交 S2-9；Continuous 预算和已有 Session 复用不属于本卡关闭条件。
{{< /milestone >}}

{{< milestone id="s2-6" code="S2-6" title="Continuous Batching：从静态 Batch 到调度步" status="done" status_label="✓ 已验收 · A～D 与真实 Qwen 对照完成" date="2026-12-24" sub="true" note1_title="手搓推理系统 09 · Continuous Runner 动态化" note1_url="/inference-systems/squid-serving-09-continuous-runner-runtime/" note2_title="手搓推理系统 10 · Token 预算与 Chunked Prefill" note2_url="/inference-systems/squid-serving-10-chunked-prefill/" question="两个不同历史长度的请求，能否在同一次 forward 正确执行并动态加入退出？" summary="A 静态 Batch、B 变长 Batch、C Continuous Batching、D 调度预算与 Chunked Prefill 全部验收。支持在线提交、独立退出、取消、有界输出、真实 HTTP SSE、活跃上限和每步输入 Token 预算；长 Prompt 分块累积 KV、中间不采样、最后采样，并可与活跃 Decode 交替。真实 Qwen 整段 / 分块 Token、计算数量和 KV 一致；整段 5 次 Forward、分块 8 次，最大新增输入 5→2，长请求首 Token 晚两个调度步。全量 121 项。" >}}
- **A / B 证据**　静态与变长 Batch 已验证共享 Forward、交错 EOS、逐行位置、有效 Mask、左 Padding 和写回去 Padding；固定组 HTTP 保留回归。
- **C 证据**　动态 Runner、在线 submit、结果 drain、Token 事件、Worker / Dispatcher、取消、有界输出与真实 HTTP SSE 已验收；首 Token EOS / 长度 1 不多生成，同轮与延后 Decode 有实际策略对照。
- **D 证据**　`max_batch_size`、`max_tokens_per_step`、`input_tokens` 事件、跨 Step `ContinuousPrefillProgress`、Decode 交替和分块取消均有测试；真实 `smoke_chunked_prefill.py` 与 `smoke_continuous_chunked.py` 通过。
- **验收边界**　本卡完成 Continuous Batching + 连续 KV 的调度机制；初始整段组批等长限制仍在，Continuous 已有 Session 复用 / 预算 / LRU / 容量准入归 S2-7，实际 GPU 显存、墙钟性能和严格 Batch Invariance 归后续综合验收。
{{< /milestone >}}

{{< milestone id="s2-7" code="S2-7" title="Paged KV 与 Block Manager" status="next" status_label="◎ 施工中 · 真实 Qwen 分页读写已验证" date="2026-12-25" sub="true" note1_title="手搓推理系统 11 · Block Manager 与 Paged KV" note1_url="/inference-systems/squid-serving-11-paged-kv-block-manager/" question="物理块不够时，已准入的请求怎样继续生成？" summary="S2-7 已验证 BlockManager、真实固定槽位读写、增量 Append 与完整模型 KV 后缀包装；真实 Qwen 单请求完整 Prefill + Decode、Chunked Prefill 两条 Smoke 的 Token、Forward 次数和逐层 KV 均与基线一致，max_kv_diff 均为 0.0。Block / Paged KV 8 项定向、全量 129 项通过。Continuous Runner、容量管理和完整异常生命周期尚未完成。" >}}
- **A Block Manager（最小账本已验证）**：Block Pool、BlockTable、Free List 与引用计数；分配、原子扩容、引用释放和序列幂等清理有定向测试。
- **B 真实 Paged KV（单请求接入已验证，Runner 待做）**：真实 K/V 已进入固定槽位块，支持全量快照、增量 Append 和完整模型 KV 后缀包装；gather 仅为临时执行视图。真实 Qwen 单请求与 Chunked Prefill Smoke 已通过，活跃 Batch Decode 的 Padding 拆除、逐行写回与 Continuous Runner 生命周期仍未完成。
- **C 容量管理（未开展）**：定义上下文上限 / max_new_tokens / 准入与等待原因；空池容纳不下的请求明确拒绝；按需分配、LRU / 内存压力、Continuous 容量准入 / 预算和已有 Session KV 复用待实现。
- **D 资源生命周期（部分基础）**：已有重复序列释放与 BlockTable 引用保护；完成 / 取消 / 异常 / 部分分配失败、共享引用凭证和旧数据隔离仍需系统验收。
- **可选压力实验与源码对照**：Decode 途中耗尽页、保守准入与撤回重排留作后续；vLLM 版本待固定 / 待研读，Paged Attention Kernel 留到 S3 或后续。
{{< /milestone >}}

{{< milestone id="s2-8" code="S2-8" title="Prefix Sharing 与 Radix Cache" status="planning" status_label="规划中 · 未开展" sub="true" note1_title="手搓推理系统 01 · 架构设计与验收清单" note1_url="/inference-systems/squid-serving-01-architecture/" question="哪些前缀可以共享？共享之后如何证明计算真的被跳过？" summary="多请求推理机制单元（未开展）：内部四步 A 公共前缀识别 → B 共享物理块 → C 分支与淘汰 → D Radix Tree，不另计数。只实现 Prefix Cache / RadixAttention 核心思想，接入已有 Block Table 与 Scheduler，管理引用计数 / 淘汰 / 取消 / 异常释放与共享前缀后的新分支，不复制完整 SGLang。" >}}
- **A 公共前缀识别**：只复用从位置 0 起、具完整因果历史的精确前缀，不复用滑动裁剪后的会话后缀；缓存命名空间含权重版本 / tokenizer 词表语义 / dtype / RoPE 位置语义 / 执行配置（后续 adapter 须加入身份或整体失效）。
- **B 共享物理块**：块身份含此前完整前缀；只共享已填满且不可变的块，未满尾块请求私有；复用长度先向下对齐完整块；全部 Prompt 命中时保守保留至少一个 token 重算以产出下一轮 logits；分别记录命中长度 / 真实跳过计算 / 重算 token，区分逻辑命中、物理复用与跳过计算，不虚报节省。
- **C 分支与淘汰**：分支分配私有块（不要求 CoW）；ref_cnt 只表活跃引用，零引用前缀块可按策略保留再淘汰，被引用块不可回收；区分请求释放与缓存淘汰，warm cache 请求结束不要求内存归零；清空索引并结束全部请求后物理块回到可分配，预分配池本身可继续占用设备内存。
- **D Radix Tree**：Radix 索引可在 token 层匹配但复用长度向下对齐完整块；若只做整块哈希索引须注明与 Radix Tree 最长前缀匹配 / 节点分裂的差异。
- **缓存开关对照**　固定请求顺序，分别重放共享长前缀、多轮会话、低共享流量。逐轮记录命中、实际跳过的 Prefill Token、TTFT 和吞吐。低共享组专门衡量维护索引的代价。
- **源码对照**：SGLang Radix Cache（版本待固定 / 待研读）。
{{< /milestone >}}

{{< milestone id="s2-9" code="S2-9" title="综合验收：四组对照与能力边界" status="planning" status_label="规划中 · 未开展" sub="true" note1_title="手搓推理系统 00 · 运行时演进思路" note1_url="/inference-systems/squid-serving-00-runtime/" question="每加一个机制，正确性、资源、吞吐与延迟各自变了什么？" summary="综合验收单元（未开展）：同模型 / 同设备 / 同 dtype / 同输入 / 同解码参数 / 可重放到达轨迹下，独立对照四组实现——A 串行 + 连续 KV、B Continuous Batching + 连续 KV、C Continuous Batching + Paged KV、D Continuous Batching + Paged KV + Prefix Sharing；分别评估正确性、资源、吞吐、延迟分布与公平性；允许得出当前规模下调度 / 共享开销大于收益的结论。" >}}
- **四组对照**：A 串行 + 连续 KV（当前串行服务）、B CB + 连续 KV、C CB + Paged KV、D CB + Paged KV + Prefix Sharing；同一实现局部进化而来，不是四个独立引擎。
- **负载覆盖**：单请求与多请求、长短混合、随机到达 / 动态退出、cold / warm cache、零共享 / 重共享前缀、取消 / 超时 / 异常 / 资源耗尽、缓存失效后完整重算；固定随机种子或可重放到达轨迹；区分只验证状态机的虚拟执行器与真实 V4 执行。单列 Worker 异常注入、异常输出消费、失败生命周期和关闭竞态，覆盖 Timer 与 Worker 停止并发等此前只审查未注入的路径，避免成为新的模糊尾巴。
- **指标与评估**：TTFT 从请求到达算到首 token 对外产出（含排队），TPOT 明确统计范围（少于两个输出 token 记不适用）；总吞吐 / 逐请求等待 / 延迟分布 / KV 与临时内存；Prefix Cache 记录命中率 / 实际节省 Prefill tokens / 共享私有块与引用计数；调度 / 分配 / 共享 / 释放 / 淘汰可追踪；保留无饥饿或有界等待测试条件，第一版若不做强公平保证须明确边界。承接 S2-5 明确迁移的后续验收：生产级超时 / 背压参数调优、输出队列性能与完整负载曲线；这些需要测量证据的工作不再回写为 S2-5 的开放式“部分完成”。
- **正确性回归**：保留独立请求 / 多轮完整重算 / 跨轮复用三组回归；固定样例逐 token 回归，记录 logits 容差与首个输出分歧；Prefix Cache 命中 / 未命中路径同后端同配置受控回归；分歧必须调查，不一律归咎浮点误差或用速度 / 宽松阈值掩盖 KV / mask 错误；严格 batch invariance 留到 S10。
- **单卡并发曲线**　参考 [MiniEngine 压测](https://github.com/stanford-mast/CS349D-miniengine#benchmarks)，先取并发 1、4、16，按设备容量补点。对四组固定模型、权重、设备、输入输出预算与请求顺序，分开报告 TTFT、TPOT、端到端延迟的 P50 / P99、生成吞吐和失败数。注明预热、样本量与重复次数，样本少时保留原始值。先做正确性回归，课程硬件上的目标倍数不作为通过条件。
- **源码总结**：DeepInfer / vLLM / SGLang 三方综合对照，总结手搓机制与工业实现的差异与能力边界；不用教学实现冒充生产能力。
{{< /milestone >}}

{{< milestone id="mini-vllm" code="↳ 第三阶段主干实践" title="Squid-Serving：手搓单一主干推理引擎（vLLM / SGLang 对照）" status="next" status_label="◎ 施工中 · S2-0～6 已验收，S2-7 施工中，真实 Qwen 分页读写已验证" date="2026-12-24" sub="true" question="如果清空上一轮的 KV，下一轮还能接着聊吗？打开复用后，如何证明结果一致、计算确实减少了？" note1_title="手搓推理系统 10 · Token 预算与 Chunked Prefill" note1_url="/inference-systems/squid-serving-10-chunked-prefill/" note2_title="手搓推理系统 09 · Continuous Runner 动态化" note2_url="/inference-systems/squid-serving-09-continuous-runner-runtime/" summary="S2 实践与证据卡（不计入主里程碑）：S2-0～6 全部验收，T01～T10 全部完成，全量 121 项。已覆盖动态 Runner、在线提交、Worker / Dispatcher、真实 Qwen HTTP SSE、Token 预算和 Chunked Prefill；真实整段 / 分块输出与 KV 一致。S2-7 施工中，真实 Qwen 分页读写已验证，承接 Continuous 已有 Session 复用 / 预算、LRU / 容量管理和真实物理块生命周期。" >}}
- **工程分工**　`squid-llms` 提供 V4 模型、权重加载与串行生成基线。独立仓库 `squid-serving` 复用模型实现，负责会话、调度、执行、资源管理和流式输出。保留 `mini-vllm` 作为原有页面锚点。
- **定位与类比**：手搓 Transformer 先完成稳定主干，再替换 Attention / Norm / FFN；手搓推理引擎同理，先完成请求调度、模型执行、KV 管理与输出，再逐局部替换 Scheduler、KV Store、Attention Backend、Output Processor。vLLM 与 SGLang 都具备调度、分页 KV 与前缀复用；本项目用 vLLM 对照调度与分页管理、用 SGLang 对照 Radix 前缀复用，这只是学习侧重点，不是两者的独占功能划分。所有机制都在同一个引擎上逐步加入，不分别重写一套 vLLM 和一套 SGLang。
- **前置依赖**：S0 性能测量口径与已验收的 V4 / Qwen3-0.6B 串行贪心基线；DeepInfer / vLLM / SGLang 源码研读作为对照贯穿，不作启动前置。本卡是 S2 的实践与证据卡，不计入主里程碑数量。
- **阶段对应（旧 M0～M3 → S2 子阶段）**：M0 核心链路（独立请求 / 多轮完整重算 / 跨轮复用）→ S2-0～S2-5；M1 变长 Batch + Continuous Batching → S2-6；M2 真实 Paged KV + 容量前进保证 → S2-7；M3 Radix 前缀 KV 复用 → S2-8；综合对照与累计验收 → S2-9。M 编号是系列内部迭代的历史编号，S2-x 是导图子阶段，两套编号不冲突；机制边界与验收细则见各 S2 子卡。设计参考见[手搓推理系统 01 · 架构设计与验收清单](/inference-systems/squid-serving-01-architecture/)。
- **真实证据（笔记 02，2026-12-15，生成与 KV 基线）**：
  - 当时 34 项单元测试通过（历史推进记录，含 Session 隔离、前缀回退等 20 passed）；真实 Qwen3-0.6B HTTP SSE 增量输出；
  - 跨轮复用：第一轮 16 输入 + 8 生成 = 23 Token 入 KV，第二轮 40 输入复用 23 计算 17，两条路径 num_computed_tokens=55，与完整重算 16 个 Token IDs 一致；
  - FIFO：两条后台 curl 的 Token 事件不交错，按提交顺序串行；
  - KV 预算：总预算 67,108,864 B；小预算下两请求均在 SSE 前返回 insufficient_memory 503 且不扣预留；
  - 手动释放：DELETE /v1/sessions/{id}/cache 释放 5,275,648 B，随后完整重算 reused=0、computed=55、kv_cache_bytes=12,615,680 B、budget_available_bytes=54,493,184 B。
- **历史基线（笔记 03，2026-12-16，状态机 / TTL / 取消与背压）**
  - 当时全量 60 项单元测试通过（推进 38→40→41→44→48→52→53→57→60，旧数字仅作历史推进记录）；
  - RequestStateTracker 迁移历史与真实 HTTP 终态（预算拒绝 503 记 FAILED 且不新增历史）；
  - TTL 闲置过期真实请求验证：reused=0、computed=55，文本历史保留并完整重算，预算归还后重建；
  - 真实 HTTP 取消不提交 Session、提交与取消互斥；慢客户端触发有界背压，写入超时明确失败。
- **请求超时（笔记 04）**　排队超时、生成超时、COMMITTING 后超时失效均已验证，复习记录沿用 65 项全量基线。
- **静态与变长 Batch**　[05 · 等长组批](/inference-systems/squid-serving-05-static-batch/)记录从 FakeModel 逐行 EOS 时的 70 项，到真实模型交错 EOS、跨轮 Session 与三段接口验证后的 79 项。[06 · 变长组批](/inference-systems/squid-serving-06-variable-batch-padding/)接入分路 Prefill 与共享 Decode，全量 81 项通过。
- **固定组与动态加入**　[07 · Batch HTTP](/inference-systems/squid-serving-07-batch-http/)验证固定请求组及跨轮缓存；[08 · 单步执行与动态加入](/inference-systems/squid-serving-08-continuous-batch-step/)和[09 · Continuous Runner 动态化](/inference-systems/squid-serving-09-continuous-runner-runtime/)继续完成自动 Runner、在线提交、结果消费、Worker / Dispatcher、真实 Qwen 单请求与双客户端 HTTP SSE。S2-6C 停止反例与同轮 / 延后 Decode 实际对照已于 2026-12-24 验收，全量 114 项。
- **缺口与边界**　动态 Runner、在线提交、Batch SSE、取消和有界输出已形成最小闭环；V1 FIFO 可观测性、T08 / TTL、Continuous timeout 与取消 / 背压组合已随 S2-3～S2-5 验收。Continuous 预算与逐步指标仍待接入；LRU / 内存压力淘汰和连续容量准入已明确归入 S2-7 C；生产级超时 / 背压调优和输出队列性能归入 S2-9；Paged KV 块账本、Append 与真实 Qwen 单请求 / Chunked Prefill Smoke 已验证，Continuous Runner 接入待做；Prefix Sharing 未开展；完整性能验收未做，`reused_token_count` 是逻辑跳过而非实测加速；不能写成生产就绪或 S2 全部完成。
- **T01～T10 用例对应**：T01 / T02 → S2-0，T03 / T09 / T10 → S2-1，T04～T07 → S2-2，T08 → S2-4，均已于 2026-12-24 正式验收；排队缓存失效、已有 Session 超预算保护和后台 TTL 巡检也通过。完整测试名、真实 Smoke 和数字见[验收清单 T01～T10](/inference-systems/squid-serving-01-architecture/#red-team-cases)。
- **第一版范围（2026-12-14 修订）**　按第 01 篇设计，多轮 Session 纳入 V1 验收。单次只执行一个请求（`batch=1`），同一会话可以连续发起多轮请求。固定一个 V4 / Qwen3 模型、单 Python 进程、单设备和 dtype，采用 FIFO、非抢占式调度、贪心生成与 HTTP + SSE。
- **明确不做**：TP / PP / EP；CUDA / Triton 自定义 Kernel；MoE / MLA / MTP；量化与投机解码；全模型家族兼容；完整 vLLM / SGLang API 或 SGLang DSL；生产级高可用、鉴权与权限系统；Mamba / SSM 状态管理（最小机制见 `S1-E`；Serving 侧若支持须另行抽象 SequenceStateStore，不在本项目提前改造主干）。
- **V1 职责边界**　网关从会话快照构造本轮输入。Scheduler 负责请求准入与派发，Worker 持有 Prefill 和 Decode 循环，Model Executor 执行前向计算。Sampler 选取 Token，Output Processor 判断停止条件并增量解码，HTTP API 发送 SSE。Memory Budget Manager 统一记账，KV Cache Manager 管理实际 KV 的分配、保留与回收。释放执行槽后，保留的 KV 仍计入预算。
- **局部替换关系**：KV Store 按 Contiguous → Paged → Prefix-Sharing Paged 推进；Scheduler 按 Serial → Continuous Batching → Prefix-Aware（按需）；Attention Backend 按 Eager + 临时拼接 KV → Paged Attention（留到 `S3` 或后续）；Sampler 按 Greedy → 后续可选受约束解码；Streaming Output 独立处理解码 / 增量事件 / 结束原因 / 取消，不与采样或语法约束混为一模块。每次只推进一个机制，接口可做必要小幅协调修改但必须重跑对应基线，不为维持抽象拒绝必要修改，也不为新概念重写整个引擎。
- **结构化生成**：后续可选：受约束解码专项（不纳入当前主干验收，不展开 JSON Schema / Regex / 语法编译器 / SGLang DSL；未来单独立项再定义每请求语法状态、token 到字符 / 字节约束、EOS 终态与失败语义）。
{{< /milestone >}}

{{< milestone id="cs349d" code="↳ 课程" title="Stanford CS349D · MiniEngine 作业对照" status="planning" status_label="参考 · 不计入主里程碑" sub="true" question="同一批请求交给两套调度器，哪些差异会改变结果，哪些只影响延迟？" note1_title="CS349D · 2026 春" note1_url="https://web.stanford.edu/class/cs349d/" note2_title="MiniEngine 仓库" note2_url="https://github.com/stanford-mast/CS349D-miniengine" summary="斯坦福的 AI Inference Infrastructure 从可运行的串行引擎起步。先读题、自己实现，再对照 MiniEngine。以下按仓库发布的四份作业排列，沿用 Squid 的编号和验收标准。" >}}
- **[作业一 · 从串行到连续组批](https://github.com/stanford-mast/CS349D-miniengine/blob/main/milestones/milestone1.md)** → [S2-6](#s2-6)。两边都处理逐行位置、KV 补齐和共享 Decode。课程让新请求逐条 Prefill，仍需生成的请求在同一轮参与 Decode。用 A、B 运行中加入 C 的例子，分别画出调度轮次、模型调用和各请求的输出。
- **[作业二 · 分页 KV 与执行优化](https://github.com/stanford-mast/CS349D-miniengine/blob/main/milestones/milestone2.md)** → [S2-7](#s2-7) 与 [S3](#s3)。课程把页池、PagedAttention、打包变长 Prefill 和编译放在一起。Squid 先证明页表能正确读写、回收，再逐项替换执行路径，分开测收益。
- **[作业三 · 分块 Prefill 与 Radix 缓存](https://github.com/stanford-mast/CS349D-miniengine/blob/main/milestones/milestone3.md)** → [S2-6D](#s2-6) 与 [S2-8](#s2-8)。分块限制一轮处理的输入量，前缀命中减少需重算的输入量。分别开关，检查长输入、共享前缀和多轮会话。页池耗尽后撤回重排留作选修。
- **[作业四 · 进阶选题](https://github.com/stanford-mast/CS349D-miniengine/blob/main/milestones/milestone4.md)** → [S9](#s8)。课程可选分层 KV、投机解码或自拟题。Squid 沿用草稿与目标模型验证主线，另留一道选做题。GPU 放不下的前缀，转存 CPU 再取回，什么时候比重新 Prefill 划算？

**怎么对照**　每完成一步就保留上一版作对照，最后汇入 [S2-9 四组验收](#s2-9)。记录代码版本、设备、模型、精度和负载。课程提供题目和测量方法，实测结论以自己的记录为准。多卡、跨机与异构仍按 [S6](#s5) 到 [S8](#s7) 推进。
{{< /milestone >}}

{{< milestone id="s3" code="S3" title="自定义算子与 Kernel 优化" status="planning" question="一条请求从模型层走到 GPU，时间和显存到底花在哪儿？" summary="用同一组 Qwen3 请求串起十次实验。先量出热点，再手写算子，最后接回 Squid-Serving，检查单个 Kernel 的收益能否传到用户端。" >}}
- **从哪里开始**　接[单卡负载对照](#s2-9)，把 Prefill 和 Decode 分开测。先做 [S3-0 基线](#s3-0)和 [S3-1 RMSNorm](#s3-1)。中段重点是 [S3-4 分块 Attention](#s3-4) 和 [S3-5 分页 Decode](#s3-5)，最后回到 [S3-9 请求回放](#s3-9)。
- **怎样交作业**　每张卡保留一组小输入、参考实现、候选实现、可复跑命令和原始结果。先约定容差，再报误差与性能。跑慢了就保留反例，说明慢在哪一步。未实测的后端单列。
- **范围与计数**　S3-0～S3-9 都是实施子任务，合在一起只计一个 S3。先做单卡前向。Triton 作为手写 Kernel 的起点，CUDA、TileLang 或 Mojo 可选同一小算子对照。长上下文质量与混合架构见 [S4](#s3-long-context)。完整 Gated DeltaNet Kernel 留待专项实验。
- **源码对照**　结合实际算子查阅 DeepGEMM 的矩阵乘法、FlashMLA 的注意力实现和 TileKernels 的算子示例。写清输入布局、硬件要求和可复用的部分。
{{< /milestone >}}

{{< milestone id="s3-0" code="S3-0" title="算子计时与显存基线" status="planning" sub="true" question="Prefill 和 Decode 最耗时的三步一样吗？" summary="从 S2 的回放里各取一次长输入 Prefill 和单步 Decode，保存后面每张卡都能复用的输入与测量条件。" >}}
- **A 固定样本**　固定权重、设备、软件版本、精度、批量、输入长度和已有 KV 长度。准备短长两档以及单请求和混合长度批次，保存模型层的输入、形状和 stride。
- **B 分开计时**　先用 Profiler 看算子、拷贝和分配，再关掉采样重复计时。预热后用 CUDA Event 量设备耗时，计端到端墙钟时在区间边界同步。另记冷启动、重复次数和峰值显存。
- **C 验收**　交两张热点表，分别列出 Prefill 和 Decode 的耗时、调用次数、临时张量与显存峰值。给每个候选算子写下要消掉的开销。CPU 可做数值参考，GPU 计时待上卡。
{{< /milestone >}}

{{< milestone id="s3-1" code="S3-1" title="第一支 Triton Kernel · RMSNorm" status="planning" sub="true" question="为什么平方之前就要考虑精度？" summary="重放早期 FP16 平方溢出的例子。把一行数据从加载、归约、缩放到写回完整走一遍。" >}}
- **A 手算**　从一行 4 个数开始，对齐 V4 的 epsilon、权重、累积和输出 dtype。拿含 300 的输入检查先平方再升精度与先升精度再平方的差别。
- **B 手写**　用 Triton 按行分块，处理非整块尾部，平方和用 FP32 累积，核对隐藏层和 Q/K 头部两种归一化宽度。
- **C 验收**　对照 FP32 参考和 V4 eager，覆盖全零、大值、非二次幂宽度与真实形状。记录非有限值、最大误差、耗时和有效带宽，写清带宽的字节估算。
{{< /milestone >}}

{{< milestone id="s3-2" code="S3-2" title="RoPE 与 SwiGLU 融合" status="planning" sub="true" question="写回显存的中间结果，下一步能直接用掉吗？" summary="沿 Qwen3 的注意力和 FFN 两条路径，各挑一处局部变换。每轮只替换一处。" >}}
- **A 旋转位置**　先对齐 V4 的旋转配对方式、Q/K 头数和每行位置偏移。让两条历史长度不同的请求同批 Decode，再试把 Q/K 的 RMSNorm 与 RoPE 合在一次 Kernel 中。
- **B 门控乘法**　先保留 gate、up、down 三个线性投影，单独融合 `SiLU(gate) × up`。列出融合前后需要写回的中间张量。
- **C 验收**　逐项比较输出、Kernel 启动次数、临时分配和耗时。单列布局转换费用，回到一层 Transformer 检查局部收益。
{{< /milestone >}}

{{< milestone id="s3-3" code="S3-3" title="分块矩阵乘法" status="planning" sub="true" question="同一组投影权重，处理一行和几百行时怎样分块？" summary="取模型里真实的投影形状，用一个小 GEMM 理解线程块如何复用数据。" >}}
- **A 手算分块**　画出 `[M,K] × [K,N]` 中一块输出读了哪些行和列。固定 K、N，改变代表实际 Token 数的 M。
- **B 写最小实现**　参考 [Triton 矩阵乘法](https://triton-lang.org/main/getting-started/tutorials/03-matrix-multiplication.html)，沿 K 分段累积。先处理不整除，再只改一个分块参数，保留快慢两组。
- **C 验收**　与 `torch.matmul` 对齐输入精度、转置布局和输出容差。分别报单 Token、小批 Decode 和长 Prefill 的延迟与吞吐。对照库按硬件选做。
{{< /milestone >}}

{{< milestone id="s3-4" code="S3-4" title="分块 Attention 与在线 Softmax" status="planning" sub="true" question="看完第二块才遇到更大的分数，第一块的结果怎么修正？" summary="从一行分数跨两个块的手算开始，写出不保存完整注意力分数矩阵的小型前向实现。" >}}
- **A 推公式**　用 `[1, 2]` 和 `[8, 3]` 分两次读入，跟踪当前最大值、指数和与加权 V 的累积量。检查新最大值到来时后两者是否都作了重缩放。
- **B 做实现**　先用 PyTorch 分块复算，再参考 [Triton Fused Attention](https://triton-lang.org/main/getting-started/tutorials/06-fused-attention.html)写前向 Kernel。先做单头，再加因果遮罩、尾块和 GQA 头映射。
- **C 验收**　与显式 eager 和 SDPA 对照，按真实位置构造带历史的非方阵遮罩，覆盖整段、分块和单步输入。记录 SDPA 实际后端，能启用 FlashAttention 时单列结果。比较输出、临时显存和长度增长曲线。
{{< /milestone >}}

{{< milestone id="s3-5" code="S3-5" title="PagedAttention · 按页 Decode" status="planning" sub="true" question="每次只生成一个 Token，能省掉完整历史的拼接吗？" summary="接 S2-7 的物理块账本。用一条真正不连续的页表验证逻辑顺序、有效长度和直接读页的代价。" >}}
- **A 造反例**　块长 4、有效长度 6、页表 `[2, 0]`。读完物理块 2 的四格，再读块 0 的前两格。把无效尾槽填入极大值，改变物理排列后输出应保持在容差内。
- **B 直接读页**　固定同一份 Q、K、V 和页表，先把 S2 的分块张量组织为设备可寻址的块池，单独记录转换代价。先实现单请求、单步 Decode，再扩到变长 Batch 和 GQA。沿逻辑块顺序在线合并 Softmax，检查热路径是否仍拼接整段 KV。
- **C 验收**　对照连续 KV、分页后 gather、直接按页三条路径。核对输出和新增 KV 槽位，覆盖跨块追加、共享前缀与行重排。分报读页、拼接、Attention、写回和整步耗时。这张卡用短序列就能验证。
{{< /milestone >}}

{{< milestone id="s3-6" code="S3-6" title="Packed Prefill · 变长打包" status="planning" sub="true" question="去掉 Padding 后，如何保证两条请求互相看不见？" summary="接 [CS349D 作业二](#cs349d)。把长短请求打成一条输入，逐条恢复位置、注意力边界和 KV 归属。" >}}
- **A 画边界**　输入长度 2、5、1，打包后累计边界为 `[0, 2, 7, 8]`。补齐到 5 需要 15 个位置，打包只用 8 个。分开记录有效 Token 与实际计算位置。
- **B 验隔离**　逐条带上已有 KV 长度。改动第一条请求的内容，后两条的结果应在容差内保持不变。再换请求顺序，按序列身份核对位置、末位 logits 与每层 KV 写入。
- **C 验收**　相同输入分别跑逐条、补齐组批、打包三种 Prefill。统计 Forward 次数、补齐量、打包与拆分耗时、首 Token 延迟和峰值显存。
{{< /milestone >}}

{{< milestone id="s3-7" code="S3-7" title="编译与执行图复用" status="planning" sub="true" question="动态进出 Batch 时，一次编译能用多久？" summary="先固定 Decode 的形状，再逐步引入长度变化、请求加入与退出，定位编译收益消失的条件。" >}}
- **A 固定形状**　对同一步 Decode 比较 eager 与 `torch.compile`。隔离首次编译、预热和稳态时间，保留数值回归。
- **B 改变形状**　分别改变批量与历史长度，记录断图位置和重编译次数。比较直接执行与按批量分桶，记下填充和维护静态缓冲区的代价。
- **C 验收**　用同一到达轨迹计算累计耗时，找出编译成本能否摊平。有 CUDA 环境时选做 CUDA Graph，单验固定地址、输入更新、回放和不支持形状的回退。
{{< /milestone >}}

{{< milestone id="s3-8" code="S3-8" title="MoE 路由与稀疏计算" status="planning" sub="true" question="每个专家只分到几行 Token，时间花在计算还是搬运？" summary="取 S1-A 的 Mini MoE 做单卡实验，给 S5 留下可复用的路由和专家执行基线。" >}}
- **A 固定路由**　复用相同的 Top-K 专家编号和权重，构造均匀、集中、空专家三组输入。先手算一个 Token 被送往两个专家后怎样合并。
- **B 局部替换**　对照逐专家循环与按专家聚集、分段计算、恢复原顺序的路径。手写一次 Token 重排或加权合并 Kernel，保留共享专家的原有计算。
- **C 验收**　核对重复路由的加权累积和输出顺序，拆开路由、搬运、矩阵乘法与合并计时。跨卡专家通信留给 S7。
{{< /milestone >}}

{{< milestone id="s3-9" code="S3-9" title="单卡综合验收" status="planning" sub="true" question="单个 Kernel 快了，用户多久能看到第一个字？" summary="沿用 S2-9 的请求轨迹，在 Squid-Serving 中逐项替换已通过数值检查的执行路径。" >}}
- **A 固定对照**　同模型、权重、精度、采样配置、请求到达和输出长度预算。保留全 eager 路径，依次做单项替换、组合运行和逐项关闭。MoE 在对应模型上单独对照。
- **B 看结果**　核对逐层输出、有效 KV、logits、生成轨迹与块回收。遇到首个不同 Token，回查候选分数和误差。严格 Batch Invariance 留在 S10。
- **C 交报告**　分报 Prefill 与 Decode，记录首 Token 延迟、相邻 Token 间隔、吞吐、峰值显存、冷启动和稳态分布。每个算子写下适用形状、回退条件与反例。保留可运行的基线和复现命令，局部提速单独报告。
{{< /milestone >}}

{{< milestone id="s3-long-context" code="S4" title="长上下文与高效注意力架构" status="planning" question="同一条证据从最后一页挪到开头，模型还能找到它吗？为此要付出多少显存和时间？" summary="接 S3 的单卡回放，先测全注意力的有效长度，再分别改变位置编码、可见历史和状态表示。最后用同一批长短请求验收质量、显存与延迟。S4-0～S4-9 合计一个主里程碑。" >}}
- **先定标尺**　从 [S4-0 全注意力基线](#s4-0) 开始。把同一条键值对放在开头、中间和末尾，最后提问。依次做 [S4-1 RoPE](#s4-1) 和 [S4-2 YaRN](#s4-2)，保留短文本回归集。
- **再改变读取方式**　比较 [S4-3 滑动窗口](#s4-3)、[S4-4 动态稀疏选择](#s4-4) 和 [S4-5 固定状态](#s4-5)。用 [S4-6 混合层](#s4-6) 检验哪些层值得保留全注意力，在 [S4-7 多尺度历史](#s4-7) 设计自己的对照实验。
- **最后交付**　[S4-8 质量评测](#s4-8) 给出不同任务的有效长度，[S4-9 请求回放](#s4-9) 把质量曲线与 [S3-9](#s3-9) 的单卡账本对齐。每组保留配置、命令、原始结果和失败样例。
- **实验边界**　先用小张量核对机制。需要学习的索引器或新层结构单独记录训练数据和预算。只有权重适配且对照条件明确时才比较模型质量。跨请求的缓存复用与推理调度留给 [S9](#s8)。
{{< /milestone >}}

{{< milestone id="s4-0" code="S4-0" title="全注意力与有效长度基线" status="planning" sub="true" question="能跑完的最长输入里，有多少内容真的能被用到？" summary="固定模型、分词器和生成策略，先做一份所有候选都能复用的测试集。" >}}
- **A 构造样本**　用固定种子生成唯一的键值对和干扰项。按分词后的长度分桶，保存答案和证据所在的 Token 区间。
- **B 移动证据**　总长度不变，只把证据移到前、中、后。再固定相对位置增加总长度，加入删除证据的负例。
- **C 验收**　交付长度 × 位置的答对率表，单列截断、显存不足和答错。预先约定质量阈值，并保留一组短输入作回归。
{{< /milestone >}}

{{< milestone id="s4-1" code="S4-1" title="RoPE 位置与长度外推" status="planning" sub="true" question="分块后答错，是位置从零重算了，还是距离真的太远？" summary="先把位置编号和 KV 读写对齐，再研究训练长度之外的变化。" >}}
- **A 手算旋转**　取一对二维 Q、K，分别平移两个位置和只移动 K，对照旋转后的点积。
- **B 核对缓存**　同一序列做整段、分块和逐 Token 前向，打印跨页处的逻辑位置与 logits。故意把第二块的位置清零，确认测试能抓到错误。
- **C 扫描距离**　对位置链路已通过的模型，比较原始 RoPE 与线性位置插值在训练长度内外的检索结果，记录首次明显退化的位置。
{{< /milestone >}}

{{< milestone id="s4-2" code="S4-2" title="YaRN 与短上下文回归" status="planning" sub="true" question="把远处的证据找回来，会不会让相邻位置更难区分？" summary="沿用 S4-1 的模型和题目，拆开位置频率与注意力缩放两个变量。" >}}
- **A 实现**　按 [YaRN](https://arxiv.org/abs/2309.00071) 的分频策略生成旋转频率，打印高、中、低频样例，与参考实现逐项对齐。
- **B 对照**　固定目标长度，比较原始 RoPE、线性插值、分频调整和加入注意力缩放后的结果。记录是否额外训练。
- **C 验收**　同时报告远距离检索和近邻干扰题的变化，保留短文本退化样例，注明实际测到的长度上限。
{{< /milestone >}}

{{< milestone id="s4-3" code="S4-3" title="滑动窗口与 KV 淘汰" status="planning" sub="true" question="窗口刚滑过证据时，哪些 KV 还能读到，哪些显存已经归还？" summary="从单层因果掩码走到真正有容量上限的缓存。" >}}
- **A 画可见范围**　令窗口 W 包含当前位置，把证据放在距离 W−1、W、W+1 处，手列每个 Query 能读到的下标。
- **B 实现淘汰**　先做全量 KV 加掩码的参考版，再接环形缓存或按页回收。覆盖跨块、绕回和不同请求长度。
- **C 验收**　核对两种实现的逐步输出，分开记录可见 Token、实际驻留字节和任务答对率。多层模型另测信息能否间接传递。
{{< /milestone >}}

{{< milestone id="s4-4" code="S4-4" title="DSA 动态稀疏注意力" status="planning" sub="true" question="答案丢了，究竟是索引器没选中证据，还是选中了也答不对？" summary="参考 DeepSeek Sparse Attention，分开验证候选选择与稀疏核心注意力。" >}}
- **A 先验算核心**　手工指定可见下标，比较 Gather 后的注意力与同掩码的全矩阵参考。K 覆盖全部合法历史时应回到全注意力。
- **B 再接索引**　参考 [DeepSeek-V3.2-Exp](https://github.com/deepseek-ai/DeepSeek-V3.2-Exp) 做最小 Lightning Indexer 与因果 Top-K，覆盖前缀短于 K 和未来位置得分最高的情况。
- **C 拆解损失**　对比索引选择、随机选择和强制包含证据三组，报告证据召回率、答对率及索引、搬运、注意力各自耗时。
{{< /milestone >}}

{{< milestone id="s4-5" code="S4-5" title="Gated DeltaNet 的长程记忆" status="planning" sub="true" question="固定大小的状态经历多次写入后，还能读回哪一次的值？" summary="复用 S1-D 已实现的递推，集中测干扰、覆盖和遗忘。" >}}
- **A 设计写入序列**　从 [S1-D](#s1-linear-attn) 出发，分别插入无关键、相似键和同键新值。明确每道题要查旧值还是最新值。
- **B 追踪状态**　固定状态维度，改变干扰次数和查询距离。记录门值与读出误差，再固定距离改变状态容量。
- **C 验收**　对照完整历史查表的正确答案，画出误差随写入次数的变化，报告每请求状态字节数，区分状态读出与模型生成结果。
{{< /milestone >}}

{{< milestone id="s4-6" code="S4-6" title="Hybrid Attention 混合层布局" status="planning" sub="true" question="只保留少量全注意力层，放在浅层、深层还是均匀分布更有用？" summary="在同一小模型中管理逐层 KV 与递推状态，比较全局信息的传播路径。" >}}
- **A 接入混合层**　参考 [Qwen3-Next](https://huggingface.co/Qwen/Qwen3-Next-80B-A3B-Instruct)，为每层声明缓存类型。验证整段与增量一致、请求隔离和结束释放。
- **B 控制变量**　固定层数与全注意力层数，只换层的位置。另列全注意力和全递推两端的基线，记录参数量与训练预算。
- **C 验收**　用单证据与跨段组合题比较各布局，逐层统计 KV 和状态占用。未训练的布局只验收实现正确性。
{{< /milestone >}}

{{< milestone id="s4-7" code="S4-7" title="多尺度历史选择实验" status="planning" sub="true" question="同样只能读 K 个历史 Token，应该给近处和远处分多少名额？" summary="自主设计一条历史选择规则，先写出它应该赢和应该输的两种输入。" >}}
- **A 给出假设**　保留最近 W 个位置，远处按块打分，用剩余 K−W 个名额取回原始 Token。明确块摘要的生成和更新成本。
- **B 做反例**　构造远处单条关键证据、近处密集细节和跨块分散证据。固定读取预算，对照纯窗口、均匀采样与动态选择。
- **C 验收**　扫描 W 与块大小，给出召回率和端到端耗时。单列摘要、索引及保留原始 KV 的空间，说明在哪类输入上规则失效。
{{< /milestone >}}

{{< milestone id="s4-8" code="S4-8" title="RULER 与有效上下文评测" status="planning" sub="true" question="单条检索通过后，多条证据、变量追踪和聚合分别能撑到多长？" summary="把 S4-0 的位置测试扩展成可复跑的任务集，冻结评测条件后再比较候选。" >}}
- **A 固定协议**　从 [RULER](https://arxiv.org/abs/2404.06654) 选取检索、追踪与聚合任务，记录版本、模板、种子、样本量和评分规则，标清子集范围。
- **B 盲测**　用独立种子生成留出集，检查分词后的实际长度和输出预算。所有候选跑同一批题，保留逐题预测。
- **C 验收**　按任务列出从短到长连续达到预设阈值的最大已测长度。报告各桶样本数与波动，标出中间失分、截断和未测区间。
{{< /milestone >}}

{{< milestone id="s4-9" code="S4-9" title="长短请求混合回放与验收" status="planning" sub="true" question="质量达标的候选放回真实请求队列后，长请求省下的代价会转给短请求吗？" summary="回到 Squid-Serving，在同一设备、精度和到达轨迹下对照全注意力与可接入的候选。" >}}
- **A 回放**　复用 [S3-9](#s3-9) 的测量方法，分别跑纯短、纯长、长短混合三组。固定输入、输出长度预算与并发，记录预热和重复次数。
- **B 对账**　分别列出质量、峰值显存、每请求 KV / 状态字节、Prefill 耗时、Decode 吞吐与长短请求各自的 P95 首 Token 延迟。
- **C 收官**　按 [S4-8](#s4-8) 的质量门槛筛选，再报告可承载长度、延迟和显存之间的取舍。保留失败配置、复跑命令与原始日志，候选全部落败也如实交付。
{{< /milestone >}}

{{< milestone id="s4" code="S5" title="稀疏架构与低秩表示" status="planning" question="怎样在不复刻 DeepSeek 的前提下，亲手实现一个小型、可验证的稀疏架构与原生低秩表示主干？" summary="第三阶段正式版本里程碑（规划中）：承接 S1 的 MoE / MLA 与 S0～S3 的测量 / 源码 / Kernel 基础，实现 Top-K Router + Shared Expert、原生低秩 Q / O 投影、部分 RoPE 与 KV Cache 位置进度的小型稀疏主干；与 V4 Dense 基线同口径对照，不预设提速或优于 V4。" >}}
- **定位说明**：正式版本演进（非番外），计入第三阶段里程碑；承接 `S1` 的 MoE / MLA 基础（其中 `S1-A Mini MoE` 为必要前置）与 `S0～S3` 的测量、源码与 Kernel 基础。不是复刻 DeepSeek，而是先实现一个小型、可验证的稀疏架构主干。
- **第一版范围**：
  - Top-K Router + Shared Expert；
  - 原生低秩 Q / O 投影；
  - 部分 RoPE；
  - KV Cache 与逐 token 位置进度。
- **重点学习**：
  - 原生低秩结构与后训练 LoRA adapter 的区别（前者预训练即存在，后者是已有权重的低秩补丁）；
  - Top-K 路由、负载均衡与共享专家；
  - 部分通道 RoPE 与全通道 RoPE 的差异；
  - 总参数、激活参数、KV Cache 与实际生成行为的关系。
- **规划验收标准**：
  - 路由、共享专家、投影形状与位置进度正确；
  - 前向、cache decode 与固定生成测试通过；
  - 与 V4 Dense 基线比较参数量、激活参数、KV Cache、生成行为与资源成本；
  - 不预设一定提速或一定优于 V4；
  - 不直接加载或复刻 DeepSeek 大模型权重。
{{< /milestone >}}

{{< milestone id="s5" code="S6" title="分布式推理 · 副本与模型切分" status="planning" question="手上多了一张卡，应该多起一个副本，还是把同一个模型拆到两张卡上？" summary="先在一台机器上比较两个副本与 TP=2，再换成双机各一张同型号卡，测清跨机通信对 Prefill 和 Decode 的不同影响。" >}}
- **单卡基线**　沿用 [S0](#s0) 的测量口径，扣除权重、工作区和运行时开销。按上下文长度分桶估算 KV 容量，用并发压测找出预估与实际的差距。
- **两卡对照**　模型能放进单卡时，在同样两张卡上比较两个独立副本和一个 TP=2 实例。固定权重、精度与到达序列，逐步增加并发。单卡放不下时，记录容量限制，只比较可运行的切分。
- **切分验证**　手搓一个线性层的列切分与行切分，对齐单卡 logits，标出集合通信发生在哪一步。再按层拆出两段流水线，记录不同微批数量下的空闲时间。
- **验收**　分别测量 Prefill 与 Decode 的通信、峰值显存、首 Token 延迟、逐 Token 延迟和延迟达标的请求数。给出副本与切分各自适用的负载。在[两种真实拓扑](#s5-fabric)上分别交付分片输出对照、通信时间线与压力曲线。
{{< /milestone >}}

{{< milestone id="s5-fabric" code="↳ S6-A" title="多卡环境与通信基线" status="planning" sub="true" question="同样两张卡，放在一台机器和两台机器里，相差的时间花在哪里？" summary="固定总卡数，先测链路，再测同一份模型。训练侧 TR4 复用这份环境清单，按自己的消息大小重新测量。" >}}
- **部署矩阵**　先在目标机重跑单卡基线，再跑单机双卡（1 × 2）、双机各一卡（2 × 1）。优先选同型号 GPU 和相同软件镜像。双机各两卡（2 × 2）扩展为机内 TP=2、机间双副本，对照四卡 TP=4 单实例。按节点数 × 每节点卡数标记每次实验。
- **启动与拓扑**　记录驱动、CUDA、PyTorch、NCCL 版本和启动命令。逐个核对 rank、GPU、CPU 亲和性与网卡绑定，画出 PCIe、NVLink 和跨机网络路径。记录实际启用的传输方式，区分 TCP 与 RDMA。
- **通信基线**　先跑两端收发与集合通信自测。按 Decode 小消息、Prefill 大消息和专家路由的实际张量大小扫描 All-Reduce、All-Gather 与 All-to-All，保存延迟分位数、带宽和最慢 rank 的时间线。
- **模型复验**　固定请求序列和精度，两种拓扑都跑双副本与跨卡 TP=2，核对 logits 与贪心序列。记录每步通信等待和队列时间，分开解释网络、算力和 KV 容量的影响。硬件差异无法控制时列明混杂因素。
- **证据边界**　两种拓扑都列入实测清单，缺设备时保留待测。单卡多进程可排查分片逻辑，吞吐和扩展效率只报告真实配置。每次租用前估算时长和费用，保存原始日志后释放资源。
{{< /milestone >}}

{{< milestone id="s6" code="S7" title="MoE 与专家并行" status="planning" question="会写 MoE 层之后，怎样把专家分布到多个设备并控制通信与负载？" summary="以 S1-A Mini MoE 为前置，先会写 MoE 层再学习其分布式系统：保留 Expert Parallel、All-to-All、Capacity 与负载均衡，加入 DeepEP / EPLB，理解专家并行的通信成本与稳定性。" >}}
- **前置依赖**：`S1-A Mini MoE`（先在小模型上写对 MoE 层，再进入分布式专家并行）。
- **学习内容**：
  - Expert Parallelism 与 All-to-All 通信；
  - Capacity Factor、Token Dropping 与负载均衡；
  - 推理流量倾斜、热点专家与路由稳定性；
  - DeepEP、EPLB 与专家负载均衡；
  - MoE 推理的尾延迟、通信成本与评估方法。
- **规划交付物**：
  - 基于 S1-A MoE 层的分布式专家并行沙盘；
  - 路由与负载均衡指标；
  - All-to-All 通信量与单机模拟对照；
  - 两张真实 GPU 上的 EP=2 与单卡参考对照。固定路由输入，分别构造均匀分布与热点专家，记录每个 rank 的 Token 数、收发字节、最慢专家耗时与丢弃量。跨机重放同一份路由，核对输出顺序和 P99 延迟。
- **规划验收标准**：
  - 能证明 token 被路由到正确专家；
  - 能观察专家负载是否失衡；
  - 同时报告输出一致性、尾延迟、通信与资源成本；
  - 不把“参数量变大”直接写成“能力必然提升”。
{{< /milestone >}}

{{< milestone id="s7" code="S8" title="生产推理与 Serving" status="planning" question="当一个请求变成成千上万个请求，推理系统怎样保持吞吐、延迟与隔离？" summary="搭建最小生产 Serving 沙盘：保留 Paged KV Cache、Continuous Batching 与 TP / EP，加入 MTP 生产部署、量化 Kernel、背压 / 超时 / 多会话隔离，实测 TTFT / TPOT / 吞吐 / P95；区分 S1-C 的结构正确与本阶段的部署有效。" >}}
- **从请求到设备池**　先完成[同构多机部署与故障演练](#s7-cluster)，再进入异构专项。[H1～H5](#h1) 负责 CUDA → Ascend 的推理适配和约 27B 单卡验收。[P1～P6](#p1) 负责请求路由、容量规划与 4 + 4 对照。两组专项沿用各自的验收标准，单独记录硬件缺口，不增加主里程碑计数。
- **两层背压**　单条流的缓冲区满了，谁暂停生成？所有请求一起变慢，谁限制排队长度、在途 Token 与 KV 占用？用慢客户端、突发流量和取消请求验证资源能回收，其他会话仍可继续。
- **学习内容**：
  - continuous batching；
  - 异步调度与 CPU/device 工作重叠；
  - paged/bounded KV Cache 与内存管理；
  - prefill/decode 分离；
  - Tensor / Expert Parallel 推理；
  - 多副本负载均衡；
  - MTP 的生产部署；
  - 量化 Kernel、流式输出、多 Session 隔离、背压与超时；
  - DSpark、推测解码与置信度调度验证；
  - SWA bounded replay 的适用边界。
- **规划交付物**：
  - 一个最小推理调度器或服务沙盘；
  - 多请求并发与 Session 隔离实验；
  - KV Cache 上限、背压和超时处理；
  - 吞吐、TTFT、TPOT、P95 延迟与资源占用报告。
- **规划验收标准**：
  - 并发请求不会串 Session；
  - 长请求不会无限制耗尽资源；
  - 服务异常时有明确错误与恢复行为；
  - 区分 S1-C 的“结构正确”和本阶段的“部署有效”，不把结构跑通当成生产可用；
  - 与生产级 vLLM / SGLang 对照，分析 Continuous Batching / Paged KV / Prefix Cache / 背压与生产实现的差距，不用 `Squid-Serving` 教学实现冒充生产能力；
  - 性能结论必须来自实测（TTFT / TPOT / 吞吐 / P95），不照抄官方数字。
{{< /milestone >}}

{{< milestone id="s7-cluster" code="↳ S8-A" title="多机 Serving 与故障切流" status="planning" sub="true" question="一台机器失联时，哪些请求可以重试，哪些流已经不能重新发一遍？" summary="同构双机先跑独立副本，再跑跨机切分。对照一个副本退出和一个并行组失去成员时的影响范围。" >}}
- **服务部署**　用同一份配置启动网关、调度器和两台 Worker。完成模型预热后再接流量。记录实例、并行组、权重版本和可用 KV 块，沿请求 ID 串起排队、Prefill、首 Token、Decode 与释放事件。
- **负载与目标**　压测前约定各类请求的 TTFT、TPOT 与错误率目标。固定到达轨迹，比较轮询、按排队 Token 数路由和前缀亲和策略。逐步加压、突发、长时间运行再降载，报告 P50 / P95 / P99、每秒达标请求数、超时与拒绝率、KV 水位和恢复时间。
- **拆分实验**　双机各一卡分别承担 Prefill 和 Decode，对照两台各自完整运行的副本。追踪 KV 传输字节、交接等待、取消后的释放与失败回收，找出输入长度和输出长度如何改变收益。
- **故障与升级**　在隔离环境中分别注入慢节点、Worker 退出与通信超时。摘除失效副本或整个受损 TP 组。只有满足重试条件且尚未发出内容的请求才在预算内重试，已出流请求显式中断，检查重复输出、泄漏和串会话。再演练停止接单、排空、灰度切换与版本回退。
- **验收**　交付部署脚本、可重放负载、监控图和一次故障时间线。对照故障前后成功请求与在途请求的去向，记录发现、隔离、恢复耗时和剩余容量。整组不可用时验证可控拒绝，并保留失败样本。
{{< /milestone >}}

{{< milestone id="h1" code="H1" title="环境与算子探雷" status="planning" sub="true" question="昇腾单卡上，哪些算子与计时口径可以直接信任，哪些必须回退或自实现？" summary="确认具体昇腾 SKU、实际可用显存、驱动、CANN、PyTorch 与 torch_npu 版本；验证 MatMul、RMSNorm、RoPE、Attention、KV Cache、采样与同步计时；建立算子兼容矩阵和回退清单。设备与版本在实验开始时确认，不预设未核实参数。" >}}
- **起点**　从 S8-A 已验证的同构集群中抽取单请求作为跨后端对照。按 H1～H5 从 0.6B 逐层对照放大到约 27B，目标为 96GB 级昇腾推理卡，启动时核实型号与可用容量。
- **环境确认**：具体昇腾 SKU、实际可用显存、驱动、CANN、PyTorch、torch_npu 版本逐项记录，形成环境清单。
- **算子验证**：MatMul、RMSNorm、RoPE、Attention、KV Cache、采样与同步计时逐项最小验证。
- **交付**：算子兼容矩阵与回退清单；探雷结论只写实测，不写推测。
{{< /milestone >}}

{{< milestone id="h2" code="H2" title="0.6B 数值对齐" status="planning" sub="true" question="同一套模型语义在 CUDA 与 Ascend 上，逐层观测能否对齐到可解释的误差范围？" summary="固定权重、输入 IDs、dtype、position_offset 与贪心策略；在 Embedding、Attention、FFN、Norm、Logits、KV 写入处设置 Golden Trace 观测点；先 FP32 对齐语义，再分析 BF16 / FP16 误差。不要求跨设备逐 bit 相等，不把完整生成文本逐字一致作为唯一判据。" >}}
- **受控条件**：固定权重、输入 IDs、dtype、position_offset 与贪心策略，两侧同口径。
- **观测点**：Embedding、Attention、FFN、Norm、Logits、KV 写入处设 Golden Trace，逐层对照。
- **误差口径**：先 FP32 对齐语义，再分析 BF16 / FP16 误差；不要求逐 bit 相等，不以生成文本逐字一致为唯一判据。
{{< /milestone >}}

{{< milestone id="h3" code="H3" title="0.6B 推理与 Serving" status="planning" sub="true" question="0.6B 在昇腾单卡上能否跑通完整推理链路并接入 Squid-Serving 单请求主干？" summary="完成单步前向、Prefill、KV Cache、固定长度 Decode；接入 Squid-Serving 单请求主干，再评估批处理；保持设备、同步与内存统计接口清晰，不在第一版引入 TP / PP / EP。" >}}
- **推理链路**：单步前向 → Prefill → KV Cache → 固定长度 Decode，逐步验收。
- **Serving 接入**：先单请求主干，再评估批处理；设备、同步与内存统计接口保持清晰。
- **边界**：第一版不引入 TP / PP / EP，与 Squid-Serving 既有边界一致。
{{< /milestone >}}

{{< milestone id="h4" code="H4" title="27B 渐进放大" status="planning" sub="true" question="约 27B 模型能否以纯单卡驻留方式在昇腾上完成推理与 Serving 接入验收？" summary="先加载与前向，再单请求生成，再接入 Serving；按较短上下文逐步扩大，L=8192 可作为后续正式测量点之一，不预设原生最大上下文必须跑通。27B BF16 权重理论约 54GB 仅作显存预算起点；实际验收记录权重、KV、激活、临时工作区与运行时占用；使用量化必须与 BF16 / FP16 结果分报告。" >}}
- **放大顺序**：加载与前向 → 单请求生成 → Serving 接入；上下文由短到长渐进。
- **显存账本**：BF16 权重理论约 54GB 只是预算起点；验收记录权重、KV、激活、临时工作区与运行时占用。
- **驻留口径**：默认目标权重驻留该昇腾卡；CPU / SSD Offload 单独标注，不冒充纯单卡驻留验收。
- **精度口径**：量化结果与 BF16 / FP16 分报告，不混为同精度对照；候选模型为 Qwen3.5-27B 或启动时选定的约 27B 模型。
{{< /milestone >}}

{{< milestone id="h5" code="H5" title="稳定性、成本与教程" status="planning" sub="true" question="异构适配的真实成本、稳定性与工作量能否用可复现证据说清楚？" summary="记录 TTFT、TPOT、tokens/s、峰值显存、长 run 稳定性与失败恢复；对比 CUDA 与 Ascend 的兼容差异和适配工作量；成本只根据真实硬件价格或云端账单与实测吞吐计算，不预设 1/10 成本；产出《从 CUDA 到 CANN：单卡异构推理引擎底层适配实战》及可复现脚本、环境清单和兼容矩阵。" >}}
- **多卡复验**　单卡数值对齐后，在各自后端内重跑双副本与 TP=2，核对集合通信、输出误差、吞吐和故障恢复。按后端各自记录支持矩阵和缺测项，跨后端的请求路由放到 P 系列。
- **实测指标**：TTFT、TPOT、tokens/s、峰值显存、长 run 稳定性与失败恢复。
- **对照与成本**：CUDA vs Ascend 兼容差异与适配工作量；成本只按真实硬件价格或云端账单与实测吞吐计算，不预设 1/10 成本，不把大显存等同更低总成本。
- **交付**：《从 CUDA 到 CANN：单卡异构推理引擎底层适配实战》教程 + 可复现脚本、环境清单、兼容矩阵。
{{< /milestone >}}

{{< milestone id="h-ref" code="↳ 官方参考" title="DeepSeek DeepInfer：昇腾离线推理开源实现" status="planning" sub="true" status_label="官方一手参考 · H 系列研读" note1_title="DeepInfer 仓库" note1_url="https://github.com/deepseek-ai/DeepInfer" question="Ascend / CANN 上的离线推理与底层适配实现长什么样，哪些机制值得我们的适配与测量借鉴？" summary="作为第三阶段 H 系列研究 Ascend / CANN 离线推理与底层适配的官方一手资料，重点阅读核心算子、通信、内存管理、离线推理流程与模型执行，为算子兼容矩阵、Golden Trace 观测点、后端适配和性能测量提供参考。官方开源范围为离线推理部分，不包含完整在线服务栈；参考实现不等于我们的代码已达生产级。" >}}
- **阅读重点**：核心算子、通信、内存管理、离线推理流程与模型执行；对照产出算子兼容矩阵、Golden Trace 观测点、后端适配与性能测量的参考依据。
- **开源范围**：官方开源范围为离线推理部分，不包含完整在线服务栈；网关、请求路由、动态批处理、队列及其他在线控制面不属于本次开源范围；线上生产环境承接流量，不代表完整线上系统全部开源。
- **数据口径**：公告中的线上性能与经济数据对应完整生产系统及特定硬件、模型和流量，不能直接视为开源离线部分独立运行的可复现结果。
- **使用边界**：H 系列只将 DeepInfer 用于离线推理与昇腾底层适配参考；Squid-Serving 的网关、请求路由、动态批处理与在线控制面仍由项目自行设计、实现与验收；P 系列异构请求路由不将 DeepInfer 开源仓库作为直接控制面参考，继续以 vLLM / SGLang 和自研对照实验为主要依据。
- **公告案例（归因口径）**：DeepSeek 官方公告称，其 DeepInfer 昇腾版本已在生产环境承接 DeepSeek V4.1 Flash 流量；公告数据对应昇腾 950DT-PC16 UBL128、平均 98K Tokens 输入等特定条件。
- **引用纪律**：如引用 P50 首字时延、单流速度或每卡收入，必须同时注明硬件、模型、输入长度与“官方公告”来源，不单独抽出来做宣传。
- **边界**：官方模型、硬件和流量与我们的 0.6B 探雷及约 27B 验收不同，不直接外推性能；昇腾 950DT 的支持不代表 Atlas 300I 或其他昇腾设备天然兼容；官方收入数据不等于成本、利润或我们的预期收益；该资料是参考实现，不表示我们的代码已经达到生产级。
- **范围**：本参考不改变H 系列的渐进路线、设备目标与未启动状态。
{{< /milestone >}}

{{< milestone id="p1" code="P1" title="混合流量与重放工具" status="planning" sub="true" question="能否用一份固定、可重放的混合流量轨迹，公平比较不同路由策略？" summary="建立至少覆盖短请求、长上下文请求与离线批量任务的混合流量；固定并保存请求内容或输入 IDs、到达时间、Prompt 长度、最大输出预算、延迟目标、突发与空闲周期；固定路由与负载感知路由必须重放同一份轨迹，不能各跑一组不同随机请求后直接比较。" >}}
- **前置**　先在至少两类设备池完成同口径推理验收，首选 CUDA 与 Ascend。按 P1～P5 做路由、测量与容量规划，有硬件与预算后再做 P6。
- **负载覆盖**：短请求、长上下文请求、离线批量任务至少三类。
- **固定字段**：请求内容或输入 IDs、到达时间、Prompt 长度、最大输出预算、延迟目标、突发与空闲周期。
- **重放铁律**：所有策略重放同一份流量轨迹；轨迹与重放工具可复现、可保存。
{{< /milestone >}}

{{< milestone id="p2" code="P2" title="路由策略对照" status="planning" sub="true" question="在只用到请求到达时信息的前提下，负载感知路由相对固定路由的真实收益是什么？" summary="至少对照固定路由与按实时负载和请求特征的路由；可补充轮询或最短队列等简单基线，但不预设负载感知路由一定更好。路由可用信息：Prompt 长度、最大输出预算、请求延迟目标、设备剩余显存与 KV 可用量、当前队列与预计排队时间、设备在相似负载下的历史性能；不得使用真实输出长度。" >}}
- **请求边界**　路由只用到达时可见的信息，禁止偷看实际输出长度。每条请求在选定的池内跑完，第一版不跨池迁移，也不把异构卡拼成一个并行组。
- **对照策略**：固定路由 vs 负载感知路由；可选轮询 / 最短队列基线。
- **可用信息**：Prompt 长度、最大输出预算、延迟目标、剩余显存与 KV 可用量、队列与预计排队时间、相似负载历史性能。
- **边界**：不用真实输出长度；不做执行中跨设备迁移；不预设负载感知一定更好。
{{< /milestone >}}

{{< milestone id="p3" code="P3" title="统一测量口径" status="planning" sub="true" question="不同负载下的有效吞吐、尾延迟与资源占用能否在同口径下分别说清？" summary="核心指标：Goodput（延迟目标内完成的请求数 / 时间）、TTFT / TPOT / 排队时间 / 端到端延迟的 P50 / P95、超时 / 失败 / 被拒绝请求数、每个达标请求成本、各设备显存 / 利用率 / 队列长度 / KV 使用。短请求、长上下文、离线任务分别出结果，不用总平均值掩盖差异；同模型 / 同权重 / 同输出预算 / 同延迟目标对照；dtype / 量化 / 后端差异单独标注；保留重复测量与环境波动。" >}}
- **核心指标**：Goodput、TTFT / TPOT / 排队 / 端到端 P50 / P95、超时 / 失败 / 拒绝数、达标请求成本、显存 / 利用率 / 队列 / KV。
- **分负载报告**：三类负载分别出结果，不用总平均掩盖差异。
- **同口径要求**：同模型 / 权重 / 输出预算 / 延迟目标；精度与后端差异单独标注；保留重复与波动。
{{< /milestone >}}

{{< milestone id="p4" code="P4" title="成本与扩容分析" status="planning" sub="true" question="在实验限定范围内，固定与负载路由谁更有效、下一张卡加什么、加卡后新瓶颈在哪？" summary="使用真实云端账单、采购价格或明确披露的摊销假设，计算 Goodput / 成本、每个达标请求成本、每百万 Token 成本（适用时）。回答：当前模型 / 流量 / 延迟目标 / 设备价格下哪种路由更有效；预算只够加一张卡时加哪类卡收益更大；加卡后最先出现的新瓶颈是显存、设备队列、调度器、Host、网络还是尾延迟。所有采购结论注明适用负载与成本边界，不推广成普遍硬件排名。" >}}
- **成本口径**：真实账单 / 采购价 / 明确披露的摊销假设；Goodput / 成本、达标请求成本、每百万 Token 成本（适用时）。
- **三问**：路由谁更有效；加一张卡加哪类；加卡后新瓶颈（显存 / 队列 / 调度器 / Host / 网络 / 尾延迟）。
- **结论边界**：注明适用负载与成本边界，不推广成普遍硬件排名，不用单次结果做采购结论。
{{< /milestone >}}

{{< milestone id="p5" code="P5" title="交付物与教程" status="planning" sub="true" question="能否把路由对照与容量规划沉淀为他人可复现的工具、报告与教程？" summary="交付可复现的混合流量与重放工具、设备能力画像与兼容矩阵、固定路由和负载感知路由的最小实现、同流量同延迟目标下的 Goodput 与成本对照报告、加卡收益与新瓶颈分析，以及一份“从请求路由到容量规划”的可复现实战教程。" >}}
- **工具与实现**：混合流量重放工具；两类路由最小实现。
- **证据产物**：设备能力画像与兼容矩阵；Goodput 与成本对照报告；加卡收益与新瓶颈分析。
- **教程**：《从请求路由到容量规划》可复现实战教程。
{{< /milestone >}}

{{< milestone id="p6" code="P6" title="设备池收官实验 · 4 + 4 异构推理系统客观对照" status="planning" sub="true" status_label="规划中 · 收官客观对照" question="同一模型、同一流量与明确成本口径下，成熟 vLLM 系统与 Squid-Serving 异构设备池的真实差距与适用边界是什么？" summary="在设备适配、请求级路由与混合流量基线完成后，对成熟 vLLM 系统与 Squid-Serving 异构设备池做客观对照，验证设计收益、性能差距、任务正确性、稳定性与成本边界。不以击败 vLLM 为目标，不预设自研更快 / 更便宜 / 更准确；成熟系统领先、自研落后或仅特定负载占优都是有效结果。分同设备引擎对照与 4 + 4 系统级对照两层，规划中、未启动。" >}}
- **第一层 · 同设备同模型对照**：相同设备、模型权重、dtype、输入与输出预算下对比 vLLM 与 Squid-Serving，隔离引擎调度 / KV 管理 / 模型执行差异，避免把硬件差异误判为自研收益；固定输入 + Golden Trace + 固定长度生成检查数值与输出差异；某后端缺成熟 vLLM 支持时如实记录，不虚构对照结果。
- **第二层 · 4 + 4 系统级对照**：A 组 4 服务器 4 卡 + 成熟 vLLM + 通用请求路由；B 组 4 服务器 4 异构卡 + Squid-Serving + 异构设备池负载感知路由。模型可完整放入单卡时两边都用请求级路由；确需 TP / PP 另立实验组，不与请求级路由结果混算；vLLM 用官方推荐配置与合理调优，不故意设弱基线；完整记录设备型号、拓扑、网络、驱动、框架版本、模型、dtype、量化与关键配置，异构卡组成完整披露。
- **统一流量与测量**：两组重放完全相同的混合流量（短请求 / 长上下文 / 离线批量 / 突发与空闲 / 不同延迟目标）；固定请求内容或输入 IDs、到达时间、Prompt 长度、最大输出预算、延迟目标、warmup、重复次数与统计方法；不得用两组不同随机流量比较，不得只挑对自研有利的请求。
- **正确性三类记录**：数值一致性（固定输入 logits、Golden Trace、误差范围）；输出稳定性（贪心、固定长度生成、Token 分歧位置）；任务能力（同一任务集正确率 / 通过率 / 修复率，不只凭少量生成文本人工判断）。
- **系统与成本指标**：TTFT / TPOT / 端到端 P50 / P95 / P99、延迟目标内 Goodput、tokens/s、完成 / 超时 / 失败率、长 run 稳定性 / 内存趋势 / 失败恢复、调度器 / Host / 网络 / 显存 / 队列瓶颈；成本含云主机 / 网络 / 存储 / 实例小时、每百万 Token、每个达标请求成本；部署与适配工作量单独记录，不与云账单混项。
- **交付物**：两组完整配置 / 流量轨迹 / 可复现脚本；原始数据与统计口径；同设备引擎对照报告；4 + 4 正确性 / 性能 / 稳定性 / 成本报告；自研设计说明（架构选择、路由依据、适用场景、实现代价）；瓶颈分析与下一轮优化建议；明确回答“哪些负载适合哪套系统、结论在什么条件下失效”。不得只展示自研占优数据，不得隐藏失败、退化或不支持项。
- **执行边界**：正式 4 + 4 前先完成小规模同设备与单请求验证；云端设预算上限并在完成后释放资源；不预设性能提升百分比或成本降低比例；保持“请求完整运行在一个设备池内”的第一版边界；不将跨异构设备 TP / PP / EP 纳入本次收官实验。
{{< /milestone >}}

{{< milestone id="s8" code="S9" title="长上下文、记忆与推理协同" status="planning" question="怎样把长上下文、记忆与推理调度协同起来，并让草稿—验证链路可验证、可对照？" summary="第三阶段正式版本里程碑（规划中）：同时依赖模型结构、KV 管理、缓存复用、推理调度与验证机制；首选 DSpark 方向（衔接 I3 Draft / Target、Squid-Serving、GRPO 与缓存验证链路），第一版做草稿—目标验证、Markov 顺序依赖、置信度调度与接受率 / 错误处理对照；Engram / 压缩 / 索引留作后续可选扩展。" >}}
- **定位说明**：正式版本演进（非番外），计入第三阶段里程碑；同时依赖模型结构、KV 管理、缓存复用、推理调度与验证机制。首选方向为 DSpark，因为它与 `I3` 的 Draft / Target 投机解码、`Squid-Serving`、GRPO、缓存和验证链路衔接最自然。
- **第一版范围**：
  - 草稿结构与目标模型验证；
  - Markov 顺序依赖与块内一致性；
  - 置信度调度；
  - 接受率与错误处理；
  - 输出一致性、速度、内存与行为质量对照。
- **规划验收标准**：
  - 草稿与目标模型的 token 一致性可验证；
  - 接受率、置信度调度与失败路径有记录；
  - 能解释与普通 Draft / Target 投机解码的差异；
  - 同 prompt、同解码参数、同任务集下比较吞吐、内存与输出质量；
  - 不把草稿直接当成目标输出，不预设一定提速。
- **[CS349D 作业四](#cs349d)的补充测量**　改变草稿长度，记录平均接受长度、每个输出 Token 的目标模型 Forward 次数，以及拒绝后 KV 回滚是否正确。
- **选做 · GPU / CPU 分层 KV**　固定 GPU 页池，逐步增加并发会话，比较直接淘汰后重算与转存 CPU 后回迁。逐轮记录命中率、传输字节与耗时、重算 Token 数和 TTFT，检查回迁后的输出。命中率上升时，端到端延迟仍可能变差。
- **范围边界**：Engram、压缩与索引作为 S9 后续可选扩展，不要求第一版同时完成，避免把版本范围无限扩大。
{{< /milestone >}}

{{< milestone id="s9" code="S10" title="稳定性、确定性与综合验收" status="planning" question="系统不只要能跑，还要能证明它稳定、可复现、可诊断、可恢复。" summary="补齐 batch-invariant inference、确定性采样、日志 trace 与故障注入压测，加入长上下文质量与性能、Dense V4 与各新架构的同口径对照，产出全景图、DeepInfer 总结与第三阶段收官笔记。" >}}
- **学习内容**：
  - batch-invariant inference；
  - deterministic sampling；
  - structured outputs；
  - 数值、行为、性能与分布式回归；
  - 长上下文质量与性能验收；
  - Squid-Serving 综合验收：随机到达、混合长度、取消、异常、Cache 耗尽、共享前缀与恢复；
  - Dense V4 与 Mini MoE / MLA / MTP / Linear Attention / Gated DeltaNet / Mamba / 混合注意力的同口径对照；
  - 日志、指标、trace 与故障定位；
  - 压测、故障注入、超时、重试与恢复；
  - 官方参考实现对照与结论边界。
- **规划交付物**：
  - S6～S8 的多卡拓扑、扩展曲线、跨机故障与版本回退记录，单列 H / P 异构复验结果。实测未完成的项目保留待验收状态。
  - 第三阶段完整测试与评估报告；
  - 一张从请求入口、模型副本到设备池的推理系统全景图；
  - 一份 Dense V4 与各新架构的同口径对照报告；
  - 一份 [DeepInfer](https://github.com/deepseek-ai/DeepInfer) 对照学习总结；
  - 一篇完整的第三阶段收官笔记。
- **规划验收标准**：
  - 固定条件下结果可复现（可复现 benchmark）；
  - 数值正确性、并发隔离与故障恢复均有明确测试；
  - 不同 batch 组合与采样场景的差异有明确测试；
  - 失败时能通过日志、指标和最小复现定位；
  - 报告明确区分已实现、已测量、未覆盖和受硬件限制的部分；
  - 不以“参考了 DeepInfer”冒充“已经达到 DeepInfer 的生产能力”。
{{< /milestone >}}

{{< milestone id="s-goal" code="总目标" title="第三阶段总交付目标与“六不追求”边界" status="planning" question="第三阶段收官时应当能够回答什么问题？明确不追求哪些事情？" summary="收官需能回答测量、引擎链路、算子误差、多设备分担、并发隔离与可靠性 6 个核心问题，并守住“六不追求”边界。" >}}
- **阶段结束时应当能够回答的 6 个核心问题**：
  1. 怎样分开测量 Prefill 和 Decode 的瓶颈？
  2. 一个请求如何穿过推理引擎？
  3. 一个算子为什么可能同时改变性能与浮点误差？
  4. 什么时候增加副本，什么时候切分模型或专家？
  5. 多请求如何调度、隔离并控制 KV Cache？
  6. 系统如何通过测试、指标和故障恢复证明自身可靠？
- **第三阶段明确不追求的 6 件事**：
  - 不追求从头训练一个超大模型；
  - 不追求在当前 Mac 上强行部署 [DeepInfer](https://github.com/deepseek-ai/DeepInfer)；
  - 不追求照搬全部生产功能；
  - 不追求只读源码不做最小实现；
  - 不追求只报告速度，不验证正确性；
  - 不追求为了 roadmap 好看而提前填写成果。
{{< /milestone >}}

{{< /phase_drawer >}}

---

## 第四阶段规划蓝图 · Squid-Training 手搓训练框架（TR0 → TR9）

> 过去写训练循环，看到 Loss 往下走就很开心。现在我想把进程在第 100 步杀掉。重新启动后，第 101 步读到哪些样本？学习率是多少？最后交给 Squid-Serving 的权重，跟一路跑完的那份差多少？
>
> `squid-training` 复用 `squid-llms` 的模型与数据，从一次更新追到整个作业。第三阶段按请求分配算力，这里要为一个作业同时找到合适的设备，还要在中断后找回训练现场。

{{< roadmap_progress
    id="phase-04"
    season="STAGE 04 · 第四阶段（规划中）"
    title="Squid-Training · 训练框架与分布式训练"
    phase_state="planning"
    repo="squid-training"
    rules="前置依赖::复用 I1 数据管线、I2 训练基线和已有模型。TR0 可在单设备启动。 | 实验顺序::单卡更新与续训 → 单机多卡 → 多机训练、分片与故障恢复 → 异构训练适配 → 作业调度与交付。 | 验收边界::每项记录环境、基线、误差与成本。模拟和硬件实测分列，模型能力收益留给第六阶段验证。"
    done="0"
    total="10"
    unit="主里程碑已验收"
    delivered="尚未启动，TR0～TR9 均为规划项"
    next="TR0 · 对齐一次参数更新"
    planning_note="TR4～TR6 用单机双卡和双机各一卡验收分布式训练与恢复，双机四卡扩展混合并行。TR7 再换后端，TR9 由 Squid-Serving 验证导出的权重。"
    steps="tr0:TR0:单步更新:planning, tr1:TR1:批次与梯度累积:planning, tr2:TR2:精度与显存:planning, tr3:TR3:断点续训:planning, tr4:TR4:多卡与跨机训练:planning, tr5:TR5:分片与检查点:planning, tr6:TR6:混合并行与故障恢复:planning, tr7:TR7:异构训练适配:planning, tr8:TR8:训练作业调度:planning, tr9:TR9:训练到推理:planning"
>}}

{{< phase_drawer variant="planning" summary="训练框架 · TR0～TR9 共 10 个主里程碑，规划中" >}}

{{< milestone id="tr0" code="TR0" title="单步更新" status="planning" question="一次 optimizer.step() 究竟改了哪些参数？" summary="复用 squid-llms 的小模型，固定一批输入，在单设备上建立可以逐项核对的 FP32 基线。" >}}
- **从外往里读**　把取样、前向、标签移位、Loss、反向、梯度裁剪、参数更新和清梯度写成最小循环。先打印一个参数在更新前后的值，再把它收进 Trainer。
- **验收**　同一份初始权重和数据，对照朴素 PyTorch 循环，检查有效 Token 数、Loss、逐层梯度和参数增量。再用一个小批次反复训练，确认模型能拟合。
{{< /milestone >}}

{{< milestone id="tr1" code="TR1" title="批次与梯度累积" status="planning" question="把一次大批次拆成几次反向，最后那一步还一样吗？" summary="区分样本数、有效 Token 数、微批次数和实际更新次数。用变长序列和不足一组的尾批验证。" >}}
- **数据路径**　复用 I1 的数据管线，记录样本 ID、切片边界、Padding 和标签掩码。让两组微批的有效 Token 数明显不同，比较直接平均各批 Loss 和按有效 Token 加权的差异。
- **验收**　关闭随机扰动，对齐一次整批更新与多次累积的参数增量。检查梯度裁剪、学习率推进和清零时机，单测最后一个不完整的累积窗口。
{{< /milestone >}}

{{< milestone id="tr2" code="TR2" title="精度与显存" status="planning" question="一张卡装不下时，哪部分显存值得拿计算或通信来换？" summary="沿用 I2 的资源账本，拆开参数、梯度、优化器状态、激活与临时空间，逐项核算训练开销。" >}}
- **精度对照**　以 TR0 为基准，分别验证 BF16、FP16 与动态缩放。注入非有限梯度，核对跳过更新时的参数、步数和学习率。
- **显存对照**　固定有效 Token 预算，比较激活重算、Activation Offload 和低精度激活存储。记录峰值显存、搬运时间与每步耗时。
- **稳定性专项**　记录梯度范数和 Attention Logit 峰值，按条件对照 FP8、Muon / MuonClip。硬件不支持时保留源码研读与最小数值实验。
- **参考入口**：[训练稳定性参考论文](https://arxiv.org/html/2507.20534v1)。
{{< /milestone >}}

{{< milestone id="tr3" code="TR3" title="断点续训" status="planning" question="第 K 步突然中断，重启后拿到的下一批数据还对吗？" summary="先定义一步何时算完成，再比较连续训练 N 步与训练 K 步后恢复到 N 步的两条轨迹。" >}}
- **保存边界**　在完成更新、清空累积梯度后保存模型、优化器、学习率计划、混合精度状态、随机数状态、数据版本与已消费的样本游标。
- **故障注入**　在写入中断和提交完成后分别重启。检查能否回退到最近完整版本，对照后续样本 ID、学习率、Loss 与最终参数，记录允许误差和重做步数。
{{< /milestone >}}

{{< milestone id="tr4" code="TR4" title="数据并行" status="planning" question="两份模型各算一半样本，怎样得到与单进程一致的一次更新？" summary="先手动聚合各进程的梯度，再与 DDP 对照。单机双卡和双机各一卡都要核对更新与耗时。用一次更新解释 All-Reduce 的代价。" >}}
- **等价实验**　固定全局批次，检查各进程样本分配。构造两边有效 Token 数不同的反例，按全局有效 Token 总数归一化，并核对框架对梯度的平均规则。
- **通信实验**　比较每个微批同步和仅在累积末尾同步，测通信量与未被计算覆盖的等待时间。先在单机双卡对齐更新，再用[双机训练](#tr4-scale)实测同步开销。
- **diy-llm 结合**：[diy-llm](https://datawhalechina.github.io/diy-llm/%E5%89%8D%E8%A8%80.html) 第 8 章（分布式训练）+ 作业 4
{{< /milestone >}}

{{< milestone id="tr4-scale" code="↳ TR4-A" title="多机训练与扩展效率" status="planning" sub="true" question="同样一次参数更新，把两张卡分到两台机器上，时间多花在了哪里？" summary="用同一份数据和模型，沿单卡、单机双卡、双机各一卡逐级运行。检查更新等价性，再测训练速度与每步成本。" >}}
- **多机环境**　复用 [S6-A](#s5-fabric) 的拓扑清单，独立维护训练镜像与启动脚本。用 torchrun 启动每卡一个进程，记录 rendezvous 地址、全局与本地 rank、进程组、设备绑定、共享存储和数据分片。先做集合通信自检，再运行 DDP。
- **正确性**　固定初始权重、随机性、全局样本顺序和每次更新的有效 Token 数。按数据并行度调整微批和累积步数，核对每张卡消费的样本 ID、归约后的梯度、参数增量和短程 Loss 曲线。TP / PP 组内共享的样本只计一次。
- **两组扩展实验**　第一组固定全局工作量，用单卡步时除以多卡步时得到加速比，再除以卡数得到扩展效率。第二组固定每个数据副本的负载，比较有效 Token/s、每卡吞吐和成本，单列全局批次变化。
- **定位慢卡**　采集各 rank 的取数、前向、反向、梯度同步、优化器与落盘时间线。给一个进程注入取数延迟，区分数据等待和通信等待。改变梯度桶大小与累积同步时机，报告中位和 P95 步时、暴露在关键路径上的通信时间与峰值显存。
{{< /milestone >}}

{{< milestone id="tr5" code="TR5" title="状态分片" status="planning" question="优化器状态、梯度和参数分别分给谁，恢复时又去哪里找？" summary="按 ZeRO 的分片思路逐步拆状态，再对照 FSDP。记录显存省在何处，通信增加在哪一步。" >}}
- **多卡对照**　在 TR4 的两种双卡拓扑上对照 DDP 和分片训练，固定全局批次与精度，记录峰值显存、通信量和步时。用两进程标出一个参数的持有者，追踪 All-Gather、Reduce-Scatter 与更新。对照 TR4 的完整参数和峰值显存。
- **分布式 checkpoint**　保存分片、版本与清单，全部分片完整后再发布。模拟丢失一个分片，验证拒绝不完整版本，回退后能接续训练并导出完整权重。
{{< /milestone >}}

{{< milestone id="tr6" code="TR6" title="模型并行" status="planning" question="训练时切开一层、几层或一段上下文，反向传播怎样接回来？" summary="沿用 S6、S7 的前向对照，依次验证单机多卡反向传播、多机并行组合与作业恢复。" >}}
- **分开验证**　用一个线性层验证 TP，用两段网络和微批验证 PP，用短序列验证 CP 的因果掩码与跨段依赖。分别对照单设备的输出、输入梯度、参数梯度与更新。
- **成本与稳定性**　画出每种切分的通信时序，核算流水线空闲与重算。扩展到 MoE 时记录专家负载、路由变化与 expert collapse，区分训练失衡和推理请求倾斜。
{{< /milestone >}}

{{< milestone id="tr6-recovery" code="↳ TR6-A" title="混合并行与多机恢复演练" status="planning" sub="true" question="一个 rank 在写分片时掉线，整组怎样回到最近一次完整更新？" summary="先完成同构双机的运行与故障演练，再进入 TR7。每次恢复都跟连续训练到同一步的对照组核对。" >}}
- **并行组**　两张卡先分别实测 TP=2 和 PP=2，核对前向、反向和更新。双机各两卡时，机内 TP=2、机间 DP=2，对照四卡纯数据并行。画出各 rank 所持权重、数据、通信组与同步顺序，按相同全局工作量比较吞吐、显存与等待。
- **故障注入**　在双机训练中分别中断一个 Worker、延迟一个 rank、打断一次分片写入。为进程组设置超时，收集首个错误与其余 rank 的等待位置，验证作业能退出、释放设备并有限次重启。
- **恢复核对**　从最近一次完整提交的 checkpoint 重建进程组，检查所有 rank 的步号与分片版本。比对下一批样本、有效 Token、随机数状态、学习率、优化器状态与恢复后的参数。允许重新计算未提交的步骤，核查已经提交的更新未被重复计入。
- **交付**　保留一次不中断的对照、故障时间线和恢复手册。记录 checkpoint 大小、写入暂停时间、发现故障到首个成功更新的时间、丢失的计算量和重算费用。再比较不同保存间隔下的总训练成本。
{{< /milestone >}}

{{< milestone id="tr7" code="TR7" title="异构训练适配" status="planning" question="同一个训练步从 CUDA 换到 Ascend，最先出现偏差的是哪一层？" summary="先完成 TR4～TR6 的同构多机实测与恢复演练，再复用 H 系列的逐层对照方法验证训练后端。" >}}
- **逐级验收**　从小模型和固定批次开始，两种后端独立跑单步，再跑短程训练。逐层核对激活、梯度和参数增量，记录精度、算子回退、峰值显存和有效 Token 吞吐。
- **后端内扩展**　分别在 CUDA 与 Ascend 设备池内重跑双卡梯度同步、分片保存和故障恢复。对齐进程组、精度与全局负载，对照 NCCL 与 HCCL 的通信时间线。首轮每个并行组只用同类设备，跨后端迁移单独验证。
- **迁移测试**　先验证同后端恢复，再用 TR3 的完整状态尝试跨后端续训，明确哪些状态能迁移、哪些要重建。单卡、同构多卡与跨后端迁移分别报告，未取得的设备保留为待测。
{{< /milestone >}}

{{< milestone id="tr8" code="TR8" title="训练作业调度" status="planning" question="四个作业争两张卡，先跑谁，抢占之后损失多少训练进度？" summary="沿用 P 系列的设备画像和轨迹重放，调度单位换成一份需要持续占用一组设备的训练作业。" >}}
- **放置与排队**　重放同一批长短作业。按后端、显存与互联筛选资源，先保证一个作业需要的卡能同时到位。对照 FIFO 与允许短作业回填的策略，观察长作业等待。
- **调度故障**　注入部分节点不可用、设备不足和启动超时，验证整组资源预留、失败回收和重新排队。用作业 ID 和尝试编号隔离日志与检查点，验证旧进程无法覆盖新进度。
- **抢占与容量**　在可保存边界暂停、释放设备并恢复，统计排队时间、完工时间、保存与重算开销、有效训练 Token 和每百万有效 Token 成本。先模拟调度，再用真实作业校准，按负载说明增加一张卡的收益。
{{< /milestone >}}

{{< milestone id="tr9" code="TR9" title="训练到推理" status="planning" question="训练中断又恢复，最后导出的模型还能由 Squid-Serving 正确接管吗？" summary="从固定数据跑一次可复现的训练任务，主动中断、恢复、导出，再由第三阶段的推理引擎加载。" >}}
- **分布式验收**　提交单机双卡与双机各一卡的训练轨迹、扩展效率、分片恢复演练和失败样本。分别标注同构基线、四卡扩展与异构复验的实测范围，单卡模拟只验证逻辑。
- **两份产物**　续训保存完整现场，推理导出模型配置、分词器、权重、精度与版本清单。固定输入，先比较恢复前后的训练轨迹，再用评估模式对齐导出前后首步 logits 与逐步贪心生成结果。
- **交付**　留下复现命令、配置、原始指标、故障记录和训练成本报告。单设备实测、进程模拟、多卡与异构硬件分别列明覆盖范围。把可复验的训练配置交给[第六阶段](#t0)，再回答训练是否改善了任务表现。
{{< /milestone >}}

{{< /phase_drawer >}}

---

<!-- 保留历史锚点，兼容阶段重排前已分享的链接。显示编号以当前导图为准。 -->
## 后续演进阶段（第五至第九阶段 · 方向与依赖） {#后续演进阶段第六至第八阶段--方向与依赖}

> 我想带着五个问题往下走。模型试过一次，怎样从得到的奖励里学会下一次怎么选？多花一笔训练费，能多修好几个缺陷？工具执行到一半断了，能不能放心接着跑？翻遍自己的博客，能找出当初做决定的那几段原文吗？把任务分给多个模型，最后能省下多少返工？
>
> 这五个阶段都在规划中。编号用来定位问题，相关实验可以合并。沿用 I4～I6 的任务评估、第三阶段的推理测量和第四阶段的训练记录，按需查阅[DataWhale `diy-llm` 教程](https://datawhalechina.github.io/diy-llm/%E5%89%8D%E8%A8%80.html)。等待异构设备时，可以先做能力诊断和运行时小实验，硬件与成本结论留到有实测数据时再写。

{{< roadmap_progress
    id="phase-05"
    season="STAGE 05 · 第五阶段（规划中）"
    title="Squid-RL · 强化学习理论与系统"
    phase_state="planning"
    hide_bar="true"
    rules="阶段定位::单独研究强化学习（RL）的原理与系统实现，具体内容和里程碑待定。 | 与后训练的分工::第六阶段再回到 I6 的 Java 缺陷修复任务，检验训练带来的能力变化。"
>}}

{{< roadmap_progress
    id="phase-06"
    season="STAGE 06 · 第六阶段（规划中）"
    title="后训练与模型能力形成"
    phase_state="planning"
    hide_bar="true"
    repo="squid-llms"
    rules="起点::I6 的 0.6B 与 4B 对照已经留下失败样本，真实未见缺陷的稳定最小修复仍待验证。 | 依赖::沿用 I4 后训练、I5 评委校准与第四阶段的训练与恢复基线。T6 只搭最小工具环境。 | 交付::训练与评估脚本、数据配方对照记录、未见缺陷复验报告、训练和工具选型依据。"
    steps="t0:T0–2:能力诊断与数据:planning,t3:T3–5:行为学习与奖励:planning,t6:T6–7:交互训练与泛化:planning,t8:T8:重试 I6:planning,t9:T9:训练收益与选型:planning"
>}}

{{< milestone id="t0" code="T0–2" title="能力诊断与数据" status="planning" question="同一个 Java 缺陷，模型在哪一步卡住了？" summary="从 I6 的失败补丁倒推训练假设。围绕训练数据留下六个问题，先用小样本做对照，预算允许时再做跨规模复验。" >}}
- **T0 失败归因**　重放 0.6B 和 4B 的同题样本，逐步补充位置、上下文和编译反馈。把定位错、格式错、编译失败和行为错误分开记，写下能推翻训练假设的结果。
- **T1 数据工程与训练数据研究**　先按项目或缺陷划分训练集、开发集和最终留出集。同一缺陷的补丁、改写和纠错轨迹放在同一组。记录来源、版本、去重规则和实际训练 Token 数。
- **T2 领域中间训练**　按需比较直接 SFT、Midtrain 和两者组合。记录训练 Token、领域任务表现和通用能力回归。

**T1 想追的六个问题**

1. **同样多的数据，为什么效果差这么多？** 从同一批 Java 缺陷出发，比较原始补丁与复核过的补丁。固定基座和训练配置，核对样本数与有效训练 Token 数，看哪些错误随标注修正而减少。
2. **同一批数据重复多少次开始有害？** 逐轮保存检查点，比较训练损失与开发集修复率。再给相同的 Token 预算，把重复样本换成新缺陷，分清收益停滞和实际退化。
3. **领域配比怎样改变能力？** 固定总 Token 数，调整 Java 修复、通用代码和自然语言的比例。分别看修复、跨语言编程和通用问答的得失。
4. **一条样本值不值得保留？** 先按缺陷类型整组替换，再挑关键样本做单条替换。用长度和难度相近的样本作对照，换随机种子复测。若差异小于训练波动，就保留疑问。
5. **分数上涨，怎么排除训练集污染？** 在 [T7](#t6) 检查重复代码、相似补丁和答案泄漏，比较熟题与未见项目的表现。
6. **能力不够，下一笔钱花在哪？** 在 [T9](#t9) 比较增大模型、增加独立样本和调整数据分布三种方案，按同一预算看能多修好几个缺陷。

第六阶段先选一个能用现有算力检验的假设，记录逐题变化和不确定性。六个问题可以共用一组实验。重复次数、领域配比和模型规模的结论只限于实测条件，等多卡训练和预算就绪，再挑关键结论做跨规模复验。
{{< /milestone >}}

{{< milestone id="t3" code="T3–5" title="行为学习与奖励" status="planning" question="补丁能编译，奖励就该给满吗？" summary="从结构化编辑走到可执行的奖励。每次只换一个训练条件，保留同一批独立测试。" >}}
- **T3 专业任务 SFT**　训练局部编辑、工具调用和多轮修正。逐项记录格式合法、补丁可应用、编译成功和行为通过。
- **T4 偏好与推理强化**　以 SFT 为基线，按假设选择 DPO 或 GRPO。一起看奖励、输出长度、任务成功率和推理费用，查找只提高奖励的行为。
- **T5 可验证奖励（RLVR）**　用编译、触发测试和回归测试构造分层奖励。固定验证环境，保留模型看不到的测试，复核能骗过奖励的补丁。
{{< /milestone >}}

{{< milestone id="t6" code="T6–7" title="交互训练与泛化" status="planning" question="读完报错能修正一次，换个项目还能做到吗？" summary="在最小工具环境里训练多步决策，再到未见项目检查迁移和遗忘。" >}}
- **T6 Agentic Training**　保存调用、观测、修正和停止轨迹。固定工具权限与步数上限，比较单次生成和多轮反馈，检查循环调用与错误放大。对照自评和外部验证结果。
- **T7 泛化与诊断**　按项目和任务类型报告开发集表现。拿训练前的基础题做回归，用消融实验定位收益或退化来自哪项改动。
- **污染排查**　对照训练与评估样本的缺陷 ID、代码片段、补丁和合成来源，人工复核近重复。分开报告疑似重合项与排除这些项后的成绩。基座预训练语料无法核实时，注明排查范围。
- **独立复验**　只用开发集选配方。I6 中反复看过的失败题用于诊断，另留未参与调参的项目给 [T8](#t8) 做最终复验。
{{< /milestone >}}

{{< milestone id="t8" code="T8" title="重试 I6" status="planning" question="面对没见过的 Defects4J 缺陷，能稳定给出最小修复吗？" summary="I6 留下了数据和验证链路，真实修复目标仍未达成。等有新假设和明确预算，再重开这组实验。" >}}
把基座和后训练模型各跑两遍，一遍只给固定输入，一遍加相同的上下文检索和工具。四组使用同一批未见缺陷、同一推理预算和验证环境。

记录首次失败位置、定位率、补丁应用率、编译率、触发测试与回归通过率。对通过的补丁独立复核语义和修改范围，保留失败案例。回看 [I6 的 4B 基座对照](/llm/llm-31-i6-4b-capability-boundary/)。
{{< /milestone >}}

{{< milestone id="t9" code="T9" title="训练收益与选型" status="planning" question="下一笔预算，花在训练、换模型还是接工具上？" summary="按同一质量目标核算每个有效修复的成本，写清什么调用规模下值得训练。" >}}
把数据构建、训练和评估的一次性投入，与每次推理、工具执行、人工复核和维护的费用分开。比较扩大基座、补上下文、接工具和后训练四条路径。没有有效修复时直接报告失败数和总支出。

**跨规模复验**　从 [T1](#t0) 选出最可能影响预算决策的假设。以当前方案为基线，在同一总费用上限下分别尝试更大的同系列基座、更多不重复的训练样本、不同的领域配比。固定验收题、工具权限和推理预算，记录实际支出、有效修复数与通用能力回退。若基座的预训练数据也不同，只比较方案收益，保留对参数规模作用的疑问。

交付可重放的训练与评估流程、失败样本分类、I6 复验报告和选型依据，保留没有收益的结果。
{{< /milestone >}}

**延伸研究**　保留 V4 Pro / Flash 架构选型和 M7 个人语料实验。模型扩层可参考 Net2Net、LLaMA Pro 与 SOLAR，在 `final_norm` 前插入少量新层，从恒等初始化和逐步解冻入手，再与 LoRA、全参数训练做同数据对照。另见[权重空间编程](/llm/llm-15-weight-space-arithmetic/)和文末的循环层设想。多模态保持选修。

{{< milestone id="v4-pro-flash-comparison" code="V4 Pro / Flash" title="V4 Pro vs Flash：不同资源约束下的架构取舍" status="planning" question="当资源不再那么紧张时，哪些压缩可以放松、哪些稀疏机制即使面对更高成本仍然值得保留，为什么？" summary="第六阶段正式架构选型研究（规划中，非番外 / 追新）：主线是不同资源约束下的架构取舍——逐项机制回答它节省什么资源、放松需要什么条件、增加资源买到什么、是硬件适配还是能力形成的一部分；对照覆盖参数 / 激活、Attention / KV / RoPE、长上下文、稀疏机制、量化、部署成本与任务适配，不只比参数规模。Flash 侧已有 text_config 解读，Pro 侧待官方核对；具备部署条件后再做同口径对照，不提前断言谁更强更快。" >}}
- **定位说明**：正式研究方向（非番外、非临时追新），研究同一模型家族中 Pro 与 Flash 在不同资源约束下的架构取舍及其各自适合的任务与部署环境；服务于模型谱系、架构选型与场景适配。
- **逐项机制四问**（对照每项机制时回答）：
  1. 它节省的是什么资源：显存、访存带宽、计算量，还是通信与调度成本？
  2. 放松它需要什么条件：只调整部署参数，还是涉及架构和训练适配？
  3. 增加资源后买到了什么：更高质量、更长上下文、更低延迟，还是更高并发？
  4. 它只是为了适配硬件，还是已经成为模型能力形成的一部分？
- **配置对照维度**（不只比较参数规模）：
  - 参数规模与激活参数；
  - 专家数、路由方式与激活比例；
  - Attention / KV / RoPE；
  - 长上下文长度与扩展方式；
  - 稀疏机制（MoE 激活、Attention / KV 稀疏与压缩等）；
  - Engram 与 DSpark 配置；
  - 量化格式、权重存储与部署成本；
  - 本地可运行性、云端资源、推理成本与任务适配。
- **研究边界**：
  - 量化压缩不等于稀疏机制；
  - 资源更充足不等于应该全面取消稀疏、改成稠密计算；
  - MoE 激活专家数、Attention / KV 的稀疏与压缩等设计可能与训练过程耦合，不能预设为推理时可随意调整的开关；
  - Engram、DSpark 等机制在配置与实现核实前，不提前归类为单纯的资源压缩手段；
  - DeepSeek V4.1 中尚未由官方 modeling 源码确认的字段继续保持待核实，不补充未经确认的实现解释。
- **证据边界**：Flash 侧已有 `text_config` 逐字段解读番外可作依据；Pro 侧配置尚未核对官方来源，不虚构 Pro 数值或 Pro / Flash 实测差异。
- **部署对照（具备条件后）**：同 prompt、同解码参数、同任务集、同硬件、同测量口径下的质量、速度与成本对照。
- **暂无部署条件时**：只写配置与架构差异，不提前声称 Pro 一定更强或 Flash 一定更快；没有同口径实验不写性能 / 质量 / 成本结论。
{{< /milestone >}}

{{< milestone id="m7" code="M7" title="第六阶段独立彩蛋：个人中文语料中间训练（Midtrain）" status="optional" summary="第六阶段独立彩蛋（尚未开始训练，仅完成语料盘点）：基于已就绪的 Qwen 底座与个人中文语料开展 midtrain 与评估对照。" >}}
- **定位与当前状态**：属于第六阶段独立彩蛋（不计入第一或第二阶段主线完成度），**目前尚未开始训练**（仅完成个人语料盘点，尚未产生 midtrain loss 或新 checkpoint）。
- **底座边界说明**：第一阶段 GPT-2 355M 底座偏英文，不适合直接承接全中文个人语料；现 `I0` 现代架构改造与 Qwen 权重加载已就绪，后续将在 Qwen 底座上启动。
- **前置依赖**：
  1. 已就绪：完成现代架构改造（`I0`）并能正确加载运行 Qwen 权重；
  2. 待执行：使用个人中文语料（个人年终总结、有道云笔记与博客全量中文语料）进行 midtrain 与评估对照。
- **待完成验收**：“吕炘嵘 GPT”第一次附体
{{< /milestone >}}

{{< roadmap_progress
    id="phase-07"
    season="STAGE 07 · 第七阶段（规划中）"
    title="Skill 工程与可审计 Agent Runtime"
    phase_state="planning"
    hide_bar="true"
    rules="主干::手搓 Squid-Agent Runtime，模型接入、Skill 加载、工具执行、权限、状态和审计各自可测。 | 依赖::先用现有模型跑通任务，第六阶段的领域模型可在后续替换。 | 源码研读::选取固定版本的 LangGraph、Agents SDK 等实现，对照工具调用、人工审批和恢复机制，保留复现实例与开源说明。"
    steps="r0:R0–2:最小运行时与 Skill:planning,r3:R3–4:上下文与授权:planning,r5:R5–6:中断恢复与补偿:planning,r7:R7–8:审计与回归:planning,r9:R9:工程现场验收:planning"
>}}

{{< milestone id="r0" code="R0–2" title="最小运行时与 Skill" status="planning" sub="true" question="模型说要调用工具，谁来检查参数、执行和叫停？" summary="先手搓一个能完成真实任务的 Agent 循环。模型接口可以接外部 API，也可以接 Squid-Serving。" >}}
- **R0 最小循环**　跑通决策、执行、读取结果和下一步决策。给任务设步数、时间和 Token 上限，记录停止原因。
- **R1 工具接入**　沿用同一套工具注册和结果格式，按下面的顺序逐个接入。每接通一个工具，先跑通正常调用，再分别验证参数错误、工具执行失败和结果缺失。当前工具验收后就可以进入下一步。
  1. 接一个普通 Python 函数，检查参数校验、异常和缺失的返回值。
  2. 接一个 CLI 工具，检查参数映射、非零退出码和未生成的预期产物。
  3. 接一个 MCP 工具，检查输入约束、工具报错和响应中缺失的必要字段。
- **R2 Skill 工程**　按需发现与加载 Skill，明确输入输出、依赖、版本和冲突处理。升级后用同一任务回放，核对实际加载的版本。
{{< /milestone >}}

{{< milestone id="r3" code="R3–4" title="上下文与授权" status="planning" sub="true" question="工具返回的文字里夹了一条指令，谁决定能不能执行？" summary="把任务指令、参考材料、工具观测和授权分开处理。模型提出操作，执行层核对权限。" >}}
- **R3 上下文管理**　固定窗口预算，比较截断、摘要和检索。记录哪些证据进入本轮、哪些被丢弃，复查它们对任务结果的影响。第八阶段单独评估检索质量，第九阶段再验证跨会话记忆。
- **R4 权限与隔离**　限定工作目录、读写能力和审批有效期。验证只读任务、用户拒绝、授权过期和工具返回无关指令时，执行层能否阻止越权并留下记录。
{{< /milestone >}}

{{< milestone id="r5" code="R5–6" title="中断恢复与补偿" status="planning" sub="true" question="工具已经执行成功，回执却丢了，恢复后还调一次吗？" summary="在调用前、执行后和状态落盘前分别中断，观察哪些步骤可以重试，哪些需要先查证。" >}}
- **R5 任务状态与快照**　保存任务阶段和已确认的结果。每次工具调用还要记录任务标识 `task_id`、调用标识 `tool_call_id`、输入版本 `input_version` 或输入哈希 `input_hash`、尝试次数 `attempt` 和副作用状态 `side_effect_status`。同一次逻辑调用重试时沿用调用标识，递增尝试次数。
  - 初始状态为“未开始”。发出有副作用的请求前，先把“结果不明”和本次尝试次数写入快照。确认成功后，把“已执行成功”和回执一起保存。
  - 分别测试暂停、取消、进程重启和恢复前外部状态变化。重点模拟工具已执行成功、回执尚未落盘时进程退出，检查恢复后能否避免重复执行。
- **R6 恢复与重试**　恢复时先核对任务、调用标识和输入版本或哈希。输入已变就暂停复核。输入一致时，按 `side_effect_status` 决定下一步。
  - **未开始**　确认任务仍有效且授权未过期，再发起调用。
  - **已执行成功**　复用已保存的结果，继续下一步，跳过这次调用。
  - **结果不明**　按调用标识查询外部执行记录。查到成功就补存回执。只有确认未生效且允许安全重试时，才在次数上限内重试。无法查证时停下交给人决定。
- **补偿验收**　对需要补偿的操作，再中断并恢复一次，验证同一副作用只补偿一次。
{{< /milestone >}}

{{< milestone id="r7" code="R7–8" title="审计与回归" status="planning" sub="true" question="换了模型或 Skill，怎样找出第一次走偏的地方？" summary="同一批任务逐次回放，沿执行记录定位分歧，核对最终产物。" >}}
- **R7 执行记录**　串起模型与 Skill 版本、上下文来源、工具参数、审批、状态变化和费用。敏感信息脱敏，保留可核对的证据引用。
- **R8 回归评估**　每次只替换模型、Skill 或运行策略中的一项。比较成功率、误操作、恢复率、人工介入和总成本。固定版本对照成熟框架的工具调用、快照和恢复路径。
{{< /milestone >}}

{{< milestone id="r9" code="R9" title="工程现场验收" status="planning" sub="true" question="换一个人，能凭证据复核这次排查吗？" summary="用系统扫描与生产排查验收 Squid-Agent Runtime。交付工具、可复现实例、审计记录和回归集。" >}}
挑一套有已知依赖的样例系统和一份可重放的故障现场。核对扫描结果、定位证据、遗漏项和只读边界，再注入一次工具失败，检查恢复后结论是否仍有依据。

已有实践见[系统扫描 Skill](/scan-skill/introduction/)和[生产排查 Skill](/incident-skill/introduction/)。学习辅助可作为迁移案例。
{{< /milestone >}}

{{< roadmap_progress
    id="phase-08"
    season="STAGE 08 · 第八阶段（规划中）"
    title="信息检索与表示学习"
    phase_state="planning"
    hide_bar="true"
    rules="实验材料::从自己的博客挑问题，标注能支持答案的原文。先用一小批题跑通，再按需要扩大语料。 | 前置依赖::复用 I1 的数据版本记录和 I5 的评估方法。前面的 T8、R3 可先用固定材料或简单检索。 | 交付::可重建的索引、带证据的测试集、检索增强生成（RAG）对照报告，以及供第九阶段使用的检索接口。"
    steps="ir-0:IR-0:倒排索引与 BM25:planning,ir-1:IR-1:语义表示:planning,ir-2:IR-2:对比学习:planning,ir-3:IR-3:距离与精确搜索:planning,ir-4:IR-4:近似近邻索引:planning,ir-5:IR-5:向量压缩:planning,ir-6:IR-6:混合召回:planning,ir-7:IR-7:候选重排:planning,ir-8:IR-8:上下文组装:planning,ir-9:IR-9:RAG 综合验收:planning"
>}}

{{< milestone id="ir-0" code="IR-0" title="倒排索引与 BM25" status="planning" question="我为什么暂停了 0.6B 的 Java 修复实验？" summary="先拿自己的博客做语料。把能回答问题的原文标出来，再写一个按关键词找段落的检索器。" >}}
冻结一份文章快照，用文章路径、版本和段落位置标识证据。准备精确术语、同义改写、跨篇问题和库内无答案的问题。按原始问题划分开发集与留出集，同一问题的改写放在一起。

手算一组 TF-IDF 和 BM25 分数，再实现分词、倒排索引和 Top-K。检查 `0.6B`、`Defects4J` 这类词如何切分。拿[笔记 29](/llm/llm-29-i6-capability-layers-loss-boundary/)和[笔记 31](/llm/llm-31-i6-4b-capability-boundary/)核对检索结果，把目标段落与只提过关键词的段落分开。
{{< /milestone >}}

{{< milestone id="ir-1" code="IR-1" title="语义表示" status="planning" question="把“暂停修复”换成“为什么没继续加训练轮数”，还能找到原文吗？" summary="固定段落和问题，让词项检索与向量检索各交一份结果，记录两边独有的命中和误召回。" >}}
用同一编码器把问题和段落映射到向量空间。记录查询与文档的输入格式、池化、截断长度和归一化方式。先做精确检索，逐题比较包含术语、同义改写和带否定条件的查询。
{{< /milestone >}}

{{< milestone id="ir-2" code="IR-2" title="对比学习" status="planning" question="怎样让模型分清“讲的是同一个项目”和“回答了这个问题”？" summary="把主题相近却回答错问题的段落当作难负例，观察表示学习怎样改变排序。" >}}
构造问题、相关段落与负例，手算一组对比损失。先核查疑似负例是否也能支持答案，再用相同数据量比较随机负例和难负例。只在开发集选参数，记录未参与训练的文章和问题上的变化。
{{< /milestone >}}

{{< milestone id="ir-3" code="IR-3" title="距离与精确搜索" status="planning" question="同一组向量，按内积、余弦和欧氏距离排序会一样吗？" summary="从能手算的二维向量开始，构造一个改变向量长度就能翻转排名的例子。" >}}
手写穷举 Top-K，对照归一化前后的结果，约定并列分数的处理方法。固定向量、距离函数与 K，把精确近邻保存下来，供后面的索引实验逐条核对。
{{< /milestone >}}

{{< milestone id="ir-4" code="IR-4" title="近似近邻索引" status="planning" question="搜索提速以后，漏掉了哪些精确近邻？" summary="分别观察 HNSW 的搜索范围和 IVF 的探测分区，画出近邻召回率、查询延迟与内存的关系。" >}}
固定向量与查询，对照穷举、HNSW 和 IVF。用精确 Top-K 的重合比例测索引损失，另用人工相关性标注测证据召回。报告建索引时间、常驻内存和查询 P95。博客规模太小时单列扩容实验，保留全量扫描更快的结果。
{{< /milestone >}}

{{< milestone id="ir-5" code="IR-5" title="向量压缩" status="planning" question="索引装得下了，关键证据还找得到吗？" summary="手算一次乘积量化（PQ）的编码和查表距离，核算压缩向量、码本和索引的实际占用。" >}}
用训练子集学习码本，保留独立查询。固定候选集合，比较原向量与 PQ 的距离误差、排名变化和内存，再接入 IVF，区分分区漏查与量化误差。
{{< /milestone >}}

{{< milestone id="ir-6" code="IR-6" title="混合召回" status="planning" question="关键词找得准，语义检索找得全，这个猜想在哪些题上会失败？" summary="并排保留 BM25、向量检索与混合检索三组结果。用排名融合（RRF）合并候选，核对重复片段和新增证据。" >}}
固定下游候选数量和最终上下文预算，记录每路取回数量、总耗时和去重规则。分开统计精确标识符、口语改写和跨篇问题，逐题检查融合后新找回和被挤掉的证据。
{{< /milestone >}}

{{< milestone id="ir-7" code="IR-7" title="候选重排" status="planning" question="答案已经进了前 50，为什么进不了前 5？" summary="固定候选集，用交叉编码器（Cross-Encoder）逐对打分，检查关键段落有没有排到前面。" >}}
对比重排前后首个相关结果的位置、MRR 和分级相关性的 nDCG@K，记录额外推理耗时。候选集中没有证据的题单列分析，并保留在端到端统计里。
{{< /milestone >}}

{{< milestone id="ir-8" code="IR-8" title="上下文组装" status="planning" question="检索命中了，为什么模型看到的段落里还缺半句话？" summary="保存从原始问题、改写查询、候选段落到最终模型输入的完整记录，逐步定位证据在哪一步丢失。" >}}
先固定查询，比较定长切片、按标题切片和补齐相邻段落。再固定切片，单独打开查询改写。保持输入 Token 预算一致，检查代码块、表格与结论是否被拆散，否定和时间条件有没有丢失。把原文地址与版本带入最终上下文。
{{< /milestone >}}

{{< milestone id="ir-9" code="IR-9" title="RAG 综合验收" status="planning" question="回答错了，怎样证明问题出在检索、组装还是生成？" summary="在同一批留出题上，对照不给材料、自动检索和人工给定证据三条路径。固定生成模型、提示模板与输出预算。" >}}
- **检索与排序**　用人工标注计算证据 Recall@K、MRR、nDCG@K。跨篇题另查必要证据是否齐全。无答案题单独报告。
- **生成与引用**　检查回答是否正确，每个关键判断能否在引用原文中找到支持。材料不足时，记录模型是否明确说明缺口。给足证据仍答错的题，继续查生成环节。
- **更新与交付**　修改一篇笔记再删除一段旧结论，验证索引更新、旧引用与访问范围。交付可重建的博客索引、标注集、逐题失败记录，以及按质量、延迟、内存与费用比较的报告。第九阶段复用这套检索接口和证据追踪方法。
{{< /milestone >}}

{{< roadmap_progress
    id="phase-09"
    season="STAGE 09 · 第九阶段（规划中）"
    title="长期记忆、多模型协作与 Agent 产品化"
    phase_state="planning"
    hide_bar="true"
    rules="A · 长期记忆::接入第八阶段的检索与证据追踪，在跨会话交流中验证记忆保留、纠错和删除。 | B · 多模型协作::复用第七阶段的工具与状态管理，在同一任务上测量协作收益。 | C · 应用验收::用软件交付和长期交互两个场景验证。按需接入领域模型和第三阶段 P 系列的推理成本数据。"
    steps="a0:A0–2:记忆基线与事实:planning,a3:A3–5:情景与对话风格:planning,a6:A6–8:纠错与跨模型迁移:planning,b0:B0–2:基线与模型路由:planning,b3:B3–5:任务拆分与交接:planning,b6:B6–8:审查与协作收益:planning,agent-team-stock-delivery:C1:软件交付沙盘:planning,c2:C2:长期交互应用:planning,c3:C3:产品验收与成本:planning"
>}}

前期思考见[《企业级 AI 编程的终极形态：当模型开始分工》](/ai/enterprise-ai-model-division/)。

{{< milestone id="a0" code="A0–2" title="记忆基线与事实" status="planning" question="隔了几个月再问，回答能追溯到当时哪段对话？" summary="用同一组跨会话问题比较无历史、原文、摘要和检索增强，分开记录答对、答错与证据不足。" >}}
- **A0 记忆基线**　固定问题、模型和生成条件。记录输入 Token、延迟和调用费用，注明完整历史能否放进窗口。
- **A1 原始记录**　保留消息顺序、时间、来源和版本，测试授权范围内的导出、恢复与回滚。
- **A2 事实记忆**　将项目进度、偏好和经历关联到原文。用带时间变化的问题核对事实准确率、错误召回和引用。
{{< /milestone >}}

{{< milestone id="a3" code="A3–5" title="情景与对话风格" status="planning" question="往事都答对了，为什么聊起来还是不对味？" summary="把记得什么和怎样接话分开评估。试着给同一段对话分别补入摘要、原文片段或一份风格说明。" >}}
- **A3 情景召回**　沿时间和事件找回前后几轮对话，检查是否漏掉改变语义的那句话。
- **A4 风格连续性**　从同一存档分支，发同一句日常消息，打乱回复做盲评。记录哪句话让人觉得自然或生分，另开副本测试事实。
- **A5 分层压缩**　让摘要和索引指回原文，按预算选取片段。对照材料措辞、长度和插入位置，记录遗漏的信息与节省的 Token。
{{< /milestone >}}

{{< milestone id="a6" code="A6–8" title="纠错与跨模型迁移" status="planning" question="改正或删除一条记忆后，换个窗口还会冒出来吗？" summary="让用户能查看、纠正、导出、删除和关闭记忆。检查这些选择是否传递到摘要、索引和恢复流程。" >}}
- **A6 生命周期**　处理事实冲突和过期记录，验证删除后不会从旧索引或快照意外恢复。
- **A7 跨模型迁移**　依次比较原窗口、同模型新窗口和不同模型，保存版本、实际注入内容与回滚结果。无法复原的条件单独列出。
- **A8 综合评估**　分别报告事实、情景、风格盲评、错误记忆和成本。若 M7 有可用权重，再让基座和个人语料模型各自开关外部记忆，对照知识更新与风格变化。只用获准语料，公开案例另行脱敏。
{{< /milestone >}}

{{< milestone id="b0" code="B0–2" title="基线与模型路由" status="planning" question="一条请求来了，怎么决定交给哪个模型？" summary="第三阶段 P 系列选设备池，这里选模型。先量出单个模型在真实任务上的能力和成本。" >}}
- **B0 单 Agent 基线**　固定输入、可用工具和预算，保存一条完整执行轨迹。
- **B1 能力画像**　按任务类型统计成功率、延迟、费用与可用上下文，随模型版本更新。
- **B2 路由**　用请求到达时已有的信息，对照固定模型、规则路由和能力感知路由。检查误分配和升级到强模型的额外成本。
{{< /milestone >}}

{{< milestone id="b3" code="B3–5" title="任务拆分与交接" status="planning" question="产品、开发和测试之间，究竟需要传递什么？" summary="从一项真实需求拆出相互依赖的工作。用独立可检查的产物交接，记录每次返工。" >}}
- **B3 任务规划**　明确前置条件、输出契约和验收人。需求改变时重新检查受影响的下游任务。
- **B4 角色协作**　比较串行、并行和汇总流程，记录重复工作与等待时间。
- **B5 状态隔离**　区分私有上下文、共享文件和任务快照。验证并发修改冲突及跨任务信息污染。
{{< /milestone >}}

{{< milestone id="b6" code="B6–8" title="审查与协作收益" status="planning" question="多请一个模型来审查，究竟能少犯多少错？" summary="比较单模型、单 Agent 加工具、同模型团队、异构团队和按需协作，保留单人方案更好的案例。" >}}
- **B6 独立审查**　给出互相矛盾的建议，要求依据测试或原始材料裁决。统计纠正的错误和新引入的错误。
- **B7 调度与恢复**　限制总费用、步数和时长。中断一个角色，检查接管者能否从已确认的结果继续。
- **B8 协作收益**　固定预算比质量，固定质量比总成本。把额外沟通、返工、错误传播和人工介入全部计入。
{{< /milestone >}}

{{< milestone id="agent-team-stock-delivery" code="C1" title="Agent Team 软件交付沙盘" status="planning" status_label="规划中 · 多角色软件交付沙盘" question="怎样让多角色 Agent Team 在真实工程约束下，完成从需求到运维上线的可审计软件交付？" summary="以已有炒股系统为载体，从需求走到隔离环境发布，再演练回滚。保留独立沙盘的边界，真实资金操作须由人批准。" >}}
- **任务定位**：以已有炒股系统的真实前端、后端与数据复杂度为业务载体，组建多角色 Agent Team，打通从需求产生到运维上线的完整软件交付链路；重点是多角色协作、工具权限、工程质量和可审计交付，不是学习炒股策略，也不是让 Agent 自动进行真实资金交易。
- **角色与交付物**：
  1. **产品 / 需求 Agent**：需求说明、用户故事、验收条件、范围边界；
  2. **数据 Agent**：数据字典、数据质量检查、血缘、异常与缺失处理报告；
  3. **后端 Agent**：API 契约、领域逻辑、数据库变更、单元与集成测试；
  4. **前端 Agent**：页面、交互、状态管理、前端测试与可访问性检查；
  5. **测试 / Review Agent**：测试计划、E2E、回归、代码审查与安全检查；不能由实现者单独宣布自己验收通过；
  6. **SRE / Release Agent**：CI 构建、隔离预览环境、部署清单、监控、日志、告警与回滚方案。
- **完整链路**：需求产生 → 需求规格与验收条件 → 数据检查 → API / 后端 → 前端 → 测试与审查 → CI 构建 → 隔离环境部署 → 监控与反馈 → 必要时回滚。
- **工程约束**：
  - 每个角色必须交付可检查的文件、报告、测试或运行结果，不能只输出聊天文字；
  - 明确任务分工、代码修改范围和冲突处理；
  - 保存任务状态、工具调用、测试结果和发布轨迹；
  - 密钥、数据库迁移、外部服务与部署权限必须分级；
  - 自动上线仅面向隔离的开发 / 预览环境；
  - 真实生产部署、高风险数据库变更和任何真实资金交易必须保留人工批准；
  - 支持失败后的停止、恢复与回滚，不允许 Agent 为通过检查而绕过测试。
- **支线验收指标**：
  - 需求到预览环境的端到端完成率；
  - 测试通过率与返工次数；
  - 人工干预次数及介入位置；
  - 发布与回滚是否可复现；
  - Token、耗时与实际成本；
  - 是否发生越权、跨任务污染或不可追踪修改；
  - 是否留下完整、可审计的需求—代码—测试—发布证据链。
- **可视化边界**：可展示角色时间线、任务依赖、工件流转、质量门禁与发布状态，但可视化不能代替真实工程验收。
{{< /milestone >}}

{{< milestone id="c2" code="C2" title="长期交互应用" status="planning" question="同一个入口切换模型，还能接着上次的话聊吗？" summary="把长期记忆、模型路由和工具接入放进同一个应用。先用 API 做小规模体验验证。" >}}
让用户从日常聊天切换到专业任务，再回到原话题。核对路由、记忆引用、纠错和删除是否符合预期。评估对话连续性、任务质量、响应时间和每次有效交互的成本。

用真实反馈和调用量判断是否值得微调或自部署。用户可随时关闭记忆，交互时长不单独作为成功指标。
{{< /milestone >}}

{{< milestone id="c3" code="C3" title="产品验收与成本" status="planning" question="同一件事，用现有工具做一次，自研系统多解决了什么？" summary="把软件交付沙盘与长期交互应用分开验收。让外部使用者照着说明复现一次，观察他们在哪一步需要帮助。" >}}
交付部署说明、可公开的示例、失败案例、隐私和权限边界。记录端到端成功率、人工介入、等待时间和每次有效任务成本，与现有工具做同题对照。

最后写清哪些场景值得继续投入、哪些机制可以删掉，以及什么证据会改变这个判断。
{{< /milestone >}}

---

## 支线探索与日常节奏

- **权重空间编程（不阻塞主线）**：三轮 Weight-Space Programming 实验已独立整理为[《手搓 LLM 笔记 15：让 AI 直接修改模型权重，能学会四则运算吗？》](/llm/llm-15-weight-space-arithmetic/)，不放入主线依赖，不阻塞 M5、M6 或后续阶段。
- **Loop / Looped Transformer：共享中间层的参数效率与迭代计算对照（未来候选实验）**：探索共享 Transformer 中间层的重复执行，能否用较少独立权重获得更深的迭代计算；区分独立权重层数与实际前向执行层数，不把共享权重误认为同时节省计算。**原始论文、作者与准确名称尚未核对，尚未开始实现**；不进入当前 S1 主线，不计入 S0～S10 的 11 个主里程碑，不改变任何阶段状态与施工顺序。
  - **候选配置（仅示例）**：40 个独立权重层，中间 20 层共享权重并顺序重复执行一次（第二遍输入是第一遍输出，顺序执行而非并行）；独立权重层数仍为 40，实际前向执行层数为 60。不代表已确定最终实现或原始论文结构。
  - **最小对照（资料核对完成后设置）**：A 组 40 独立层；B 组 60 独立层；C 组 40 独立层、中间 20 层共享权重顺序执行两次。尽量保持隐藏维度与 Attention 配置、训练数据与训练 Token 数、评估任务一致；初始化、训练预算与调参预算明确记录。
  - **分别报告**：独立参数量、实际前向执行层数、训练与推理计算量、训练稳定性与任务质量、推理延迟 / 吞吐 / 显存、改变循环次数后的质量与行为变化；区分参数效率、计算成本、模型质量、推理性能四类口径。不预设 C 优于 A 或 B，不预设循环执行提速，不把“层数增加”写成独立权重增加。
  - **资料与实现边界**：开始前先核对用户提供的视频、作者或原始论文；确认共享的是单个 Block、一组中间层还是其他结构；确认位置编码、KV Cache、循环状态与训练方式，不凭短视频描述补全细节；若只是个人推演，明确标为个人假设，不冒充论文结论；不阻塞 S1 主线施工，不为此提前新建工程。
  - **第二阶段扩展方向：动态 Loop：Token 级自适应计算深度（个人研究假设 / 候选扩展）**：由静态 Loop 推演出的个人实验设想，**不冒充原始 Loop 论文结论，不宣称已有实现或效果**；原始 Loop 论文与准确结构仍待核对，尚未开始实现；不进入当前 S1 主线，不改变 S0～S10、各阶段完成度及施工顺序。
    - **研究问题**：在静态共享层循环的基础上引入因果 Observer，使每个 Token 根据自身隐藏状态、当前层数、已执行次数与历史信息，决定跳过、执行一次、继续循环或进入下一层；探索能否用更少的平均计算量，为需要更多迭代的 Token 保留计算深度。与 MoE Router 的区别：MoE Router 选择“由哪个专家计算”，本 Observer 选择“还需要多少计算深度”。Adaptive Computation Time、Mixture-of-Depths、Early Exit 只作为相近研究方向与检索线索，不宣称机制完全相同。
    - **因果与实现边界**：Observer 可以由各层共享参数，但不能读取未来 Token；决策只能使用当前及过去的因果信息；不预先人工认定某些词一定简单或复杂，代词、否定词等看似普通的 Token 也可能十分关键；若动态跳过某一轮 Attention，必须定义该 Token 在后续 Token 计算中的 KV 语义；第一版只做训练或单步前向观察，不直接挑战动态生成与 KV Cache；减少理论计算量不等于端到端提速，动态分支可能降低 GPU 执行效率。
    - **渐进实验顺序**：A 静态基线——所有 Token 固定执行一次或两次，先回答“共享层循环本身是否有价值”；B 人工跳层探针——固定跳过指定层，观察隐藏状态变化、逐层 logits、置信度、任务 loss、生成分歧与最终质量，中间层 logits 改善只作为观察信号，不能直接证明某层具有因果关键性；C 因果 Observer——为每个 Token 输出跳过、执行一次、继续循环或进入下一层的决策，同时记录任务损失与平均执行深度，可探索“任务损失 + λ × 平均执行层数”的计算成本约束，λ 与路由规则必须记录。不要一开始就直接训练 Observer，先完成 A / B，确认循环收益和可观察现象。
    - **测量与验收**：至少报告平均每个 Token 执行层数；不同 Token、位置、任务的路由分布；是否出现全部选最浅或全部选最深的路由塌缩；任务质量 / 平均计算量；端到端延迟、吞吐与显存；动态跳层后的 KV 与生成语义边界；与固定一次、固定两次及人工跳层基线的对照。不预设 Observer 一定优于静态 Loop，不把路由到更多层直接解释为“更聪明的 Token”，也不把减少 FLOPs 直接写成实际提速。
- **默写与回炉（2026-10-29 增补）**：`GPTModel` 每两周在 A4 纸脱稿默写一次（首次记录见[《手搓 LLM 番外：四张 A4 纸，默写 GPTModel》](/llm/llm-handwriting-gptmodel/)），`MHA` / `FFN` / `LayerNorm` 单独补漏；两周后对照进步。
- **nanochat 与官方参考实现对照**：第一阶段 `M0～M6` 与第二阶段 `I0`（`model_v3` 承接 Qwen2.5）、`I1`（工业数据工程与流式 IO）、`I2`（训练加速与显存压榨，含 RTX 4070 Ti CUDA 对照番外）、`I3`（高性能推理与服务引擎）、`I4`（后训练深水区）、`I5`（评估校准与回归基准自动化）已交付，`I6` 已收官（真实修复暂缓待复入）；第三阶段推进继续以 `nanochat` 与 Hugging Face 官方参考实现作为对照基线，验证推理实现与分布式推理的边界。
- **博客与掘金专栏输出**：每个里程碑（M0～M6、I0～I6、S0～S10、M7）产出一篇实录笔记；实验数据直接整理成可复现报告。
