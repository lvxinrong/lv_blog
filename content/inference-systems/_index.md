+++
title = "手搓推理系统"
description = "从一次 Generate，到请求调度、KV 管理、前缀复用与异构设备池；记录 Squid-Serving 的设计、实现、实验与验收"
columnKind = "serial"
status = "planning"
featured = 2
+++

> 从一次 Generate，到请求调度、KV 管理、前缀复用与异构设备池；记录 Squid-Serving 推理系统的设计、实现、实验与验收。

**这里讨论的是 LLM Inference / Serving，不是 Chain-of-Thought 或逻辑推理能力。**

**当前状态：筹备中。** Squid-Serving 独立仓库已建立并同步本地，但当前为空白工程：尚无实现代码、测试或验收结果；本系列也尚无已发布的实践笔记。以下范围是规划，不是已完成事实。

{{< series_status >}}

## 与「手搓 LLM」连载的边界

并列系列，各管一段：

- [手搓 LLM](/llm/) 继续负责：模型结构；数据、训练与后训练；模型能力与评估。
- 手搓推理系统负责：Squid-Serving 主干；Prefill / Decode；KV Cache 与 Paged KV；Continuous Batching；Radix 前缀复用；模型执行与流式输出；推理性能测量；后续异构设备池路由与容量规划。

模型能力复用 squid-llms，不复制第三份模型实现；推理系统的设计、实现与验收证据记在本系列。

**已有内容不迁移**：vLLM / SGLang 读书笔记仍属[读书笔记](/reading/)；DeepInfer / vLLM / SGLang 源码阅读仍属[源码图谱](/source/)；S0 及此前模型、训练、评估笔记仍属[手搓 LLM](/llm/)。只有未来真正围绕 Squid-Serving 设计、实现和实验的新文章，才进入本系列。

## 规划范围（均未启动）

| 主题 | 对应路线图 | 状态 |
| --- | --- | --- |
| Squid-Serving 主干与单请求基线 | 第三阶段主干实践 | 规划中 |
| Prefill / Decode、KV Cache 与 Paged KV | 第三阶段 S0～S9 与主干实践 | 规划中 |
| Continuous Batching 与 Radix 前缀复用 | 第三阶段主干实践内部迭代 | 规划中 |
| 异构单卡适配与约 27B 单卡验收 | 第四阶段 | 规划中 |
| 设备池请求级路由与容量规划 | 第五阶段 | 规划中 |

施工顺序以[实现导图](/roadmap/)为准；本系列笔记只在对应施工真实产生证据后开始写，不提前占坑、不伪造篇数。