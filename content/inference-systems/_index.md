+++
title = "手搓推理系统"
description = "从一次 Generate，到请求调度、KV 管理、前缀复用与异构设备池；记录 Squid-Serving 的设计、实现、实验与验收"
columnKind = "serial"
status = "ongoing"
featured = 2
+++

> 从一次 Generate，到请求调度、KV 管理、前缀复用与异构设备池；记录 Squid-Serving 推理系统的设计、实现、实验与验收。

**这里讨论的是 LLM Inference / Serving，不是 Chain-of-Thought 或逻辑推理能力。**

**当前状态：连载中。** 已发布[第 01 篇：第一版推理引擎架构设计](/inference-systems/squid-serving-01-architecture/)、[第 02 篇：第一条 HTTP SSE](/inference-systems/squid-serving-02-first-sse/)、[第 03 篇：请求状态机与 TTL 惰性淘汰](/inference-systems/squid-serving-03-request-state-ttl/)、[第 04 篇：重读一次请求的生命周期](/inference-systems/squid-serving-04-request-path-review/)、[第 05 篇：第一次静态 Batch](/inference-systems/squid-serving-05-static-batch/)、[第 06 篇：变长 Batch 的第一块拼图](/inference-systems/squid-serving-06-variable-batch-padding/)、[第 07 篇：Batch HTTP](/inference-systems/squid-serving-07-batch-http/)、[第 08 篇：单步执行与动态加入](/inference-systems/squid-serving-08-continuous-batch-step/)、[第 09 篇：Continuous Runner 动态化](/inference-systems/squid-serving-09-continuous-runner-runtime/)、[第 10 篇：Token 预算与 Chunked Prefill](/inference-systems/squid-serving-10-chunked-prefill/)和[第 11 篇：Block Manager 与 Paged KV](/inference-systems/squid-serving-11-paged-kv-block-manager/)。S2-0～6 已验收，S2-7 施工中；Block / Paged KV 8 项定向通过，真实 Qwen 单请求与 Chunked Prefill Smoke 已验证，Continuous Runner 接入待做。Squid-Serving 最近一次全量 129 项通过，Qwen3 定向 11 项通过；完整 GPU 性能验收仍未完成。

{{< series_status >}}

## 与「手搓 LLM」连载的边界

并列系列，各管一段：

- [手搓 LLM](/llm/) 继续负责：模型结构；数据、训练与后训练；模型能力与评估。
- 手搓推理系统负责：Squid-Serving 主干；Prefill / Decode；KV Cache 与 Paged KV；Continuous Batching；Radix 前缀复用；模型执行与流式输出；推理性能测量；后续异构设备池路由与容量规划。

模型能力复用 squid-llms，不复制第三份模型实现；推理系统的设计、实现与验收证据记在本系列。

**已有内容不迁移**：vLLM / SGLang 读书笔记仍属[读书笔记](/reading/)；DeepInfer / vLLM / SGLang 源码阅读仍属[源码图谱](/source/)；S0 及此前模型、训练、评估笔记仍属[手搓 LLM](/llm/)。只有未来真正围绕 Squid-Serving 设计、实现和实验的新文章，才进入本系列。

## 施工范围与当前状态

| 主题 | 对应路线图 | 状态 |
| --- | --- | --- |
| [Squid-Serving 第一版架构设计](/inference-systems/squid-serving-01-architecture/) | 第三阶段主干实践 | 设计稿已完成 |
| [Squid-Serving 最小生成、Session 与 KV 复用](/inference-systems/squid-serving-02-first-sse/) | 第三阶段主干实践 | 已跑通 HTTP SSE、跨轮 KV 复用、单槽 FIFO、KV 预算与手动淘汰重算 |
| [Squid-Serving 请求状态与 TTL 生命周期](/inference-systems/squid-serving-03-request-state-ttl/) | 第三阶段主干实践 | 已跑通请求终态、TTL 自动过期、预算释放与完整重算、客户端取消与 SSE 背压 |
| [Squid-Serving 请求链路复习](/inference-systems/squid-serving-04-request-path-review/) | 第三阶段主干实践 | 单请求主干首轮复习完成；65 项回归基线 |
| [Squid-Serving 静态 Batch 最小实验](/inference-systems/squid-serving-05-static-batch/) | 第三阶段主干实践 | 等长静态 Batch 基线已闭环；全量 79 项通过 |
| [Squid-Serving 变长 Batch 基础](/inference-systems/squid-serving-06-variable-batch-padding/) | 第三阶段主干实践 | 不同历史长度与新增输入长度均已接入 Executor；全量 81 项 |
| [Squid-Serving Batch HTTP](/inference-systems/squid-serving-07-batch-http/) | 第三阶段主干实践 | JSON 接口、真实两轮请求与异常无副作用已闭环；全量 85 项 |
| [Squid-Serving 单步执行与动态加入](/inference-systems/squid-serving-08-continuous-batch-step/) | 第三阶段主干实践 | 调度轨迹、手工 / 自动动态加入与真实 Qwen 对照均已通过；全量 87 项，运行时改造见第 09 篇 |
| [Squid-Serving Continuous Runner 动态化](/inference-systems/squid-serving-09-continuous-runner-runtime/) | 第三阶段主干实践 | 动态运行时、有界输出、断连取消及真实 Qwen 单请求 / 双客户端 HTTP SSE 均已通过；S2-0～5 与 S2-6A/B/C 已验收，全量 114 项 |
| [Squid-Serving Token 预算与 Chunked Prefill](/inference-systems/squid-serving-10-chunked-prefill/) | 第三阶段主干实践 | 活跃上限、Token 预算、跨 Step 分块与 Decode 交替已验收；真实 Qwen 整段 / 分块一致，全量 121 项 |
| [Squid-Serving Block Manager 与 Paged KV](/inference-systems/squid-serving-11-paged-kv-block-manager/) | 第三阶段主干实践 | S2-7 施工中；Block / Paged KV 8 项定向通过，真实 Qwen 单请求与 Chunked Prefill Smoke 已验证，Continuous Runner 接入待做 |
| Continuous Batching 与 Radix 前缀复用 | 第三阶段主干实践内部迭代 | Continuous Batching 已验收，Radix 前缀复用待开展 |
| 长上下文与高效注意力架构 | 第三阶段 [S4](/roadmap/#s3-long-context) · [S4-0](/roadmap/#s4-0)～[S4-9](/roadmap/#s4-9) | 规划中 |
| 单机多卡、跨机切分与专家并行 | 第三阶段 [S6](/roadmap/#s5-fabric)～[S7](/roadmap/#s6) | 规划中 |
| 双机 Serving、KV 传输与故障切流 | 第三阶段 [S8-A](/roadmap/#s7-cluster) | 规划中 |
| 异构单卡适配、约 27B 单卡验收与后端内多卡复验 | 第三阶段 S8 · [H1～H5](/roadmap/#h1) | 规划中 |
| 设备池请求级路由与容量规划 | 第三阶段 S8 · [P1～P6](/roadmap/#p1) | 规划中 |

施工顺序以[实现导图](/roadmap/)为准；本系列笔记只在对应设计、实现或实验真实产生材料后开始写，不提前占坑、不伪造篇数。路线图状态不在发布设计或最小实现笔记时自动升级。
