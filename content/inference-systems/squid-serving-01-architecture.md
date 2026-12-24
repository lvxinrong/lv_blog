+++
title = "手搓推理系统 01：第一版推理引擎架构设计"
slug = "squid-serving-01-architecture"
date = 2026-12-14T20:13:20+08:00
lastmod = 2026-12-24
draft = false
tags = ["LLM", "Squid-Serving", "推理系统", "架构设计", "KV Cache", "手搓推理系统"]
summary = "从手绘草图到静态模块图与正常数据流图，拆开网关、调度、执行、资源四层职责，明确多轮 Session、batch=1、Prefill / Decode、SSE 与 SessionCommit 的第一版边界。正文保留设计原稿，后续追加 T01～T10 红队验收映射；2026-12-24 十项用例已全部验收，覆盖停止边界、Session 重算、KV 复用 / 裁剪 / 失效、排队缓存失效和输入超预算。"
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

---

## 八、红队审查意见与实现对照清单 {#red-team-review}

> 2026-12-14 · GPT 红队独立审查。原稿保留，以下是对设计的静态推演。R01～R07 是审查意见，T01～T10 是建议用例，均待实现验证。

**四层架构可以作为 V1 的施工基线。** 在单进程、单设备、batch=1、FIFO、非抢占的约束下，Scheduler 负责请求级调度，Worker 持有本次生成的 Decode 循环。每一步采样后都把控制权交回 Scheduler，在这一版没有必要。

先用一个问题检验多轮对话的设计。假设上一轮刚结束，所有 KV 都丢了，只剩已经提交的会话历史。下一轮还能不能构造正确的输入？等这条完整重算路径走通，再拿它检验缓存复用到底跳过了哪些计算。

### R01｜缓存里有多少，本轮能用多少（§4.1～4.2）

对 §4.1 的定义有一处修正。读出 SessionSnapshot 时，新一轮 Prompt 还没构造好，快照只能说明已有 KV 覆盖了多少个 Token。本轮能复用多少，要等完整的 Token IDs 出来才能判断。

```text
已有 KV 覆盖    A B C D E F
本轮完整输入    A B C X E F G H
```

| 计数 | 含义 | 本例 |
| --- | --- | --- |
| `cached_token_count` | 已有 KV 实际覆盖的长度 | 6 |
| `matched_token_count` | 从位置 0 开始连续匹配的长度 | 3 |
| `reused_token_count` | 本轮实际跳过计算的长度 | 整段失配回退时为 0，支持精确前缀截取时可为 3 |

建议由 `cache_ref` 指向的元数据保留 KV 对应的真实 Token IDs。即使末尾的 E、F 相同，它们在旧序列中也看过 D。不能把这段后缀直接拼回新序列。V1 先采用整段校验，失配就完整重算。

### R02｜采样走到了哪里，Forward 又走到了哪里（§4.4～4.6）

这是我最希望实现时能逐步打印出来的一组状态。假设每步只采样一个 Token，采到 EOS 就停。

| 本次 Forward | 返回的 KV 已覆盖 | 随后采样得到 |
| --- | --- | --- |
| Prefill 输入 A B C | A B C | D |
| Decode 输入 D | A B C D | E |
| Decode 输入 E | A B C D E | F |
| Decode 输入 F | A B C D E F | EOS |

此时模型采样过 EOS，KV 只覆盖前 6 个 Token。对照 `squid-llms/src/squid/generate/engine.py` 的 `generate_stream`，旧实现遇到 EOS 会直接退出，达到长度上限时，若生成器正常耗尽，最后一个普通 Token 还会多做一次 Forward。**仅比较输出文本，发现不了这一步差异。**

建议 Sequence 分开记录 `prompt_token_ids`、`generated_token_ids`、`num_computed_tokens`、`cache_ref` 和 `finish_reason`。V1 从位置 0 连续保留 KV 时，每次 Forward 后都检查：

```text
num_computed_tokens == 当前序列有效 KV 长度（含复用前缀）
```

下一轮重新套用 Chat Template 后，按 R01 校验本轮完整输入，从实际复用长度处截取待计算部分。上一轮采样过的 EOS 是否出现在新输入中，由模板和实际 Token IDs 决定。

### R03｜请求排队期间，缓存引用可能失效（§4.2～4.3）

假设准备请求时已有 2000 个 Token 的 KV，本轮新增 50 个。等排到执行时，旧引用已经失效。Worker 手里若只剩 50 个 Token 和偏移量 2000，无法还原这次输入。

建议 PreparedRequest 保留 `full_input_ids` 或等价的可重建快照。执行前由 KV Cache Manager 校验引用，并保护本次执行正在使用的 KV。确认可复用长度后，再确定 ExecutionRequest 中的 `delta_input_ids` 和 `position_offset`。失效时回退到完整的 2050 个 Token，位置从 0 开始，重新检查资源预算。

第一版可以先用空缓存验证回退路径。排队期间的真实淘汰留到引入淘汰机制时验证。

### R04｜每类状态由谁写（§3.2～3.4）

| 状态 | 建议的写入边界 |
| --- | --- |
| 请求准入、派发、取消意图和终态 | Scheduler 决策，Request / Sequence Manager 提供状态维护接口 |
| 本轮采样结果与实际计算进度 | Worker 在执行期间更新，完成时交回结果 |
| 会话历史与关联的缓存引用 | Session Manager 负责提交 |
| KV 的分配、保留与回收 | KV Cache Manager 自主管理，不能淘汰正在执行的请求所持有的 KV |
| 容量预留与释放 | Memory Budget Manager 维护唯一预算账本 |

同一 Session 的写请求若要串行，保护范围应从**读取快照之前**开始，持续到本轮提交或放弃。只给最终写入加锁，两轮仍可能读到同一份旧历史。

### R05｜新增一个 Token，需要多少峰值显存（§3.4、§4.3）

现有 V4 的 `src/squid/model/v4_qwen3/layers.py` 使用 `torch.cat` 拼接历史与新增的 K、V。已有 4096 个 Token 时，下一步虽然只多保留 1 个 Token，拼接期间旧张量和新张量可能同时存活。

资源预留要区分模型常驻、已持有 KV、尚未使用的预留额度、执行临时空间与安全余量。后续沿用 S0 的测量口径，分别记录逻辑增量和设备峰值，再判断预算是否够用。这里没有实测数字。

### R06｜提交、取消与慢客户端（§4.6）

保留“Session 提交成功后才允许发送成功的 done”这条约定。再区分两个时刻，HTTP 层接收了待发送事件，以及客户端实际收到了数据。如果执行槽要等网络写完才能释放，慢客户端就可能一直占着唯一的执行槽。建议结果完成交接、资源结算后即可归还执行槽，HTTP 层按序发送剩余事件。

接入取消时，由 Scheduler 串行裁决 `RUNNING → CANCELLING` 与 `RUNNING → COMMITTING`。取消先被接受，本轮不提交；提交先被接受，后来的取消返回失败。提交失败不能发送成功的 done。完整竞态测试留到取消机制实现时。

### R07｜第一个 Token 也要判断停止（§4.4～4.5）

Prefill 和 Decode 采样后共用同一套停止判断。首个 Token 可能就是 EOS，也可能已经用完 `max_new_tokens`。图中从首个 Token 通往 Decode 的箭头只在仍需继续生成时成立。

还要区分采样次数与 SSE 文本事件数。一个 Token 可能暂时解不出完整字符，允许本步不发送文本。即使整轮没有任何可见文本，也要能完成停止判断与会话提交，不能依赖最后一条文本事件来触发提交。

### 实现时逐项对照 {#red-team-cases}

以下用例补充第七节。先固定权重、设备、dtype、模板和贪心参数。停止边界可以用指定采样结果的测试桩验证，多轮复用再用真实权重与完整重算对照。勾选时附上测试名、运行条件和实际结果，遇到分歧保留首次分叉的位置。

- [x] **T01 · 首步 EOS（R02、R07）**　`test_first_token_eos_has_no_decode` 验证一次 Prefill、零次 Decode；`test_first_token_eos_http_commits_session_with_single_done` 验证 EOS 不产生可见 Token SSE、只发送一次 done、Session 只提交一次，逻辑 Token 包含 EOS 而 KV 不包含；`test_output_processor_allows_empty_text_and_eos` 覆盖空文本输出。
- [x] **T02 · 长度上限为 1（R02、R07）**　`test_length_one_does_not_run_extra_decode` 验证普通首 Token 只采样一次、只执行一次 Forward，`finish_reason=length`，Prompt 长度为 3 时真实 KV 为 3；HTTP 的 `max_new_tokens=1` 提交路径由 `test_same_session_concurrent_requests_commit_both_turns` 保留证据。
- [x] **T03 · 关闭跨轮复用（R01、R03）**　`test_missing_cache_returns_full_input` 覆盖无 KV 时完整输入；2026-12-24 重跑 `scripts/smoke_session_recompute.py`，40 个 Prompt Token 生成 16 个 Token，与独立串行基线逐项一致，`num_computed_tokens=55`、真实 KV 为 55。
- [x] **T04 · 开启跨轮复用（R01、R02）**　2026-12-24 `scripts/smoke_session_cache_reuse.py` 使用与 T03 相同历史，第一轮 23 个 Token 进入 KV，第二轮复用 23、增量计算 17；复用与完整重算的 16 个输出 Token IDs 完全一致，两条路径计算数量和真实 KV 均为 55，无输出分歧。
- [x] **T05 · 前缀中间变化（R01）**　`test_prefix_mismatch_fallback_matches_full_recompute` 将旧前缀中间 Token 从 3 改为 9，验证整段旧 KV 失效、`reused_token_count=0`、位置回到 0；回退路径与独立完整重算的 Token、计算数量、KV 和 Forward 输入 / 偏移完全一致。
- [x] **T06 · 历史裁剪（R01）**　2026-12-24 新增并运行 `scripts/smoke_session_history_trim.py`：删除最早一轮 user / assistant，以剩余两轮消息构造 33 个 Prompt Token，从位置 0 完整 Prefill；16 个输出 Token 与独立串行基线完全一致，计算数量和真实 KV 均为 48。
- [x] **T07 · 末 Token 尚未进入 KV（R02）**　`test_reuse_only_computed_prefix` 验证逻辑历史中的末 Token 15 尚未进入 KV，下一轮必须连同新输入补算；真实复用 Smoke 中第一轮采样 8 个 Token 但只缓存 23 个，第二轮 40 个完整输入按 23 + 17 拆分，未漏算或重复。
- [x] **T08 · 输入超预算（R04、R05）**　`test_over_budget_request_is_failed_and_not_committed` 验证新请求输入本身超预算时返回 503、记 FAILED 且不提交；`test_over_budget_existing_session_preserves_history_and_ledger` 验证已有 Session 第二轮完整输入超预算时，已提交历史与旧 KV 对象保持不变；两项均检查无活动预留泄漏，另有 MemoryBudgetManager 拒绝与异常释放回归。2026-12-24 定向 `4 passed in 1.46s`。
- [x] **T09 · 两个 Session 交替执行（R04）**　`test_two_sessions_keep_history_and_cache_isolated` 按 A1、B1、A2、B2 准备请求，分别断言完整独立历史，并验证相同 Token IDs 下仍取得各自 `past_kv`，没有跨 Session 复用。
- [x] **T10 · 收到 done 立即追问（R06）**　`test_committed_history_is_used_in_next_turn` 验证下一轮读取完整问答；`test_same_session_concurrent_requests_commit_both_turns` 在 HTTP done 返回后继续请求，验证历史已提交且只追加一次。

**2026-12-24 · S2-0 / S2-1 验收记录**　上述 T01 / T02 / T03 / T09 / T10 及相邻输出、缓存证据共 8 项定向测试，`8 passed in 1.44s`。真实 `smoke_session_recompute.py` 与 `smoke_session_cache_reuse.py` 均通过：复用 23 个 Token、增量输入 17 个，复用与完整重算的 16 个输出 Token IDs 完全一致，两条路径计算数量和真实 KV 均为 55。

**2026-12-24 · S2-2 验收记录**　T04～T07 已完成逐项映射。前缀失配与复用相关 4 项定向测试 `4 passed in 0.43s`；真实历史裁剪 Smoke 的 33 个 Prompt Token 与独立基线输出一致，计算数量和 KV 均为 48；`test_cache_invalidated_while_waiting_recomputes_full_input` 以真实 FIFO 等待和排队删除 KV 验证执行时完整重算，`1 passed in 0.95s`。

**2026-12-24 · S2-4 验收记录**　T08 新请求与已有 Session 超预算路径、历史 / KV 不变和预算不泄漏共 4 项定向测试，`4 passed in 1.46s`；TTL 主动巡检及既有生命周期 4 项测试 `4 passed in 0.02s`；全量 `110 passed in 10.28s`。至此 T01～T10 全部完成验收，LRU / 内存压力 / Continuous 容量准入已明确移交 S2-7 C，不再作为未映射红队用例或 S2-4 的开放式尾巴。

**与实现导图的口径差异。** 审查当天，[实现导图](/roadmap/#mini-vllm) 仍将多轮 Session 放在首版之后。按本文第二节，多轮对话属于 V1 验收范围。施工时可以先跑独立请求，再验收多轮完整重算，最后打开跨轮 KV 复用。三步各自留下证据。
