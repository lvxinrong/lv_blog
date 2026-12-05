+++
title = "手搓实验 01：Loop Transformer 的 0.6B 最小复现"
slug = "looped-transformer-recurrent-depth"
date = 2026-12-06T01:06:33+08:00
lastmod = 2026-12-06T01:35:48+08:00
draft = false
tags = ["LLM", "Loop Transformer", "Recurrent Depth", "Qwen", "手搓实验"]
summary = "把 Looped Qwen4-35B-A3B 的共享中间层循环思路迁移到 squid-llms 已有 0.6B 白盒体系：最小实验结构、Loop Bridge 与 d=1 对照、KV Cache 契约、只读代码勘察、验收与停止条件。当前为设计阶段：实现未开始、测试未运行、真实权重未加载未训练、暂无任何实验结果。2026-12-06 追加 L0–L3 分层实验路线讨论（全部未执行）。"
+++

这篇是手搓实验室的第一篇自有实验文章。起点不是"再训一个模型"，而是一个可证伪的问题：**冻结基底权重后，共享中间层多轮执行带来的收益，到底来自循环计算本身，还是来自跨轮适配器？** 参照系是 Jason Titus 的 Looped Qwen4-35B-A3B；我们不在别人的 sidecar 上消费结论，而是在 squid-llms 里每一行都自己读过的代码上回答同样的问题。

当前真实状态是：**实验设计与只读代码勘察已完成并记录于本文；实现未开始，实验新增测试未运行，真实权重未加载、未训练，没有任何实验结果；4B 未启动。** 本文不计入已完成实验，不改变任何主线里程碑。第八节的记录表全部为"未执行"，真实执行后以追加章节回填，不回写伪装成开工时已知。

## 一、实验由来

起点是 Jason Titus 的 [Looped Qwen4-35B-A3B 文章](https://blog.tiltastech.com/projects/looped-qwen4-35b-recurrent-depth/)：冻结基底权重，把中间 16 层当作共享 Core 执行多轮，轮间用极小的跨轮 Bridge 传递信息，再用 d=1（关闭循环）对照区分"适配器本身"与"循环计算"的贡献。这个设计最吸引我的不是分数，而是**对照结构**：它把"收益到底来自哪里"变成了一个可证伪的问题。

我们已经有自己的白盒体系：squid-llms 里手搓的 Qwen3 加载、GQA attention、KV Cache、增量生成、同题评测与性能口径，0.6B 与 4B 真实权重都在本地盘上。把 Recurrent Depth 迁进来，意味着可以在**每一行都自己读过**的代码上回答同样的问题，而不是消费别人的 sidecar。

代码勘察是本文的前置成果：只读完成，保留在正文第五节与附录 A。勘察没有改 squid-llms 任何文件，没有跑任何测试、训练或 benchmark。

## 二、外部资料与证据边界

三份外部材料（本轮已抓取阅读）：

- 原文：<https://blog.tiltastech.com/projects/looped-qwen4-35b-recurrent-depth/>
- 评分表：<https://github.com/jasontitus/loopedqwen/blob/main/docs/SCORECARD_QWEN4_35B.md>
- 公开适配器权重：<https://huggingface.co/sliderforthewin/Looped-Qwen4-35B-A3B>

作者核心做法（据原文与评分表转述）：

- 冻结 `Qwen/Qwen4-35B-A3B` 全部基底权重；Prelude 与 Coda 只执行一次。
- 中间 `L12..L27` 共 16 层作为共享 Core，执行 T=2 或 T=3 轮。
- 跨轮信息靠 5 个极小 Bridge：1 个 `HCWorkspaceEntry`（L27→L12）+ 4 个 `HCCrossPassMixers`（L15/19/23/27），作用在 Qwen4 的四流 HyperConnection 残差高速路上；recurrence 主项为 `gs_tanh * (s_hat - af)`（rms_match 口径）。
- 公布的最优 checkpoint（Step 40）来自 Phase A：所有 LoRA 的 B 矩阵精确为 0，即"零 LoRA、纯循环"；适配器共 22.8 MB（约 11.4M BF16 参数）。
- d=1 对照：同一 checkpoint 关闭循环，用于证明收益不来自 LoRA 捷径。

**以下数字全部是作者自报，不是我们验收的结论**：

- 8 suite（681 题）宏平均 75.37% → 81.08%（+5.71 pp），7 胜 1 平 0 回归；LiveCodeBench v6 48.33% → 66.67%（+18.33 pp，paired +14/-3）。
- 作者 held-out 验证 NLL：Stock T=1 0.16205 → T=2 0.15474 → T=3 0.15450。
- **吞吐代价**：1×H100 vLLM 口径，LiveCodeBench 聚合吞吐 Stock 2,495 tok/s → T=2 1,676 → T=3 1,121；其余 suite 同向下降。Recurrent Depth 不是免费提速，质量收益必须与额外计算、Cache、端到端耗时一起报。
- 一个口径细节：评分表里 d=1 与 Stock 的"数学等价"只在 temp=0 的 suite 上成立（BFCL 108/120 bitwise 一致）；采样 suite 上 d=1 的 LiveCodeBench 是 24/60，比 Stock 29/60 少 5 题——这是采样噪声，不是等价性反例，但正好说明**我们的对照必须用确定性解码 + 逐题 paired 统计**，否则噪声会淹没信号。

不承诺复现上述任何幅度；不把"零回归""免费提速"写成既定事实。

## 三、我们要验证的问题

1. 冻结已有 Dense 0.6B 后，共享中间层多轮执行能否带来**可重复**的收益（至少两个独立运行同向）？
2. 收益来自循环计算，还是 Bridge 适配器本身？（d=1 对照回答）
3. 质量收益与额外计算、Cache 字节、TTFT/Decode TPS/端到端耗时相比，是否值得？
4. 0.6B 上出现的信号能否迁移到 4B？（本轮不回答，只设门槛）

所有假设可证伪：不预设提升，负结果如实交付；不靠反复挑种子制造正结果。

## 四、最小实验结构

```text
Prelude（只执行一次）
  → 共享 Core（第 1 轮）
  → Loop Bridge
  → 同一个共享 Core（第 2 轮）
  → Loop Bridge
  → 同一个共享 Core（第 3 轮）
  → Coda（只执行一次）
```

- Core 必须真正复用**同一组层对象与参数**（引用 `base.trf_block[i]`），不是 deepcopy 出多份权重。
- T=1/2/3 可配置；训练、验证、checkpoint、推理共用同一套配置契约（`loop_start / loop_end / num_passes`）。
- 基底冻结，只训练 Loop Bridge；Bridge 零初始化，初始不破坏原模型权重。
- d=1（T=1）时 Bridge 一次都不调用，严格退化为原始单遍模型。

第一版明确不做：HyperConnection 四流结构、Qwen4 专有 QSA 边界 Mixer、LoRA、LoopCD、独立层同深度对照、Cache 压缩或跨轮共享优化、4B 训练。这些是后续实验，不与首轮机制验证同时引入。

**为什么不能照搬 Qwen4 的 Open-Channel 适配器**：作者的 Bridge 算子定义在四流 HyperConnection workspace 与 QSA 边界上（`HCWorkspaceEntry` / `HCCrossPassMixers` / rms_match 门控）。Qwen3-0.6B 是单残差流 dense GQA，没有 HC workspace、没有 QSA——照搬等于先发明一套四流结构，正是首轮排除项。我们只借作者的**实验设计**（冻结基底、Core 共享、跨轮 Bridge、d=1 对照、best-val 选 checkpoint），不借他的算子。

## 五、Qwen 只读代码勘察

本节与附录 A 区分两类结论：**[源]** = 已从 squid-llms 源码确认；**[设]** = 仅为设计方案。本轮 **[跑] = 无**（未运行任何测试/训练/benchmark）。

### 5.1 关键纠正：真实权重走 V4，不是 V5 Forge

`src/squid/checkpoints/qwen3.py:121` 的 `load_qwen3()` 构造的是 **`GPTModelV4`**；`qwen3.py:132` `load_qwen3_dir()` 读 HF config.json 建 cfg，`qwen3.py:85` 处理 4B 的 3 分片合并。V5 Forge（`src/squid/model/v5_forge/gpt.py:61`）是 MoE/MLA 微型实验场，**没有任何加载器把真实权重映进 V5**。因此挂载点必须基于 v4；改挂 V5 需要新写 HF→V5 映射并动加载路径，爆炸半径不符合首轮约束。[源]

### 5.2 代码地图（摘要，完整见附录 A）

| 子系统 | 入口与关键符号 |
|---|---|
| 权重在盘 | `data/model_pth/qwen3/qwen3-0_6b/`（单 safetensors）、`qwen3-4b/`（3 分片 + index）；0.6B = 28L / hidden 1024 / 16Q 8KV / head_dim 128 / ffn 3072 / theta 1e6 / tied；4B = 36L / 2560 / 32Q 8KV / ffn 9728 / tied |
| 主 forward | `src/squid/model/v4_qwen3/gpt.py:55` `forward(x, past_kv=None, use_cache=False, position_offset=None)`；层容器 `trf_block = nn.Sequential`（:40）；`activation_checkpointing` 默认 False、仅 training 态生效（:63） |
| Cache 语义 | `src/squid/model/v4_qwen3/layers.py:141`：`past_kv = (keys, values)` 张量元组，**RoPE 后**的 K 入 cache；`past_len = past_kv[0].shape[2]`；offset 缺省 = past_len；causal mask 为固定 `context_length` buffer 按 `[past_len:past_len+q, :k_len]` 切片；q_len==1 不建 mask |
| 生成 | `src/squid/generate/engine.py:7` `generate(...)`：prefill 一次全量 + 逐 token step；**past_kv 全程 opaque 回传**，engine 自己不索引层；`sample_next`（:119）temp=0 走 argmax；`generate_no_cache`（:143） |
| Cache 外部索引点 | 仅 `generate/speculative.py:94`、`generate/chat.py:48` 读 `past_kv[0][0].shape[2]`（第 0 层 past_len）；`generate/benchmark.py:15` `kv_cache_nbytes` 遍历全部条目 |
| 性能口径 | `generate/benchmark.py:25` `measure_fixed_length_generation`：batch=1、无 EOS 停止；指标键 `ttft_seconds / decode_seconds / decode_tokens_per_second / total_seconds / kv_cache_after_prefill_bytes`；`device.py:22` `memory_snapshot`：**MPS 只有 current/driver allocated，无 peak API** |
| 训练 | `train/sft.py:6` `sft_train_model`：warmup + cosine、warmup 后 clip 1.0、唯一钩子 `on_evaluate`；**无周期 checkpoint、无 resume**（optimizer state 存了但全仓无人读） |
| 冻结范式 | `scripts/i4_lora_sft_train.py:16` 全参 `requires_grad=False` → 替换 LoRA → :70 只把 trainable 喂 AdamW；报告含 base/trainable 参数量与字节 |
| Checkpoint | `checkpoints/store.py:15` `save_checkpoint(path, model, config, optimizer=None, **meta)`；`checkpoints/lora.py:15` `save_lora` 适配器 only + strict 加载；`store.load_model` 硬编码 v1；**权重 revision/hash 全仓无记录** |
| 数据划分 | 固定文件：`data/token_store/blog_v1/{train,heldout}.uint32.bin`（117,890 / 5,485 tokens）+ manifest sha256；SFT 固定 `data/instruct/i4_multiturn_synthetic_{train,val}.json`；held-out BPB 确定性评测 `scripts/evaluate_memmap_bpb.py:28` |
| 同题评测 | `eval/arithmetic.py:17` 贪心 16 token 整数题；`eval/bootstrap.py:90` `paired_bootstrap(seed=20261119)` + `build_paired_outcomes` 按 index 配对；行为基线 `data/eval/i4_behavior_eval.json`；历史基线 `regression/{responses,scores}.json`（110 条）在盘，**不可覆盖** |

### 5.3 推荐最小挂载点 [设]

新增独立包装模块 `src/squid/model/loop_depth.py`，持有**冻结的 `GPTModelV4` 引用**，自己编排 `tok_emb → blocks[:s] → (Core + Bridge)×T → blocks[e:] → final_norm → out_head`，直接复用 `base.trf_block[i]` 同一组对象。不改 `v4/gpt.py` 一行，使 Stock 路径零改动——d=1 与回归才有"同一条代码路径"的可比性。

Cache 用**扁平扩展 list**：`[prelude s 项] + [pass0 core C 项] + … + [passT-1 core C 项] + [coda 项]`。已核对全部外部消费者 [源+设]：engine opaque 回传 ✓；speculative/chat 只读 index 0（仍是 prelude L0，全局 past_len 不变）✓；`kv_cache_nbytes` 遍历全表 → 自动报出真实 T 倍 Cache 成本 ✓。

### 5.4 Prelude / Core / Coda 候选划分（28 层）[设]

作者 band = L12..27 / 40L ≈ 30%–67.5%。按同比例映到 28L：

| 候选 | loop_start..loop_end（不含） | Core 层数 | Prelude / Coda | 取舍 |
|---|---|---|---|---|
| **C1（推荐默认）** | 8..19 | 11 | 8 / 9 | 与作者相对 band 对齐；早层保留 token/位置特征、晚层保留输出精炼，均单遍 |
| C2 | 7..21 | 14 | 7 / 7 | 中半深度，循环算力更大，首轮成本偏高 |
| C3 | 9..19 | 10 | 9 / 9 | 更保守，信号可能更弱 |

做成显式配置，不写死。该 band 在 0.6B 上是否最优**未知**（[假]），首轮只验证机制，不为选 band 跑扫参。算力账 [设]：T=3 时层_pass 数 = 8 + 33 + 9 = 50 vs 28（+78.6%）。

### 5.5 最小文件集合 [设]

- 阶段 1 新增：`src/squid/model/loop_depth.py`、`tests/test_loop_depth.py`
- 阶段 2 新增（预算经确认后）：`scripts/loop_bridge_train.py`
- 阶段 3 新增：`scripts/loop_depth_eval.py`
- **现有文件零修改**：`save_checkpoint(**meta)` 已能带 manifest；engine / benchmark / loader 均无需动 [源]

## 六、Loop Bridge 与对照设计

记第 p 轮 Core 输出为 `h_p`（逐位置向量，D=1024）[设]：

```text
delta_p   = h_p - h_1                      # 相对首轮输出的修正量
x_{p+1}   = h_p + W_b · rmsnorm(delta_p)   # p >= 1；rmsnorm 无参数（除 eps）
W_b       ∈ R^{D×D}，零初始化               # 1,048,576 参数，bf16 ≈ 2.1 MB
```

- 零初始化 → 初始时循环 = 朴素重复 Core，不破坏权重，但**不等于 Stock**（Stock 由 d=1 承担）。
- **逐位置算子，无跨 token 混合** → Bridge 不破坏因果性（待验收测试 6 验证）。
- 梯度路径：loss → coda → Core(pass T) → `W_b` → Core(pass T−1) → … → prelude（冻结，止梯度）。优化器只含 `W_b`，复用 i4 的 trainable-filter 范式 [源]。
- 低秩 r 配置、作者式 rms_match tanh 门控、逐层多 Bridge 均留后续，首轮不做。

四个实验臂（同一 checkpoint、同一解码口径）：

| 臂 | 配置 | 用途 |
|---|---|---|
| Stock T=1 | 原始模型、原始代码路径 | 基线 |
| Bridge d=1 | 同一 checkpoint，关闭循环 | 区分适配器本身 vs 循环计算；必须退化为原模型 |
| Loop T=2 | 同一 checkpoint，两轮 | 循环收益 |
| Loop T=3 | 同一 checkpoint，三轮 | 循环收益与成本曲线 |

约束：Core 共享同一组参数（禁止 deepcopy）；基底冻结只训练 Bridge；checkpoint 只能依据训练集/验证集选择（best-val NLL），**不能看测试结果挑最好的一次**。

## 七、KV Cache 契约

第一版正确性优先：**每轮 Core 独立 Cache**，允许 Cache 变大，先接受成本，不做 KV Replay 或跨轮共享 [设]。

- **Prefill**：pass p 用该 pass 自己的空 cache、`position_offset = 全局 offset`（新请求 = 0）全量前向；pass 间插 Bridge；present 按扁平 layout 组装。
- **Decode**：每个 pass 的 `past_len` 恒等于全局已生成 token 数（每 step 每 pass 各 append 一次）→ engine 传的全局 `position_offset` 对每一轮都正确。
- **禁止同一 token 向同一个 cache 重复 append**；每轮 past_len、position_offset、causal mask 各自正确。
- **Mask**：每 pass 内 `past_len + q ≤ context_length` 才合法（loader 默认 ctx 4096，实验用 1024）[源+设]。
- **Prelude/Coda 职责**：各只有一份 cache，只执行一次；循环 Core 的 cache 按 pass 分离。
- **T=1**：layout 退化为原 N 项 list，调用序与 Stock 相同。
- **隔离与清理**：cache 全是 forward 局部变量/返回值，模块无状态；`SessionStore` 只存文本不存张量 [源]；checkpoint 恢复后 cache 从空重建，语义明确。
- **成本账 [设]**：0.6B bf16 每 entry 每 token = 2 × 8 KV heads × 128 head_dim × 2 B = 4096 B；Stock 28 entry = 114,688 B/token；T=2 = 39 entry = 159,744 B/token（+39.3%）；T=3 = 50 entry = 204,800 B/token（+78.6%）。
- **首轮明确不接**：`ChatSession._slide_cache_to_prompt` 与 speculative 双模型路径（layout 兼容但语义未验证）[设]。

全量无 cache 前向与逐 token cache 解码的一致性由验收测试 7 在 T=1/2/3 下分别仲裁；任何不一致都停止真实训练。

## 八、验收与停止条件

沿用项目现有 pytest 风格（纯函数、tiny cfg 内联、CPU fp32、`rtol=1e-5 / atol=1e-6`，参照 `tests/test_v5_gpt.py:86`）[源]：

1. 原模型回归：既有相关测试子集保持通过（子集清单见附录 A.6，含网络/judge 测试的排除理由）。
2. 参数共享：循环调用的 Core 是同一组对象（`is` 断言），state_dict 键数不增。
3. d=1 等价：固定输入下与原模型 logits bitwise 或明确容差内一致。
4. 循环生效：T=2/3 的 Core 调用次数正确；训练后 `W_b ≠ 0` 且关掉 Bridge 输出改变（非恒等旁路）。
5. 冻结边界：只有 Bridge 有梯度与优化器更新；step 前后基底逐张量相等。
6. 因果性：修改未来 token 不改变之前位置输出，T=1/2/3 均成立。
7. Cache 一致性：T=1/2/3 下全量无 cache 前向 == 逐 token cache 解码。
8. 形状与 dtype：不同 pass、不同 past_len、短序列、单 token 解码均正确。
9. Checkpoint：保存/恢复后 d=1、T=2、T=3 行为可复现（含 `loop_start/loop_end/num_passes`、Bridge 参数、基座标识与 revision、cache 语义版本）。
10. 训练 smoke：小批次前向/反向/优化器步正常，loss 有限。
11. 状态隔离：连续两个请求无 Loop/Cache 残留。

**停止条件**：d=1 等价、因果性、Cache 一致性任一失败 → 停止真实训练，不进入跑分。测试未覆盖的新功能不得用旧回归通过代替验收。

## 九、真实实验记录表

以下全部**未执行**。执行后以追加章节回填，不回写伪装成开工时已知。

环境与口径登记：

| 字段 | 值 |
|---|---|
| 基座模型标识 | 未执行（计划 `data/model_pth/qwen3/qwen3-0_6b`） |
| 权重 revision / safetensors sha256 | 未执行（全仓现无记录，manifest 需补） |
| 设备 / dtype | 未执行（计划 MPS / bf16；等价仲裁必要时 fp32 CPU） |
| 数据划分 | 未执行（计划 `i4_multiturn_synthetic_{train,val}.json` 固定划分 + memmap heldout） |
| 训练预算 | 未执行（草案：≤200 优化步、bs4、ctx1024、lr 3e-4、wd 0、warmup 10%、clip 1.0、每 20 步 val、单 run 墙钟 ≤30 分钟） |
| 解码参数 | 未执行（计划全贪心 temp=0；若必须采样则固定种子并足够重复） |
| 随机种子 | 未执行（计划两个独立运行：123 与 20261206） |
| checkpoint 选择口径 | 未执行（仅 val NLL best-val） |

结果登记（四臂各一份）：

| 指标 | Stock T=1 | Bridge d=1 | Loop T=2 | Loop T=3 |
|---|---|---|---|---|
| held-out NLL / BPB | 未执行 | 未执行 | 未执行 | 未执行 |
| 同题正确数 / paired wins-losses | 未执行 | 未执行 | 未执行 | 未执行 |
| 输出 token 数 | 未执行 | 未执行 | 未执行 | 未执行 |
| TTFT（s） | 未执行 | 未执行 | 未执行 | 未执行 |
| Decode TPS | 未执行 | 未执行 | 未执行 | 未执行 |
| 端到端耗时（s） | 未执行 | 未执行 | 未执行 | 未执行 |
| 峰值显存/内存 | 未执行 | 未执行 | 未执行 | 未执行 |
| KV Cache 字节/token | 未执行 | 未执行 | 未执行 | 未执行 |
| 新增可训练参数 / 字节 | 未执行 | 未执行 | 未执行 | 未执行 |
| 实际训练步数 / 耗时 | 未执行 | 未执行 | 未执行 | 未执行 |

复用现有同题任务时先说明该任务适合验证什么（arithmetic 验证短程确定性推理、行为基线验证格式与遵循、memmap heldout 验证语言建模 NLL），不与旧口径结果混算。MPS 无 peak 显存 API，峰值口径如实报 current + driver allocated + RSS，不假装有 peak。

## 十、后续门槛与追加记录

只有同时满足以下条件才讨论 4B：0.6B 结构与 Cache 验收全部通过；Bridge 确实在训练中被使用；至少两个独立运行显示可重复信号；额外计算/Cache/耗时成本已明确；用户明确同意启动 4B。

独立层同深度对照、动态 Loop（Token 级自适应深度）、KV Replay/共享优化、LoRA/LoopCD/HC 结构均放后续，不与首轮混引入。允许负结果：若循环无收益或收益不抵成本，如实记录并停止扩张。

一个实验只维护这一篇 markdown：后续真实执行一律在本文追加章节，保留时间戳与原始输出，不回写正文伪装成开工时已经知道。

## 十一、实验路线分层 L0–L3（2026-12-06 讨论追加）

本节为 2026-12-06 与用户讨论的追加记录（时间戳 2026-12-06T01:35:48+08:00），路线原文照录。全部层级均为设计讨论，**未执行**；上文正文与记录表不回改。

实验路线现在可以变成：

- **L0**：静态 T=1/2/3，零训练、无 Cache，确认重复 Core 是否有可用信号。
- **L1**：Prefill 自适应选择请求级 T，Decode 固定沿用，仍然可以零训练。
- **L2**：训练 Bridge 或 Halting Head，解决直接重复无法精修、固定规则判断不准的问题。
- **L3**：Decode 每步或每 Token 动态深度，处理缺失轮次 Cache、回填和调度成本。

与本文原方案的关系注记（**[设]** = 设计理解，待执行验证）：

- 顺序变化：第四至六节原以"训练 Bridge + 四臂对照"为首轮核心；L0–L3 把"零训练静态重复是否有信号"前置为独立门槛（L0），训练后移至 L2。原设计保留为历史记录，不回改。[设]
- L0 的"无 Cache"即全量重算前向（对应现有 `generate_no_cache` 口径 [源]），只仲裁信号与成本，不接增量解码；第七节的每轮独立 Cache 契约自 L1 引入增量解码起生效。[源+设]
- L1 的请求级 T 选择若用固定规则或零训练探针，仍属零训练；"固定规则判断不准"正是 L2 Halting Head 要解决的问题，两层首尾相接。[设]
- L3 的缺失轮次 Cache 回填与调度成本是独立工程问题，与第七节排除项一致，首轮不接。[设]
- 四臂对照（第六节）仍是 L2 及以后的归因工具：d=1 区分适配器本身与循环计算；L0 的零训练静态重复本身充当"朴素重复"基线，其信号强度决定是否值得进入 L2。[设]

状态：L0–L3 全部未执行。执行后按层级在本节或第九节记录表追加回填，保留时间戳与原始输出。

## 附录 A：Qwen 勘察实录

实录保留本轮只读勘察的完整结论。路径均相对 `/Users/lv/lv_repo/squid-llms`。确认等级：**[源]** 源码已确认；**[设]** 设计方案；**[假]** 未验证假设；本轮 **[跑] 无**。

### A.1 加载与模型结构

- `checkpoints/qwen3.py:132` `load_qwen3_dir(model_dir, context_size=4096, device=None, dtype=None)`：读 HF config.json，拒绝非 qwen3 / 非 silu / sliding-window，建 cfg（`emb_dim=hidden_size`、`n_layers=num_hidden_layers`、`head_dim`、`rope_theta`、`tie_word_embeddings`）。[源]
- `qwen3.py:114` `load_qwen3(weights_path, cfg, device=None, dtype=None)`：构造 `GPTModelV4(cfg)`、`load_state_dict(mapped)`、`.eval()`。[源]
- `qwen3.py:85` `load_qwen3_weights`：dir → 单 `model.safetensors` 或按 `model.safetensors.index.json` 的 `weight_map` 合并分片（4B 3 分片）。[源]
- `qwen3.py:11` `map_qwen3_state_dict(state_dict, tie_word_embeddings)`：HF key → `trf_block.N.{norm1,norm2}.scale`、`att.{W_query,W_key,W_value,out_proj,q_norm,k_norm}`、`ffn.{gate,up,down}_proj`；tied 模式复制 embed → `out_head.weight` 并断言 lm_head 相等（:23）。[源]
- `checkpoints/qwen.py:62,74`：Qwen2.5 走 `GPTModelV3`（无 q/k_norm）。`checkpoints/store.py:32` `load_model` 硬编码 v1 `GPTModel`；V3/V4 调用方手动按 `checkpoint["config"]` 重建。[源]
- `config.py:1` 只有 `GPT2_MEDIUM`，无 Qwen preset；权重路径无环境变量约定，脚本硬编码 repo 相对路径（如 `scripts/i6_qwen3_4b_smoke.py:12,19`）。[源]
- 盘上 config：0.6B 28L/1024/3072/16Q8KV/head128/theta1e6/tied/vocab151936；4B 36L/2560/9728/32Q8KV/head128/theta1e6/tied。[源]
- **权重 revision/hash 全仓无记录**（store meta 仅 `created_at` + kwargs；报告里的 sha256 只针对评测产物）。[源]
- v4：`model/v4_qwen3/gpt.py:28` `GPTModelV4`，`supports_position_offset=True`（:29），`trf_block=nn.Sequential`（:40），tied（:47-48），`activation_checkpointing` 默认 False（:50-53），training 态才 `checkpoint(block, x, past, position_offset, use_reentrant=False)`（:63-64）。[源]
- v4 attention：`model/v4_qwen3/layers.py:141` `Qwen3Attention.forward(x, past_kv=None, position_offset=None)`；q/k per-head RMSNorm；`past_len=past_kv[0].shape[2]`（:157）；offset 缺省=past_len；RoPE 后 K/V concat（:176-181）；`present_kv=(keys,values)`；q_len==1 不建 mask，否则 `self.mask[past_len:past_len+q_len, :k_len]`；softmax 走 fp32 再回 dtype。[源]
- v5：`model/v5_forge/gpt.py:61` `GPTModelV5`，forward 签名多 `return_router_info`（:82）；`make_ffn`（:35）moe/dense、`make_attention`（:50）gqa/mla；默认 cfg（:14）ffn_type=moe。`block.py:38` `V5TransformerBlock(cfg, attention, ffn)` 注入式；`attention.py:69` 同 cache 契约；`mla_attention.py:61` cache 为 `(past_latent_kv, past_k_rope)`。**V5 与真实权重加载无连接**。[源]
- 全仓**无任何 loop/recurrent/重复层代码**；仅有 embedding tying 与 `scripts/v5_generation_benchmark.py:44` 的 copy 式（非 alias）dense↔MoE 共享。[源]
- LoRA：`model/lora.py:7` `LoRALayer`（A kaiming :13、**B 零初始化** :14、forward `(alpha/rank)*(x@A@B)` :19）；`LinearWithLoRA` 逐 Linear 冻结（:27-28）；`replace_linear_with_lora` 递归无目标过滤（:40-47）；`checkpoints/lora.py:15/25` save/load 适配器 only + strict key 数检查。[源]

### A.2 生成与 Cache 消费者

- `generate/engine.py:7` `generate(model, idx, max_new_tokens, context_size, temperature=0.0, top_k=None, eos_id=None, past_kv=None, return_past_kv=False, position_offset=None)`：prefill 对 `idx[:, -context_size:]` 一次全量（:11-25），offset 累加（:28、:56）；eos 停止假设 batch=1（:39）；内部无 seed 处理，调用方自设。[源]
- `engine.py:63` `generate_stream` 同循环逐 token yield；`:119` `sample_next` temp>0 才 multinomial，否则 argmax；`:143` `generate_no_cache` 每步全量重算。[源]
- **engine 对 past_kv 完全 opaque**：只回传 model 返回的 present，不索引层、不切片。[源]
- 外部索引点仅三处：`speculative.py:94`、`chat.py:48` 读 `past_kv[0][0].shape[2]`；`benchmark.py:15` `kv_cache_nbytes` 遍历全表。→ 扁平扩展 layout 只要 index 0 仍是 prelude L0 即兼容。[源+设]
- `generate/chat.py:5` `ChatSession`：`_cache_matches`（:185）精确前缀匹配、`_slide_cache_to_prompt`（:223）按 dim=2 切片保留前缀+后缀、依赖 `supports_position_offset`；异常时重置 cache（:173-177）。**loop 语义未验证，首轮不接**。[源+设]
- `generate/session_store.py:4` `SessionStore` LRU 只存 ChatSession（文本历史），不序列化张量。[源]
- `generate/speculative.py:93` `truncate_past_kv` 逐 entry clone 切片；`:134` `generate_speculative_cached` 双模型 prefill + 拒绝回滚；stats 键含 `ttft_seconds` 等。**首轮不接**。[源+设]
- `generate/benchmark.py:25` `measure_fixed_length_generation`：batch=1 强制（:35）、无 EOS；指标键（:91-102）`use_cache, generated_tokens, decode_tokens, ttft_seconds, decode_seconds, decode_tokens_per_second, total_seconds, kv_cache_after_prefill_bytes`；TTFT = sync 后首 sample。[源]
- `device.py:4` `get_device()` CUDA > MPS > CPU（本机 → mps）；`:22` `memory_snapshot`：MPS 仅 `current_allocated_memory + driver_allocated_memory`，**无 peak**；CUDA 才有 max/reserved；CPU 返回 `{}`。`reset_peak_memory_stats`（:13）仅 CUDA。peak RSS 另见 `scripts/measure_dataset_memory.py:60`。[源]

### A.3 训练、checkpoint 与数据

- `train/common.py:7` `calc_loss_batch`（CE，-100 忽略）；`:15` `calc_loss_loader`（no_grad 均值，空 loader 返 NaN）；`:34` `evaluate_model`；`:63` `lr_at_step` warmup+cosine。[源]
- `train/pretrain.py:15` `pretrain_model`：grad accumulation（:29-37）、无 clip/scheduler、BPB=`val_loss/ln2/bpb_density`（:44）、print-only 日志。[源]
- `train/sft.py:6` `sft_train_model`：peak_lr 读 `optimizer.param_groups[0]["lr"]`（:13）、逐步手动设 LR（:22-23）、warmup 后 `clip_grad_norm_(model.parameters(), 1.0)`（:31，对冻结参数无害）、`on_evaluate` 回调 dict（:44-50）。**无中途 checkpoint 钩子**。[源]
- `train/classify.py:5-6` 全参冻结范式；:16-19 解冻末块+final_norm。[源]
- `scripts/i4_lora_sft_train.py:16-17` 全参冻结 → :19 替换 LoRA → :70-74 trainable filter → :89-93 `AdamW(trainable, lr=1e-5, wd=0)`；cfg：0.6B dir、ctx1024、bs4、1 epoch、r8/α16、warmup10%、eval_freq8/eval_iter4；适配器存 `data/model_pth/qwen3/i4-lora-sft-r8a16.pth`；报告 `data/reports/i4-lora-sft-r8a16-training.json` 含 parameters{base,trainable,...}、loss 曲线、adapter 字节。[源]
- `scripts/i4_cot_sft_train.py:84-88` 全参 SFT lr3e-6；结束一次性 save；reload 手动 `GPTModelV4(checkpoint["config"])`（:139-143）。[源]
- `checkpoints/store.py:15` save（model_state_dict/config/meta/optimizer?）、`:27` load（`weights_only=True`）；**optimizer state 存了但全仓无人加载 → 无 resume**；**所有 run 只结束存一次，无周期 checkpoint**。[源]
- 数据：`data/pretrain.py:7/33`、`data/token_stream.py:4/16`、`data/memmap_dataset.py:5/44`（np.memmap uint32）、`data/chat_sft.py:77/115/134`（assistant span masking、-100）、`data/instruct.py:10/40`（prompt masked）。划分=固定文件，无 hash/seed split；corpus manifest 每文档 sha256（`scripts/build_corpus.py:27` HELDOUT_PATHS 固定 2 篇 blog）；token store tokenizer 为 Qwen2.5-0.5B、eos 151643。[源]
- held-out：`scripts/evaluate_memmap_bpb.py:28` 确定性（shuffle=False、no_grad）、sum-CE、`bpb=total_nats/ln2/total_utf8_bytes`（:82）；**其引用的 `regression/i1-memmap-smoke.pth` 不在盘**（regression/ 仅 m2-pretrain.pth、responses.json、scores.json），需先重生成。[源]
- `scripts/i5_holdout_export.py:8` SEED=20261119 行为 holdout（非 NLL）。[源]

### A.4 评测与性能脚本

- `eval/generate.py:12` `generate_responses` 贪心默认、prompt=`format_input(entry)+"\n\n### Response:\n"`；`:34` resumable 版带 index 逐条 flush。[源]
- `eval/arithmetic.py:17` 贪心 max_new_tokens=16、`parse_integer_response` fullmatch `-?\d+`；题集 `data/arithmetic/test_data{,_final_v2,_hard}.json`；报告含 by_operator 与 numeric_format_rate。[源]
- `eval/mcq.py:7/38/76/106` 单 token label argmax 与 continuation sum/mean logprob。[源]
- `eval/judge.py:38` DeepSeek API judge（temp=0，需 DEEPSEEK_API_KEY）；`eval/pairwise.py` A/B _swap 去偏；`eval/bootstrap.py:14/90` `build_paired_outcomes` 按 index 配对 + `paired_bootstrap(n_resamples=2000, seed=20261119)`，METRICS 含 win/loss/tie/net_win/decisive_win rate。[源]
- `scripts/v5_generation_benchmark.py:16/44` tiny V5 随机权重、dense↔MoE copy 共享、报告含 parameter_report/input_ids_sha256/median；`scripts/s0_generation_benchmark.py` 真实权重经 `load_qwen3_dir`、同 measure fn、`--no-cache` 臂。[源]
- `scripts/i4_behavior_baseline.py:81` 加载 0.6B → GPTModelV4；cases `data/eval/i4_behavior_eval.json`；ChatSession 贪心 enable_thinking=False；per-case 含 passed/finish_reason/generated_tokens/copied_previous_assistant。[源]
- `scripts/i5_regression.py` 聚合 data/reports/ 产物、`greedy_output_match` 比 cache/no-cache 文本（:122-125）、写 i5-regression-summary.json。[源]

### A.5 测试风格与库存

- 83 个 test 文件、纯函数、**无 conftest.py、无 pytest markers 配置**（pyproject 无 `[tool.pytest]`）；`tmp_path` 用于 checkpoint roundtrip；等价断言 `rtol=1e-5, atol=1e-6`（`tests/test_v5_gpt.py:86,194`）。[源]
- tiny fixture 范式：`test_v5_gpt.py:8` `make_model()`（vocab64/emb16/2L/4Q2KV/head4/ctx8）；`test_v5_block.py:10` `RecordingAttention` 捕获 past_kv/offset 透传——loop 调用计数测试可照此写。[源]
- `test_v5_attention.py:48`、`test_v5_block.py:129`、`test_v5_gpt.py:56,164`、`test_v5_mla.py` 已有"增量==全量"断言范式。[源]
- `test_train_classify_model.py:50-57` 断言 trainable < total/2 且 optimizer 只喂 trainable——最接近 Bridge-only 的现成范式。[源]
- `test_activation_checkpointing.py` 用的是 **V3**（v4 无专属 tiny 单测）。[源]
- 真实权重 guard 范式：`test_load.py:14` `@pytest.mark.skipif(not os.path.exists(...))`；反例 `test_kv_cache.py:22` 硬编码 `/Users/lv/lv_repo/lv_llms/gpt2_355M.pth`、**无 skip 且调 LLM judge**。[源]
- `test_qwen3_loader.py:12` 仅 monkeypatch 分片合并，不碰真实权重；`test_chat_sft.py:29` 只加载 0.6B tokenizer（本地 dir、无 guard）。[源]
- pyproject：requires-python >=3.12；torch **未 pin**（uv.lock → 2.14.1）、transformers>=5.22.1、safetensors>=0.8.0、pytest>=9.1.1；hatchling packages=["src/squid"]。[源]

### A.6 回归子集建议与排除理由 [设，需用户确认后由用户执行]

建议子集：`test_v5_*.py`、`test_generate.py`、`test_generate_stream.py`、`test_checkpoints.py`、`test_session_store.py`、`test_speculative*.py`、`test_chat_session.py`、`test_inference_benchmark.py`、`test_qwen3_loader.py`、`test_activation_checkpointing.py`。

排除（联网 / 外部费用 / 外部路径）：`test_kv_cache`（外部 GPT-2 路径 + judge）、`test_hugging_face_model`（联网下载）、`test_qwen_judge`、`test_i5_judge_comparison`、`test_i5_length_judge`、`test_i5_pairwise`、`test_i5_pairwise_cli`、`test_eval`、`test_m5_eval_pipeline`（DeepSeek API）、`test_compare_base_sft`（外部 355M 路径）。AGENTS.md 规定测试由用户亲自执行，本轮未运行任何测试。[源+设]

### A.7 风险与未决问题

1. MPS 无 peak 显存 API → 峰值口径必须写明替代测量。[源]
2. 全仓无 resume / 周期 checkpoint → best-val 选 ckpt 需借 `on_evaluate` 钩子新建保存逻辑。[源]
3. 权重 revision 无记录 → 实验 manifest 补 safetensors + config.json 的 sha256。[源]
4. MPS bf16 下 d=1 bitwise 是否成立未知 → 必要时 fp32 CPU 做等价仲裁。[假]
5. `activation_checkpointing` 首轮强制 False 并 assert（training 态 checkpoint 与 Bridge 梯度交互未验证）。[源+设]
6. ChatSession slide-cache 与 speculative 的 loop 语义未验证 → 首轮不接。[设]
7. 作者数字全为自报；其"零回归/d=1 等价"仅 temp=0 suite 成立，采样 suite 的 d=1 与 Stock 差异是噪声 → 我们必须贪心 + paired。[源：评分表]
8. T=3 吞吐作者自报近半下降（LCB 2,495→1,121 tok/s）→ 成本必须与质量同表报告。[源：评分表]
9. `regression/i1-memmap-smoke.pth` 缺失 → held-out BPB 基线需先重生成或改用 SFT val NLL 为主指标。[源]
10. 28 层 band 选择（C1/C2/C3）在 0.6B 上的有效性未知，首轮不扫参。[假]
11. 4B 门槛五条（结构验收、Bridge 被使用、双独立运行可重复、成本明确、用户同意）未满足前不启动。[设]

### A.8 复用 vs 缺失

可复用 [源]：loader 与分片合并、sft 训练环 + 冻结范式、trainable-filter AdamW、save_lora/save_checkpoint(**meta)、固定 memmap held-out BPB、arithmetic + paired_bootstrap、fixed-length benchmark、tiny-test 风格与 RecordingAttention 范式。

缺失 [源]：周期 checkpoint/resume、权重 revision 记录、MPS peak 内存、v4 专属 tiny 单测、任何 loop/recurrent 现成代码、Bridge-only 的保存/恢复契约（需新建）。

### A.9 本轮执行边界声明

本轮（阶段 0）只读：未修改 squid-llms 任何文件；未运行 pytest、训练、推理脚本或 benchmark；未下载权重；未产生外部费用。两次外部抓取仅为用户给定的参考文章与评分表。所有"通过/验收"字样在本文均不存在；记录表中未执行项一律写"未执行"。