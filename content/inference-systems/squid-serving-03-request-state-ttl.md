+++
title = "手搓推理系统 03：请求状态机与 TTL 惰性淘汰"
slug = "squid-serving-03-request-state-ttl"
date = 2026-12-16T11:33:45+08:00
lastmod = 2026-12-24
draft = false
tags = ["LLM", "Squid-Serving", "推理系统", "Scheduler", "TTL", "KV Cache", "手搓推理系统"]
summary = "从 RequestStateTracker、真实 HTTP 终态和 TTL 惰性淘汰，继续完成取消与提交互斥、StreamEventBuffer 与 SSEWriter 背压。正文保留第一周 60 项测试的推进记录；2026-12-24 追加 T08 已有 Session 超预算保护、TTL 可启停主动巡检和 S2-4 验收，全量 110 项通过。LRU / 内存压力 / Continuous 容量准入明确归 S2-7。"
[cover]
    image = "covers/squid-serving-03-request-state-ttl.jpg"
    alt = "手搓推理系统 03：请求状态机与 TTL 惰性淘汰"
    hiddenInList = true
    hiddenInSingle = true
+++

> 这是「手搓推理系统」的第 03 篇。
>
> 今天没有直接冲 Continuous Batching，而是先补两个基础问题：请求到底处于什么状态？一份 KV 闲置太久以后，谁来让它失效？

昨天的最小服务已经有 HTTP SSE、多轮 Session、跨轮 KV 复用和 FIFO 单槽调度。继续往前做之前，我越来越明显地感到，系统需要的不只是“能生成”，还要能回答：

```text
请求在等待、执行、完成、取消还是失败？
这个状态是谁改变的？
什么时候改变的？
```

同时，Session 的 KV 不能只靠手动 DELETE 才释放。文本历史可以长期保留，但 KV 应该有闲置保质期。

## 一、release 不等于 finish

Scheduler 的 `slot()` 原来只保证：无论正常结束还是异常退出，都归还执行槽。

但归还执行槽只能说明“不再占用这个位置”，不能说明请求成功。一个 404、503、生成异常或客户端断连，如果也走同一条释放路径，就可能被误记为成功。

因此这次把三个动作分开：

```text
release：只归还执行槽，不修改请求终态
finish：业务确认成功，将请求标为 FINISHED
fail：业务确认失败，将请求标为 FAILED
```

在真实 HTTP 中，`finish` 放在 Session、KV、预算提交以及最终 `done` 都完成之后。预算拒绝、未知 Session、生成异常和客户端断连则进入 `fail`。

客户端断连暂时归为 `FAILED`。明确的 `CANCELLED / CANCELLING` 语义留给后续取消与背压，不与失败混用。

## 二、RequestStateTracker：状态机不是一张静态图

新增 `scheduler/state.py`，定义：

```text
WAITING → RUNNING → FINISHED
WAITING → CANCELLED
RUNNING → CANCELLING → CANCELLED
RUNNING → FAILED
CANCELLING → FAILED
```

`FINISHED / CANCELLED / FAILED` 都是终态，不允许继续迁移。

Tracker 同时保存：

- 当前状态；
- 每次迁移的原状态、目标状态和时间；
- 每个 `request_id` 的完整迁移历史。

时钟通过参数注入，测试不依赖 `sleep`，而是用假时间逐项验证：

- 正常迁移会留下有序记录；
- 非法迁移在修改状态之前被拒绝；
- 非法迁移不会污染历史；
- 终态不能重新进入执行；
- 重复注册同一个 `request_id` 会失败。

随后把 FIFO 的真实调用接入状态机：

```text
submit → WAITING
acquire → RUNNING
finish → FINISHED
fail → FAILED
release → 只归还执行槽
```

ticket 与 `request_id` 建立映射，业务在 `release` 之前显式调用 `finish` 或 `fail`。

真实 HTTP 测试还验证了预算拒绝：返回 503 的请求在 Tracker 中为 `FAILED`，SessionStore 中没有新增历史。

推进记录为：

```text
38 passed：状态定义、合法迁移、非法拒绝、重复注册
40 passed：真实 FIFO 的成功与失败状态迁移
41 passed：HTTP 正常完成、并发提交与预算拒绝
```

## 三、TTL 是闲置保质期，不是删除会话

TTL 是 Time To Live。放在当前实现里，它表示：

> **一份 KV Cache 如果闲置太久，就自动过期，不再允许复用。**

判断公式是：

```text
now - last_used >= ttl_seconds
```

每次 `save()` 或 `get()` 都会刷新 `last_used`，所以这里实现的是**闲置过期**，不是“创建后固定时间销毁”。只要还在使用，过期时间就继续顺延。

过期时会做两件事：

```text
删除 KV Cache Entry
归还该 Session 的预算占用
```

Session 文本历史不受影响。下一次请求会因为没有可复用 KV 而退回完整重算，再重新建立 KV 和预算占用。

这与手动 DELETE 的差别只是触发方式：

```text
手动 DELETE：管理接口主动删除
TTL：满足闲置时间后自动删除
```

`reused_token_count=0` 在这里不是新 Session，也不是文本历史丢失，只是旧 KV 已过期。

## 四、当前是惰性过期，不是后台定时淘汰

这次没有引入后台线程。过期检查发生在 `get()` 之前：

```text
get()
→ 先执行 evict_expired()
→ 再读取剩余 Cache
```

因此，即使一份 KV 在时间上已经过期，只要一直没人访问，它也会暂时留在那里；直到下一次读取时，才真正删除并归还预算。这是**惰性淘汰**。

它接近 Redis 的访问时过期清理，但 Redis 还会在后台周期性抽样删除过期 key，不能把我们当前实现理解成完整的 Redis 过期策略。

Java ThreadLocal 也不是同一个问题。ThreadLocal 没有 TTL 或闲置时间概念，它涉及的是对象引用和垃圾回收，不是按时间让缓存失效。

如果以后要主动淘汰，可以再增加一个受控的定时巡检器，定期调用 `evict_expired()`，并单独处理线程的启动、停止和异常恢复。

## 五、真实 TTL 请求验证

启动时临时设置：

```bash
SQUID_SESSION_KV_TTL_SECONDS=2 uv run python scripts/serve.py
```

第一轮请求返回：

```text
reused_token_count = 0
num_computed_tokens = 23
kv_cache_bytes = 5,275,648
budget_available_bytes = 61,833,216
```

等待 3 秒后用同一个 `session_id` 发第二轮请求，返回：

```text
reused_token_count = 0
num_computed_tokens = 55
kv_cache_bytes = 12,615,680
budget_available_bytes = 54,493,184
```

这证明旧 KV 已因 TTL 失效，但 Session 文本历史仍然参与了第二轮完整重算。新 KV 和预算占用也已重新建立。

## 六、接入时遇到的不是业务错误，而是自死锁

第一次运行生命周期测试时，pytest 直接卡住了。原因是普通 `threading.Lock` 被同一个线程重复获取：

```text
get() 已持有 _lock
→ 调用 evict_expired()，再次申请 _lock

evict_expired() 已持有 _lock
→ 调用 delete()，再次申请 _lock
```

普通 Lock 不允许当前线程重复获得，所以线程一直在等自己。

修复时没有简单地把问题掩盖成 RLock，而是重新拆清锁边界：

```text
get / delete / evict_expired：公共入口，负责获取锁
_evict_expired_locked / _delete_locked：只在已经持锁时调用，不再重复加锁
```

这样既保留状态变更的原子性，也消除了自己等自己的死锁。

随后还发现了测试时间预期错误：`get()` 在 14 时刷新了 `last_used`，所以 15 时只闲置了 1 秒，不可能过期。将断言时间改为 24 后，`24 - 14 = 10`，恰好达到 TTL 边界。

最后全量结果为：

```text
44 passed in 1.69s
```

这次卡住本身也有价值：它说明测试确实走到了嵌套加锁和过期刷新的真实路径。

## 七、取消与提交的互斥边界

取消不是简单地把状态改成 `CANCELLED`。它和 SessionCommit 之间必须有明确先后：

```text
RUNNING → CANCELLING → CANCELLED
RUNNING → COMMITTING → FINISHED / FAILED
```

等待中的请求可以直接取消并移出队列；执行中的请求先进入 `CANCELLING`，再由 `release()` 完成清理并进入 `CANCELLED`。重复取消会被拒绝，终态后的请求不能再次取消。

提交边界由 `begin_commit()` 建立：

- 取消先被接受，本轮不再提交；
- 提交先被接受，后续取消返回失败；
- `COMMITTING` 之后不能取消，已经取消后不能开始提交。

这几条规则避免了“历史已经提交，却又把请求取消”的矛盾状态。

## 八、客户端主动取消与断连

客户端取消接口是：

```text
POST /v1/cancel
```

生成响应的 SSE 头里会提前返回 `X-Request-ID`，所以客户端不必等最终 `done` 才能知道该取消哪个请求。

取消接口不进入 Scheduler 的执行槽。否则生成还没结束，取消请求自己就要先排队，取消也就失去了意义。

生成循环在每次 `next(stream)` 前后都会检查 `is_cancelling`，避免 Forward 期间收到取消后继续输出新 Token。提交前还会再检查一次，确保取消已接受的请求不会写入 Session。

真实并发测试使用一个可阻塞的 FakeModel，让取消发生在 Prefill 期间。最后确认：

- 返回 `finish_reason=cancelled`；
- SessionStore 没有写入历史；
- 取消接口与生成请求没有互相排队形成死锁。

对应的测试推进为：

```text
48 passed：等待中、执行中、重复取消与终态后取消
52 passed：request_id 取消、COMMITTING 与提交竞态
53 passed：真实 HTTP 取消且不提交 Session
```

## 九、StreamEventBuffer 与 SSEWriter：流式事件的有界缓冲

最初我把生成端的每个 SSE 事件直接写入 `wfile`。这意味着客户端读得慢，生成端就只能一起等。

后来把链路改成：

```text
生成端
→ StreamEventBuffer
→ SSEWriter 后台线程
→ wfile / 客户端
```

`StreamEventBuffer` 不是“生成完成后的结果队列”，而是**正在产生的流式事件缓冲区**。Token 每产生一个增量事件，就可能进出一次。

缓冲区有容量上限。写入超时会产生 `QueueFullError`，而不是无限占用执行槽；关闭时会唤醒所有等待者，避免生产者和消费者一直卡着。

`SSEWriter` 只在一个后台线程里写 `wfile`，避免多个线程同时写同一个响应。正常结束时先排空缓冲区，无法退出时才中止连接。

这里还有两条重要语义：

- 不通过静默覆盖或丢弃 Token 来解决背压；
- 输出写入超时是明确的失败，不是悄悄降级。

当前默认 `output_queue_size=64`、`output_put_timeout_seconds=1.0`，这是可调整配置，不是适用于所有负载的最佳值。

## 十、慢客户端与错误类型

慢写入函数会迫使缓冲区填满。测试证明，A、B 不会被悄悄覆盖，C 会因写入超时被明确拒绝。

Writer 出错时，生成端下一次 `emit()` 会拿到原始异常，而不是统一包装成 `ConnectionResetError`。这样客户端断连可以走取消路径，普通写入错误则走失败路径，不会混为一谈。

输出写入超时属于本轮已实现的背压机制，但**完整请求执行超时**仍是另一个待实现能力，不能混写。

## 十一、代码复查时修正的三个异常分支

除了主链路，代码复查还发现了三个容易被测试遗漏的问题。

### DELETE 失败没有终态

未知 Session 的 DELETE 已经 `submit + acquire`，如果只返回 404 而不调用 `fail()`，Tracker 会永远停在 `RUNNING`。现在先标记 `FAILED`，再返回 404。

### 错误事件也会背压

取消或通用异常处理中再次调用 `writer.emit()`，可能再次遇到队列满或队列关闭。后继 `except` 不会捕获前一个 `except` 块里新抛出的异常，因此增加 `_write_error_event()`，专门处理错误输出自身的背压与退出。

### 不能把 Writer 错误都当成断连

`emit()` 现在直接抛出 `self.errors[0]` 中的原始异常。只有 `BrokenPipeError / ConnectionResetError` 才按断连处理，其他 Writer 错误仍按普通失败处理，避免误标为取消。

接入时还有两个非模型问题：一次漏写 `end_headers()`，导致客户端把 `data:` 当成非法状态行；一次测试把 `headers_ready` 放进了另一个测试的作用域。它们都通过真实报错和测试时序修正，没有靠跳过测试掩盖。

## 十二、当前验收与边界

当前测试推进为：

```text
48 passed：取消状态机
52 passed：request_id 与提交边界
53 passed：HTTP 取消不提交
57 passed：有界流式缓冲区
60 passed：Writer、慢客户端、异常分支与全量回归
```

到这里，取消与背压的最小闭环已经成立：

```text
客户端可以取消
→ 取消不会提交 Session
→ 提交与取消有互斥边界
→ 慢客户端会触发有界背压
→ 错误事件和 Writer 异常不会破坏终态
```

仍未完成：

- 完整请求执行超时；
- 后台主动巡检淘汰；
- LRU 或内存压力触发策略；
- Continuous Batching、Paged KV、Prefix Sharing；
- 性能验收。

下一步进入 **S2-6A 静态 Batch**：先让多个等长请求真正共享一次 Forward，再和逐请求串行结果对照。取消与背压保留为后续所有多请求机制的回归基线。

## 2026-12-24 追加：T08 与 TTL 主动巡检验收

S2-4 收尾补齐了已有 Session 的超预算场景：第一轮历史与 KV 已提交后，第二轮完整输入超过预算仍返回 503 / FAILED，历史消息、旧 KV 对象和可用预算保持原样，不留下活动预留。结合新 Session 超预算和 MemoryBudgetManager 回归，T08 定向结果为 `4 passed in 1.46s`。

TTL 生命周期新增 `start_sweeper(interval_seconds)` / `close()`：后台线程通过 `Event.wait(interval)` 等待下一轮，并在关闭时立即唤醒；每轮只调用既有 `evict_expired()`，继续复用同一把生命周期锁和 `_delete_locked()`，因此过期删除与预算归还的语义不变。

`test_background_sweeper_evicts_without_lazy_get` 使用可观察 Event 等待后台真实删除，再直接读取底层 CacheManager，避免误把 `lifecycle.get()` 的惰性淘汰当成主动巡检。结果为：

```text
生命周期：4 passed in 0.02s
全量回归：110 passed in 10.28s
```

`serve.py` 已接入 `SQUID_KV_SWEEP_INTERVAL_SECONDS` 和关闭清理。至此 S2-4 按 V1 预算、释放与 TTL 范围正式验收；LRU、内存压力触发和连续请求容量准入明确移交 S2-7 C，不在本卡继续留下开放式尾巴。

> **释放资源不等于请求完成；过期删除 KV，也不等于删除这段对话。客户端不想等，也必须有一种可验证的退出方式。**
