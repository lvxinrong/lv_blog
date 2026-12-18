+++
title = "手搓推理系统"
description = "从一次 Generate，到请求调度、KV 管理、前缀复用与异构设备池；记录 Squid-Serving 的设计、实现、实验与验收"
columnKind = "serial"
status = "ongoing"
featured = 2
+++

> 从一次 Generate，到请求调度、KV 管理、前缀复用与异构设备池；记录 Squid-Serving 推理系统的设计、实现、实验与验收。

**这里讨论的是 LLM Inference / Serving，不是 Chain-of-Thought 或逻辑推理能力。**

**当前状态：连载中。** 已发布[第 01 篇：第一版推理引擎架构设计](/inference-systems/squid-serving-01-architecture/)、[第 02 篇：第一条 HTTP SSE](/inference-systems/squid-serving-02-first-sse/)、[第 03 篇：请求状态机与 TTL 惰性淘汰](/inference-systems/squid-serving-03-request-state-ttl/)、[第 04 篇：重读一次请求的生命周期](/inference-systems/squid-serving-04-request-path-review/)和[第 05 篇：第一次静态 Batch](/inference-systems/squid-serving-05-static-batch/)。当前已跑通真实 Qwen3-0.6B 的 HTTP SSE、多轮 Session、跨轮 KV 复用、FIFO 与请求终态、KV 预算、TTL 自动过期、客户端取消、SSE 背压及排队与生成超时。进入 COMMITTING 后，超时不再取消提交。独立静态 Batch 路径已用真实模型验证 B=2 共享 Prefill 与固定长度 Decode，最近一次全量回归 69 项通过。新增 FakeModel 逐行 EOS 后，定向测试 5 项通过，尚未重跑全量。真实模型逐行 EOS、Session 组批、变长 Batch、Batch 接入 HTTP、后台主动淘汰、Continuous Batching 和性能验收仍待完成。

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
| [Squid-Serving 静态 Batch 最小实验](/inference-systems/squid-serving-05-static-batch/) | 第三阶段主干实践 | 真实模型 B=2 固定长度与 FakeModel 逐行 EOS 已验证。最近全量 69 项、随后定向 5 项通过，真实模型逐行 EOS、Session 组批与 HTTP 接入待验 |
| Prefill / Decode、KV Cache 与 Paged KV | 第三阶段 S0～S9 与主干实践 | 规划中 |
| Continuous Batching 与 Radix 前缀复用 | 第三阶段主干实践内部迭代 | 规划中 |
| 单机多卡、跨机切分与专家并行 | 第三阶段 [S5](/roadmap/#s5-fabric)～[S6](/roadmap/#s6) | 规划中 |
| 双机 Serving、KV 传输与故障切流 | 第三阶段 [S7-A](/roadmap/#s7-cluster) | 规划中 |
| 异构单卡适配、约 27B 单卡验收与后端内多卡复验 | 第三阶段 S7 · [H1～H5](/roadmap/#h1) | 规划中 |
| 设备池请求级路由与容量规划 | 第三阶段 S7 · [P1～P6](/roadmap/#p1) | 规划中 |

施工顺序以[实现导图](/roadmap/)为准；本系列笔记只在对应设计、实现或实验真实产生材料后开始写，不提前占坑、不伪造篇数。路线图状态不在发布设计或最小实现笔记时自动升级。
