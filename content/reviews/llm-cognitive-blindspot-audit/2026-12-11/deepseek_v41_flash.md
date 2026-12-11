+++
title = "LLM 认知盲区审计｜deepseek v4.1 flash"
date = 2026-12-11T13:37:13+08:00
draft = false
slug = "llm-cognitive-blindspot-audit-2026-12-11-deepseek_v41_flash"
tags = ["LLM", "AI审查", "认知盲区", "学习记录"]
summary = "deepseek v4.1 flash 基于 squid-llms 源码与个人学习笔记，对现有能力地图、候选认知盲区及待验证问题所做的独立审查。结论未经本人验证，不代表最终学习路线。"
ai_generated = true
verification_status = "unverified"
hiddenInHomeList = true
[cover]
    image = "og-default.jpg"
    alt = "LLM 认知盲区审计｜deepseek v4.1 flash"
    hiddenInList = true
    hiddenInSingle = true
+++

# LLM 认知盲区审计｜deepseek v4.1 flash  max

## 一、审查范围与证据边界

本次审查只读，不修改源码、roadmap 或其他笔记，不运行训练、推理测试或 benchmark，不提交、不推送。审查对象与版本如下。

| 仓库 | 版本 | 说明 |
| --- | --- | --- |
| `squid-llms` | `ebdfea406e38566b00094c559ca719b9d986d96f`（2026-12-11 12:45:33 +0800，`新增v5 delta rule 实现`） | 工作区干净 |
| `lv_blog` | `fa188d6094fd1601abeb5a71c70af95ed6d0f277`（2026-12-10 20:11:53，`新增笔记`） | 工作区有未提交修改：笔记 37、`content/roadmap.md`、Obsidian 工作区文件；本文读取的是工作区版本，行号以该版本为准 |

实际阅读的材料包括：

- 两个仓库的 `AGENTS.md`：`squid-llms/AGENTS.md`、`lv_blog/AGENTS.md`；
- `squid-llms/HANDOFF.md`、`README.md`；
- `src/squid/model/` 下 v1、v3、v4、v5 的模型、Attention、MoE、MLA、MTP、Linear Attention、Gated DeltaNet 实现；
- `src/squid/train/`、`src/squid/data/`、`src/squid/generate/`、`src/squid/eval/`、`src/squid/quantize/` 的关键文件；
- 与训练、生成、Cache、评估、benchmark 相关的测试与脚本；
- `lv_blog/content/roadmap.md`；
- 笔记 04、11、18、19、21、23、25、27、32、33、34、35、36、37 的相关段落。

没有覆盖的内容：

- 没有逐行阅读全部 121 个脚本和全部测试，只读了与本次判断直接相关的部分；
- 没有运行任何测试、训练、生成或 benchmark，因此不验证笔记中的数字是否仍能复现；
- 没有读取其他模型的审查文件，也没有比较不同模型的结论；
- 没有验证代码是否由作者逐字敲入；`HANDOFF.md` 和笔记只能证明“仓库与笔记留下了亲手实现、修改和验收记录”，不能证明每一次敲码过程；
- 没有运行 Hugo 构建。原因是构建会读取 `content/` 下其他文件并可能写入 `public/`、缓存或锁文件，与本次“只读、不修改其他文件”的边界冲突；本文只做了 Front Matter 与 Markdown 结构的本地检查；
- 没有修改 roadmap、源码或其他笔记。

先说明一个会影响判断的事实：`roadmap.md` 工作区版本仍把 S1-D 写成“下一项、尚未开始”，但源码与笔记 36、37 已记录 Linear Attention 和 Gated DeltaNet 的实现、测试与 MPS/CUDA 对照。本文在“作者已经做了什么”上以源码和笔记为准，在“作者计划做什么”上以 roadmap 为准，不把 S1-D 当作未实现的认知盲区。这个不一致本身也说明：roadmap 是规划文档，不是当前能力账本。

证据强度采用以下口径，且在全文中保持保守：

- **亲手实现**：仓库中有实现，笔记或 `HANDOFF.md` 记录了作者编写、修改、运行和验收的过程；本次审查未亲眼观察敲码。
- **能修改排障**：有真实报错、修复、复测或对照实验记录，能看出作者不是只会调用。
- **仅调用**：主要使用现成接口或脚本，未看到内部实现与排障证据。
- **仅阅读记录**：只有阅读笔记、概念整理或规划，没有实现或运行证据。
- **无法判断**：现有材料不足以区分“不会”“没遇到”和“会但没写”。

因此，下文说“证据不足”时，指的是“仓库和笔记没有提供足够证据”，不是“作者一定不会”。

## 二、现有能力地图

### 2.1 数据、分词与训练数据语义

**已展示的能力**

- 从零实现 BPE 训练与编解码，做过压缩率/BPB 扫描，能把文本语料变成 `uint32` token store，并用 `np.memmap` 按需切片。
- 能建立文档清单、固定 held-out、记录 offset/length/hash，并把训练/评估边界写进 manifest。
- 能处理 Qwen chat template、多轮 Assistant-only loss mask、batch padding，以及 SFT/CoT/DPO 的数据协议。
- 理解 BPB 与 tokenizer 压缩率的关系，知道 EOS 作为文档边界，知道验证集要固定顺序。

**证据**

- `roadmap.md:56-59`：M1 手写 BPE、压缩率曲线与 BPB 扫描记录。
- `src/squid/data/memmap_dataset.py:29-42`：窗口切片与 target 错位。
- `src/squid/data/token_stream.py:4-14`：多篇文档编码后追加 EOS、首尾相接。
- `scripts/build_corpus.py:54-98`：文档分类、固定 held-out、精确去重。
- `src/squid/data/chat_sft.py:8-112`：Assistant span 定位与 target 构造。
- `lv_blog/content/llm/手搓LLM笔记18-I1数据管线.md:259-266`：EOS 写入流程；同篇 `:330-346` 讨论窗口越界。
- `lv_blog/content/llm/手搓LLM笔记23-I4多轮对话SFT.md:48-56`、`:91-104`：User 不计 loss 但仍可见、多个 `<|im_end|>` 的职责区分。

**证据强度：亲手实现**（BPE、token store、memmap、chat mask 都有实现与运行记录）；数据划分与审计为**能修改排障**。

**边界**：这条线很强，但“把文档拼成一条流”之后的注意力语义，见第四节候选盲区 2。

### 2.2 模型架构与表示

**已展示的能力**

- v1：GPT-2 风格的绝对位置 Embedding、多头 Attention、LayerNorm、KV Cache。
- v3：RoPE、RMSNorm、SwiGLU、GQA、weight tying，并承接 Qwen2.5 权重。
- v4：Qwen3 的显式 `head_dim`、QK RMSNorm、SwiGLU、RoPE、GQA，承接 Qwen3-0.6B。
- v5：在同一主干上实现 Mini MoE、MLA、MTP、Linear Attention、Gated DeltaNet，并能解释 Latent KV、固定状态、Delta Rule、MTP 的训练/推理语义。
- 能写形状推导、因果性测试、全量/增量一致性测试、checkpoint 往返、参数独立性测试。

**证据**

- `src/squid/model/v1_gpt/gpt.py:5-66`：绝对位置 Embedding 与逐层 KV 接力。
- `src/squid/model/v3_modern/gpt.py:24-89`：RMSNorm/SwiGLU/GQA/weight tying 主干；`layers.py:150-221`：RoPE、GQA、cache 拼接与 mask。
- `src/squid/model/v4_qwen3/gpt.py:10-75`：Qwen3 配置与主干；`layers.py` 中 QK RMSNorm 与显式 head_dim。
- `src/squid/model/v5_forge/gpt.py:21-169`：V5 配置、模型工厂、`forward_features`、`mtp_logits`、`forward_train`。
- `src/squid/model/v5_forge/attention/attention.py:69-138`：GQA + QK Norm + RoPE + Cache。
- `src/squid/model/v5_forge/attention/mla.py:10-106`、`mla_attention.py:61-180`：Latent KV、共享 RoPE Key、显式上投影、内容/位置分数合并。
- `src/squid/model/v5_forge/attention/linear_attention.py:44-92`、`:153-197`：固定状态递推与 V5 接入。
- `src/squid/model/v5_forge/attention/gated_delta.py:16-102`、`:173-222`：Delta 纠错、alpha/beta 门控与固定 State。
- `src/squid/model/v5_forge/moe/moe_sparse.py:53-172`、`moe_metrics.py:35-45`：Top-K 路由、稀疏分发、共享专家、负载均衡损失。
- `src/squid/model/v5_forge/mtp/mtp.py:51-70`、`mtp_decode.py:19-109`：MTP 融合表示、单草稿投机解码、拒绝回滚。
- 笔记 33-37 记录了作者对 MoE 分发、MLA 低秩、MTP 训练/推理、Linear Attention 状态混叠、Delta Rule 的推导与修正。

**证据强度：v1/v3 为能修改排障；v4 为亲手实现/能修改排障（roadmap I3 番外记录了独立实现与官方 logits 对照，本次未逐行复核）；v5 各模块为亲手实现（据笔记 33-37 与 `HANDOFF.md`）**。其中目录整理、部分测试迁移由助手执行，作者做了单次授权，见 `HANDOFF.md:31-57`。

**边界**：架构机制与 Cache 语义的证据最强；但“能实现结构”不等于“掌握所有训练默认值”，见候选盲区 6、7。

### 2.3 训练与优化

**已展示的能力**

- 预训练闭环：token 流打包、流式 DataLoader、梯度累积、跨 epoch 的 `global_step`、warmup + cosine、梯度裁剪、BPB、checkpoint。
- SFT：completion-only / Assistant-only mask、Qwen 多轮模板、batch padding、全参与 LoRA 对照。
- 后训练：DPO 的 chosen/rejected、序列 logprob、reference model、score、beta、梯度裁剪；GRPO 的组内均值/标准差、相对优势、概率比裁剪与一次更新。
- 能区分 loss 下降、行为改善、能力保持；能把“训练曲线好看”与“模型真的变好”分开。

**证据**

- `src/squid/train/common.py:7-12`：token 级 cross entropy；`:63-74`：warmup/cosine。
- `src/squid/train/pretrain.py:15-54`：梯度累积与 `global_step`；`sft.py:6-56`：SFT 训练循环、裁剪。
- `scripts/i4_multiturn_sft_train.py:50-51`、`scripts/i4_dpo_train.py:133-135`、`scripts/i4_cot_sft_train.py:41-42`：固定 seed 的单次训练。
- `scripts/i4_dpo_logprob_probe.py:70-77`：序列 logprob 求和；`:81-103`：DPO score/loss。
- `lv_blog/content/llm/手搓LLM笔记25-I4-DPO偏好优化.md:53-77`：序列 logprob 与平均 logprob 的区别；`:169`、`:191`：长度会影响序列 logprob。
- `lv_blog/content/llm/手搓LLM笔记23-I4多轮对话SFT.md:336-354`：v1 训练配置与 loss；同篇 `:409-439`：loss 与行为不一致。
- `roadmap.md:262-280`：I4 的方法、样本量、结果与边界。

**证据强度：预训练/SFT 训练循环为亲手实现；DPO/GRPO 为能修改排障（小批量、单组、少步数）**。没有大规模训练、分布式训练或多 seed 复现证据。

**边界**：优化器的参数分组、loss 的分母、训练随机性，是这条线上证据最薄的三个位置。

### 2.4 推理、生成与 Cache

**已展示的能力**

- KV Cache 的 prefill/decode、位置偏移、增量 mask、全量与增量一致性。
- Session 级 cache：滑动窗口、前缀/后缀保留、位置进度、流式输出、异常时 cache 失效。
- 贪心投机解码：Draft/Target 接受、修正、bonus、双方 cache 回滚。
- MTP 投机解码：主 head 权威 token、MTP 草稿、主模型验证、接受/拒绝、cache 截断、逐轮 trace。
- Linear Attention / Gated DeltaNet 的固定状态 cache：全量与逐 token 递推一致、状态尺寸不随 T 增长。

**证据**

- `src/squid/generate/engine.py:7-61`、`:119-141`：生成、采样、KV Cache 接力。
- `src/squid/generate/chat.py:185-289`：cache 匹配、滑动裁剪、位置进度。
- `src/squid/generate/speculative.py:10-43`、`:134-345`：贪心验证、拒绝回滚、bonus。
- `src/squid/model/v5_forge/mtp/mtp_decode.py:19-109`：MTP 单草稿解码。
- `tests/generate/test_chat_session.py:179-226`：滑动 cache 与位置进度测试。
- `tests/mtp/test_v5_mtp.py:269-359`：MTP 增量/位置规则；`:362-512`：贪心基线、强制接受、trace。
- `tests/attention/test_v5_linear_attention.py:25-114`、`tests/attention/test_v5_gated_delta.py:18-116`：递推与直接计算/边界对照。
- 笔记 35 `:396-435`：拒绝时谁被保留、谁被回滚；笔记 36 `:513-520`、笔记 37 `:1182-1188`：仍未完成项。

**证据强度：亲手实现/能修改排障**。这是全仓库证据最强的一条线。

**边界**：非贪心投机的分布保持、分块并行 Prefill、多深度 MTP 都明确未实现，见第三节。

### 2.5 评估与实验方法

**已展示的能力**

- 选择题的字母 logits 评分、完整答案条件似然、sum/mean 两种打分。
- LLM-as-judge：AB/BA 位置交换、坐标还原、长度控制、双评委对照、独立 held-out。
- paired bootstrap：按 case 重采样、95% 区间、net win rate、inconclusive 判定。
- 回归门禁：artifact status、regression status、evidence status 分开；注册范围总报告。
- 能明确写“工程链路完成 ≠ 能力通过”“未检测到回退 ≠ 证明无回退”。

**证据**

- `src/squid/eval/mcq.py:6-23`、`:75-103`：字母打分与条件似然。
- `src/squid/eval/pairwise.py:20-38`、`:155-216`：位置交换与双顺序。
- `src/squid/eval/bootstrap.py:90-152`：paired bootstrap。
- `src/squid/eval/generate.py:11-31`：单样本生成评估。
- 笔记 27 `:261-290`：bootstrap 结果与 inconclusive；`:426-466`：停止边界与“评估学习刚刚开始”。
- 笔记 27 `:442`：明确记录“大部分实现代码由 Kimi 提供，独立复现和迁移设计尚未充分验证”。

**证据强度：能修改排障 / 仅调用**。评估的概念、口径和边界写得很好，但独立从零复现评估工程尚未验收；不能把 I5 工程完成写成“已经独立掌握评估工程”。

**边界**：评测污染、pass@k、评估者间一致性，是这条线上没有展开的三个位置。

### 2.6 性能、显存与 Serving

**已展示的能力**

- 固定长度生成的 TTFT / Decode TPS / 总耗时测量，warmup、中位数、P50/P95、allocated/reserved。
- Host/Device 异步与同步计时、Roofline 粗估、MFU 粗估、`torch.profiler` 观察。
- KV Cache 实际字节数与 prompt 长度的关系；GQA/MLA/Linear/Gated Delta 的 Cache 对照。
- 权重量化：INT8/INT4 的 packing/unpacking、per-row scale、W8A32/W4A16 对照、PPL/生成质量边界。
- Goodput 的概念：延迟目标内完成的请求数，而不是只看吞吐。

**证据**

- `src/squid/generate/benchmark.py:28-105`：固定长度生成测量。
- `scripts/v5_generation_benchmark.py:44-197`：Dense/MoE 同 seed 参数对齐、warmup/measure、报告。
- 笔记 32 `:275-340`：Host/Device、Roofline、RMSNorm 算术强度；`:362-409`：P50/P95 与慢段；`:486-565`：MFU 与带宽交叉检查。
- 笔记 33 `:340-410`：MoE 参数/延迟/显存账本；笔记 34 `:390-417`：MLA Cache 与显存；笔记 36 `:441-499`：GQA/MLA/Linear；笔记 37 `:1142-1176`：四组对照。
- `src/squid/quantize/weight.py:5-29`、`linear_int4.py:33-62`：per-row 量化与反量化。
- 笔记 21 `:645-657`：INT4 质量/速度边界；`:985-992`：贪心投机与采样边界。

**证据强度：能修改排障**。测量与账本能力强；Serving 尚未实现，不能把单请求 benchmark 写成生产 Serving 能力。

**边界**：Paged KV、continuous batching、prefix cache、排队与尾延迟都在 roadmap 的后续阶段，不应现在当成“未知盲区”。

### 2.7 可靠性与工程验证

**已展示的能力**

- 用测试验证因果性、全量/增量一致、cache 回滚、checkpoint 往返、参数独立性、模块对象独立性。
- 能把“测试通过”与“分支被覆盖”分开：MTP 第一次测试只走拒绝路径，后来用 `OracleDraft` 强制接受分支。
- 能把“输出一致”与“语义正确”分开：MLA 的 Q 侧 RoPE 漏旋转是靠位置平移不变量抓到的。
- 能做回归门禁与产物有效性检查，能把 inconclusive 保留下来。

**证据**

- `tests/mtp/test_v5_mtp.py:189-247`：接受分支覆盖的反思；`:362-512`：强制接受与 trace。
- `tests/attention/test_v5_mla.py` 相关位置平移测试；笔记 34 `:346-366`：红队发现 Q 侧 RoPE 漏旋转。
- `tests/generate/test_chat_session.py:140-226`：cache 滑动与位置进度。
- 笔记 27 `:292-318`：artifact/regression/evidence 三态。
- 笔记 37 `:1112-1119`：`MPLBACKEND=Agg` 全量 `308 passed`；`HANDOFF.md:59-124`：早期 `282 passed` 与未重跑项。

**证据强度：亲手实现/能修改排障**。测试意识很强。

**边界**：全量测试数字随时间变化（282 → 297 → 308），且最新全量回归由作者运行、本次审查未复跑；不能把历史数字当成当前保证。`HANDOFF.md:126-134` 还保留了未验证项，说明作者自己也没有把测试通过当成全部完成。

### 2.8 能力形状小结

把以上证据放在一起，能力形状不是“平均分布在所有 LLM 主题上”，而是明显偏向三处：

1. **机制重建**：能从形状、下标、单 token、cache 状态出发，把 Attention/MoE/MLA/MTP/Linear/Delta 的数据流重新讲出来；
2. **推理与 Cache**：prefill/decode、位置、回滚、固定状态、测量口径，证据最厚；
3. **边界写作**：能主动写“未验证”“不推广”“工程完成不等于能力通过”，这比多写几个模块更难得。

相对薄的地方也很集中：

- 数据被拼成训练序列之后的**文档级语义**；
- loss/梯度在 token、序列、batch、累积步之间的**归一化口径**；
- 训练结论的**随机性**与优化器默认值；
- 评测结果的**污染与采样估计**。

这些不是“再学一个模型结构”，而是决定已有数字能不能被信任的基础层。

## 三、已接触但理解深度待确认的区域

这一节列的是“已经出现在代码、笔记或 roadmap 里，但不能仅凭出现就判断已经掌握”的区域。它们不等于盲区；其中多数是 roadmap 明确登记的未实现项，不能包装成新发现。

### 3.1 MLA 矩阵吸收

- **现状**：当前 MLA 走显式上投影：`latent_all → k_up/v_up → 完整 K/V`，见 `src/squid/model/v5_forge/attention/mla_attention.py:137-158`。
- **已有理解**：笔记 34 `:451-496` 已经用结合律写出“把 Q 投影到 Latent 空间、不物化完整 K”的思路，并明确说尚未实现。
- **待确认**：能否在保持 cache 布局、head 广播、RoPE 分支和 `out_proj` 语义不变的前提下，独立写出吸收路径，并用同权重 logits/生成对照证明等价。
- **定性**：**已规划、未实现**（roadmap S1-B 边界），不是新盲区。

### 3.2 Linear Attention / Gated DeltaNet 的分块并行 Prefill

- **现状**：核心是逐 token 的 Python 循环，见 `linear_attention.py:71-92`、`gated_delta.py:45-102`；MPS/CUDA 上 Prefill 慢是实测结果。
- **已有理解**：笔记 36 `:513-520` 把“分块或并行扫描 Prefill”列为未完成；笔记 37 `:1182-1188` 同样列出。
- **待确认**：能否把递推写成 chunkwise 形式，说明 chunk 内/ chunk 间的状态如何合并，并解释它为什么不改变因果性与最终状态。
- **定性**：**已规划、未实现**（S1-D 边界）。知道“要并行”与能写出分块公式，是两种深度。

### 3.3 MTP 的多深度与非贪心验证

- **现状**：`mtp_decode.py` 是单层、单草稿、贪心验证；一次只多推一个 token。
- **已有理解**：笔记 35 `:384-394` 修正了“MTP 重建 h”的说法；`:517-523` 明确列出多深度、采样、MLA+MTP 等未完成项。
- **待确认**：多深度时草稿之间如何共享/独立权重、cache 如何按接受位置截断；非贪心时接受概率如何由 draft/target 分布决定，而不是比较 argmax。
- **定性**：**已规划/已知边界**。单层贪心跑通不等于掌握多深度投机。

### 3.4 MoE 的 Capacity Factor 与 Token Dropping

- **现状**：`SparseMiniMoEFFN` 是 dropless 的逐专家分发，没有 capacity factor、token dropping 或专家并行，见 `moe_sparse.py:86-164`。
- **已有理解**：roadmap S1-A `:392-397` 把 Capacity Factor 与 Token Dropping 列为学习内容；笔记 33 `:414-426` 明确说没有分布式与生产优化。
- **待确认**：capacity 满时 token 被丢弃/绕行会怎样改变路由梯度与负载均衡；dropless 与 dropping 的吞吐/质量取舍。
- **定性**：**已规划、未实现**（S1-A 学习内容，S6 专家并行）。不是“没听说过”。

### 3.5 FP16 训练的 loss scaling 与 master weights

- **现状**：`scripts/train_fp16_baseline.py:101-113` 在 `autocast(float16)` 下直接 `loss.backward()` + `optimizer.step()`，没有 `GradScaler`；`train_bf16_baseline.py:100-112` 同样没有 scaler。
- **已有理解**：笔记 19 `:232-260` 解释了 autocast 的“作用域内自动选精度”，但没有讨论 FP16 梯度下溢、loss scaling、FP32 master weights；笔记 21 `:721-805` 则定位了 FP16 RMSNorm 平方溢出。
- **待确认**：FP16 训练与 FP16 推理是两件事；没有 scaler 的 FP16 训练在什么条件下会静默丢梯度，BF16 为什么通常不需要 scaler。
- **定性**：**未系统讨论**，但不是当前主线阻塞项（项目实际多用 BF16/FP32）。

### 3.6 评估者间一致性与人机相关性

- **现状**：人工标签来自单一标注者；笔记 27 `:426-444` 明确写“没有进行有统计意义的人机相关系数分析”。
- **已有理解**：能区分 judge 的稳定性、与人工的一致、位置敏感、未决，不把双顺序稳定当成与人工一致。
- **待确认**：两位标注者会不会对同一对回答给出不同结论；Cohen's kappa / agreement 能否支撑“评委校准”的说法。
- **定性**：**已知未做**。当前 8 对开发集 + 10 对 held-out 不足以做可靠的一致性分析。

## 四、候选认知盲区

以下候选按“对现有结论的潜在影响”排序，不按名词热度排序。每项都给出“为什么它可能不在现有地图里”，但当前证据多数只能证明“未系统接触/未写进仓库”，不能证明“不会”。

### 候选盲区 1：训练实验的随机性——单 seed 结论与多种子重复

- **一句话解释**：同一份数据、同一套超参，只换随机种子，loss 与行为会变多少；单次训练出来的“v2 比 v1 好”是否足以支持方法结论。
- **为什么属于行业通用基础**：模型训练本身是随机过程（初始化、数据顺序、dropout、采样）。行业里的 ablation 通常要多种子、均值/方差或至少重复一次；这不是某个模型家族的私有技巧。
- **与现有能力的关系**：本次比较涉及的 SFT/DPO/CoT-SFT 脚本都固定 `seed = 123`，见 `scripts/i4_multiturn_sft_train.py:50-51`、`scripts/i4_dpo_train.py:133-135`、`scripts/i4_cot_sft_train.py:41-42`；笔记 23 `:336-344` 也把 seed 写进配置。I4 的 v1/v2、DPO、GRPO 对照都是单次运行，见 `roadmap.md:262-280`。I5 的 bootstrap 只重采样 case，不重采样训练过程，见 `bootstrap.py:90-152`。
- **可能造成的限制**：小数据 SFT 的行为波动可能和“方法差异”同量级。若换 seed 后 32 题里翻转 2～3 题，当前“v2 更好/DPO 没超过原模型”的结论就需要重新表述。它限制的不是某个模块，而是所有后训练结论的可信度。
- **当前证据**：固定单 seed 是事实；没有多种子记录也是事实。是否存在“结论被 seed 噪声主导”是推断，尚未验证。
- **判断类型**：事实（单 seed）+ 推断（结论可能不稳）。
- **置信度**：高（“没有多种子证据”很确定）；中（“影响有多大”不确定，因为小数据也可能非常稳定）。
- **最小自测问题或小例子**：把同一份 128 条 SFT 数据、同一超参，分别用 seed 123/124/125 跑 3 次；每次都在同一 32 题上评行为。若三次的通过数分别是 28/31/29，你还会不会把某次 31 解释成方法优势？若三次几乎相同，单 seed 的风险就小得多。
- **建议处理**：**进入主线**（实验方法）。不需要立刻做大规模多种子，但在下一次用后训练结果下结论前，至少做一次重复。

### 候选盲区 2：序列打包与文档级注意力隔离

- **一句话解释**：把多篇文档拼成定长训练序列时，模型是否可以跨过 EOS 看到上一篇文档；SFT 把一个 batch 打包成一条长序列时，是否要用 block-diagonal mask 阻止不同样本互相注意。
- **为什么属于行业通用基础**：packing / varlen attention / document masking 是 LLM 训练的通用数据语义，不是 Qwen 或 DeepSeek 的私有技巧。它同时影响吞吐（少 padding）、位置编码（position ids 是否重置）和 loss（跨文档上下文是否算进条件）。
- **与现有能力的关系**：`pack_tokens` 把每篇文档编码后追加 EOS，再首尾相接，见 `src/squid/data/token_stream.py:4-14`；`MemmapTokenDataset` 在连续 token 流上切窗口，见 `memmap_dataset.py:29-37`；笔记 18 `:259-266` 也把 EOS 写成文档边界。但当前没有 document mask，也没有“同一窗口内多篇文档”的隔离测试。SFT 侧目前是 padding，不是 packing，见 `chat_sft.py:134-150`。
- **可能造成的限制**：如果跨文档注意力不是有意设计，模型会把上一篇文档的结尾当成下一篇的开头上下文，loss 与长上下文行为会被污染；如果以后为了吞吐改用 packed SFT，却没有 block mask，不同样本的 prompt/response 会互相可见，训练语义直接变了。它还会影响你对“EOS 到底学到了什么”的解释。
- **当前证据**：代码事实是“只有 EOS，没有 attention mask / position reset”；笔记只解释了 EOS 边界，没有讨论跨文档注意力是否允许。没有实验比较 packed vs isolated。
- **判断类型**：推断（概念未系统讨论），不是事实上的错误。
- **置信度**：中。跨文档注意力在 pretraining 中可能是可接受的设计选择；但在 packed SFT 中通常是必须处理的语义。当前证据不足以判断作者是否有意选择。
- **最小自测问题或小例子**：取两篇短文档 A、B，构造 `[A, EOS, B]` 与单独的 `[B]`（B 的 token 相同，位置从 0 开始）。比较 B 的第一个 token 的 loss/logits。如果差异很大，说明跨文档上下文确实在起作用；再问自己：这是你想要的训练信号吗？如果是 SFT，把两个样本 pack 成一条，写出 mask 的形状，并标出哪些 query-key 对被屏蔽。
- **建议处理**：**进入主线**（数据/训练语义）。在扩大预训练或引入 packed SFT 之前，先把“是否隔离文档”变成明确决策，而不是默认行为。

### 候选盲区 3：Loss 的分母与长度归一化

- **一句话解释**：训练损失到底按什么单位平均——有效 token、序列、micro-batch，还是梯度累积步；DPO/GRPO 的序列 logprob 是求和还是按长度平均。
- **为什么属于行业通用基础**：交叉熵的“mean”看似平凡，但它决定每个 token/每条样本对梯度的权重；DPO、GRPO、SFT、梯度累积都绕不开。它不是某个模型的私有实现。
- **与现有能力的关系**：`calc_loss_batch` 用 `cross_entropy` 对全部 token 取 mean，见 `src/squid/train/common.py:7-12`；`pretrain_model` 把 loss 除以 `accum_step`，见 `pretrain.py:28-37`，这默认每个 micro-batch 的 token 数相同；DPO 的 `sequence_logprob` 是求和，见 `scripts/i4_dpo_logprob_probe.py:70-77`。笔记 25 `:53-77` 已经知道“长回答会累积更大的负 logprob”，`:169` 也把 mean logprob 标成观察指标而非 DPO 目标；但还没有把“长度偏置如何进入 DPO 梯度”讲透。
- **可能造成的限制**：DPO 的 chosen/rejected 长度不同时，sum logprob 会让长回答的梯度占更大权重，偏好可能被“长度”而不是“内容”驱动；SFT 的 batch mean 会让长回答样本权重更大；梯度累积在变长 batch 下如果不按 token 数加权，等效 batch 的语义会变。它限制的是“loss 下降到底在优化什么”的解释。
- **当前证据**：代码事实是 SFT/pretrain 用 mean、DPO 用 sum；笔记显示作者知道长度会影响 logprob，但没有系统比较 sum vs mean、token-level vs sequence-level。属于“已接触但未系统化”。
- **判断类型**：推断 + 待确认。
- **置信度**：中。作者已经注意到长度问题，所以不是完全未知；但“知道长度有影响”与“能设计归一化并解释梯度”之间还有距离。
- **最小自测问题或小例子**：构造一对偏好样本：chosen 20 token、rejected 80 token，内容质量相同；再构造反向长度（chosen 80、rejected 20）。分别用 `sum logprob` 和 `mean logprob` 算 DPO score/loss，观察哪一对的梯度更大。标准 DPO 用的是 sum；它为什么仍然能工作，长度偏置在什么条件下会压过内容？
- **建议处理**：**进入主线**（后训练语义）。不需要立刻改目标函数，但下一次 DPO/GRPO 前应能解释当前分母选择。

### 候选盲区 4：评测集污染与去污染

- **一句话解释**：训练语料与评测题/答案之间是否存在 n-gram、片段或语义重叠；“held-out 文件隔离”不等于“模型没见过类似内容”。
- **为什么属于行业通用基础**：benchmark 的有效性依赖训练/评测分离；污染检测（decontamination）是评测工程的基础步骤，不是某个模型的特有技巧。尤其在小语料、代码修复、同作者博客这类场景，重叠很常见。
- **与现有能力的关系**：`build_corpus.py:77-98` 固定 held-out 文档并做精确 SHA-256 去重；`i4_synthetic_data_audit.py:184-187` 检查 train/val 的完全重复对话；`i6_build_case.py:211-220` 用 `data_role` 与 `excluded_from_training` 标记案例。笔记 27 `:462` 把“数据泄漏”列为评估的悬崖之一，但没有展开检测方法。当前没有 n-gram/最长公共子串/语义重叠检查。
- **可能造成的限制**：I6 的修复案例、博客 BPB、SFT 行为题都可能出现“训练时见过类似代码/句子”的情况；这时提升可能来自记忆而非能力。它会让 benchmark 数字无法与外部结果比较，也会让“held-out”这个词产生虚假的安全感。
- **当前证据**：精确去重和角色隔离是事实；没有 n-gram 污染检查也是事实。污染是否已经影响某个具体结论，尚未验证。
- **判断类型**：推断 + 待确认。
- **置信度**：中。作者已经有 held-out 和精确去重意识，不是完全没接触；但“精确重复”与“n-gram 重叠”是两种不同的泄漏。
- **最小自测问题或小例子**：对每个 I6 eval case 的 buggy/fixed 代码，取 13-gram（或按 token 取 8-gram），在训练语料中查最长公共子串；统计命中率。再把命中与未命中的 case 分开算通过率。如果命中组明显更高，就说明当前分数至少部分来自重叠。为什么选 13-gram？换 8-gram / 20-gram 结论会怎样？
- **建议处理**：**进入主线**（评测有效性）。在把 I6 或 BPB 数字写成“能力”之前，先做一次重叠审计。

### 候选盲区 5：参数分组与 weight decay 的作用边界

- **一句话解释**：AdamW 的 weight decay 应该作用在哪些参数上；RMSNorm 的 scale、bias、Embedding 是否应该 no-decay；decoupled weight decay 与 L2 正则的区别。
- **为什么属于行业通用基础**：这是优化器的通用语义，不是模型结构技巧。参数分组会改变正则化强度、norm 的尺度和 embedding 的学习，进而影响小数据 SFT 的稳定性。
- **与现有能力的关系**：`scripts/sft_train.py:86-94` 设置 `weight_decay = 0.1`，`:114` 用 `AdamW(model.parameters(), ...)` 对所有参数一起作用；`src/squid/train/sft.py:21-31` 只改 lr 和裁剪，没有参数分组。I4 的多轮 SFT 则用 `weight_decay = 0`，见笔记 23 `:342`。仓库里没有 no-decay 参数组的实现或讨论。
- **可能造成的限制**：如果对 RMSNorm 的 `scale` 做 weight decay，等于持续把归一化后的尺度往 0 拉；对 Embedding 做 decay 会影响低频 token。它会让 SFT 的 loss/行为差异混入正则化差异，也会让“weight decay 0.1 更好/更差”的结论无法归因。
- **当前证据**：代码事实是“所有参数同一组、wd=0.1”；没有参数分组，也没有 norm scale 漂移的记录。笔记没有讨论 no-decay。属于未系统接触。
- **判断类型**：推断。
- **置信度**：中。影响可能不大（小模型、短训练），且作者在 I4 已改用 wd=0；但在扩大 SFT 前值得确认。
- **最小自测问题或小例子**：打印 `optimizer.param_groups`，标出哪些参数是 2D 权重、哪些是 norm scale/bias/embedding。用同一份数据跑 1 个 epoch：A 组全参数 wd=0.1，B 组只对 2D 权重 wd=0.1。比较 RMSNorm scale 的范数变化和 val loss。若 scale 明显缩小，说明当前分组确实在衰减 norm。
- **建议处理**：**后续候选**。当前不必打断主线；在下一次扩大 SFT 或做正则化对照前补上。

### 候选盲区 6：初始化尺度与残差累积

- **一句话解释**：深层 Transformer 的初始化标准差、残差分支缩放（如 `1/sqrt(2N)`）、Embedding 缩放，如何控制残差流方差随深度增长。
- **为什么属于行业通用基础**：GPT-2/LLaMA 类模型都有初始化与残差缩放的工程约定；它不是某个模型的私有技巧，而是“深模型能不能稳定开训”的基础。
- **与现有能力的关系**：V5 直接使用 PyTorch 默认的 `nn.Linear` / `nn.Embedding` 初始化，见 `src/squid/model/v5_forge/gpt.py:85-96`；Block 里是普通的 `x = x + att(...)` / `x = x + ffn(...)`，见 `block.py:52-75`，没有残差缩放。笔记 04 `:131-135` 已经理解“残差方差会累加、final_norm 是总闸”，但那是定性解释，不是初始化策略。V5 默认配置是 28 层，见 `gpt.py:21-41`；实际 smoke 常用 2 层。
- **可能造成的限制**：2 层能训不等于 28 层能稳定训。默认初始化在 pre-norm + RMSNorm 下通常可工作，但残差方差、QK logits 和 final_norm 输入的尺度会随深度变化；如果以后扩层或换激活，缺少这套账本会让“训练不稳定”难以归因。
- **当前证据**：代码事实是“默认初始化、无残差缩放”；笔记有残差方差的理解，但没有初始化/缩放实验。属于未系统接触。
- **判断类型**：推断。
- **置信度**：中。RMSNorm/QK-Norm 已经缓解了很多稳定性问题，默认初始化未必是问题；但在 28 层从零训练前值得测。
- **最小自测问题或小例子**：构造 2 层和 28 层 V5（同宽度），在初始化时逐层记录残差流的 std，以及 `final_norm` 输入的 std。再用 `normal_(0, 0.02)` + 残差分支 `1/sqrt(2N)` 重做一遍。若 28 层的 std 明显随深度漂移，说明需要缩放；若几乎不变，默认初始化在这个配置下够用。
- **建议处理**：**后续候选**。在扩大深度/从零训练大模型前做，不需要现在打断 S1。

### 候选盲区 7：pass@k 与采样评估

- **一句话解释**：代码/推理任务用贪心单样本评一次，还是采样 k 次统计 pass@k；`any(pass)` 不是无偏的 pass@k 估计。
- **为什么属于行业通用基础**：HumanEval、MBPP、Defects4J 类代码评测普遍使用 pass@k 或多次采样；它不是某个模型的私有指标。它决定了“模型会不会做”与“模型一次能不能做对”的区别。
- **与现有能力的关系**：当前评估以单样本为主：`eval/mcq.py:6-23` 一次前向取 argmax，`eval/generate.py:11-31` 每条样本生成一次；I6 的 case 明确写 `decoding: greedy`、`pass_at: 1`，见 `scripts/i6_build_case.py:215-220`。笔记 27 的成对评估也是单条回答。没有 pass@k 或多次采样的实现。
- **可能造成的限制**：如果以后要跟公开代码 benchmark 比较，greedy pass@1 与 pass@k 不是同一个量；一个模型可能 pass@1 低但 pass@10 高。当前 I6 的“稳定最小修复”契约是贪心，这本身合理；但缺少 pass@k 视角会让“模型能力”与“解码预算”混在一起。
- **当前证据**：单样本/贪心是事实；没有 pass@k 实现也是事实。是否需要用 pass@k 取决于目标，是推断。
- **判断类型**：推断。
- **置信度**：中。缺失很确定；重要性中等，因为当前 I6 的目标不是刷公开榜。
- **最小自测问题或小例子**：对 10 个 I6 case，每个采样 n=20 次（temperature 0.8），统计每个 case 是否至少有一次通过。给定 n=10、c=2、k=5，写出无偏 pass@k 估计：`1 - C(n-c, k) / C(n, k)`。再问：为什么不能直接用“20 次里有没有一次通过”当 pass@5？
- **建议处理**：**后续候选**。等要接公开代码 benchmark 或比较多解码预算时再补，不必现在改 I6 契约。

## 五、当前不需要补的内容

这一节不是“永远不学”，而是“以当前阶段的目标和证据，不值得现在投入主线”。目的是防止路线膨胀。

1. **分布式训练（DDP / FSDP / ZeRO / TP / PP / CP）**：roadmap S5 已规划，当前只有单卡/单进程实验，缺少多卡环境与通信测量。现在学容易变成背名词；等 S5 有最小沙盘再做。
2. **自定义 CUDA / Triton Kernel**：roadmap S3 已规划。当前更需要的是算子语义、数值容差和测量口径；没有真实 GPU kernel 需求时，先不追 FlashAttention/DeepGEMM 的源码细节。
3. **PagedAttention、continuous batching、prefix cache、Squid-Serving**：roadmap 的 Squid-Serving 与 S7 已规划；当前生成是单请求，ChatSession 的 cache 也只是教学级。现在做生产 Serving 会跳过 S2 源码地图和 S0 测量基础。
4. **长上下文 YaRN / DSA / Hybrid Attention**：roadmap S3.5 是选修，当前上下文规模小，先处理好 packing、位置语义和 KV 账本，比直接上 YaRN 更有价值。
5. **Mamba / Selective SSM**：roadmap S1-E 是下一步，不是盲区；现在跳过去会打断 S1-D 的收尾与对照。
6. **完整 RLHF / PPO / reward model / KL 正则**：roadmap 第六阶段才展开；当前 GRPO 只做了一组、一次更新，用来理解相对优势和裁剪已经够用。现在追 PPO 细节容易变成“名词覆盖”。
7. **多模态**：roadmap 明确保持选修，不是当前主线；不要为了“别人都在做”而加。
8. **生产级高可用、鉴权、多租户、可观测性、故障注入**：S7/S9 与后续阶段才需要；当前单请求教学服务先把状态和 cache 语义写对更重要。
9. **QAT、group-wise 量化、校准、异常通道处理、融合量化 kernel**：笔记 21 `:645-657` 已明确是当前朴素 INT4 的边界；现在做收益低，等 S7 或真实部署需求。
10. **非贪心投机采样**：笔记 21 `:987-992` 已明确“只实现贪心投机”；这属于已知边界，不是新盲区。等 MTP/投机主线需要分布保持时再补。
11. **Ascend / CANN、27B 单卡、异构设备池**：roadmap 第四、第五阶段，当前硬件与前置条件都不满足；现在准备只会变成资料收集。

## 六、待本人确认的问题

下面每个问题都尽量落到具体计算、形状、状态、训练语义或实验判断。回答时不需要“证明自己会”，只需说明：能当场写出/算出、只能说出名词、还是从未遇到。

1. **多种子**：同一份 128 条 SFT 数据、同一超参，只把 seed 从 123 换成 124，你预期 32 题行为通过数会变几题？如果变 3 题，你还会把原来的 31/32 写成方法优势吗？
2. **Packing**：把两个 SFT 样本 pack 成一条长度 `L=L1+L2` 的序列，写出 attention mask 的形状，并标出“样本 2 的 response 不能看样本 1”的那些位置。Position ids 应该连续、还是每个样本从 0 开始？为什么？
3. **DPO 长度**：chosen 20 token、rejected 80 token，内容质量相同。用 `sum logprob` 和 `mean logprob` 分别算 score，哪一个的 |score| 更大？标准 DPO 用哪个？长度偏置在什么条件下会压过内容？
4. **Weight decay**：列出你当前 SFT optimizer 的参数组。RMSNorm 的 `scale` 如果在 `weight_decay=0.1` 组里，一个 epoch 后它的范数会变大、变小还是不变？为什么 norm/bias 通常要 no-decay？
5. **初始化**：28 层 V5 在初始化时，残差流 std 从第 1 层到第 28 层会怎样变化？用默认初始化和 `0.02 + 1/sqrt(2N)` 各测一次，你会记录哪些张量的 std？
6. **评测**：对 I6 的一个 eval case，取 buggy/fixed 代码的 13-gram，在训练语料里查最长公共子串；命中与未命中的 case 通过率差多少？另外，n=10、c=2、k=5 时，写出 pass@5 的无偏估计，并解释为什么不能直接用“有没有一次通过”。

## 七、本模型判断的局限与可能的误判

1. **“未实现”不等于“未理解”**：MLA 矩阵吸收、Linear/Gated Delta 分块并行、MTP 多深度、MoE capacity/dropping、量化 group-wise 都是 roadmap 或笔记明确登记的未实现项；本文只把它们放在“待确认”，没有当成新盲区。把它们误判成“不知道”会是这次审查最大的错误。
2. **“存在实现”不等于“已掌握”**：仓库里有实现，也可能是照着书/助手代码敲的；本文用笔记中的推导、报错、修复和对照来校准，但仍无法替代作者本人的自述。反过来，笔记里没写的东西，也可能是作者已经会、只是没记录。
3. **模型偏好**：我作为审查模型，容易高估“标准训练/评估流程”的重要性，低估作者在架构直觉和 Cache 语义上的深度；也容易把“没按 canonical 做法写”误判成“不知道 canonical 做法”。例如跨文档注意力在 pretraining 中可能是刻意选择，不一定是错误。
4. **候选的价值判断不是测量**：这 7 项是按“对现有结论的影响”排序的假设，不是按“行业热度”排序。它们是否值得投入，取决于作者下一阶段的目标；本文不替作者决定路线。
5. **证据范围有限**：没有运行测试/训练/benchmark，没有检查全部脚本，没有读其他模型审查；所有数字都来自笔记和 `HANDOFF.md`，不是本次复现。笔记 36/37 与 roadmap 还有未提交修改，行号可能随之后提交变化。
6. **最需要复核的结论**：候选 1（多种子影响）、候选 2（跨文档注意力是否刻意）、候选 3（DPO 长度偏置的实际梯度影响）、候选 4（污染是否已经影响 I6/BPB）。这四项都能用小型实验或几行检查验证，不需要大算力。
7. **最不需要被本文吓到的结论**：作者已经能主动写“未验证”“不推广”“工程完成不等于能力通过”，这比补几个名词更难。本文的目标不是证明“还差很多”，而是指出几个可能影响已有数字解释的边界。

## 八、证据索引

### 仓库与状态

- `squid-llms`：`ebdfea406e38566b00094c559ca719b9d986d96f`，2026-12-11 12:45:33 +0800，工作区干净。
- `lv_blog`：`fa188d6094fd1601abeb5a71c70af95ed6d0f277`，2026-12-10 20:11:53 +0800；工作区有未提交的笔记 37、`roadmap.md` 修改。
- `squid-llms/HANDOFF.md:1-171`：MTP 交接、测试数字、未验证项、已知坑。
- `squid-llms/AGENTS.md:1-33`；`lv_blog/AGENTS.md:1-6`：只读与学习协作边界。

### 模型架构

- `src/squid/model/v1_gpt/gpt.py:5-66`
- `src/squid/model/v3_modern/gpt.py:24-89`
- `src/squid/model/v3_modern/layers.py:150-221`
- `src/squid/model/v4_qwen3/gpt.py:10-75`
- `src/squid/model/v5_forge/gpt.py:21-169`
- `src/squid/model/v5_forge/block.py:14-80`
- `src/squid/model/v5_forge/attention/attention.py:69-138`
- `src/squid/model/v5_forge/attention/mla.py:10-106`
- `src/squid/model/v5_forge/attention/mla_attention.py:61-180`
- `src/squid/model/v5_forge/attention/linear_attention.py:44-92`、`:153-197`
- `src/squid/model/v5_forge/attention/gated_delta.py:16-102`、`:173-222`
- `src/squid/model/v5_forge/moe/moe_sparse.py:53-172`
- `src/squid/model/v5_forge/moe/moe_metrics.py:35-45`
- `src/squid/model/v5_forge/mtp/mtp.py:51-70`
- `src/squid/model/v5_forge/mtp/mtp_decode.py:19-109`

### 训练与数据

- `src/squid/train/common.py:7-12`、`:63-74`
- `src/squid/train/pretrain.py:15-54`
- `src/squid/train/sft.py:6-56`
- `src/squid/data/token_stream.py:4-14`
- `src/squid/data/memmap_dataset.py:29-42`
- `src/squid/data/chat_sft.py:8-112`、`:134-150`
- `scripts/build_corpus.py:54-98`
- `scripts/i4_synthetic_data_audit.py:184-187`
- `scripts/i6_build_case.py:211-220`
- `scripts/sft_train.py:86-94`、`:114`
- `scripts/i4_multiturn_sft_train.py:50-51`
- `scripts/i4_dpo_train.py:133-135`
- `scripts/i4_dpo_logprob_probe.py:70-77`
- `scripts/i4_cot_sft_train.py:41-42`

### 推理、生成与 Cache

- `src/squid/generate/engine.py:7-61`、`:119-141`
- `src/squid/generate/chat.py:185-289`
- `src/squid/generate/speculative.py:10-43`、`:134-345`
- `src/squid/generate/benchmark.py:28-105`
- `scripts/v5_generation_benchmark.py:44-197`
- `tests/generate/test_chat_session.py:179-226`
- `tests/mtp/test_v5_mtp.py:269-359`、`:362-512`
- `tests/attention/test_v5_linear_attention.py:25-114`
- `tests/attention/test_v5_gated_delta.py:18-116`

### 评估

- `src/squid/eval/mcq.py:6-23`、`:75-103`
- `src/squid/eval/pairwise.py:20-38`、`:155-216`
- `src/squid/eval/bootstrap.py:90-152`
- `src/squid/eval/generate.py:11-31`
- `lv_blog/content/llm/手搓LLM笔记27-I5评估校准与回归基准自动化.md:261-290`、`:292-318`、`:426-466`

### 性能、显存与量化

- `src/squid/quantize/weight.py:5-29`
- `src/squid/quantize/linear_int4.py:33-62`
- `scripts/train_fp16_baseline.py:101-113`
- `scripts/train_bf16_baseline.py:100-112`
- `lv_blog/content/llm/手搓LLM笔记32-S0性能基线与显存账本.md:275-340`、`:362-409`、`:486-565`
- `lv_blog/content/llm/手搓LLM笔记21-I3推理基线.md:645-657`、`:985-992`

### 学习笔记

- `lv_blog/content/roadmap.md:262-280`（I4 结果与边界）、`:390-420`（S1-A/B）、`:422-440`（S1-C）、`:442-455`（S1-D）、`:491-546`（S2/Squid-Serving）。
- `lv_blog/content/llm/手搓LLM笔记04-GPT架构拼装.md:131-135`（残差方差与 final_norm）。
- `lv_blog/content/llm/手搓LLM笔记11-diy_llm pytorch & 资源核算.md:245-253`（AdamW/accum）。
- `lv_blog/content/llm/手搓LLM笔记18-I1数据管线.md:259-266`（EOS）、`:330-346`（窗口边界）。
- `lv_blog/content/llm/手搓LLM笔记19-I2环境探针.md:232-260`（autocast）。
- `lv_blog/content/llm/手搓LLM笔记23-I4多轮对话SFT.md:48-56`、`:91-104`、`:336-354`、`:409-439`。
- `lv_blog/content/llm/手搓LLM笔记25-I4-DPO偏好优化.md:53-77`、`:169`、`:191`。
- `lv_blog/content/llm/手搓LLM笔记33-V5-Forge稀疏MoE.md:340-410`、`:414-426`。
- `lv_blog/content/llm/手搓LLM笔记34-V5-Forge-MLA.md:390-417`、`:451-496`。
- `lv_blog/content/llm/手搓LLM笔记35-V5-Forge-MTP.md:143-180`、`:384-394`、`:396-435`、`:517-523`、`:527-612`。
- `lv_blog/content/llm/手搓LLM笔记36-V5-Forge-Linear-Attention.md:441-499`、`:513-520`。
- `lv_blog/content/llm/手搓LLM笔记37-V5-Forge-Gated-DeltaNet.md:1112-1176`、`:1182-1188`、`:1190-1273`。
