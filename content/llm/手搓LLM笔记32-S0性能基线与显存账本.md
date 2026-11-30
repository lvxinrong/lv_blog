+++
title = "手搓 LLM 笔记 32：S0 性能基线——Prefill、Decode 与显存账本"
date = 2026-11-30
draft = false
slug = "llm-32-s0-performance-baseline"
tags = ["LLM", "S0", "性能测量", "KV Cache", "BF16", "学习笔记"]
summary = "使用同一份可复用评估脚本，完成 Qwen3 0.6B / 4B 短长 Prompt 与 Model V3 / Qwen2.5-0.5B 同口径基线，拆解 Prefill、Decode、KV Cache、显存与 MFU；记录 V3 加载精度转换造成的峰值污染及修正。S0-A/B/C 已完成，S0 整体尚未收官。"
+++

今天的目标不是优化模型，而是先建立一份可信的性能与资源账本。

前两轮已经证明：不同模型在同一套训练与评估管线下会呈现不同能力边界。第三阶段开始前，还需要回答另一组问题：

```text
模型加载需要多久？
Prefill 与 Decode 各自花多少时间？
Prompt 变长后，哪一段成本会放大？
显存占用与 KV Cache 是否就是同一件事？
```

今天的测量只回答这些问题，不评价生成内容质量，也不把单次速度结果推广成普遍性能结论。

## 一、测量契约

两轮生成对照统一使用以下条件：

```text
模型：原始 Qwen3-0.6B 与 Qwen3-4B
adapter：不加载任何微调结果
精度：BF16
解码：单请求、KV Cache、贪心
输出：固定 64 tokens，不使用 EOS 提前停止
warmup：2 次
正式测量：5 次
统计：中位数
设备：Windows + WSL2 + RTX 4070 Ti 12 GB
```

输入分为两组：

```text
短 Prompt：只输出 OK → 实际 31 tokens
长 Prompt：重复 512 次 "Java " → 实际 541 tokens
```

这里的“长 Prompt”只是文本重复次数，真正用于计算的是 tokenizer 与 chat template 之后的 token 数。

## 二、4B 初次冒烟：加载与短生成

先运行已有的 `i6_qwen3_4b_smoke.py`，得到：

```text
parameters：4,022,468,096
dtype：torch.bfloat16
model ready：20.58 seconds
generation 8 tokens：0.33 seconds
```

加载后显存：

```text
current allocated：约 8.65 GB
current reserved：约 8.66 GB
```

这次结果只能说明：

- 4B BF16 可以在 4070 Ti 上加载并生成；
- 加载本身需要约 20 秒；
- 极短输出不能代表稳定 Decode 吞吐，也不能据此判断长回答的表现。

## 三、短 Prompt：4B 的 Decode 约慢三分之一

随后使用 `measure_fixed_length_generation()`，将 Prefill、Decode、总耗时和 KV Cache 分开测量。

### 0.6B

```text
TTFT：约 26.84 ms
Decode 时间：约 1.631 s
Decode 吞吐：约 38.63 tokens/s
单轮总耗时：约 1.683 s
Prefill KV：约 3.56 MB
peak reserved：约 1.72 GB
```

### 4B

```text
TTFT：约 39.06 ms
Decode 时间：约 2.162 s
Decode 吞吐：约 29.15 tokens/s
单轮总耗时：约 2.237 s
Prefill KV：约 4.57 MB
peak reserved：约 8.72 GB
```

### 对照关系

| 指标 | 4B / 0.6B |
| --- | ---: |
| TTFT | 约 1.46× |
| Decode 时间 | 约 1.33× |
| Decode 吞吐 | 约 0.754× |
| 单轮总耗时 | 约 1.33× |
| allocated 显存 | 约 5.18× |
| reserved 显存 | 约 5.06× |

所以在短 Prompt 下：

> **4B 的 Decode 约慢三分之一，但显存占用约为 0.6B 的 5 倍。**

参数量之比约为 6.75×，生成耗时并没有按同一比例增长。至少在当前配置下，成本更多体现为显存压力，而不是等比例速度损失。

## 四、长 Prompt：Prefill 成本开始显现

把 Prompt 从 31 tokens 增加到 541 tokens 后，Decode 吞吐变化很小，但 TTFT 出现了更明显的差异。

### 0.6B

```text
TTFT：约 29.72 ms
Decode 时间：约 1.590 s
Decode 吞吐：约 39.62 tokens/s
单轮总耗时：约 1.645 s
Prefill KV：约 62.05 MB
peak reserved：约 1.98 GB
```

### 4B

```text
TTFT：约 110.24 ms
Decode 时间：约 2.204 s
Decode 吞吐：约 28.59 tokens/s
单轮总耗时：约 2.349 s
Prefill KV：约 79.77 MB
peak reserved：约 9.02 GB
```

### 长短 Prompt 对照

| 指标 | 0.6B：短 → 长 | 4B：短 → 长 |
| --- | ---: | ---: |
| TTFT 变化 | +约 10.7% | +约 182% |
| Decode 吞吐变化 | 约 +2.5%，视为波动 | 约 -1.9%，视为波动 |
| peak reserved 变化 | +约 14.6% | +约 3.5% |

长 Prompt 下，4B / 0.6B 的 TTFT 之比约为：

```text
110.24 ms / 29.72 ms ≈ 3.71×
```

这说明随着 Prompt 变长，4B 的 Prefill 成本增长得更明显。不能只看 Decode tokens/s 来理解长上下文性能。

## 五、KV Cache 与 Prompt 长度近似线性增长

两组 Prompt 的实际 token 数从 31 增加到 541，约为 17.45 倍。

对应的 Prefill KV 变化：

```text
0.6B：3.56 MB → 62.05 MB，约 17.45 倍
4B：4.57 MB → 79.77 MB，约 17.45 倍
```

长短 Prompt 下，4B / 0.6B 的 KV 比例都接近 1.286×，说明当前测量口径基本自洽：

- KV Cache 与 Prompt token 数近似线性增长；
- KV 比例与模型结构有关，不简单等于参数量比例；
- 总显存并不会按 Prompt 长度同比例增加。

总显存中还包含模型权重、激活值、临时工作区和分配器行为，不能把 reserved 的全部增长都归因于 KV Cache。

## 六、加载时间与固化脚本复测

将临时测量脚本固化为 `scripts/s0_generation_benchmark.py` 后，又在真实模型上复测长 Prompt：

| 指标 | 0.6B | 4B |
| --- | ---: | ---: |
| load_seconds | 约 3.97 s | 约 20.64 s |
| TTFT 中位数 | 约 30.22 ms | 约 108.39 ms |
| Decode 吞吐中位数 | 约 38.46 tokens/s | 约 28.18 tokens/s |
| 单轮总耗时中位数 | 约 1.694 s | 约 2.386 s |

这次新增信息是加载时间比：

```text
20.64 / 3.97 ≈ 5.2×
```

它与 reserved 显存比例接近，说明加载成本与权重规模高度相关。固化脚本没有改变原有测量语义，结果与临时脚本基本一致，差异属于正常运行波动。

脚本支持：

```text
model-family / model-dir / prompt / prompt-repeat
max-new-tokens / warmup-runs / measure-runs
dtype / context-size / no-cache / output
```

## 七、warmup 不是形式步骤

两个模型的第一次 warmup 都明显慢于后续测量。如果直接使用冷启动数据，吞吐会被明显低估，TTFT 会被明显高估。

因此当前基线固定为：

```text
2 次 warmup
5 次正式测量
报告中位数
```

但 5 次测量仍然是小样本，只适合当前开发基线，不应写成稳定的 P95 或普遍性能结论。P50 / P95、方差、Roofline、MFU 和 torch.profiler 已在后文展开；S0-D 仍需收尾参数 / 激活参数口径，并保留环境慢段的边界。

## 八、工具与回归验收

新增文件：

```text
scripts/s0_generation_benchmark.py
tests/test_s0_generation_benchmark.py
```

真实验收结果：

```text
纯逻辑测试：9 passed
完整测试套件：224 passed in 627.32s
git diff --check：passed
真实 0.6B / 4B 生成对照：均成功生成报告
```

因此，这次固化不仅改变了调用方式，也确认了：

- 参数化入口可用；
- 报告内容可用；
- 原有其他测试没有受到影响；
- 后续 Mini MoE / MLA / MTP 可以复用同一份测量逻辑。

## 九、当前 S0 的真实边界

目前不能把 S0 写成整体收官。更准确的状态是：

```text
S0-A：测量脚本与统计口径：done
S0-B：0.6B / 4B 短长 Prompt 对照：done
S0-C：model_v3 同口径基线：done
S0-D：Roofline / MFU / P50/P95 / 参数与激活参数口径：in_progress
S0-E：Mini MoE / MLA / MTP 接入同口径基线：pending
S1-A：S0-D 收尾后开始
```

用户已明确决定不为凑完整性重复 GPT-2 的旧实验。历史结果如有需要，只引用旧报告，不重跑。

S0-D 完成后，S1-A 再开始实现与验收；Mini MoE / MLA / MTP 实现后，还需要把它们重新纳入 S0 的同口径性能基线，不能只验证结构正确就结束。

## 十、今天形成的测量直觉

今天的数字最终沉淀成几句话：

> **模型加载、Prefill、Decode 是三种不同成本。**
>
> **Decode 慢多少和显存多几倍，不是一回事。**
>
> **Prompt 变长后，首先应该检查 Prefill 和 KV，而不是只看 Decode。**
>
> **总显存不等于 KV Cache，参数量也不等于全部显存成本。**
>
> **没有 warmup 和中位数，就很难讨论稳定的性能。**

这些结论只适用于当前模型、BF16、单请求、当前 Prompt 与当前设备。后续如果改变 batch、上下文、模型结构或推理后端，都必须重新建立同口径对照。

## 十一、Host / Device：为什么必须先同步再读时间

随后用一个 `8192 × 8192` FP32 矩阵乘法实验观察 Host 与 Device 的异步关系：

```text
enqueue_seconds：0.000310233
sync_wait_seconds：0.750948282
total_seconds：0.751258515
```

CPU 提交任务只用了约 0.31 ms，但 GPU 实际工作接近 0.751 秒。若不先执行 `torch.cuda.synchronize()`，就会把“提交完成”误当成“计算完成”，严重低估真实耗时。

因此当前基线继续采用：

```text
Host 提交任务
→ Device 异步执行
→ Host 同步等待
→ 再读取结束时间
```

这次实验还估算出：

```text
计算量：约 21.99 万亿次浮点运算
有效计算吞吐：约 29.27 TFLOPS
```

这说明 Device 确实在持续计算，而不是只有 Host 在“等待”。

## 十二、算术强度与 Roofline：瓶颈在计算还是 IO

矩阵乘法与 RMSNorm 可以用来对照两类任务。

### 矩阵乘法

按 20 次 `8192 × 8192` FP32 矩阵乘法粗估：

```text
FLOPs：约 21.99e12
最低逻辑数据搬运量：约 16.1 GB
算术强度：约 1365 FLOPs/Byte
```

它属于高数据复用、计算密集型任务，更接近计算瓶颈。

### RMSNorm

按每个元素约 3 次浮点操作粗估：

```text
FP32 输入输出：约 8 字节 / 元素
算术强度：约 0.375 FLOPs/Byte

BF16 输入输出：约 4 字节 / 元素
算术强度：约 0.75 FLOPs/Byte
```

它属于低算术强度操作，每个元素计算很少，却需要频繁读写数据，更容易受内存带宽影响。

这与线程池评估 CPU 密集型和 IO 密集型任务的思路相似：

- 计算密集型任务优先改善算法、并行能力和计算单元利用率；
- IO 密集型任务优先减少数据搬运、增加复用、融合算子和优化布局。

Roofline 只是判断入口，不能替代实测；同一模型的 Prefill、Decode 和不同 kernel 也可能有不同的瓶颈。

## 十三、torch.profiler：把一次 x.float() 拆开

对 BF16 张量连续执行 20 次 `y = x.float()` 后，profiler 的关键结果为：

```text
aten::copy_：CUDA 时间 11.117 ms，调用 20 次
aten::to / aten::_to_copy：Self CUDA 为 0，但存在 Host 侧调度成本
aten::empty_strided：20 次
cudaMalloc：仅 2 次
```

这说明：

- 真正执行数据转换的是底层 copy kernel，不只是 `aten::to` 这个入口；
- Host 侧还有 `cudaLaunchKernel`、`cudaDeviceSynchronize` 等提交与等待成本；
- 逻辑上创建 20 个输出张量，不等于真正执行 20 次设备 `cudaMalloc`，分配器会复用内存块；
- CPU total 与 CUDA total 不能简单相加，因为存在重叠和嵌套调用。

按输入约 67.1 MB、输出约 134.2 MB 估算，20 次转换共搬运约 4.03 GB 数据，粗略有效复制带宽约为 362 GB/s。这与 RMSNorm 低算术强度、依赖数据搬运的判断一致。

## 十四、P50 / P95 与 20 次测量：慢段不是单调下降

### 5 次测量

```text
TTFT mean：约 0.10835 s，stdev 约 0.00103 s
Decode mean：约 2.27383 s，stdev 约 0.14824 s
Decode 吞吐 mean：约 27.80 tokens/s，stdev 约 1.78
```

均值与中位数接近，但 Decode 已存在约 6% 波动。

### 20 次测量

```text
TTFT mean：约 0.10983 s，stdev 约 0.00085 s
Decode mean：约 2.51588 s，stdev 约 0.35233 s
Decode 吞吐 mean：约 25.52 tokens/s，stdev 约 3.64
总耗时 mean：约 2.66855 s，stdev 约 0.35860
```

20 次测量的 Decode 波动明显大于 5 次测量。P95 也开始接近慢尾结果，但不能只凭 5 次或 20 次结果，就把 P95 当成普遍稳定的尾部指标。

原始执行顺序显示：

```text
第 1～7 次：约 27～31 tokens/s
第 8～18 次：约 21～26 tokens/s
第 19～20 次：恢复到约 30 tokens/s
```

因此不是“越跑越慢”，而是中间出现低谷后恢复。随后监控复测中，低谷又主要出现在第 16、17、19、20 次，位置并不固定。这更支持把慢段视为环境扰动，而不是脚本随时间必然退化。

## 十五、nvidia-smi 监控：没有过热降频或显存耗尽证据

监控负载期间的 GPU 状态后，观察到：

- SM 频率基本维持在 2820 MHz；
- 温度从约 33°C 上升到约 50°C，没有典型过热降频迹象；
- `memory.used` 基本稳定在 10399 MiB，没有持续攀升；
- 负载结束后显存与频率回落；
- 但 GPU 利用率和功耗仍有明显波动，慢 run 也仍会出现。

因此目前只能记录为：**没有证据支持“过热降频”或“显存耗尽”是慢段原因，但测量环境并不完全稳定。**

低谷时功耗和利用率下降、SM 频率仍高，提示还可能存在 Host 调度、WSL / Windows 其他任务、驱动或内存管理行为的影响，现有日志不足以继续归因。

后续若要继续定位，应在低谷期间查询计算进程，并用 CUDA Event 区分纯 kernel 时间与 Host 等待时间，而不是直接调整模型或训练参数。

## 十六、Model V3 同口径基线

`model_v3` 不是另一套权重目录，而是 `squid.model.v3_modern.gpt.GPTModelV3` 这套手写模型实现。本轮沿用 I0 / I3 已验证的 Qwen2.5-0.5B-Instruct 权重，通过 `load_qwen2_5_dir()` 加载。

统一脚本新增 `model-family=qwen2` 分支，固定长度生成、warmup、中位数和显存统计继续复用，没有另写一套测量逻辑。

### 测量身份

```text
model_class：GPTModelV3
model_module：squid.model.v3_modern.gpt
权重：Qwen2.5-0.5B-Instruct
parameters：494,032,768
dtype：torch.bfloat16
Prompt：重复 512 次 "Java "，经 Qwen2.5 chat template 后为 537 tokens
输入 SHA-256：7f275236d99d2cae7e9d82d783d79bdb1c867e63724482cdf9edad05e0540ad9
KV Cache：开启
输出：固定 64 tokens，不启用 EOS 提前停止
warmup / 正式测量：2 / 5
```

Qwen3 的同类 Prompt 为 541 tokens，V3 为 537 tokens。两者原始用户文本和重复次数相同，但 chat template 不同，因此不能说输入 token 序列完全一致。

### 先修正一笔被加载阶段污染的显存

第一版 Qwen2 分支先把 FP32 模型转移到 GPU，再转换为 BF16。加载刚结束时，峰值就已经达到：

```text
peak allocated：2651.07 MB
peak reserved：2665.48 MB
```

这证明后续报告中的高峰值首先属于加载转换，不能直接解释为 Prefill / Decode 的显存需求。

随后将 dtype 前移到 V3 加载器：模型先在 CPU 侧转为 BF16，再加载权重并转移到 GPU。最终 BF16 权重不变，但消除了 GPU 上的 FP32 中间副本。旧报告保留用于审计，正式结果以 V2 报告为准。

### V2 正式结果

```text
report：data/reports/s0-model-v3-qwen2-5-0-5b-instruct-bf16-prompt512-baseline-v2.json
load_seconds：3.314954 s
TTFT 中位数：21.632 ms
Decode 时间中位数：1.126182 s
Decode 吞吐中位数：55.941 tokens/s
单轮总耗时中位数：1.167223 s
```

加载结束时的显存：

```text
current / peak allocated：1390.76 MB
current / peak reserved：1396.70 MB
```

正式测量记录的显存：

```text
current allocated：1399.29 MB
current reserved：1583.35 MB
peak allocated：1577.68 MB
peak reserved：1583.35 MB
```

测量峰值比加载峰值高约 187 MB，现在可以区分加载基线与生成期间新增开销，而不再把 FP32 转换副本算进生成成本。

与原先 Qwen3-0.6B 固化脚本复测相比，V3 的 Decode 吞吐从 `38.46` 提升到 `55.94 tokens/s`，两次报告之比约为 `+45.5%`。但这同时改变了参数量、模型实现和少量 Prompt token 数，不能把差值全部归因于 V3 架构优势。

Qwen3 默认分支也做了真实回归，能够正常加载并生成报告；但该轮 Decode 中位数降至 `25.18 tokens/s`，再次落入此前观察过的环境慢段。因此只能写成“默认加载分支功能回归成功”，不能写成“性能没有变化”，也不使用该慢轮覆盖原有基线。

模型家族分支后，`test_s0_generation_benchmark.py` 真实输出为 `9 passed in 2.56s`。dtype 前移后，Mac 上的 `test_s0_generation_benchmark.py + test_qwen` 为 `16 passed in 32.01s`。

WSL 首轮为 `11 passed, 5 failed`：一项缺少 `qwen2_5-0_5b.safetensors`，另外四项缺少官方 Qwen2.5-0.5B-Instruct 的 Hugging Face 本地权重缓存，失败均发生在模型文件解析阶段，不是 logits 数值断言失败。从 Mac 同步 Base 权重并补齐 WSL 的官方模型缓存后，原样重跑得到 `16 passed in 46.94s`。Mac 与 WSL 的相关测试至此均通过。

至此，`S0-C` 完成。

## 十七、MFU：把 Token 吞吐换算成有效计算吞吐

MFU（Model FLOPs Utilization）回答的是：模型实际形成的有效计算吞吐，占硬件同口径理论峰值的多少。

```text
MFU = 模型有效计算吞吐 / 硬件理论峰值
```

RTX 4070 Ti 的本轮对照口径为：

```text
BF16 稠密矩阵峰值：80.18 TFLOPS
显存理论带宽：504.2 GB/s
不采用结构化稀疏翻倍后的峰值
```

### 先分清 FLOP 与 FLOPS

- FLOP：浮点运算数量，类似“请求数”；
- FLOPS：每秒浮点运算数，类似“QPS”；
- GFLOPS：每秒 `10^9` 次浮点运算；
- TFLOPS：每秒 `10^12` 次浮点运算；
- `1 TFLOPS = 1000 GFLOPS`。

带单位做约分，是防止换算错误最有效的方法：

```text
FLOP/Token × Token/s = FLOP/s
```

### 4B Decode 的粗估 MFU

按稠密模型前向计算 `2N` 粗估，4B 每个 Token 的计算量为：

```text
2N ≈ 2 × 4,022,468,096
   ≈ 8.045 × 10^9 FLOP/Token
```

乘以 Decode 中位数 `28.181974 tokens/s`：

```text
有效计算吞吐 ≈ 226.7 GFLOPS
             ≈ 0.2267 TFLOPS
```

因此：

```text
Decode MFU ≈ 0.2267 / 80.18 × 100%
           ≈ 0.283%
```

这里曾把 `226.7 GFLOPS` 错写成 `226.7 TFLOPS`，相差 1000 倍；发现后已按单位重新推导并纠正。口径一致时，真实 MFU 不应超过 100%。若近似计算超过 100%，应优先检查单位、精度、稀疏口径、FLOPs、同步计时和 Token 数，而不是声称 GPU 突破理论峰值。

### 为什么 Prefill 不是直接把 Decode MFU 乘 541

Prefill 的分子确实包含 541 个 Prompt Token，但分母必须使用本次 TTFT，不能直接沿用 Decode 的时间口径：

```text
Prefill MFU ≈ (2N × 541 / 0.108394566) / (80.18 × 10^12)
            ≈ 50.1%
```

Prefill 的有效吞吐约为 `4991 tokens/s`，是 Decode 的约 `177.1` 倍，而不是 541 倍。原因在于 541 个 Token 的 Prefill 用了约 0.1084 秒，而 Decode 每个 Token 平均约 0.0355 秒，两者并行形态和计时边界不同。

这些数值仍是 `2N` 与 TTFT 的粗估：Embedding 查表不是完整矩阵乘，Attention 等计算也未被逐项精确计入。它们适合理解数量级，不作为精确硬件验收值。

### 用显存带宽交叉检查 Decode

4B BF16 权重约为 `8.045 GB`。若近似为每个 Decode Token 读取一遍权重：

```text
权重读取吞吐 ≈ 8.045 GB × 28.181974
             ≈ 226.7 GB/s
```

约为 `504.2 GB/s` 理论带宽的 45%。这不是 profiler 实测 HBM 带宽，但足以说明当前单请求 Decode 更应关注权重搬运和 kernel 开销，而不是只追求计算峰值。

> Prefill 更接近大规模并行矩阵计算；Decode 逐 Token 串行生成，通常更受带宽限制。MFU 与 nvidia-smi 的 GPU Util 也不是同一个指标。

## 十八、12 月 1 日：vLLM 离线阅读安排

明天安排为不依赖 AI 额度的阅读日，只读与当前 S0 直接相关的内容，不提前展开 SGLang、分布式和生产 Serving。

按目录与索引寻找：

```text
KV Cache / PagedAttention
Continuous Batching / Scheduler
Prefill / Decode
```

用 90～120 分钟完成：

1. 浏览目录，定位相关章节；
2. 精读 KV Cache 与 PagedAttention，理解显存浪费、分页管理及管理成本；
3. 阅读 Continuous Batching，理解整卡吞吐、算术强度与单请求延迟之间的关系；
4. 写一页阅读卡片，记录它解决的问题、对 TTFT / TPOT / tokens/s / 显存的影响、与当前 HF 基线保持一致的测量条件，以及三个未读懂的问题。

明天只阅读和记录，不新增 benchmark，也不要求整理成公开文章。12 月 2 日额度重置后，再带着问题回到学习主线。

## 十九、当前状态

```text
S0-A：测量脚本与统计口径：done
S0-B：0.6B / 4B 短长 Prompt 对照：done
S0-C：Model V3 / Qwen2.5-0.5B 同口径基线：done
S0-D：Roofline / MFU / P50/P95 / 参数与激活参数口径：in_progress
S0-E：Mini MoE / MLA / MTP 接入同口径基线：pending
S1-A：S0-D 收尾后开始
```

S0-D 已覆盖 Host / Device、Roofline、profiler、P50 / P95、环境慢段和 MFU 粗估口径；仍需收尾总参数 / 激活参数的统一解释，并保留小样本和环境波动的边界。S0 整体仍未收官，Mini MoE / MLA / MTP 实现后必须重新接入同一套性能基线。
