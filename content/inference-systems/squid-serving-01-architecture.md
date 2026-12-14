+++
title = "手搓推理系统 01：第一版推理引擎架构设计"
slug = "squid-serving-01-architecture"
date = 2026-12-14T20:13:20+08:00
lastmod = 2026-12-14
draft = false
tags = ["LLM", "Squid-Serving", "推理系统", "架构设计", "KV Cache", "手搓推理系统"]
summary = "从手绘草图到静态模块图与正常数据流图，拆开网关、调度、执行、资源四层职责，明确多轮 Session、batch=1、Prefill / Decode、SSE 与 SessionCommit 的第一版边界。本文只完成架构设计，尚无推理引擎实现、测试或性能结论。"
[cover]
    image = "covers/squid-serving-01-architecture.jpg"
    alt = "手搓推理系统 01：第一版推理引擎架构设计"
    hiddenInList = true
    hiddenInSingle = true
+++

> 这是「手搓推理系统」的第 01 篇。
>
> 今天没有写推理引擎的实现代码，也没有测试和性能数字。完成的是第一版架构设计，以及一张正常请求的数据流向图。

[第 00 篇](/inference-systems/squid-serving-00-runtime/)最后，我给自己留过一句约束：

> 不是先画一张巨大的架构图，再用几个月填满它。

今天图真的画出来以后，我必须承认：**它并不小。**

所以这篇文章除了记录两张图，还要回答一个更重要的问题：怎样让这张图成为施工地图，而不是一份看起来完整、实际上无从下手的愿望清单。

答案有两个：

1. 图中的模块是逻辑职责，不是独立服务，也不要求第一版都发展成复杂子系统。
2. 第一版仍然只跑最小主链：单进程、单模型、单设备、batch=1，先完成多轮请求的正常生成闭环。

## 一、第一版草图为什么越画越乱

最开始，我只有几个很直观的块：

```text
HTTP API
→ 请求排队
→ KV Cache 预分配
→ 进入批次
→ Prefill / Decode
→ 流式输出
```

它不能算错，但很快暴露了问题：多轮 Session 在哪里？谁拥有 KV Cache？Prefill 是否每轮都执行？请求结束以后，历史、Cache 和执行槽分别怎么办？

于是我开始往图里补内容。补着补着，一张图里同时出现了：

- 系统有哪些模块；
- 请求先后经过哪些模块；
- Token 怎样循环生成；
- Session 和 Cache 怎样存活。

图越来越复杂，我却越来越难看懂它。

当时的原话是：

> 我觉得设计的过于粗糙了，又想包含模块，又想表达数据流向，我要拆开。

真正的问题不是粗，而是**把多种视图混在了一张图里**。

这次最终拆成两张：

- **静态模块图**：系统有哪些职责，分别归属于哪一层；
- **数据流向图**：一轮正常请求中，数据被谁转换成什么，最后流向哪里。

请求取消、异常、Cache 淘汰和资源释放等完整生命周期，不再硬塞进这两张图，留给后面的实现与专项验证。

## 二、先锁定第一版边界

这次设计基于以下约束：

```text
单 Python 进程
单模型、单设备、固定 dtype
batch=1
FIFO 调度
HTTP + SSE
多轮 Session 是前置条件
先以贪心生成建立正确性基线
```

这里的“纯 Python”指 HTTP、调度、会话、Cache 和请求状态都由 Python 组织，模型计算仍然交给 PyTorch。

图中出现多个 Manager、Builder 和 Processor，也不意味着要启动多个进程。第一版里，它们可以只是小类、dataclass 或函数。**先让职责清楚，再决定实现需要几个文件。**

## 三、静态模块图：四层职责与一条横切能力

[![Squid-Serving 第一版静态模块架构图](/inference-systems/squid-serving-01-architecture.png)](/inference-systems/squid-serving-01-architecture.png)

*点击图片可查看原图。*

我把系统分成四层：

| 层次 | 核心职责 |
| --- | --- |
| 网关层 | 接收并校验请求，恢复会话，构造本轮可执行的上下文 |
| 调度层 | 根据策略与资源，决定何时执行、由谁执行、允许预留多少资源 |
| 执行层 | 完成模型计算、采样和输出处理 |
| 资源层 | 管理并分配显存、KV Cache 等有限资源，维护预算与用量账本 |

Observability 横跨所有层，提供日志、指标和健康检查，不夹在 Token 生成主链路里。

再压缩成一句话：

> **网关构造任务，调度做出决策，执行产生结果，资源提供承载与记账。**

### 3.1 网关层：把用户请求变成系统任务

网关层包含：

- `HTTP API / Request Handler`：协议解析、参数校验、SSE 输出和客户端连接管理；
- `Session Manager`：多轮历史、Cache 归属、本轮提交和失效策略；
- `Session Store`：保存 Session 对应的持久状态或进程内状态；
- `Context Builder`：根据本轮输入和 Session 快照，构造统一的模型上下文。

这里最容易混淆的是 Session Manager 与 Context Builder。

Session Manager 负责“这段对话拥有什么”，Context Builder 负责“本轮要送给模型什么”。Context Builder 不直接修改 Session Store，也不管理 KV Cache。

另外，网关层不是在做语义推理。它所谓的“理解请求”，是解析协议、恢复状态、生成系统可执行的输入，不是替模型理解用户意图。

### 3.2 调度层：决定现在执行谁

调度层包含：

- `Scheduler`：请求状态机、准入、取消、背压和执行编排；
- `请求队列管理器`：入队、出队和队列容量等基础操作；
- `Scheduling Policy`：第一版的 FIFO，以及以后可能出现的优先级、公平性策略；
- `Request / Sequence Manager`：管理单次生成过程中的运行状态。

队列管理器可以保留独立职责，但它不成为第二个调度器。**只有 Scheduler 能决定下一个执行谁。**

Session 与 Request / Sequence 也必须分开：

```text
Session：跨请求的多轮状态
Request / Sequence：单次生成过程中的临时状态
```

后者可以记录当前 Token、position、cache_ref、运行状态和停止原因。它不能直接修改 Session 历史。

### 3.3 执行层：把计算和输出拆清楚

执行层包含：

- `Tokenizer / Detokenizer`：文本与 Token 之间的转换；
- `Execution Worker`：接收一个执行请求，编排本次执行并汇报事件；
- `Runtime Model Executor`：运行模型前向计算，产生 Logits；
- `Sampler`：根据 Logits 和采样参数选择 token_id；
- `Output Processor`：停止判断、增量文本处理和输出事件封装。

Worker 与 Model Executor 的边界是：

> **Worker 编排一次执行，Model Executor 只负责模型计算。**

Sampler 与 Output Processor 的边界是：

> **Sampler 决定下一个 Token 是谁，Output Processor 决定这个结果怎样对外表达。**

即使第一版先做贪心生成，Sampler 的边界仍然保留。贪心只是采样策略之一，不应该让模型前向计算顺便承担输出处理。

Output Processor 也不直接写 Session Store，SSE 则由 HTTP API 负责。模块之间传递的是明确的 Token、文本和完成事件。

### 3.4 资源层：监控、预算和真实 Cache 不是一回事

资源层包含：

- `Device Resource Monitor`：观察设备与实际显存用量；
- `Memory Budget Manager`：维护容量预算、预留和释放；
- `KV Cache Manager`：管理真实 KV 张量的分配、读写、保留和销毁。

这三个职责不能合并成一句“显存管理”就结束：

```text
Device Resource Monitor：看到了多少
Memory Budget Manager：允许预留多少
KV Cache Manager：实际管理哪些 KV 状态
```

可分配容量只能有一份权威账本，不能 Memory Budget Manager 和 KV Cache Manager 各算各的。监控数据可以用于观测和诊断，但不能直接替代调度所需的预算账本。

## 四、数据流不是一句“请求进入模型”

[![Squid-Serving 已有 Session 的正常请求数据流向图](/inference-systems/squid-serving-01-data-flow.png)](/inference-systems/squid-serving-01-data-flow.png)

*点击图片可查看原图。*

这张图限定在一个很窄的场景：

> **已有 Session 的客户端发起新一轮请求，batch=1，正常生成到 EOS。**

它不包含取消、异常、Cache 淘汰和多请求并发。

整轮请求中，最重要的数据变化是：

```text
GenerationRequest
→ PreparedRequest
→ ExecutionRequest
→ StepResult
→ StreamEvent
→ SessionCommit
```

架构图里的方框是模块，数据流图里的箭头则必须说明：**什么数据被转换成了什么。**

### 4.1 GenerationRequest：用户这一轮要什么

客户端首先提交：

```text
request_id
session_id
用户输入
采样参数
max_new_tokens
```

HTTP API 校验后，Session Manager 从 Session Store 取得 SessionSnapshot，其中包含：

```text
历史信息
cache_ref
cached_token_count
```

`cached_token_count` 表示当前真正可用于复用的 Cache 前缀长度，不是历史消息条数。

### 4.2 PreparedRequest：本轮真正需要计算什么

Context Builder 和 Tokenizer 将本轮请求与 Session 快照转换成 PreparedRequest，核心字段包括：

```text
delta_input_ids
position_offset
cache_ref
采样参数
```

多轮复用 KV Cache 时，旧上下文已经在 Cache 中，本轮只把新增 Token 送入 Prefill。

这里有一条不能省略的前提：**新完整上下文必须与已缓存前缀严格一致**。如果只是逻辑历史相似、Token 前缀却不一致，就不能强行复用，必须重新构造或计算 Cache。

### 4.3 ExecutionRequest：调度之后交给谁执行

PreparedRequest 进入 Scheduler 后，正常路径依次完成：

```text
FIFO 选择请求
→ Memory Budget Manager 返回增量预算的预留结果
→ Request / Sequence Manager 创建 Sequence State
→ Scheduler 输出 ExecutionRequest 给 Execution Worker
```

Scheduler 做编排，Scheduling Policy 做选择，Memory Budget Manager 做资源预算。三者不是同一个决策动作。

### 4.4 Prefill：只做一次

本轮首次计算使用：

```text
delta_input_ids + past_kv
```

Runtime Model Executor 读写 KV Cache，并输出 Logits；Sampler 再选择第一个 token_id。

第一个 Token 有两个去向：

- 交给 Output Processor，尽快形成流式输出；
- 如果尚未结束，作为下一步 Decode 的输入。

因此，Prefill 不是完整生成流程的终点，也不是每次 Decode 都重新执行的阶段。

### 4.5 Decode：每次只向前走一步

后续 Decode 的输入是：

```text
上一个 token_id + past_kv
```

每一步完成：

```text
Runtime Model Executor
→ Logits
→ Sampler
→ 下一个 token_id
```

同时还需要更新：

- Sequence State：追加 Token、推进 position、维护 cache_ref；
- KV Cache：读写本步对应的状态；
- Output Processor：增量 Detokenize、判断停止条件并生成输出事件。

普通 Token 通过 SSE 返回客户端。Scheduler 不必经过每一个 Token 的热路径，它主要接收完成、失败等执行事件。

### 4.6 SessionCommit：最终 done 之前完成提交

EOS 后，Output Processor 形成完成结果，经 Execution Worker 和 Scheduler 交给 Session Manager，构造 SessionCommit：

```text
本轮助手输出
更新后的 cache_ref
cached_token_count
更新后的历史信息
```

正常路径约定为：

```text
普通 Token 可以先流式发送
→ EOS 后提交 Session
→ SessionCommit 写入 Session Store
→ 提交成功后发送最终 done
→ 释放执行槽
```

这样，客户端收到 done 后立刻发起下一轮，读到的就是完整历史。

释放执行槽不等于释放所有 KV。需要留给 Session 复用的 Cache 仍然保留，并继续留在资源账本中。

同一个 Session 的写请求也需要串行，避免两轮请求同时修改同一份历史与 KV Cache。

## 五、这次真正保留下来的模块边界

经过几轮删改，我认为最值得保留的不是图上有多少个框，而是下面五组边界。

**Context Builder / Session Manager**：一个构造本轮上下文，一个拥有多轮会话状态。

**Scheduling Policy / Scheduler**：一个决定选择策略，一个负责整体编排，不让队列和策略各自长成调度器。

**Execution Worker / Runtime Model Executor**：一个负责组织执行，一个只负责模型前向计算。

**Sampler / Output Processor**：一个选择 Token，一个处理停止、文本和输出事件。

**Memory Budget Manager / KV Cache Manager**：一个维护预算，一个管理真实 Cache；Device Resource Monitor 只负责观测。

这些边界以后仍可能被代码推翻或调整，但至少现在，每个模块为什么存在，都能用一句话回答。

## 六、这张图不代表哪些事情已经完成

必须保留这部分，避免把设计稿误读成成果。

截至本文发布：

- 第一版架构和正常数据流已经完成讨论与绘图；
- 尚无 Squid-Serving 推理引擎实现代码；
- 尚无引擎测试、checkpoint、性能基线或验收结果；
- 图中模块名称和职责仍可能在实现中调整。

以下内容也不在第一版实现承诺里：

- Continuous Batching 和运行中动态插入请求；
- Paged KV、Radix 前缀复用；
- 多进程、分布式、集群管理和动态扩缩容；
- 全模型家族兼容；
- 完整的取消、异常、超时和 Cache 淘汰生命周期；
- 生产级性能优化与性能数字。

这张图是一份**逻辑设计基线**，不是一份已验收清单。

## 七、开始写代码后，先验证什么

真正实现时，不一次性填满整张图，先围绕最小主链验证：

1. 单 Session 请求能完成 Prefill、Decode 和 SSE 输出；
2. 第一个 Token 既能流式输出，也能在未结束时进入下一步 Decode；
3. 每一步都更新 Sequence State，Decode 正确读写 KV Cache；
4. 已有 Session 的下一轮只计算新增 Token，且严格校验缓存前缀；
5. EOS / max_new_tokens 能结束生成，最终 done 在 SessionCommit 成功后发送；
6. 同一模型、同一输入、同一解码参数下，与已有串行生成路径对照，结果从哪一个 Token 开始一致或分叉。

通过这些之前，不先谈吞吐，也不先实现 Continuous Batching。

## 结语：图可以复杂，第一行代码必须很小

今天最大的收获，不是画出了一份看起来更专业的架构图，而是经历了一个很实际的修正过程：

```text
想把所有东西画在一张图里
→ 发现读不懂
→ 拆开静态职责与动态数据
→ 再确认第一版到底做什么
```

最后这张图依然复杂，但施工入口反而更清楚了：

```text
单 Session + batch=1
→ Prefill
→ Decode
→ SSE
→ SessionCommit
```

先让这条链真正跑起来，再回来检验这张图。

> **架构设计不是把未来一次画完，而是让下一次修改知道应该落在哪里。**
