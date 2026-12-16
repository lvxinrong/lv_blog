+++
title = "手搓推理系统"
description = "从一次 Generate，到请求调度、KV 管理、前缀复用与异构设备池；记录 Squid-Serving 的设计、实现、实验与验收"
columnKind = "serial"
status = "ongoing"
featured = 2
+++

> 从一次 Generate，到请求调度、KV 管理、前缀复用与异构设备池；记录 Squid-Serving 推理系统的设计、实现、实验与验收。

**这里讨论的是 LLM Inference / Serving，不是 Chain-of-Thought 或逻辑推理能力。**

**当前状态：连载中。** 已发布[第 01 篇：第一版推理引擎架构设计](/inference-systems/squid-serving-01-architecture/)和[第 02 篇：第一条 HTTP SSE](/inference-systems/squid-serving-02-first-sse/)。当前已跑通真实 Qwen3-0.6B 的 HTTP SSE、多轮 Session、跨轮 KV 复用、FIFO 单槽调度、KV 预算与手动淘汰后的完整重算，完成 34 项单元测试和最小并发验证；尚无 Continuous Batching、自动淘汰策略或性能验收结果。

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
| [Squid-Serving 最小生成、Session、FIFO 与 KV 预算](/inference-systems/squid-serving-02-first-sse/) | 第三阶段主干实践 | 已跑通 HTTP SSE、跨轮 KV 复用、单槽 FIFO、KV 预算与手动淘汰重算；自动策略未接入 |
| Prefill / Decode、KV Cache 与 Paged KV | 第三阶段 S0～S9 与主干实践 | 规划中 |
| Continuous Batching 与 Radix 前缀复用 | 第三阶段主干实践内部迭代 | 规划中 |
| 异构单卡适配与约 27B 单卡验收 | 第四阶段 | 规划中 |
| 设备池请求级路由与容量规划 | 第五阶段 | 规划中 |

施工顺序以[实现导图](/roadmap/)为准；本系列笔记只在对应设计、实现或实验真实产生材料后开始写，不提前占坑、不伪造篇数。路线图状态不在发布设计或最小实现笔记时自动升级。
