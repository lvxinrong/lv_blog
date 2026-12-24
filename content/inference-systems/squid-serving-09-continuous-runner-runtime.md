+++
title = "手搓推理系统 09：Continuous Runner 动态化——提交、消费与后台 Worker"
slug = "squid-serving-09-continuous-runner-runtime"
date = 2026-12-23T13:13:06+08:00
lastmod = 2026-12-24
draft = false
tags = ["LLM", "Squid-Serving", "推理系统", "Continuous Batching", "Scheduler", "SSE", "手搓推理系统"]
summary = "把一次性 Continuous Runner 改为可暂停、可复用的动态运行时：支持动态 submit、结果 drain、逐 Token 事件、后台 Worker、取消、每请求有界输出和新 Session HTTP SSE。114 项全量回归通过；真实 Qwen 单请求与双客户端 HTTP 已验证动态加入、共享 Decode、SSE 隔离及 Session / KV 写回，串行基线 10 次 Forward、动态执行 5 次。TCP RST 可经 Writer on_error 及时取消生成，Continuous 超时也已闭环；已有 Session 复用、预算和性能验收仍待完成。"
[cover]
    image = "covers/squid-serving-09-continuous-runner-runtime.jpg"
    alt = "手搓推理系统 09：Continuous Runner 动态化——提交、消费与后台 Worker"
    hiddenInList = true
    hiddenInSingle = true
+++

> 这是「手搓推理系统」的第 09 篇。
>
> 上一篇已经让 C 在真实 Qwen 运行途中加入 A、B，并证明自动 Runner 的 Token、KV 与串行结果一致。本篇继续追问：Runner 能否在运行中接收新请求、及时交出结果，并为 SSE 提供逐 Token 输出？

[第 08 篇](/inference-systems/squid-serving-08-continuous-batch-step/)结束时的自动 Runner 仍是有限实验：构造时传入完整 `requests`，用预设 `arrival_step` 表示到达，一次 `run()` 执行到底。

这带来三个问题：

```text
请求不能由外部在运行途中真实提交
Runner 会持续积累事件和完成结果
外部只能等待最终结果，不能逐 Token 推送
```

本篇的目标不是直接写 HTTP，而是先补齐在线服务需要的运行时接口。

## 一、先分离局部执行下标与全局请求身份

动态提交暴露出一个隐藏限制：旧请求全部结束后，新请求的全局下标不应被迫再从 0 开始，但 `merge` 和 `_remove_finished()` 原先都依赖连续下标。

现在明确：

```text
active_indices：当前 BatchStepState 内的局部位置
context.original_index：Runner 分配的全局请求身份，可以非连续
```

`merge_batch_step_states()` 将全局身份映射为合并后的局部位置；`_remove_finished()` 也先把全局结束名单转换为当前 state 的局部位置，再保存 KV 和过滤活跃行。

新增测试分别覆盖：

- 全局身份 2、5 的 state 合并后，局部活跃位置为 0、1；
- 全局身份 5 的请求结束时，正确定位其局部结果并保留其他活跃行；
- Decode、Finalize 和结果归位不再依赖从 0 开始的连续编号。

这一步是后续“空闲后重新提交”和“完成记录清理”的前提。

## 二、一次性 `run()` 拆成可暂停的 `run_step()`

原先 `run()` 的局部现场全部提升为 Runner 字段：

```text
pending / waiting / state
events / finished / all_results / step
```

`run_step()` 只执行原调度循环的一轮，保存现场并返回本步事件；`run()` 变成不断调用 `run_step()`、直到 `_has_work()` 为假的外壳。

原有事件轨迹和真实结果保持不变，全量回归在纯结构重构后继续通过。

这一变化让外部可以在两次 Step 之间观察现场、提交请求，而不丢失 KV、位置、Mask 或结果对象：

```text
run_step：推进一次调度，保存现场
run：持续调用 run_step，直到当前工作全部完成
```

## 三、`submit()`：请求到达不再依赖预设时间

新的单线程接口由 Runner 分配全局身份，并将请求直接追加到 `waiting`：

```text
submit(request_id, session_id, input_ids, num_tokens)
→ 分配 original_index
→ arrival_step = 当前 step，仅用于记录到达时刻
→ 加入 waiting，下一次 run_step 准入
```

调用 `submit()` 本身就表示请求已经到达，因此不再由调用方预设 `arrival_step`。Runner 也允许以空 `requests` 启动。

定向测试覆盖了两种场景：

```text
A、B 已执行两个 Step
→ 外部提交 C
→ C 在下一 Step Prefill 并加入共享 Decode

A 全部结束、state 回到 None
→ 空闲后提交 B
→ B 运行途中再提交 C
→ 非连续全局身份 1、2 合并
→ C 先退出，B 继续
```

验收结果：

```text
tests/test_continuous_runner.py：5 passed in 0.39s
全量回归：91 passed in 5.39s
```

真实 Qwen Smoke 同样改为空 Runner 启动：先提交 A、B，执行两次 `run_step()`，再调用 `submit()` 提交 C，最后排空剩余工作。结果与预设到达版本完全一致：

```text
auto_request_0_generated=[1096, 374, 264]
auto_request_1_generated=[82, 6, 323, 364]
auto_request_2_generated=[691, 14, 16]
auto_serial_calls=10
auto_runner_calls=5
Automatic continuous runner matches serial Qwen generation
```

这里完成的是**单线程、可复用 Runner 的动态 submit 最小闭环**。此时外部提交仍只能发生在两次 `run_step()` 之间，尚不支持在模型 Forward 期间从另一个线程安全提交。

## 四、完成结果需要移交，而不是留在 Runner

长生命周期 Runner 不能把 `events / results / requests` 当成无限增长的历史数据库。新增两个消费接口：

```text
drain_finished()
→ 返回完成请求的 context + result
→ 删除 finished / all_results / requests 中的对应记录
→ 外部消费者接管最终 Token、KV 和结束状态

drain_events()
→ 返回已有调度事件并清空 Runner 内的事件历史
```

清理 `requests` 后，全局身份不能继续由 `len(self.requests)` 分配，否则编号会复用。因此改为独立、单调递增的 `_next_original_index`。

`drain_finished()` 还会把 `state.contexts/results` 压缩为仅保留活跃请求，并重建局部 `active_indices`。这一步避免两种问题：

- 完成 KV 仍被执行态引用，内存不能及时释放；
- 下一次 merge 时，旧结果通过 `_capture_state()` 被重新登记回 Runner。

FakeModel 定向测试验证了 A 在 B 继续运行时被外部取走，随后 C 仍使用全局身份 2；最终 `run()` 只返回 Runner 仍持有的 B、C，外部 A 的结果不受影响。结果消费加入后，全量回归达到 92 项。

真实 Qwen Smoke 随后改为逐 Step `drain_events / drain_finished`，由外部字典聚合 context 和 result。三者 Token、KV 与串行对照保持一致，10 / 5 次 Forward 不变，结束时 Runner 的 pending、waiting、requests、finished、all_results、events 和 state 均为空：

```text
Drained continuous runner matches serial Qwen generation
```

因此，“挪出历史”不是简单删除列表，而是把结果所有权交给外部，同时移除 Runner 和执行态对它的引用。

## 五、Token 事件是 Runner 与 SSE 之间的数据接口

调度事件只回答“谁参与了 Prefill / Decode、谁结束”，不能回答每个请求实际产生了哪个 Token；最终结果又必须等请求结束后才能取得。因此新增：

```text
ContinuousTokenEvent
├─ step
├─ request_id
├─ token_id
└─ phase：prefill / decode
```

`run_step()` 在真实 Prefill 和 Decode 采样后记录 Token 事件，外部通过 `drain_token_events()` 逐 Step 消费。调度事件与 Token 事件保持独立，原有轨迹接口不变。

三种输出的职责分别是：

```text
ContinuousScheduleEvent：系统做了什么
ContinuousTokenEvent：每个请求实际生成了什么
BatchRequestResult：请求最终累计了什么
```

后续 SSE 不需要理解 Batch 行、KV 或 Padding，只需按 `request_id` 找到连接、增量解码 `token_id` 并推送。首 Token 事件也是后续 TTFT 测量的基础，`phase` 则保留 Prefill / Decode 的来源信息。

定向测试覆盖了 A、B、C 的完整事件轨迹，以及最终 EOS Token 不丢失。C 在 step 2 的事件仍明确体现当前语义：先产生 Prefill 首 Token，再与 A、B 一起产生 Decode Token。

```text
tests/test_continuous_runner.py：8 passed in 0.65s
全量回归：94 passed in 5.44s
```

真实 Qwen Smoke 进一步只使用 Token 事件流重建每请求生成序列，并与最终结果逐项对照：

```text
auto_token_event_count=10
auto_event_token_ids={
    'auto-0': [1096, 374, 264],
    'auto-1': [82, 6, 323, 364],
    'auto-2': [691, 14, 16],
}
Token events reconstruct every Qwen request
```

10 个事件中，3 个来自 Prefill、7 个来自 Decode；A、B、C 没有 Token 丢失、重复或错归请求。

到这里，`run_step + submit + drain_finished + drain_token_events` 已具备流式服务需要的核心数据接口，但尚未实现真正的 HTTP SSE、增量文本解码或连接管理。

## 六、为什么还需要后台 Worker

单线程动态提交要求调用方在两次 Step 之间执行：

```python
runner.run_step()
runner.submit(C)
runner.run_step()
```

如果另一个 HTTP 线程在模型 Forward 期间直接调用 `runner.submit()`，就可能与执行线程同时修改 `waiting / requests / state / results`，破坏执行不变量。

后台 Worker 初版采用**单写者原则**：

> 只有 Worker 线程可以直接操作 Runner，其他线程只通过线程安全队列提交请求。

数据流为：

```text
外部调用线程                后台 Worker
worker.submit()
      ↓
incoming Queue ─────────→ runner.submit / run_step
                             ↓
                          drain 三类输出
                             ↓
              token / completion / schedule Queues
```

Worker 负责：

1. 接收外部线程提交的请求；
2. 在调度边界将请求交给 ContinuousBatchRunner；
3. 持续调用 `run_step()`，驱动 Prefill / Decode；
4. 将 Token、完成结果和调度事件搬到输出队列；
5. 空闲时等待，关闭时处理完已有工作。

`worker.submit()` 只表示请求已经入队，不等待生成结束。外部通过 `get_token_event()` 和 `get_completion()` 消费输出。

现有 `/v1/generate` 和 `/v1/batch_generate` 尚未切换到 Worker；当前代码只是 Continuous Runner 的后台驱动初版。下面的阻塞 Decode 定向测试和独立真实 Qwen Smoke 用于验收其最小并发语义，不代表 HTTP 能力已经接入。

## 七、输出队列如何路由，以及单点阻塞风险

当前 `get_token_event()` 不需要传入 `request_id`。它从全局 Token 队列取出下一个事件，事件自身携带：

```text
request_id / token_id / phase
```

外部维护：

```text
request_id → SSEWriter
request_id → 增量 Token 解码器
request_id → Session / 请求上下文
```

推荐由一个统一分发循环读取全局队列，再按 `request_id` 路由；不能让每个 SSE 请求各自争抢同一个全局队列，否则 A 的消费者可能拿走 B 的事件。

但单一分发点不应同步执行网络发送。若分发循环直接调用阻塞式 `SSEWriter.send()`，一个慢客户端就会让后续所有请求的 Token 排队，形成队头阻塞。

更合理的演进方向是：

```text
Worker Token Queue
        ↓
轻量分发：只做 request_id 路由，不做网络 I/O
        ↓
每个请求独立、有容量上限的输出队列
        ↓
各自独立的异步 SSE 发送任务
```

每请求队列也不能无限增长，否则只是把阻塞换成内存膨胀。真实 HTTP 接入时需要明确慢消费者策略：触发背压，或断开慢客户端并取消生成；不能悄悄丢弃 Token。

Worker 的单线程也不是通过多线程修改同一个 Runner 来扩展。水平扩展应使用多个独立模型执行实例或 GPU Worker，再由上层按请求路由。

## 八、Worker 并发与真实 Qwen 验收

### 阻塞 Decode 的确定性并发测试

测试使用两个 `threading.Event`，让第一次 Decode Forward 明确阻塞，而不是依赖 `sleep()` 猜测时序：

```text
A、B 开始执行
→ Worker 阻塞在第一次 Decode Forward
→ 外部线程同时调用 worker.submit(C)
→ C 只进入 incoming Queue，不直接触碰 Runner
→ 解除 Decode 阻塞
→ Worker 在下一调度边界取出 C
→ C 在 step 2 Prefill 并加入 Batch
→ 三者 Token 事件和完成结果正确
→ close 后 Worker 正常退出
```

测试还验证了 A、B、C 的全局身份分别为 0、1、2，Token 事件可以重建完整生成序列，调度事件中存在 step 2 的 C Prefill。

```text
Worker 并发定向：1 passed in 0.69s
Continuous Runner：9 passed in 0.40s
全量回归：95 passed in 5.43s
```

### 独立真实 Qwen Worker Smoke

原有 `smoke_variable_batch.py` 已覆盖变长 KV、手工合并和自动 Runner，继续加入 Worker 会混淆实验目标。因此新增独立 `scripts/smoke_continuous_worker.py`，自行加载模型、构造串行基线并验证后台 Worker。

真实 Smoke 同样在第一次 Decode 阻塞期间提交 C。结果：

```text
worker_request_0_generated=[1096, 374, 264]
worker_request_0_max_kv_diff=0.0002288818359375
worker_request_1_generated=[82, 6, 323, 364]
worker_request_1_max_kv_diff=0.0002593994140625
worker_request_2_generated=[691, 14, 16]
worker_request_2_max_kv_diff=0.0002899169921875
serial_calls=10
worker_calls=5
worker_event_token_ids={
    'worker-0': [1096, 374, 264],
    'worker-1': [82, 6, 323, 364],
    'worker-2': [691, 14, 16],
}
Background worker matches serial Qwen generation
```

C 的 `pad_length=1`，去 Padding 后 KV 与串行一致。三者计算数量、结束原因、Token 事件和最终结果全部通过对照；Worker 关闭后，Runner 的 pending、waiting、requests、finished、all_results、events、token_events 和 state 均为空。

## 九、慢消费者：有界输出、取消与每请求 Channel

### 先建立取消链路

慢客户端策略确定为“断开对应 SSE，并取消对应生成”，不能让一个请求阻塞整个 Batch。Runner 新增 `cancel(request_id)`：

```text
活跃请求：
保留已生成 Token 和当前 KV
→ finish_reason = cancelled
→ 从活跃 Batch 张量中移除
→ 其他请求继续

等待请求：
从 pending / waiting 删除
→ 不执行 Prefill
→ num_computed_tokens = 0
→ 返回 cancelled completion
```

重复取消返回 `False`，不重复发 Finish 事件。完成结果仍通过 `drain_finished()` 交给外部。

Worker 将 submit / cancel 都作为 incoming Queue 命令处理，并在命令处理后立即 `_publish()`。这样即使唯一请求被取消、已经没有下一步 Forward，调用方仍能收到取消完成结果。

定向测试覆盖活跃取消、等待取消和无额外 Forward 的 Worker 取消发布：

```text
Continuous Runner / Worker：12 passed in 0.64s
全量回归：98 passed in 5.42s
```

### 每请求有界输出与溢出取消

新增 `ContinuousOutputDispatcher` 和 `ContinuousRequestChannel`。每个 Channel 包含：

```text
tokens：有界 Token Queue
completion：独立的单元素完成结果 Queue
overflowed：跨线程可见的 threading.Event 标记
```

调用 `dispatcher.submit()` 时先注册 Channel，再向 Worker 提交，避免模型很快产生 Token 时还没有输出接收者。

分发器只负责路由，不执行网络 I/O。Token 队列满时：

```text
channel.overflowed.set()
→ worker.cancel(request_id)
→ 该请求后续 Token 不再入队
→ 其他请求继续分发
→ cancelled completion 仍通过独立 Queue 交付
```

完成结果和 Token 使用不同 Queue，避免 Token 队列已满时完成结果也无法交付。分发完成结果前还会再次取走 Worker 已发布的 Token，保证最后 Token 先于完成结果进入请求 Channel。

FakeWorker 定向测试让 A 的队列容量为 1：第二个 Token 触发 A 溢出和取消，B 的 Token 仍正常送达，A 的 cancelled completion 也能交付。全量回归达到：

```text
Dispatcher：1 passed in 0.78s
全量回归：99 passed in 5.60s
```

### 真实 Qwen 每请求 Channel 对照

新增独立 `scripts/smoke_continuous_dispatcher.py`，验证完整链路：

```text
真实 Qwen
→ ContinuousBatchWorker
→ ContinuousOutputDispatcher
→ 每请求 ContinuousRequestChannel
```

外部只通过各请求 Channel 获取 Token 和完成结果，不再读取 Worker 全局输出队列。真实结果：

```text
dispatcher_request_0_generated=[1096, 374, 264]
dispatcher_request_1_generated=[82, 6, 323, 364]
dispatcher_request_2_generated=[691, 14, 16]
serial_calls=10
worker_calls=5
dispatcher_event_token_ids={
    'dispatcher-0': [1096, 374, 264],
    'dispatcher-1': [82, 6, 323, 364],
    'dispatcher-2': [691, 14, 16],
}
Background dispatcher matches serial Qwen generation
```

三者计算数量、结束原因和去 Padding 后 KV 均与串行一致；没有 Channel 溢出，C 仍在 step 2 加入，Worker 关闭后 Runner 无历史残留。

## 十、Continuous HTTP SSE：从内部 Channel 到真实连接

### 第一条接口与 Mixin 边界

新增实验性 `POST /v1/continuous_generate`，第一版只接收 `prompt + max_new_tokens`，只处理新 Session。请求准备复用现有 Chat Template；Handler 持有自己的 Channel，`OutputProcessor` 做增量文本解码，`SSEWriter + StreamEventBuffer` 做独立网络发送。成功完成后提交 Session 文本与去 Padding 后的 KV。

为避免继续膨胀 `http_api.py`，Continuous Handler 以 Mixin 注入现有 `GenerationRequestHandler`。Mixin 没有自己的 `__init__()`，也不能单独实例化；真正创建的是 `GenerationRequestHandler`。标准库基类在构造请求 Handler 时设置 `self.server`，因此 Mixin 运行时可以访问 `ModelHTTPServer` 上的 tokenizer、SessionManager 和 Continuous Dispatcher。

第一条成功路径：

```text
POST /v1/continuous_generate
→ Worker / Dispatcher / 每请求 Channel
→ 3 个 SSE Token 事件
→ done 事件与 X-Request-ID 一致
→ Session 文本 BBB 提交
→ KV Cache 写回
→ Server 关闭时释放后台线程
```

FakeTokenizer 的初始 Prompt 长度为 4，生成 3 个 Token 只再执行两次 Decode，因此 `num_computed_tokens=6`，逻辑 Token 序列长度为 7。

```text
Continuous SSE 单请求：1 passed in 1.16s
全量回归：100 passed in 6.35s
```

### 两个并发 HTTP 请求的动态组批

第二个测试让 A 阻塞在第一次真实 Decode，B 由另一个 HTTP 连接在此期间到达。B 的 Handler 在发送 SSE 响应头前已经注册 Channel 并提交请求，随后解除 A 的 Decode 阻塞。

真实轨迹：

```text
A Prefill
→ A 第一次 Decode 阻塞
→ B 通过独立 HTTP 请求提交
→ B 在 step 2 单独 Prefill
→ A、B 在 step 2 共享 Decode
→ B 先结束，A 继续一次 Decode
```

A、B 分别收到 4 个和 2 个 SSE Token，request_id、session_id、文本和 KV 均独立。总计 5 次 Forward，而不是完全串行的 6 次。B 的历史较短，合并时带有一个左 Padding；写回 Session 前已剔除，最终 KV 长度与真实计算数量一致。

```text
并发 Continuous SSE：1 passed in 1.24s
全量回归：101 passed in 6.69s
```

非法 prompt、非法 max_new_tokens 均在进入 Runner 前返回 400；未配置 Continuous Dispatcher 的 Server 返回 503 `continuous_serving_unavailable`。这两条边界加入后：

```text
HTTP 边界定向：2 passed in 1.52s
全量回归：103 passed in 7.65s
```

### 断连失败暴露的不是 error event，而是取消传播时序

第一版断连测试使用 `urllib.response.close()`，没有触发 Runner 取消。正常关闭对本地少量 SSE 数据并不足以确定性地模拟异常断连，因此改用原始 socket 的 `SO_LINGER=0`，在 close 时发送 TCP RST。`http.client` 在 `Connection: close` 响应后会把 socket 交给 response，测试必须在请求前保存原始 socket，不能依赖之后的 `connection.sock`。

硬断连仍未触发取消，才暴露出真实实现问题：SSEWriter 后台线程已经能把网络异常保存到 `writer.errors`，但 Handler 主要在下一次 `writer.emit()` 时才读取它。Worker 不会等待 Handler，可能在取消命令入队前继续推进，甚至完成请求。

修复是在 SSEWriter 捕获网络异常时立即执行 `on_error` 回调：

```text
客户端 TCP RST
→ SSEWriter 写入失败
→ on_error 立即调用 Worker.cancel(request_id)
→ Worker 在调度边界处理取消
→ Runner 在最后一个 Forward 前移除请求
→ 不提交 Session 文本
→ Writer 与后台线程清理
```

Handler 原有异常取消保留为重复保护，Runner 拒绝重复取消。这里的“及时”不是强行中断正在执行的模型 Forward，而是错误发生后立即传播取消，等当前 Forward 返回后阻止不必要的后续 Forward。

最终断连定向测试通过：

```text
Continuous SSE 断连取消：1 passed in 0.99s
```

断连修复后的全量回归尚未执行，因此当前全量证据仍记为 103 项，不提前写成 104 项。

## 十一、真实 Qwen HTTP SSE 验收

### 单请求真实 curl

`serve.py` 装配同一套 Continuous Runner、Worker 和 Dispatcher 后，真实请求：

```text
POST /v1/continuous_generate
prompt = My favorite number is 42.
max_new_tokens = 4
```

真实响应为逐 Token SSE，而不是最终一次性返回：

```text
151667  <think>
198     \n
32313   Okay
11      ,
done    num_computed_tokens=19
        finish_reason=length
        reused_token_count=0
```

`X-Request-ID` 与 done 事件一致，新 Session 创建成功。Token IDs、文本和计算数量与此前的真实 Batch 基线一致。

断连修复后的全量回归也已执行：

```text
104 passed in 8.25s
```

### 两个真实 Qwen HTTP 客户端动态加入

新增独立 `scripts/smoke_continuous_http.py`，使用真实 Qwen、真实 HTTP Server 和两个并发 SSE 客户端。A 在第一次 Decode 处确定性阻塞，B 在此期间通过另一个 HTTP 请求提交；B 的响应头已返回，证明其 Channel 已注册且请求已进入 Worker 队列，然后才解除 A 的 Decode。

真实输出：

```text
real_http_a_tokens=[
    {'token_id': 151667, 'text': '<think>'},
    {'token_id': 198, 'text': '\n'},
    {'token_id': 32313, 'text': 'Okay'},
    {'token_id': 11, 'text': ','},
]
real_http_b_tokens=[
    {'token_id': 151667, 'text': '<think>'},
    {'token_id': 198, 'text': '\n'},
]
real_http_model_calls=5
Real Qwen HTTP clients share batch without mixing SSE
```

调度轨迹确认 B 在 step 2 单独 Prefill，随后与 A 共享 Decode。A 使用 Prefill + 3 次 Decode，B 使用独立 Prefill + 共享 Decode，总计 5 次 Forward，而不是完全串行的 6 次。

两个请求的 request_id、session_id 和 Token 事件互不混淆；Session 文本等于各自 SSE 文本增量的拼接。两者 `num_computed_tokens` 均为 19，KV 写回后 Batch 维为 1、序列长度为 19，逻辑 Token 序列长度为 20；执行态 Padding 已在提交前移除。Runner 最终无 pending、waiting、requests、all_results 或 state 残留。

## 十二、当前完成边界

已经完成并验收：

- 局部执行下标与全局请求身份解耦；
- `run_step()` 单步推进、空 Runner 启动、动态 `submit()` 与空闲后复用；
- 完成结果和调度事件的外部消费、执行态压缩和单调身份分配；
- Prefill / Decode / EOS 的逐 Token 事件及消费接口；
- Worker incoming / output Queue、后台单写者循环和正常优雅关闭；
- Decode Forward 阻塞期间的跨线程提交与后续动态组批；
- Runner / Worker 活跃与等待取消、取消结果发布；
- 每请求有界 Token 输出、溢出取消、独立完成结果和请求路由；
- 新 Session Continuous HTTP SSE、增量文本解码、文本与 KV 提交；
- 两个并发 HTTP 请求的动态组批、SSE 隔离和 Padding 清理；
- 非法请求 400、未配置服务 503；
- TCP RST 后的 Writer 错误即时回调与 Runner 断连取消；
- 全量 104 项回归；
- 真实 Qwen 单请求 curl 与双客户端 HTTP 动态加入、共享 Forward、输出隔离和 Session / KV 写回。

尚未完成：

- Worker 异常注入、异常输出消费和失败生命周期验收；
- 新请求 Decode 语义统一，以及严格 `max_new_tokens=1` 的加入边界；
- Continuous HTTP 对已有 Session KV 复用、预算和超时的支持；
- 真实网络慢消费者、取消与超时组合场景；
- 性能、吞吐、TTFT 与 Decode 时延验收。

至此，从动态请求到真实 HTTP SSE 的最小垂直切片已经闭环：请求可以在运行途中加入，Token 能逐路推送，完成结果和 KV 能独立提交，慢消费者与断连也有最小取消链路。但当前 Continuous HTTP 仍是新 Session 实验接口，不能替代已有单请求接口的完整生命周期，也不能据此宣称生产级性能或稳定性。

### 下一步：S2 集中收官，不开新机制

2026-12-23 晚确定后续按以下顺序清理“基本完成 / 部分完成”，不是直接改状态，而是逐项补齐证据或迁移后续工作：

1. **S2-0 / S2-1（2026-12-24 已验收）**：T01 / T02 / T03 / T09 / T10 已完成测试名、运行条件与结果映射；新增首步 EOS HTTP 提交测试，8 项定向测试及真实完整重算 / 复用 Smoke 均通过。
2. **S2-2（2026-12-24 已验收）**：T04～T07 已完成映射，历史裁剪真实 Smoke 通过；“请求排队期间缓存失效”已验证执行时重新读取缓存、完整重算并正确写回，不沿用旧引用。
3. **S2-3（2026-12-24 已验收）**：V1 FIFO done 已补到达 / 入队 / 开始 / 首 Token / 完成相对时间线，以及 queue、Prefill / Decode、TTFT、TPOT 和输出吞吐；HTTP 17 项、全量 108 项通过。Continuous 指标归 S2-6C，完整并发分布归 S2-9。
4. **S2-4（2026-12-24 已验收）**：T08 新请求与已有 Session 超预算拒绝、历史 / KV 不变和预算不泄漏均已通过；TTL 可启停后台巡检无需 get 即删除过期 KV 并归还预算。全量 110 项通过；LRU、内存压力和连续容量准入已明确写入 S2-7 C。
5. **S2-5（2026-12-24 已验收）**：Continuous timeout / cancelled 原因传递、阻塞 Forward 超时不提交、准备阶段异常保护均已复核；慢 Writer、队列超时、每请求溢出和 TCP RST 取消组成 39 项组合回归，全量 111 项通过。生产级调优与输出队列性能已明确写入 S2-9。
6. **S2-6A/B/C（2026-12-24 已验收）**：首 Token EOS 与严格 `max_new_tokens=1` 在 Prefill 后直接完成，不合并、不进入当步 Decode；正常 C 保持同轮策略。实际延后路径对照显示两者输出、停止原因和计算数量一致，C 到达步首 Token 相同；同轮 C 调度步 TPOT=0.5、5 次 Forward，延后 TPOT=1.0、6 次 Forward，因此保留同轮策略。全量 114 项及真实 Worker / HTTP Smoke 通过。下一工作包进入 S2-6D 调度预算与 Chunked Prefill。

本轮集中收官已完成：S2-0～5 与 S2-6A/B/C 均已验收，T01～T10 全部完成。随后 S2-6D 的 Token 预算、跨 Step Chunked Prefill、Decode 交替和取消清理也已通过，见[第 10 篇](/inference-systems/squid-serving-10-chunked-prefill/)。当前 S2-0～6 全部验收，下一工作包进入 S2-7 Paged KV 与 Block Manager。

> **动态 Runner 的关键，不只是能接收请求，还要让提交、执行、输出和结果清理各自拥有清楚的边界。**
