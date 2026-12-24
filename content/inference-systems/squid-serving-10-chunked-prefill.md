+++
title = "手搓推理系统 10：Token 预算与 Chunked Prefill——把长 Prompt 拆进调度步"
slug = "squid-serving-10-chunked-prefill"
date = 2026-12-24T13:59:54+08:00
lastmod = 2026-12-24
draft = false
tags = ["LLM", "Squid-Serving", "推理系统", "Continuous Batching", "Chunked Prefill", "Scheduler", "手搓推理系统"]
summary = "在 Continuous Runner 中实现活跃请求上限、每步输入 Token 预算和 Chunked Prefill：长 Prompt 分块累积 KV，中间块不采样，最后一块才产生首 Token，并可与活跃 Decode 交替调度。121 项全量回归通过；真实 Qwen 中整段 / 分块输出与 KV 一致，整段 5 次 Forward、分块 8 次，单次 Forward 最大新增输入从 5 降到 2，长请求首 Token 推迟两个调度步。实际 GPU 显存和吞吐性能留到 S2-9。"
[cover]
    image = "covers/squid-serving-10-chunked-prefill.jpg"
    alt = "手搓推理系统 10：Token 预算与 Chunked Prefill——把长 Prompt 拆进调度步"
    hiddenInList = true
    hiddenInSingle = true
+++

> 这是「手搓推理系统」的第 10 篇。
>
> Continuous Batching 已能动态加入请求。下一步要回答：当长 Prompt 一次 Prefill 很重时，Scheduler 能否限制每步计算量，同时让已有请求继续 Decode？

[第 09 篇](/inference-systems/squid-serving-09-continuous-runner-runtime/)收官了 S2-0～5 与 S2-6A/B/C。本篇进入 S2-6D，目标是调度预算与 Chunked Prefill，而不是继续做新的输出接口。

## 一、先限制活跃请求数

现有 `max_batch_size` 已能限制 Batch 位置，但缺少明确的行为轨迹。新增测试让 A、B、C 同时在 step 0 到达，且 `max_batch_size=2`：

```text
step 0：只 Prefill A、B，C 等待
step 1～2：A、B Decode，C 仍等待
step 2：A 完成并释放位置
step 3：C Prefill 并加入 B
```

三者输出保持正确，C 必须等 A 退出后才准入。这个基线说明“请求已到达”和“请求已进入执行 Batch”是两件事。

## 二、Token 预算限制的是模型输入量

新增 `max_tokens_per_step`，定义为一次调度步内实际送入模型 Forward 的输入 Token 总数：

```text
Prefill：输入 Prompt 的 Token 数
Decode：参与本步 Decode 的请求行数
新 Batch 不执行真实 Decode 的事件：0
```

`ContinuousScheduleEvent` 增加 `input_tokens`，因此每一步的真实消耗可以从事件轨迹求和，而不是靠估算生成 Token 数。

初始 Batch 按预算选择准入请求；运行途中采用保守预留：

```text
此前 Prefill 已用量
+ 候选 Prompt 长度
+ 合并后的 Decode 行数
<= max_tokens_per_step
```

候选首 Token 后已经完成时，实际 Decode 消耗会小于预留。FIFO 队首放不下时不越过它选择后续短请求。

这套预算是输入 Token 数限制，不等同于精确 FLOPs、耗时或显存预算；不同历史长度的 Decode 成本仍可能不同。

## 三、Chunked Prefill：分段读完，再开始回答

普通 Prefill 一次输入完整 Prompt，得到全量 KV 后采样首 Token。Chunked Prefill 则把长 Prompt 拆块：

```text
Prompt：A B C D E F G H
chunk_size = 3

A B C → KV 覆盖 3，不采样
D E F → 接上旧 KV，覆盖 6，不采样
G H   → 接上旧 KV，覆盖 8，采样首 Token
```

每块必须携带此前 `past_kv`，位置偏移分别为 0、3、6。中间块虽然也有 logits，但模型还没有读完 Prompt，不能提前回答。

新增 `start_chunked_batch_step()` 先独立验证这一机制。FakeModel 对 chunk size 1、2、3、4、6 逐项对照整段 Prefill，检查：

- 首 Token 相同；
- 中间块没有额外采样；
- Forward 次数为 `ceil(T / chunk_size)`；
- 最终位置等于输入长度；
- KV 与整段 Prefill 一致。

真实 Qwen 使用 `[13, 14, 15, 16, 17]`、chunk size 2：

```text
full_generated=[18]
chunked_generated=[18]
full_calls=1
chunked_calls=3
max_kv_diff=0.000244140625
Real Qwen chunked prefill matches full prefill
```

这证明数学与模型执行机制成立，但还没有跨调度步保存进度。

## 四、把分块进度接入 Runner

新增 `ContinuousPrefillProgress` 保存：

```text
request
input_ids
next_index
past_kv
```

空闲 Batch 遇到超过预算的长 Prompt 时，不再直接报错，而是每个调度步推进一块。前两块只产生 Prefill 事件，没有 Token 事件；最后一块完成后才构造 BatchStepState、采样首 Token并进入 Finish 检查。

取消分块中的请求时，取消逻辑会：

```text
丢弃 chunked_prefill 进度引用
→ 从 waiting 删除请求
→ 保留已计算 KV 和 next_index 作为取消结果
→ 通过 drain_finished 移交外部
```

定向测试验证取消后 `next_index=2`、没有生成 Token、没有额外 Forward，Runner 不再持有等待请求或分块进度。

## 五、与活跃 Decode 交替执行

真正的调度价值在于：长 Prompt 分块时，已有请求不能停下来等待。

运行途中若普通“整段 Prefill + 合并 Decode”超过预算，Runner 改为分块，并为旧 Batch Decode 和可能的新请求 Decode 预留位置。每个调度步最多推进一个分块，随后继续本步 Decode。

测试场景中，A 正在生成，B 的 5 个 Prompt Token 被拆成 `2 + 2 + 1`：

```text
step 1：B 第一块 + A Decode
step 2：B 第二块 + A Decode
step 3：B 最后一块，产生首 Token，再与 A 共享 Decode
step 4：B 继续 Decode
```

A 的 Token 步为 `[0, 1, 2, 3]`，没有因 B 的 Prefill 出现空档；每步输入 Token 都不超过预算 4。B 只在最后一块完成后产生首 Token。

期间测试还暴露一个期望错误：FakeModel 的 Token 是模 16 循环，因此输入 15 的下一个 Token 是 0，不是 16。修正期望后，执行轨迹与 KV 状态均通过。

## 六、真实 Qwen 三路径对照

新增 `scripts/smoke_continuous_chunked.py`，比较：

```text
A/B 独立串行生成
A/B 整段 Prefill 的 Continuous Runner
A/B Chunked Prefill + Token 预算的 Continuous Runner
```

两条 Runner 路径的 Token IDs、计算数量、结束原因和去 Padding 后 KV 均与串行一致。

真实调度结果：

```text
full_calls=5
chunked_calls=8
full_max_input=5
chunked_max_input=2
full_steps={'A': [0, 1, 2, 3], 'B': [1, 1, 2]}
chunked_steps={'A': [0, 1, 2, 3], 'B': [3, 3, 4]}
Real Qwen continuous chunked prefill matches baselines
```

这组数字说明：

- 单次 Forward 最大新增输入从 5 降到 2；
- A 的 Decode 节奏不变；
- B 首 Token 比整段路径晚两个调度步；
- 分块总 Forward 从 5 增至 8。

因此 Chunked Prefill 优化的是调度弹性和单次输入规模，不是无条件加速。`max_forward_input_tokens` 只是形状指标，不能冒充实际显存峰值。

## 七、测试文件拆分与最终回归

阶段中间将两个超过千行的测试文件机械拆分为核心 Runner、Join、Cancel、Events、Worker、HTTP Batch / Continuous / Session Cache 和公共 Support。拆分后收集与全量均为 117 项，最大测试文件降至 748 行；随后继续加入预算与分块用例。

S2-6D 最终全量：

```text
121 passed in 11.12s
```

功能覆盖包括活跃请求上限、Token 预算、整段基线、跨 Step 分块、Decode 交替、分块中取消和真实 Qwen 三路径对照。

## 八、当前边界与下一步

S2-6A～D 至此全部验收，S2-6 子阶段完成；S2 主里程碑仍未完成，下一步进入 S2-7 Paged KV 与 Block Manager。

仍需保留的边界：

- 当前 Chunked Prefill 是单请求进度与连续 KV 实现；
- 初始整段组批仍有输入等长限制；
- Continuous 已有 Session KV 复用、预算、LRU / 内存压力和容量准入归 S2-7；
- 实际 GPU 显存峰值、墙钟 TTFT / TPOT、吞吐和完整负载曲线归 S2-9；
- 本阶段结果不宣称生产级性能或严格 Batch Invariance。

> **把长 Prompt 拆小，不是为了少算，而是为了让它能和其他请求一起被调度。**
