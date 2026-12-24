+++
title = "手搓推理系统 04：暂停推进，重读一次请求的生命周期"
slug = "squid-serving-04-request-path-review"
date = 2026-12-16T18:40:20+08:00
lastmod = 2026-12-24
draft = false
tags = ["LLM", "Squid-Serving", "推理系统", "代码复习", "HTTP", "Scheduler", "手搓推理系统"]
summary = "Squid-Serving 的请求生命周期复习与验收记录。前期重读 HTTP、Scheduler、Worker、SSE、超时、背压与提交边界；2026-12-24 追加 V1 FIFO 时间线与分段指标，以及 Continuous timeout / cancelled、准备阶段异常保护、慢 Writer 和每请求溢出组合验收。取消 / 背压组合 39 项、全量 111 项通过；生产级调优与完整性能曲线明确归 S2-9。"
[cover]
    image = "covers/squid-serving-04-request-path-review.jpg"
    alt = "手搓推理系统 04：暂停推进，重读一次请求的生命周期"
    hiddenInList = true
    hiddenInSingle = true
+++

> 这是「手搓推理系统」的第 04 篇，也是一篇复习笔记。
>
> 这次不增加新功能。代码先停一停，等理解跟上来。

第 02 篇的记录是 12 月 15 日：从空白仓库开始，第一次用 curl 调通真实模型的 HTTP SSE。到今天才周三，但实现已经连续走过 Session、KV 复用、FIFO、内存预算、TTL、请求状态机、主动取消、背压和完整请求超时，回归测试来到 65 项。

现在我遇到一个比测试失败更值得停下来的问题：

> 单行代码大部分能看懂，但连起来以后，还不能清楚地解释为什么要这样组织。

这不是靠再写一个新模块就能解决的。AI 可以让实现走得很快，但理解仍然需要我自己建立。于是决定暂停主线，把一次请求重新读明白。

## 一、当前基线：测试通过不等于已经理解

今天的真实测试推进是：

```text
60 passed：取消、背压与异常分支基线
62 passed：TimeoutMonitor 的运行取消与排队唤醒
63 passed：生成阶段超时，不提交 Session
64 passed：排队阶段超时返回 HTTP 504
65 passed：COMMITTING 后超时失效，正常完成提交
```

这些结果说明对应测试覆盖下的行为符合预期，不代表我已经能独立解释整条链路。

原本接下来要做的是：

```text
S2-3：分段耗时与可观测性
S2-4：后台主动淘汰、LRU 或内存压力淘汰
S2-6A：等长请求的静态 Batch 与串行结果对照
```

这些全部暂缓。尤其是静态 Batch：当前 `runtime.py` 仍明确限制 `batch=1`，FIFO 也只有一个 `_running` 执行槽，不能把 HTTP 并发接入或请求排队误认为已经实现了 Batch。

## 二、先把整个系统压成一条主线

一次请求的主线可以先记成：

```text
HTTP 接入
→ Scheduler 获得执行资格
→ 准备 Session、Token IDs 与可复用 KV
→ 预留 KV 内存预算
→ Prefill / Decode
→ 提交流式事件
→ 提交或放弃本轮结果
→ 清理 Timer、预算、Writer 与执行槽
```

周围有三条保护线：

```text
超时 / 取消：限制等待与执行时间，在安全点协同停止
内存预算 / TTL：限制 KV 占用，并让闲置 KV 失效
有界队列 / 背压：防止慢客户端导致事件无限堆积
```

这三条线都汇聚到 `http_api.py`，所以它难读并不只是因为有 HTTP 和模型代码，而是因为它同时承担了流程编排、线程协作、状态竞争与异常清理。

## 三、今天已经校正的几个认识

### 1. 当前没有独立的 Worker 线程

我最初把主链路理解为：

```text
HTTP 服务 → Scheduler → Worker 执行 → 原链路返回
```

作为宏观地图没有大问题，但当前实现更准确的说法是：HTTP 请求线程自己获得 Scheduler 的执行槽，然后直接调用 Runtime 和 Model。

因此，Worker 目前是一个逻辑角色，由 HTTP Handler 线程兼任；Scheduler 是执行闸门，还没有把任务交给独立的模型 Worker。

### 2. 结果沿原连接返回，但不反向经过 Scheduler

生成结果的返回路径是：

```text
Model
→ OutputProcessor
→ StreamEventBuffer
→ SSEWriter 后台线程
→ 当前请求原来的 HTTP 连接
→ Client
```

每个请求有自己的 Buffer 和 Writer。结果不会再经过 Scheduler，也不会因为 HTTP 能并发接入就写错响应连接。

### 3. 超时监控器不是强杀模型

`RequestTimeoutMonitor` 的职责是到点调用 `cancel_request()`，并记录这次取消是否确实由超时触发。

它解决的是：排队线程或模型 Forward 正在阻塞时，请求线程自己无法检查截止时间，需要另一个 Timer 线程发起取消。

但模型如果在一次 Forward 里永久卡住，Monitor 不能把它强杀。当前实现仍然是异步触发、协同停止。

提交边界也不是“最后准备执行 Worker”。进入 `COMMITTING` 时，生成已经结束，系统正在提交 Session、KV 和内存状态。`begin_commit()` 与 `cancel()` 共用 Scheduler 锁，决定取消和提交谁先被接受。

### 4. 背压与 MQ 消息堆积可以放在一起理解

背压是下游消费不过来时，反向上游施压，让生产变慢或停止。

当前链路中，有界队列满了以后，`writer.emit()` 会等待。生成线程因此不会立刻执行下一次 `next(stream)`，也就不会继续推动后续 Forward。

队列本身只是缓冲；有界队列加上等待、拒绝或中断，才形成背压。MQ 的短期堆积可以削峰，危险的是长期生产快于消费且积压失去治理。SSE 输出队列不做持久化重放，所以慢客户端持续跟不上时，当前实现会等待超时并中断输出，而不是无限保留消息。

## 四、这次怎么复习

采用三个轮次，不重构代码，也不靠新增测试数字制造进度感。

### 第一轮：只看正常成功路径

暂时不把取消、超时、背压和异常分支放进脑子里，只跟踪：

```text
启动时装配了哪些共享组件
→ do_POST 如何获得执行槽
→ 如何准备上下文和内存预算
→ 如何生成并提交
→ 最后如何清理
```

### 第二轮：跟踪资源所有权

逐个回答这些对象由谁创建、谁使用、谁释放：

```text
ticket
turn
reservation
request_timeout
buffer / writer
```

### 第三轮：加入竞争与异常

分别走一遍排队超时、生成取消、生成超时、提交竞争和慢客户端。重点不是记住每个 `except`，而是理解为什么同一种处理必须放在那个位置。

## 五、第一站：从启动装配开始

当前阅读范围只限定在：

```text
scripts/serve.py 的 main()
→ ModelHTTPServer 的创建过程
→ http_api.py 中 ModelHTTPServer.__init__()
```

先看组件是怎样被组装起来的，暂时不进入 `do_POST()`，也不深入 Scheduler、Runtime 或 TTL 的内部实现。

阅读时，我要用自己的话回答四个问题：

1. Model、Tokenizer、SessionManager、Scheduler 和 MemoryBudgetManager 是每次请求重新创建，还是整个服务共享？
2. `TTLCacheLifecycle` 包装的是哪个组件？它和 HTTP Server 为什么拿到同一个 `memory_budget`？
3. `ModelHTTPServer.__init__()` 保存了哪些依赖？这些依赖稍后分别可能由哪些请求使用？
4. `kv_bytes_per_token`、KV 总预算、TTL 和请求超时分别是启动配置，还是单次请求动态计算的结果？

这一站的目标不是背下构造参数，而是先建立一条边界：

> `scripts/serve.py` 负责把共享组件装配好；一次请求进入后，`http_api.py` 负责把它们串成生命周期。

## 六、复习日志

### 2026-12-16 · 建立复习基线

- 当前真实回归：65 项测试通过。
- 当前实现：单请求生成路径，HTTP 可并发接入，FIFO 单执行槽。
- 当前阻塞：能理解许多局部语句，但还不能独立讲清 `http_api.py` 的编排理由和资源生命周期。
- 当前阅读任务：从 `scripts/serve.py` 的 `main()` 开始，先回答“服务启动时到底装配了什么”。
- 主线状态：可观测性、自动淘汰和静态 Batch 均暂停推进；这篇笔记不增加任何里程碑完成数。

后续每一轮都按同一方式追加：我原以为是怎样的，代码实际是怎样的，哪个证据修正了我，还有什么地方仍然讲不清楚。

### 2026-12-17 · 走完 `do_POST()` 正常路径与清理

今天改成由我先阅读、先写代码注释，再带着具体句子提问。范围从 `scripts/serve.py` 开始，经过 `ModelHTTPServer`，最后完整走完 `GenerationRequestHandler.do_POST()`。没有增加新功能，也没有进入静态 Batch。

#### 1. 启动入口：先分清共享组件与预算账本

`serve.py` 的职责可以压缩为：

```text
定位模型 → 加载组件 → 计算配置 → 装配 Server → 启动与关闭
```

Model、Tokenizer、SessionManager、Scheduler 和 MemoryBudgetManager 都在启动时创建一次，随后供请求共享。`kv_bytes_per_token` 不只是统计值，而是把预计 Token 数换算成预留预算的单价。

本轮修正了三个原先的说法：

- `MemoryBudgetManager` 是 KV 字节预算账本，不是显存管理器；当前设备是 CPU，它也不直接分配或释放 PyTorch 张量。
- `TTLCacheLifecycle` 是闲置 TTL 的惰性淘汰包装器，默认 3600 秒，不是后台定时清理线程。
- Server 收到的是 `kv_cache_manager=cache_lifecycle`，后续缓存访问会经过生命周期包装，而不是绕过 TTL 直接访问原始 CacheManager。

另外确认了 `127.0.0.1:8000` 只接受本机访问，`serve_forever()` 是持续服务循环，进程直接执行脚本时才进入 `main()`。

#### 2. Handler 为什么能写成 `self.server.model`

`ModelHTTPServer` 初始化时收到的是 `GenerationRequestHandler` 类对象，不是已经实例化的 Handler。真正创建 Handler 时，Python 标准库在 `socketserver.py` 中执行：

```python
self.RequestHandlerClass(request, client_address, self)
```

随后 `BaseRequestHandler.__init__()` 保存：

```python
self.server = server
```

因此，两个类里的 `self` 不同：

```text
ModelHTTPServer.__init__ 中的 self：Server 实例，保存共享依赖
GenerationRequestHandler 中的 self：当前 Handler 实例
self.server：创建这个 Handler 的 Server 实例
```

共享组件可以通过 `self.server.model`、`self.server.scheduler` 等访问；`prompt`、`turn`、`ticket`、`reservation` 等单次请求数据不应放到 Server 上。

#### 3. 请求入口与门票

`do_POST()` 前半段把客户端 JSON 校验并转换为内部 `ScheduleRequest`。`request_id` 由服务端使用 UUID 生成，`priority` 使用 dataclass 默认值。

`ticket` 则来自 FIFO 的 `submit()`：

```python
ticket = object()
```

它是 Scheduler 内部表示一次排队与执行资格的唯一对象，通过身份比较和 `_tickets` 映射关联 `request_id`，不直接承载 Prompt 或 Session。

`with ... as (ticket, request_timeout)` 接收的是 `_monitored_slot()` 中 `yield` 的二元组。`with` 在这里是资源管理边界，不是新的 Python 变量作用域；离开代码块时会继续执行相应的清理逻辑。

#### 4. `prepare_turn()` 只是准备，不是保存

新 Session 在 `prepare_turn()` 中只是创建对象，尚未写入 Store；已有 Session 会取出快照，再与当前用户输入组成本轮 messages。

`SessionTurn.committed` 没有显式传参，是因为 dataclass 字段已经声明了默认值 `False`。只有 `commit_turn()` 成功后，用户输入与助手回答才作为一对完整消息写入历史，并把 `committed` 改为 `True`。

找不到客户端指定的 Session 时，当前 `KeyError` 来自 `SessionStore.get()` 的字典查询，不是 JSON `.get()`。此时虽然模型还没运行，但请求已经通过 `acquire()` 进入 `RUNNING`，所以 404 前必须 `fail(ticket)`，离开 `with` 时再释放执行槽。

#### 5. 预算申请的是增量，不是重复申请整份 KV

生成前的估计分为三层：

```text
estimated_final_bytes：本轮结束后整个 Session 最多需要多少 KV 空间
previous_bytes：该 Session 已经入账多少
additional_bytes：本轮还需要追加多少预算
```

`max_new_tokens - 1` 对应最后一个采样 Token 可能只输出、不再进入 KV 的语义。`reserve(additional_bytes)` 申请的是预算额度，不是立即分配张量；预算不足时返回 503，并同时完成请求失败标记与执行槽释放。

生成后的 `actual_kv_bytes > estimated_final_bytes` 只是事后防御性检查，因为真实 KV 已经产生，不能把这一行当成实时的内存硬限制。

#### 6. 两条流：生成器与 SSE 输出队列

`stream_generation()` 是生成器。调用它只创建生成器对象，第一次 `next(stream)` 才真正推动模型执行：

```text
yield token_id：暂停并交出一个中间 Token
return GenerationResult：结束迭代，把最终结果放入 StopIteration.value
```

当前手动 `while True + next()` 而不是普通 `for`，正是因为既要中间 Token，也要通过 `stop.value` 取得最终 `GenerationResult`。

这条单线程拉取链路不同于后面的跨线程输出链路：

```text
生成器 yield / next：同一请求线程中的状态暂停与恢复
StreamEventBuffer + SSEWriter：生成线程与网络写入线程之间的有界队列
```

`OutputProcessor` 负责增量解码和 SSE 封装；`writer.emit()` 只是投递事件，实际 socket 写入由后台 Writer 完成。输出超时限制的是队列满时等待空位的时间，不是整个生成请求的超时。

#### 7. 提交与清理分别完成什么

正常离开生成循环后，顺序是：

```text
取得完整 assistant_output 与真实 KV 字节数
→ 提交前最后一次显式取消检查
→ begin_commit() 建立取消与提交的互斥边界
→ commit_turn() 保存文本历史
→ 保存完整 SessionCacheEntry
→ commit_session() 用真实总 KV 更新账本并结算 reservation
→ 投递 done 汇总事件
→ finish(ticket) 标记 FINISHED
```

完整 `token_ids` 与 `cached_token_count` 必须分开：前者是逻辑序列，后者才是真实 KV 覆盖长度。CacheEntry 是全量覆盖保存，但本轮计算可能复用了旧 KV，因此全量覆盖不等于全量重算。

`FINISHED` 表示本轮请求成功，不是整个 Session 对话结束。`finish()` 也不代替 `release()` 归还执行槽。

最后的 Writer 清理由四步构成：

```text
release_if_active：只释放仍未结算的预算凭证，避免重复释放
writer.close：关闭队列，让 Writer 消费完剩余事件后退出
writer.join(timeout=1)：给后台线程最多一秒正常退出
仍存活时 abort 并再次 join：中止连接，尝试唤醒阻塞写入
```

这套顺序是先优雅关闭，再尝试中止；Python 不能把它理解成对线程的绝对强杀。

#### 8. 本轮边界

这一轮只做了代码阅读、注释与概念校正，没有新增实现，也没有重新执行全量测试；65 项测试仍是 2026-12-16 的真实运行基线，不写成本日新增验收。

`resolve_cache_reuse` 的前缀复用细节、`stream_generation` 内部实现、FIFO 与 TimeoutMonitor 的完整并发逻辑，仍可在后续单独二读。异常分支本轮已快速经过，需要时应回到对应测试复核，而不是把一次通读写成已经全部掌握。

### 2026-12-17 · `CacheReuse` 与 `past_kv` 的真实形状

下午开始拆上午暂时留作黑盒的 `resolve_cache_reuse()`。先确认 `CacheReuse` 四个字段各自回答的问题：

```text
input_ids：本轮实际需要送入模型计算的增量 Token IDs
past_kv：可以复用的旧 KV 内容
position_offset：本次 input_ids 在完整序列中的起始位置
reused_token_count：本次跳过了多少 Token 的重复计算
```

例如旧 KV 覆盖 `[A, B]`，本轮完整输入为 `[A, B, C, D]`，则增量输入是 `[C, D]`，`position_offset=2`。模型不能把 C、D 的位置重新当成 0、1，而应继续使用 2、3。这个偏移服务于位置编码，不负责执行 KV 拼接。

#### 一次关于 `reused_token_count` 的错误推导

我最初把 `past_kv` 想象成“每个 Token 在每一层的 KV 都展开成一个列表元素”，于是尝试用下面的公式反推 Token 数：

```text
reused_token_count = len(past_kv) / layers
```

这个公式只有在 `len(past_kv) = layers × token_count` 的扁平结构下才可能成立。后来重新看生产端，发现当前模型是按层组织的：

```python
past_kv = [
    (第 1 层的 K, 第 1 层的 V),
    (第 2 层的 K, 第 2 层的 V),
    # ...
]
```

`squid-llms/src/squid/model/v4_qwen3/gpt.py` 在每层 Forward 后执行 `present.append(present_kv)`，所以：

```python
len(past_kv) == 层数
len(past_kv[0]) == 2  # 第一层的 K 和 V
```

真正被我漏掉的是：**元组 `(K, V)` 里面不是两个标量，而是两个包含全部缓存 Token 的张量。**

当前 K、V 的序列布局可以写成：

```text
[batch, kv_heads, cached_token_count, head_dim]
```

因此：

```python
past_kv[0]       # 第一层的 (K, V) 元组，没有 .shape
past_kv[0][0]    # 第一层的 K 张量
past_kv[0][1]    # 第一层的 V 张量
```

`past_kv[0][0].shape` 和 `past_kv[0][1].shape` 才是张量形状。项目已有代码在 `squid-llms/src/squid/generate/chat.py:94` 通过下面的方式读取缓存长度：

```python
cache_length = present_kv[0][0].shape[2]
```

假设模型有 28 层、缓存了 20 个 Token：

```text
len(past_kv) = 28
reused_token_count = 20
past_kv[0][0].shape[2] = 20
```

`reused_token_count` 的计量单位始终是序列中的 Token，不需要乘除层数。层数、K/V 两侧、KV Head 数、Head 维度和元素字节数只在计算 KV 存储大小时进入公式。

这次误解的根本原因是只看到了 `past_kv` 外层列表和 `(K, V)` 元组，没有继续展开到张量形状。以后遇到 `Any` 或嵌套缓存结构，不能仅凭变量名猜测，需要继续核对生产端怎样 append、消费端怎样索引，以及每一维的实际含义。

本轮结论来自源码对照，没有新增实现或执行新的模型实验。

#### 进一步澄清：`append` 按层，`cat` 按 Token

继续回到模型生产端以后，我确认了真正区分这两种增长的代码。模型每次 Forward 都新建 `present`，再按层读取旧缓存：

```python
for index, block in enumerate(self.trf_block):
    past = past_kv[index] if past_kv is not None else None
    x, present_kv = block(
        x,
        past_kv=past,
        position_offset=position_offset,
    )
    present.append(present_kv)
```

这里的 `append` 是每完成一层，就追加该层的 `(K, V)`，不是每生成一个 Token 就追加一个外层元素。因此，完整 Forward 后：

```python
len(past_kv) == len(self.trf_block)
past_kv[index] 对应当前 index 那一层的旧 K / V
```

下一次 Decode 又会重新创建 `present`，不会把旧外层层列表继续加成 29 层、30 层。Token 的增长发生在每层内部，通过 `torch.cat(..., dim=2)` 拼接 K、V 的序列维度。

所以当前结构可以压缩为：

```text
past_kv 外层：按层索引，长度等于模型层数
past_kv[i]：第 i 层的 (K, V)
j = 0 / 1：分别选择 K / V
past_kv[i][j].shape[2]：该层当前缓存的 Token 数
```

即：

```text
[batch, kv_heads, cached_token_count, head_dim]
                         ↑
                   KV 沿这一维增长
```

例如从 20 个缓存 Token 增长到 21 个：

```text
len(past_kv)：始终等于模型层数
past_kv[i][j].shape[2]：20 → 21
```

因此，如果确实需要从张量反推缓存长度，第一层 `past_kv[0][0].shape[2]` 就可以；完整 Forward 后各层的 Token 维长度应一致，不必因为看到 `append` 就取最后一层。即使取最后一层，也应写 `past_kv[-1]`，而 `past_kv[len(past_kv)]` 会越界。

最终记忆方式是：

> **外层按层索引，长度不变；每层内部的 K / V 张量沿 Token 维度拼接增长。**

### 2026-12-17 · `resolve_cache_reuse` 与生成器的惰性执行

继续读完 `resolve_cache_reuse()` 后，可以把它理解为一个纯计算函数：

```text
SessionCacheEntry（以前保存的缓存）
+
full_input_ids（本轮完整输入）
        ↓
CacheReuse（本次推理的复用方案）
```

#### 1. `fallback` 不是失败，而是放弃复用

`fallback` 的内容是：

```text
input_ids = 完整输入
past_kv = None
position_offset = 0
reused_token_count = 0
```

缓存不存在、元数据不合法或前缀不一致时都会使用它。请求不会因此失败，而是退回完整重算。核心原则是宁可失去一次加速机会，也不能使用无法证明匹配的 KV。

两组长度检查分别验证：

```text
cached_count <= len(entry.token_ids)：缓存自己的元数据是否自洽
cached_count <= len(full_input_ids)：旧缓存是否可能作为本轮输入的前缀
```

旧 KV 比本轮完整输入更长，只能说明旧 KV 不能作为本轮前缀，不能单凭这一点断定本轮输入算错；也可能是缓存元数据、Session 对应关系或模板发生了变化。但在同一 Session、历史只追加且 Tokenizer 与模板不变的限定下，正常流程不应出现这种倒退。

#### 2. 前缀匹配与增量输入

```python
cached_prefix = entry.token_ids[:cached_count]
current_prefix = tuple(full_input_ids[:cached_count])
```

即使已经有 `session_id`，仍要比较 Token 前缀，因为 Session 标识只能说明缓存归属，不能证明当前输入与缓存内容一致。

`delta_input_ids` 是完整输入中尚未被旧 KV 覆盖的尾部，不一定全是本轮新产生的 Token。它可能包含上一轮已经输出、但尚未进入 KV 的最后一个采样 Token。

如果前缀相同且 `delta_input_ids` 为空，说明旧 KV 已覆盖整个输入。当前缓存没有保存旧 logits，仅有 `past_kv` 不能直接采样下一个 Token，而 `stream_generation()` 也不接受空输入，所以当前实现抛出 `ValueError`，而不是拿空输入调用模型。

#### 3. 最后一个 Token：EOS 与长度上限采用同一缓存语义

当前生成循环先采样并输出，再决定是否继续 Forward：

```text
采样并 yield
→ EOS：结束，不再把 EOS 送入 Forward
→ 达到长度上限：结束，不再把最后的普通 Token 送入 Forward
→ 否则：继续 Forward，让该 Token 进入 KV
```

因此，最后一个 Token 尚未进入 KV 不只是 EOS 的特殊情况，长度上限结束的普通 Token 也一样。这是为了避免在本轮结束时，仅为缓存最后一个 Token 再额外支付一次 Forward。

但这不等于最后一个 Token 永远没有复用价值。下一轮是否使用它，取决于下一轮实际输入是否包含它：普通回答文本可能进入历史，EOS 或结束标记是否进入历史则取决于 Chat Template。需要时，它会进入下一轮的 `delta_input_ids` 再补算。

我还进一步区分了一个产品语义问题：长度截断的回答可能不完整，是否值得进入后续对话历史，是 Session 提交策略；如果这些 Token 已经成为后续输入，能否复用其计算，是缓存策略。当前实现把 `finish_reason=length` 视为正常结束并提交，所以缓存层不能自行把截断回答当成无意义内容。

#### 4. 生成器在第一次 `next()` 之前不会执行函数体

我原先以为 `yield` 位于函数中间，所以调用 `stream_generation()` 时会先执行前半部分。实际不是这样：只要函数体中存在 `yield`，这个函数就是生成器函数，调用它只会创建生成器对象。

```python
stream = stream_generation(...)
```

此时参数校验、变量初始化和 Prefill 都还没有执行。第一次：

```python
next(stream)
```

才会从函数开头执行：

```text
参数校验
→ 初始化状态
→ Prefill
→ 采样第一个 Token
→ 遇到 yield
→ 暂停并返回 token_id
```

之后每次 `next(stream)` 都从上次 `yield` 的位置继续，而不是“值被取走后自动运行”。

生成器最终 `return GenerationResult(...)` 时，会抛出 `StopIteration`，最终结果通过 `stop.value` 获取。正确类名是 `StopIteration`，不是 `StopIteratorError`；`Iterator[int]` 只描述普通迭代元素是 Token ID，最终的 `GenerationResult` 不属于普通迭代元素。

本轮仍然是源码阅读与概念修正，没有新增实现，也没有把源码结论冒充为新的模型实测。

### 2026-12-17 · `runtime`：增量 Prefill 与 Decode 闭环

这一轮把 `stream_generation()` 的输入形状、Prefill / Decode 边界和采样结果重新对齐，暂不继续深入模型层实现。

#### 1. 三个 Token 变量不能混在一起

`CacheReuse` 中没有 `full_input_ids`。完整输入一直由 `do_POST()` 的 `full_input_list` 保存，真正传入生成器的是 `reuse.input_ids`：

```text
full_input_list：完整逻辑输入，保留在 do_POST 中
reuse.input_ids：本次需要 Forward 的输入，无缓存时是全量，有缓存时是增量
generated_token_ids：本轮之后采样出来的新 Token
```

因此，`stream_generation()` 接收到的 `input_ids` 形状虽然统一为 `[B, T]`，当前 `B=1`，但 `T` 表示的是**本次实际需要计算的 Token 数**，不一定是完整 Prompt 长度。

`input_ids[0]` 取的是 Batch 中第一条完整序列，不是第一个 Token；`input_ids[0].tolist()` 得到本次待计算的 Token ID 列表。只有 `input_ids[0, 0]` 才是第一个 Token。

`prompt_token_ids` 这个变量名在缓存复用场景下容易误导，因为此时它实际保存的是增量输入，而不是完整 Prompt。当前先通过注释明确语义，不借复习之机改名或重构。

#### 2. 完整还是增量由缓存决定，Prefill 还是 Decode 由阶段决定

初始 `input_ids` 始终用于本轮的第一次 Forward，也就是 Prefill：

```text
无缓存 Prefill：完整 Prompt [1, L]，position_offset = 0
增量 Prefill：未缓存 Token [1, D]，position_offset = 旧 KV Token 数
后续 Decode：每次一个 next_token [1, 1]
```

即使本轮复用了旧 KV，也仍然需要增量 Prefill，不是完全没有 Prefill。

在当前实现里，一轮用户对话对应一次 `/v1/generate` 请求和一次 `stream_generation()` 调用。放到整个多轮 Session 中，则每轮都会有自己的 Prefill / Decode 过程。

循环前的第一次 `model(input_ids, ...)` 是 Prefill；循环内部则包含采样、输出、停止判断和必要的 Decode Forward，不能简单把整个 `for` 都当成 Decode Forward。

#### 3. 位置偏移与计算数量

Prefill 调用时，`position_offset` 表示本次输入在完整序列中的起始位置。Forward 完成后：

```python
position_offset += input_ids.shape[1]
```

更新为下一次 Decode 的起始位置：

```text
历史已缓存 Token 数 + 本次 Forward 的增量 Token 数
```

`num_computed_tokens` 使用同样的口径，后续只有真正执行 Decode Forward 时才递增。最后一个仅被采样输出、没有送回模型的 Token 不计入其中。

生成 `N` 个 Token 时，典型计算结构是：

```text
1 次 Prefill
N 次采样
最多 N - 1 次 Decode Forward
```

首 Token 遇到 EOS，或 `max_new_tokens=1` 时，可以有一次采样但零次 Decode Forward。这里的“没有 Decode”不等于“没有采样”。

#### 4. `next_token` 与 `.item()`

`logits[:, -1, :]` 取最后位置的词表 logits，形状为 `[B, vocab_size]`。`sample_next()` 再采样一个 Token，所以 `next_token` 的形状是 `[B, 1]`，当前就是 `[1, 1]`。

两种采样路径都保留这一维：

```python
torch.multinomial(probas, num_samples=1)
torch.argmax(logits, dim=-1, keepdim=True)
```

`.item()` 把只含一个元素的张量提取为 Python 标量：

```text
next_token：Tensor [1, 1]，用于下一次 model(...)
next_token_id：Python int，用于列表、EOS 比较和 yield
```

它不是通用的张量转列表方法，张量中有多个元素时不能直接使用。

#### 5. 本轮注释修正

- `len(generated_token_ids) >= max_new_tokens` 是“达到”长度上限，不是“超过”。
- EOS 分支跳出的是推理中的 Decode 循环，不是训练。
- 正确异常名称是 `StopIteration`，不是 `StopIterator` 或 `StopIteratorError`。
- `position_offset` 应使用“历史已缓存 Token 数”，不是“历史文本数量”。
- 显式写出 `finish_reason = "length"` 与默认值重复，但语义更明确，不改变行为。

最终把函数压缩为：

```text
校验输入
→ Prefill 一次
→ 循环：
    采样 Token
    yield 输出
    EOS / 长度上限则停止
    否则 Decode Forward，并更新位置与计算数量
→ return GenerationResult
```

本轮完成的是 Runtime 源码复习和少量注释澄清，没有新增模型能力或重新执行生成验收，不把旧测试结果写成本轮新增证据。

### 2026-12-17 · FIFO：执行槽、等待队列与条件变量

这一轮按请求发生顺序读完 `FIFOScheduler` 的主要路径：`submit → acquire → finish / fail → release`，随后补了 `cancel`、`cancel_request`、`_complete` 和 `tracker` 属性入口。

#### 1. 字段分别负责什么

```text
_condition：保护 Scheduler 共享状态，并提供等待 / 唤醒机制
_waiting：保存等待执行的 ticket，使用 deque 实现 FIFO
_running：当前占用执行槽的 ticket；None 表示空闲
_tickets：活跃 ticket → request_id 的映射，不是完整历史
_cancelled：等待中被取消、需要让 acquire() 感知的 ticket 暂存区
_tracker：按 request_id 保存当前状态与状态迁移历史
```

`ticket` 是每次 `submit()` 新建的 `object()`，只表示内部执行资格；`request_id` 才是业务与外部接口使用的请求标识。状态属于 Request，不属于 Ticket。

#### 2. `Condition` 不只是加锁

`Condition()` 默认内部创建一把 `RLock`。`with self._condition:` 表示进入时获取锁、离开时释放锁，保护 `_waiting / _running / _tickets` 等共享数据。

`wait()` 的关键语义是：

```text
暂时释放锁并等待
→ 被唤醒后重新获得锁
→ 返回并重新检查条件
```

因此，等待中的线程不会一直持有锁，其他线程才有机会修改 `_running`、移除队首 ticket 或写入取消状态。

被唤醒不等于一定能执行，所以必须使用 `while` 重新检查，而不能用一次 `if` 代替。`notify_all()` 也只是通知共享状态可能变化，不负责把执行槽分给某个请求。

#### 3. 为什么执行槽和队首要同时检查

`acquire()` 的可执行条件是：

```text
_running is None
并且
_waiting[0] is 当前 ticket
```

`_running` 只保证互斥，不能决定执行槽空出后轮到谁。如果只检查 `_running`，多个被唤醒的请求谁先抢到锁谁就可能执行，无法保证 FIFO。

也不能在当前实现里等待 `_running is ticket`，因为 `_running = ticket` 的赋值就在等待循环之后。这样会形成“只有获得执行槽才能退出等待，但只有退出等待才能获得执行槽”的自等待。

退出等待后，`acquire()` 在同一个 Condition 锁内完成：

```text
request_id：WAITING → RUNNING
_waiting：popleft()，弹出已经确认过的队首 ticket
_running：设置为当前 ticket
```

`acquire()` 没有返回值，获取执行权限体现为这组调度状态变化。

#### 4. `release()` 不等于 `finish()` 或 `fail()`

`finish()` 与 `fail()` 通过 `_complete()` 写入业务终态并移除活跃 ticket 映射；`release()` 负责归还执行槽、清理残留映射并唤醒等待者。

`release()` 检查的是 `_running is ticket`，即执行槽是否属于这张 ticket，不检查线程身份。只有 `CANCELLING` 会在释放时落成 `CANCELLED`，正常成功或失败必须由业务显式调用 `finish()` 或 `fail()`。

清理使用：

```python
self._tickets.pop(ticket, None)
```

是因为 `_complete()` 可能已经删除过映射。第二个参数是“不存在时的默认返回值”，不是写入 None，可以避免重复清理时抛出 `KeyError`。

#### 5. 取消为什么有 WAITING 与 RUNNING 两条路径

等待中的请求没有开始模型计算，可以立即完成：

```text
WAITING → CANCELLED
从 _waiting 移除
写入 _cancelled 通知区
移除 _tickets 活跃映射
唤醒 acquire()，由 _raise_if_cancelled() 抛出异常
```

运行中的请求不能被取消线程强杀，只能：

```text
RUNNING → CANCELLING
→ 生成线程在安全点观察并退出
→ release() 再落成 CANCELLED
```

`cancel_request(request_id)` 是面向客户端和 TimeoutMonitor 的适配入口：外部不需要知道内部 ticket，由它找到 ticket 后复用 `cancel(ticket)` 的统一状态机。查找与取消之间请求可能已经结束，此时会返回“未知或已结束”，不会误取消其他请求。

#### 6. `tracker` 的 `@property`

`scheduler.tracker` 通过 `@property` 返回同一个 `_tracker` 对象，不是副本，也不需要写成 `tracker()`。它提供了一个不能直接替换引用的公开属性入口，但 Tracker 对象自身的方法与状态修改能力仍然存在。

Scheduler 与 Tracker 使用两把不同的锁：前者保护排队与执行状态，后者保护 `_states / _history`。当前调用顺序统一为 Scheduler Condition 锁 → Tracker 锁，不是同一把普通 Lock 的重复获取；Tracker 也不会反向调用 Scheduler。

#### 7. 阅读开始时的三个问题

**问题一：为什么有 `_running` 还不够，还要检查 `_waiting[0]`？**

因为 `_running` 只能回答“有没有人正在执行”，不能回答“空出来后轮到谁”。队首检查把互斥执行进一步约束为 FIFO，避免被唤醒的请求按抢锁顺序插队。

**问题二：`wait()` 等待期间，其他线程怎样有机会修改 `_running` 和 `_waiting`？**

`wait()` 会暂时释放 Condition 内部的锁。其他线程因此可以获取同一把锁，释放执行槽、修改队列或写入取消状态，再调用 `notify_all()`。等待者被唤醒后重新拿锁，并重新检查自己的执行条件。

**问题三：为什么 `release()` 最后要 `notify_all()`，而不是只唤醒某一个固定请求？**

当前 Condition 不会替我们指定下一张 ticket，锁的重新获取顺序也不能代表 FIFO。唤醒后，每个请求都检查“执行槽是否空闲、队首是否是自己”：队首请求继续，其余请求再次等待。这样实现简单且语义统一，代价是可能有不必要的唤醒，后续有性能证据时再评估更精细的通知方式。

本轮是 Scheduler 源码阅读与注释修正，没有新增调度能力或重新执行并发测试；上述结论以当前单执行槽 FIFO 实现为边界。

### 2026-12-17 · `RequestStateTracker`：状态、历史与一致性

这一轮完整读完 `scheduler/state.py`，把 Scheduler 的执行动作与 Tracker 的状态记录对应起来。

#### 1. Tracker 是共享实例，不是单例

每个 `FIFOScheduler` 默认创建一份自己的 `RequestStateTracker`，当前服务因为共享一个 Scheduler，所以所有请求间接共享一份 Tracker。类本身没有单例限制，多个 Scheduler 可以拥有不同 Tracker，也可以显式注入同一个。

Tracker 内部保存：

```text
_states：request_id → 当前 RequestState
_history：request_id → list[StateTransition]
_clock：用于获取时间的时钟函数，不是初始化时保存的时间戳
_lock：保护上述共享状态
```

默认时钟是 `time.monotonic`，调用后返回 float 秒数，用于确定迁移先后和计算时间间隔，不是日期时间。它与 Java `System.nanoTime()` 都使用单调时钟，但后者返回纳秒整数；Python 如需纳秒可使用 `time.monotonic_ns()`。

`StateTransition.at` 就是每次注册或迁移时调用 `self._clock()` 得到的时间。

#### 2. 注册、迁移与历史快照

`register()` 在锁内检查重复注册，初始化：

```text
当前状态 = WAITING
第一条历史：WAITING → WAITING
```

第一条记录不是实际状态变化，而是请求进入 Tracker 的起点和注册时间，使每个请求从一开始就有可追踪的历史。

`transition()` 的顺序是：

```text
读取 current
→ 拒绝未知 request_id
→ 根据 ALLOWED_TRANSITIONS 校验 current → to_state
→ 创建 StateTransition
→ 更新 _states
→ 追加 _history
```

非法迁移在修改数据前被拒绝，不会污染当前状态或历史。`FINISHED / CANCELLED / FAILED` 对应空的可迁移集合，不能再次进入其他状态。

`history()` 返回 `tuple(self._history[request_id])`，创建一个新的、不可变的元组容器，但不深拷贝其中的 StateTransition 对象。它避免调用方通过 `append / remove` 修改内部列表，并保留调用当时的历史快照；后续 Tracker 新增记录不会反向修改旧元组。

类型标注 `tuple[StateTransition, ...]` 表示任意长度、每个元素均为 StateTransition 的元组，不是必须固定两个元素。

#### 3. 阅读开始时的四个问题

**问题一：`register()` 的初始状态和第一条历史记录是什么？**

当前状态是 `WAITING`，第一条历史是 `WAITING → WAITING`，记录请求以等待状态进入 Tracker。

**问题二：`transition()` 为什么先检查合法迁移，再修改 `_states` 和 `_history`？**

为了在执行任何写入前拒绝非法路径，防止非法迁移污染当前状态和历史记录。状态校验、更新和历史追加由同一把 Tracker 锁保护。

**问题三：`current_state()` / `history()` 为什么读取也需要锁？**

因为读与写必须共享同一把锁，读取才能与迁移过程保持一致的并发边界，避免在状态和历史正在更新时取得不一致的中间视图。`history()` 还在锁内完成快照构造。

**问题四：`history()` 为什么返回 tuple，而不是直接返回内部列表？**

为了把内部可变列表转换成独立的不可变快照，防止外部直接修改 Tracker 的历史容器。这里是容器层面的浅拷贝，StateTransition 对象本身没有复制，但 frozen dataclass 防止其字段被重新赋值。

本轮只完成状态机源码复习，没有修改状态定义或重跑状态迁移测试。

### 2026-12-17 · `RequestTimeoutMonitor`：每请求一次的超时触发器

这一轮重新读完自己此前实现的 `scheduler/timeout.py`，把 Monitor、Timer、Scheduler 和 Worker 之间的关系重新串起来。

#### 1. 每个请求一个 Monitor，共享一个 Scheduler

当前模型是：

```text
一个 request_id
→ 一个 RequestTimeoutMonitor
→ 一个独立 Timer、Lock、_expired、_closed
→ 多个 Monitor 共享同一个 Scheduler
```

`timeout_seconds` 是当前监控器的超时配置，不是保存在 Scheduler 上的全局状态。请求完成 submit 注册后再启动 Timer，可以避免极短超时下 Timer 先于 request_id 注册执行。

`Timer` 是延迟执行回调的一次性定时器，不是单纯的时钟函数。构造时传入 `self._on_timeout` 这个绑定方法引用，没有立即调用；只有 `start()` 后才开始计时，到期且未取消时由 Timer 线程执行回调。

`daemon=True` 表示守护线程，不是守护进程：当进程中只剩守护线程时，Python 进程可以退出，不必等尚未到期的 Timer。

#### 2. `_expired` 表示超时取消被接受，不是取消已完成

Timer 到期后调用：

```python
self._scheduler.cancel_request(self._request_id)
```

只有 Scheduler 接受本次取消，才设置 `_expired=True`。对于 RUNNING 请求，这可能只完成了 `RUNNING → CANCELLING`，真正 `CANCELLED` 仍要等生成线程退出并释放执行槽。

这个标记也不是“消息是否发出”，而是“本次超时是否成为请求取消的实际原因”。如果客户端先取消、请求先提交或请求已经结束，Timer 随后的取消被拒绝，就不能把结果误标为 timeout。

#### 3. 为什么 Monitor 锁要覆盖取消与读取

Timer 在同一把锁内执行：

```text
cancel_request()
→ _expired = True
```

Worker 被唤醒后读取 `expired` 时也必须获取同一把锁。这样可以避免 Scheduler 已接受超时取消，但 Worker 赶在 `_expired=True` 之前读取并把 timeout 误报为 cancelled。

`close()` 会设置 `_closed=True` 并取消 Timer，但不能强杀已经开始执行的回调。若 close 先获得锁，后进入的回调会看到 closed 并返回；若回调先获得锁，close 会等它完成当前取消判断。

#### 4. 为什么部分异常表示超时失效

`KeyError / RuntimeError` 在当前场景中可能表示：请求已结束、已进入 COMMITTING、已在 CANCELLING 或取消重复。这些往往是正常竞争结果，不应再把原本可以正常完成的请求变成系统错误，所以本次超时失效，`_expired` 保持 False。

Timer 回调运行在独立线程中，异常不会自动传播到创建 Monitor 的请求线程。Java 子线程也有类似边界：异常需要 UncaughtExceptionHandler、Future、队列或回调等显式通道传递，不能靠 `start()` 调用方的 `try / except` 捕获。

因此，当前选择让预期的取消竞争在 Monitor 内收敛；未来若需要统计“超时失效次数”，可以通过可观测性补充，而不是让 Timer 线程异常干扰请求结果。

#### 5. 本轮三个问题

**为什么只有 `cancel_request()` 成功，才能把 `_expired` 设为 True？**

因为 Scheduler 可能收到请求但拒绝取消。只有本次超时取消真正被接受，才能把请求结束原因标为 timeout。

**为什么 `_on_timeout()` 和读取 `expired` 使用同一把锁？**

为了让“Scheduler 接受取消”和“Worker 读取取消原因”之间保持一致，避免 Worker 在标记完成前把 timeout 误读为普通 cancelled。

**为什么 `KeyError` 和 `RuntimeError` 不继续向外抛？**

因为当前它们主要表示提交、结束或主动取消先赢的正常竞争，而且 Timer 线程异常不会自动传回请求线程。当前让超时失效并保持原请求结果，比制造一个跨线程未处理异常更符合语义。

本轮是既有 Timeout 实现的复盘，没有新增超时能力或重新执行超时测试。

### 2026-12-17 · `MemoryBudgetManager`：从预留到结算的账本闭环

这一轮读完 `memory.py`，确认当前实现虽然保守，但“预留、提交、释放、Session 删除”在逻辑上已经闭环。

#### 1. 一份共享账本，两类占用

`MemoryReservation` 是一次预算预留的凭证，包含 `reservation_id` 与 `nbytes`，不代表实际张量内存。`frozen=True` 防止凭证字段被重新赋值。

整个服务共享一个 MemoryBudgetManager，内部字段分别是：

```text
_total_bytes：所有 Session 与活动预留共享的 KV 总预算
_reserved_bytes：所有活动预留的总额
_reservations：reservation_id → 仍活跃的 MemoryReservation
_session_bytes：session_id → 已提交的真实总 KV 字节数
_lock：保护账本
```

`_reservations` 不是历史记录，提交或释放后就会移除。新 Session 和已有 Session 的下一轮生成都可能持有活动预留。

可用预算每次动态计算：

```text
available = total
          - 所有活动预留
          - 所有 Session 已提交 KV
```

活动预留即使尚未形成真实 KV，也必须先扣除，否则并发请求可能重复花掉同一份预算。

#### 2. 严格释放与兜底释放

`release()` 要求预留必须存在，否则抛出 RuntimeError，用于暴露重复释放或生命周期错误。

`release_if_active()` 则是存在就释放、不存在就忽略，适合 finally：正常路径中 commit_session 已经结算预留，异常路径中预留可能仍然活跃，两种结果都不能让清理再次报错。

两者释放的都是 `_reserved_bytes`，不会修改 `_session_bytes`。

#### 3. 为什么提交时使用账本中的 `existing`

正常路径中，传入的 reservation 与账本中的 existing 通常是同一个对象。但 commit 仍先按 reservation_id 查询账本：

- 验证预留仍然活跃，没有提前释放或结算；
- 使用最初 reserve 时保存的权威 nbytes，而不是盲目信任调用方传入的对象。

即使 frozen dataclass，也不能阻止调用方用同一个 ID 构造不同 nbytes 的新对象，因此以账本记录为准更稳妥。

#### 4. `actual_bytes` 是真实总 KV，不是本轮增量

本轮允许达到的总 KV 上限是：

```text
allowed_bytes = previous_bytes + existing.nbytes
```

其中 previous_bytes 是生成前已经入账的旧 KV 总量，existing.nbytes 是本轮预留的增量预算。

生成后的 `actual_bytes` 是整个 Session 的真实总 KV，必须满足：

```text
actual_bytes <= allowed_bytes
```

校验通过后，在同一锁内完成：

```text
从 _reservations 移除凭证
从 _reserved_bytes 减去全部预留额
用 actual_bytes 整体替换 _session_bytes[session_id]
```

估计未用完的部分随着整笔预留结算自然释放，不需要额外退款计算。Session 入账是整体替换，不是在旧值上继续累加。

生成前虽然不知道真实生成长度，但已经能按 max_new_tokens 做最大估计，所以当前采用“生成前保守预留、生成后真实核算”，而不是生成前完全无法预估。

#### 5. `ReservationScope` 与 Session 删除

`reservation()` 使用一个类形式的上下文管理器，把 reserve 与 release_if_active 包装进 with：

```text
进入 __enter__：manager.reserve()，返回 MemoryReservation
离开 __exit__：manager.release_if_active(self.value)
```

外层 self 是 MemoryBudgetManager，内层 self 是 ReservationScope，self.value 才是真正的 MemoryReservation。with 后面的对象需要实现 `__enter__ / __exit__`，`@contextmanager` 则是另一种生成器封装方式。

`release_session()` 直接删除 `_session_bytes[session_id]` 并返回原入账值。available 是动态计算的，不需要再维护一个已用总量字段。它只释放账本，不负责删除真实 KV，也不影响其他请求的活动预留；真实 CacheEntry 删除需要由 CacheManager 或 Lifecycle 配套完成。

#### 6. 设计候选：从保守预留到动态追加

当前按 max_new_tokens 一次预留最大值，优点是预留成功后一般不会在中途因预算不足失败，缺点是可能高估并降低预算利用率。

一个可继续研究的方向是分块追加：

```text
生成前：预留 Prompt 与少量 Decode 空间
生成中：每 N 个 Token 检查一次
接近边界：在下一步 Forward 前追加预算
```

这里应按 Token / Decode step 而不是单纯按时间检查，因为 KV 增长由 Forward 驱动，两次时间检查之间可能已经超支。

动态追加必须同时定义中途预算不足的语义：已经流式输出的内容算失败、保留部分回答、提前结束，还是整轮不提交。当前单笔 reservation 也需要演进为可增长凭证或同一请求的多笔预留管理。

另一个方向是借鉴运行时画像思想，统计真实生成长度、P50 / P95 与 EOS 比例，用历史分布决定初始预留，再保留 max_new_tokens 作为绝对上限。JIT 热点判断主要服务于代码优化，这里借鉴的是“根据运行时统计自适应调整”的思想，而不是直接照搬机制。

统计预测只能优化初始预留，不能替代确定性的追加与拒绝机制。新 Prompt、新任务和采样参数变化都可能使历史分布失效。

最后，当前账本只覆盖最终 KV 张量，没有覆盖 torch.cat 临时副本、激活和 logits 等峰值开销。动态预算也不等于完整内存安全，这些边界必须在后续设计中单独计算。

以上两项仅记录为后续设计候选，本轮没有修改预算实现，也没有执行新的压力或性能实验。

### 2026-12-17 · 设计随想：KV 可重建，与 JVM GC 有何异同

读完预算账本后，我产生了另一个类比：推理引擎的显存策略是否可以借鉴 JVM？如果只看 KV Cache 的生命周期，它面对的回收问题似乎没有那么复杂，因为 KV 有一个关键性质——**它是可以重新计算的缓存，而不是不可恢复的业务状态。**

这个判断最重要的价值，是区分了正确性与性能：

```text
原始 Token 序列还在
模型与位置编码口径一致
缓存失效后仍能重新 Forward
        ↓
删除 KV 只损失一次加速机会，不应改变生成结果
```

JVM 面对一般业务对象时，不能默认“以后需要再创建一个就行”，因为对象可能包含无法恢复的业务状态。通用 GC 通常只能回收不可达对象，而 KV 更像一种可淘汰缓存：即使以后还会使用，也可以接受未命中并重建。

当前实现已经具备这种正确性基础：

```text
文本历史与 KV 分离
KV 删除后允许完整重算
预算账本同步释放
前缀不匹配时拒绝复用
```

因此，后续真正要优化的不是“能不能删”，而是“什么时候删、删哪一份，才能用最小重算代价换回最多可用内存”。

不过，这个想法也需要两个边界。

第一，**KV 生命周期较简单，不代表完整推理引擎的内存管理都简单。** GPU 还涉及分页、碎片、前缀共享、临时激活、logits、主机与设备间迁移，以及多个请求之间的调度。当前最终 KV 账本没有覆盖这些峰值开销。

第二，**可重建不等于没有代价。** 长 Prompt 重算会增加首 Token 延迟，多个 Session 同时未命中可能形成重算拥塞。淘汰一份热用的长前缀，省下的空间可能远不抵重新计算的成本。

不同 KV 的保留价值不同：

```text
短 Prompt、很少复用的 KV：淘汰代价低
长 Prompt、频繁复用的 KV：淘汰代价高
```

所以 JVM 的分代思想只能作为运行时画像的启发，不能直接推出“越老越应该回收”。老 Session 可能很冷，但它积累的长前缀也可能更贵。TTL、LRU、内存压力淘汰都需要结合真实命中率、重算耗时和延迟目标评估。

我目前把推理引擎的内存管理理解为：

> **GC、可重建缓存淘汰与请求调度的组合，而不只是简化版 JVM GC。**

这条随想来自代码阅读后的设计讨论，不代表已经实现或验证了新的淘汰策略。后续若进入自动淘汰，应先用同一批 Session 对照命中率、重算代价与内存占用，再决定策略，而不是只凭类比下结论。

### 2026-12-17 · `TTLCacheLifecycle`：过期语义与三份状态的联动清理

这一轮读完 `lifecycle.py`，确认 TTLCacheLifecycle 包装 KVCacheManager，并联动 MemoryBudgetManager，为 KV 增加闲置生命周期管理。它协调的是：

```text
KVCacheManager：真实 CacheEntry
_last_used：每个 session_id 最近使用时间
MemoryBudgetManager：该 Session 的预算入账
```

TTL 作用于 KV，不删除 Session 文本历史，也不是给 MemoryBudgetManager 本身设置过期时间。

#### 1. 保存与成功读取都会刷新闲置时间

`save()` 在同一把锁内保存或覆盖 CacheEntry，并把 `_last_used[session_id]` 更新为当前时间。每次保存都会重新计算闲置起点，而不是沿用首次创建时间。

`get()` 先清理过期项，再读取目标缓存；只有读到未过期 CacheEntry 时才刷新 `_last_used`。读取失败不会凭空创建活跃记录。

`last_used()` 只是元数据查询，不会刷新使用时间，因此查询本身不会让 TTL 续期。

#### 2. 过期但尚未删除，不等于仍然有效

`get()` 中的 `_evict_expired_locked()` 会清理所有满足以下条件的 Session：

```text
now - last_used >= ttl_seconds
```

如果目标 Session 已过期，它会先被删除，随后 `get()` 返回 None，上层走 fallback 全量重算。即使旧 KV 在物理上还存在于字典中，逻辑上也不能继续复用。

因此，惰性淘汰的含义是“删除动作延迟到访问时发生”，不是“过期数据在删除前仍然有效”。这样可以防止过期 KV 在读取后被重新刷新时间、错误复活。

当前没有后台定时清理线程；任意一次 get 都可能顺便清理其他过期 Session，也可以显式调用 `evict_expired()` 触发。

#### 3. 删除必须同时处理三份状态

`_delete_locked()` 执行：

```text
从 _last_used 删除时间记录
从 KVCacheManager 删除真实 CacheEntry
调用 release_session() 释放预算入账
```

返回值是本次释放的预算字节数。未知 Session 的删除通过 pop 默认值和 release_session 的零值保持宽容，不会额外抛出 KeyError。

只删除 KV 而不处理预算会留下幽灵占用；只释放预算而不删除 KV会留下可被错误复用的旧缓存；不清理 `_last_used` 则会留下无对应缓存的时间元数据。因此三步必须处于同一生命周期边界。

#### 4. 为什么拆成公共方法与 `_locked` 内部方法

`get / delete / evict_expired / save / last_used` 等公共入口负责获取 Lock；`_evict_expired_locked / _delete_locked` 只在调用方已经持锁时工作，不再重复获取同一把普通 Lock，从而避免自死锁。

单个下划线和 `_locked` 后缀是内部约定，不是 Python 的强制权限控制。外部直接调用 `_evict_expired_locked()` 会绕过锁，可能造成遍历期间并发修改、刚保存的数据被误删，或缓存与预算状态不一致，因此不应作为公共 API 使用。

过期列表先通过列表推导独立生成，再逐项删除，也避免了在遍历原字典时直接改变其大小。

#### 5. 本轮问题与回答

**为什么 `save()` 和成功 `get()` 都会刷新 `_last_used`？**

保存与成功读取都代表这份 KV 仍然活跃，需要把最近使用时间更新为当前时间，重新计算闲置起点。

**为什么 `get()` 要先执行过期淘汰，再读取缓存？**

为了严格执行 TTL：已经过期的缓存即使物理上还在，也必须先删除，不能读取后刷新时间、让它重新复活。目标 Session 过期时，本次读取应得到 None 并走全量重算。

**`_delete_locked()` 为什么同时处理 `_last_used`、CacheEntry 和 `release_session()`？**

因为 KV 生命周期不只有真实缓存，还包括时间元数据和上层预算账本。三者必须同步清理，才能避免缓存已删但预算仍被占用、预算已释放但旧 KV 仍可复用等不一致。

本轮只完成 TTL 源码复习，没有新增后台主动淘汰、LRU 或内存压力策略，也没有重新执行 TTL 实验。

### 2026-12-17 · `StreamEventBuffer`：有界队列、背压与优雅关闭

这一轮读完 `stream_buffer.py`。它不是生成完成后的结果仓库，而是生产者和消费者之间的有界流式事件缓冲区：

```text
生成线程 put
→ deque 暂存事件
→ SSEWriter 线程 get
```

#### 1. 一份共享状态与一个 Condition

核心字段是：

```text
_maxsize：队列中最多同时暂存的事件数，不限制响应总事件数
_items：按 FIFO 保存事件的 deque
_closed：是否停止接受新事件
_condition：保护队列与关闭状态，并协调 put / get 等待
```

put 与 get 共用同一个 Condition，因为它们操作同一份 `_items / _closed`，还需要跨角色通知：put 后唤醒等待非空的消费者，get 后唤醒等待空位的生产者，close 时唤醒双方。

当前使用一个 Condition，所有等待者被唤醒后分别重新检查自己的条件，简单但可能有无效唤醒。Java 的 ArrayBlockingQueue 常见设计是一把锁配 notFull / notEmpty 两个条件队列，可以减少这种竞争；当前先把正确语义放在性能优化之前。

#### 2. `put()`：队满时等待，超时或关闭则拒绝

put 在队列满且未关闭时等待。等待使用同一个绝对 deadline 反复计算 remaining，多次唤醒不会重新获得一段完整 timeout。

可能结果包括：

```text
队列有空位且未关闭：append 入队并 notify_all()
等待超过 deadline：抛出 QueueFullError
进入时已经关闭或等待期间关闭：抛出 QueueClosedError
timeout=None：没有超时上限，等待直到状态改变
```

append 后的 notify_all 主要用于唤醒等待“队列非空”的消费者；其他生产者也会重新检查，但队列仍满时只能再次等待。

put 在 closed 后拒绝新事件，保证关闭后不再继续生产。

#### 3. `get()`：队空时等待，关闭后仍优先排空

get 在队列为空且未关闭时等待。超时返回 None，不使用 QueueFullError。

退出等待后先判断 `_items`：

```text
items 非空：popleft() 消费，notify_all() 唤醒等待空位的生产者
items 为空且 closed：抛出 QueueClosedError
```

因此，即使 closed=True，只要队列里还有事件，get 仍会继续消费。只有“空队列 + 已关闭”才让消费者退出。

这与 put 的关闭行为形成完整配合：

```text
put：closed 后拒绝新事件
get：closed 后继续消费已有事件，直到排空
```

#### 4. `close()` 与剩余时间计算

`close()` 在锁内将 `_closed=True` 并 notify_all，让等待中的生产者和消费者都进入关闭路径。重复调用不会破坏状态。

`_remaining()` 统一处理三种情况：

```text
deadline=None：返回 None，表示不限时
尚未到期：返回剩余秒数
已经到期：返回 0，避免负数等待
```

所以背压不是单纯“有一个队列”，而是有界容量、等待、超时、关闭和相互唤醒共同形成的压力反馈机制；优雅关闭则保证已有事件不因停止生产而被直接丢弃。

本轮只完成缓冲区源码复习，没有修改队列实现或重跑慢客户端测试。

### 2026-12-17 · 关键认知：Buffer 按请求隔离，不按 Server 共享

读到 SSEWriter 的依赖时，我原先以为一个 Server 应该只有一个 StreamEventBuffer。重新对照 `do_POST()` 才发现，Buffer 是在每次 `/v1/generate` 请求中创建的局部对象：

```text
一次 Generate 请求
→ 一个独立 Buffer
→ 一个独立 SSEWriter
→ 一个独立输出线程
→ 一条对应的 HTTP 连接
```

即使两个请求属于同一个 session_id，它们也使用不同的 Buffer。共享的是 Model、Scheduler、SessionManager 等服务组件；输出事件队列属于单次响应。

Server 共享的只是 `output_queue_size` 这个配置值，它决定每个新 Buffer 的容量，不代表 Buffer 实例共享。

这个区分非常关键，因为当前输出链路是：

```text
当前请求的 Buffer
→ 当前请求的 SSEWriter
→ 当前 Handler 的 _write_sse
→ 当前 Handler 的 wfile
→ 对应客户端
```

如果整个 Server 共用一个 Buffer，A、B、C 的事件就会进入同一队列，系统必须额外回答：

```text
每个事件属于哪个 request_id？
由哪个 Writer 取走？
应写入哪条 HTTP 连接？
某个慢客户端是否会阻塞其他客户端？
```

当前没有中央输出路由器，每个 Writer 又只绑定自己 Handler 的 wfile，因此按请求隔离是最直接、最符合所有权的设计：

- 不会把 A 的 Token 写给 B；
- 慢客户端主要影响自己的队列；
- 每个请求的背压、关闭和清理边界独立；
- 不需要额外的 request_id 分流器。

如果以后进入中央 Batch Worker 与统一输出调度架构，共享事件队列才可能有价值，但前提是引入“事件携带 request_id + 中央路由器 + 每请求输出通道”，不能简单把现有 Buffer 改成全局单例。

这次纠正提醒我：

> **Server 只有一个，不代表其中所有对象都只有一个。共享配置、共享服务组件和请求私有资源，需要分别判断生命周期。**

本轮结论来自 `do_POST()` 中 Buffer 与 Writer 的实际创建位置，没有修改现有输出架构。

### 2026-12-17 · `SSEWriter` 与单请求主干首轮闭环

最后一个核心模块是 `sse_writer.py`。每个 Generate 请求都创建独立的 SSEWriter，注入当前 Handler 的 `_write_sse` 和 `_abort_connection`，并由自己的后台线程消费 Buffer。

#### 1. `_run()` 是输出线程的工作循环

`Thread(target=self._run, daemon=True)` 类似于 Java 中给线程提供 Runnable，只是 Python 不要求接口，传入绑定方法即可。

循环只做两件事：

```text
event = buffer.get()
write(event)
```

`buffer.get()` 在空队列时等待，`write()` 在慢网络写入时也可能阻塞。`QueueClosedError` 表示队列已关闭且排空，是正常退出；其他异常保存到 `self.errors` 并关闭 Buffer，让请求线程在后续 `emit()` 中拿到原始异常，而不是后台静默失败。

#### 2. 输出清理是先优雅、再中止

`join(timeout)` 只是请求线程等待 Writer 线程结束，不主动杀线程。正常 finally 中：

```text
writer.close()
→ 关闭 Buffer，停止新事件
→ Writer 继续排空并退出
→ join(timeout=1)，最多等待一秒
```

如果 Writer 仍存活：

```text
abort()
→ 关闭 Buffer
→ 调用 abort_callback
→ shutdown / close socket，尝试唤醒阻塞写入
→ 再 join(timeout=1)
```

abort 不只用于异常分支，也用于优雅关闭失败的兜底。Python 不能保证强杀线程，因此 join 返回也不等于绝对证明线程已退出。

#### 3. 当前单请求主干地图

到这里，当前 V4 单请求版本的核心源码已经按职责走过一遍：

```text
scripts/serve.py
→ 加载模型与共享组件，计算启动配置，装配 Server

http_api.py
→ 请求协议、流程编排、提交边界与资源清理

session.py
→ 文本历史、本轮快照与提交一次语义

cache.py
→ SessionCacheEntry、前缀匹配与增量复用方案

runtime.py
→ Prefill、采样、Decode、GenerationResult

scheduler/base.py + fifo.py + state.py + timeout.py
→ ticket、FIFO 单执行槽、状态历史、取消与超时

memory.py
→ 活动预留、Session 入账、结算与释放

lifecycle.py
→ 闲置 TTL、惰性淘汰与 KV / 预算联动清理

output.py
→ 增量解码与 SSE 事件封装

stream_buffer.py + sse_writer.py
→ 每请求独立的有界输出队列、背压与后台网络写入
```

把它们串起来，仍然是同一条生命周期：

```text
请求接入
→ Scheduler 获得执行资格
→ 准备 Session 与增量输入
→ 预留 KV 预算
→ Prefill / Decode
→ 通过每请求 Buffer 与 SSEWriter 输出
→ 提交或放弃 Session / KV / 预算
→ 清理 Timer、Writer 与执行槽
```

#### 4. 首轮复习的完成边界

这次完成的是主干源码的首轮通读与概念校正，不是所有测试、Smoke 脚本和异常变体都已逐行掌握，也不代表静态 Batch、可观测性、自动淘汰或性能验收已经完成。

本轮没有新增实现，也没有重新执行全量测试；65 项测试仍是 2026-12-16 的真实基线。

## 明日自测：三条请求路径

明天早上先不看代码，分别画出下面三条路径。目标不是背出函数名，而是讲清每一步为什么必须在那里、对象属于谁、资源最后由谁释放。完成后再回到源码和对应测试核对。

### 题目一：无缓存的正常请求

从一次 `/v1/generate` 请求开始，完整复述它如何到达 `FINISHED`。

需要覆盖：

```text
参数校验与 ScheduleRequest
ticket 与 FIFO 执行槽
SessionTurn 的准备
完整输入 Token IDs
KV 预算预留
Prefill、采样与 Decode
OutputProcessor、Buffer 与 SSEWriter
Session / KV / Memory 提交
done、FINISHED 与 finally 清理
```

自问：为什么预算不足需要 fail + release？为什么 done 已投递后仍要释放执行槽？

### 题目二：命中 KV 前缀的第二轮请求

从第一轮保存的 SessionCacheEntry 开始，复述第二轮如何避免完整重算，并保证结果与全量计算一致。

需要覆盖：

```text
token_ids 与 cached_token_count 的区别
cached_prefix / current_prefix 的比较
delta_input_ids 的来源
past_kv 与 position_offset 的含义
增量 Prefill 后的 num_computed_tokens
full_sequence_ids 与新 CacheEntry 的保存
```

自问：为什么最后一个采样 Token 可能已在逻辑序列中、却尚未进入 KV？为什么前缀不一致必须全量重算？

### 题目三：生成中发生主动取消或超时

分别从客户端 `/v1/cancel` 和 TimeoutMonitor 到期开始，复述取消如何到达生成线程，并最终不提交本轮结果。

需要覆盖：

```text
request_id 如何找到 ticket
RUNNING → CANCELLING
生成循环的安全观察点
expired 如何区分 timeout 与 cancelled
begin_commit 与取消的竞争
不提交 Session / KV 时的资源清理
CANCELLING → CANCELLED 与执行槽释放
```

自问：为什么 Timer 不能强杀模型线程？为什么进入 COMMITTING 后，后来的超时不能再改变正常提交结果？

## 2026-12-18 · 三道自测的回答与修正

今天早上按昨晚留下的题目进行复述。目标不是一次性得到标准答案，而是暴露顺序、口径和边界上的误解，再回到源码修正。

### 1. 无缓存正常请求：组件知道以后，还要把顺序讲准

第一次复述已经覆盖 HTTP、Scheduler、Prefill / Decode、SSE、预算和提交，但出现了四处关键顺序错误：

- 不是先创建 Session 再进入 Scheduler，而是先 submit / acquire，再由 prepare_turn 创建候选 Session；
- 不是先申请预算再进入队列，而是先获得执行槽，再准备上下文、判断缓存并预留预算；
- 预算不能只用 max_new_tokens 计算，必须包含复用旧 KV 数、本次输入 Token 数，以及最多进入 KV 的生成 Token 数；
- Session 保存、KV 保存、内存入账与 FINISHED 都不在 finally 中，finally 只负责清理。

修正后的关键顺序是：

```text
ScheduleRequest
→ submit / acquire
→ prepare_turn
→ Tokenization 与缓存复用判断
→ reserve
→ Prefill / Decode
→ 提交前取消检查
→ begin_commit
→ commit_turn / 保存 CacheEntry / commit_session
→ 投递 done
→ finish
→ finally 清理
```

Session 的建立是成功路径上的业务提交，不是 finally 中的无条件留痕。取消、超时或生成异常不提交半轮文本；当前 finish_reason=length 仍被视为可提交的正常结束。

### 2. 第二轮缓存复用：节省的是 Forward，不是 Tokenization

第二次复述确认了增量 Prefill 和 position_offset 的方向，同时补齐了执行顺序与公式：

```text
acquire
→ prepare_turn
→ 生成 full_input_list
→ 按 session_id 取 CacheEntry
→ resolve_cache_reuse
→ 计算预算
→ 增量 Prefill
```

比较的是 Token 前缀，不是直接比较原文。原文仍保存在 SessionStore 中，每轮仍会经过 Chat Template 和 Tokenization；CacheEntry 中的 Token IDs 用于验证缓存匹配，past_kv 用于真正跳过前缀的模型 Forward。

因此，当前架构主要节省的是模型计算，并没有省去历史文本的编码工作。

预算口径重新确认为：

```text
estimated_final_tokens
= 旧 KV 覆盖数 + 增量输入数 + max_new_tokens - 1

additional_bytes
= max(0, estimated_final_bytes - previous_bytes)
```

完整输入用于逻辑序列和缓存校验，Prefill 只计算 delta_input_ids。最后还要区分逻辑 Token 总数与真实 KV 覆盖数，最后一个采样 Token 可能只属于前者。

### 3. 主动取消与超时：用 interrupt 理解协同停止

第三次复述已经抓住了当前取消设计的核心：所有取消都是申请，不是取消线程直接强杀执行线程。

这个模型与 Java interrupt 很像：通知已经发出，但是否响应、何时响应，要由执行线程在安全点决定。当前 Serving 的安全观察点包括：

```text
acquire 前与 Condition.wait 醒来后
→ 处理等待阶段的取消

next(stream) 前
→ 已取消则不再开始下一次 Forward

next(stream) 后
→ Forward 期间收到取消，则不再处理新 Token

生成结束、begin_commit 前
→ 最后一次显式取消检查

begin_commit
→ 通过 Scheduler 锁最终裁决取消与提交谁先被接受
```

进入 COMMITTING 后，后来的取消与超时失效，正常提交继续完成。Timer 到期也只是调用 cancel_request，无法中断正在执行的模型 Forward。

取消被接受后，RequestCancelledError 把流程带到取消分支，Monitor.expired 用来区分 timeout 与 cancelled。随后不提交本轮 Session / KV，释放未结算预算，关闭输出链路，并由 release 将 CANCELLING 落成 CANCELLED、归还执行槽。

三道自测的价值不在于首次复述完全正确，而在于把“知道组件”继续推进到“能说明执行顺序和不变式”。本轮仍是学习复盘，没有新增实现或重新执行全量测试。

## 2026-12-24 追加：V1 请求时间线与分段指标验收

S2-3 收尾时，在既有 V1 FIFO 单请求 done 事件中补充 `timing_ms`，不改变原 Session、KV、预算和状态提交语义。相对请求到达的时间线包括：

```text
enqueue：请求进入 Scheduler 前
start：获得 FIFO 执行槽
first_token：首个真实采样 Token 返回
finish：成功提交后准备发送 done
```

分段指标为：

- `queue`：Scheduler 入队到获得执行槽；
- `prefill`：第一次 `next(stream)` 的 Prefill + 首 Token 采样；
- `decode`：后续真实 Decode `next()` 的累计耗时，不把最后的 StopIteration 调用算成 Forward；
- `ttft`：请求到达到首个真实采样 Token，包括没有可见文本的 EOS；
- `tpot`：首 Token 到最后 Token 的平均间隔，少于两个输出 Token 时为 `None`；
- `output_tokens_per_second`：从获得执行槽到最后采样 Token 的输出吞吐。

新增 `test_generate_done_contains_request_timing` 检查字段存在、数值非负、时间线顺序和 TPOT / 吞吐。初次接入把汇总误放在逐 Token `writer.emit()` 前，导致 `result` 尚未由 StopIteration 赋值；修正为生成结束、提交完成后、最终 done 前统一计算。

验收结果：

```text
HTTP 全组：17 passed in 9.18s
全量回归：108 passed in 9.76s
```

本卡按 V1 FIFO 范围验收。Continuous 的逐请求调度指标在 S2-6C 策略对照中扩展，完整并发分布与性能调优留到 S2-9，不因此让 S2-3 永久保持“部分完成”。

## 2026-12-24 追加：Continuous 超时与取消 / 背压组合验收

S2-5 收尾为 Continuous 取消增加 `finish_reason`：主动断连和输出溢出默认仍为 `cancelled`，HTTP Timer 显式传入 `timeout`。Runner 对两种原因使用相同的等待 / 活跃移除和结果发布逻辑，Handler 只对 `length / eos` 提交 Session 与 KV。

`test_continuous_http_timeout_cancels_without_commit` 让首次 Forward 阻塞，确认 Timer 在 Forward 期间已提交 timeout 取消，再释放模型。最终只有一次 Prefill、done 为 timeout、SessionStore 无历史、KV 未写回、Runner 回到空闲。

代码复查还发现 Timer 启动与主 `try/finally` 之间存在响应头 / Writer 初始化窗口。补充准备阶段保护：该阶段异常会取消 Timer、取消 Worker 请求并按需 abort Writer；正常与生成异常路径仍由原 finally 清理。已完成或已 drain 请求拒绝迟到取消，因此正常完成不会被 Timer 改写。

取消与背压组合证据：

```text
Continuous Runner / Worker
+ Dispatcher
+ StreamEventBuffer
+ SSEWriter
+ HTTP：39 passed in 10.85s

全量回归：111 passed in 10.85s
```

至此 S2-5 按 V1 + Continuous 最小生命周期验收：主动取消、断连、排队 / 生成超时、提交互斥、慢 Writer、有界队列和每请求溢出取消都有回归。生产级超时 / 背压参数调优、输出队列性能和完整负载曲线明确移交 S2-9，不再作为本卡的开放式“生产级待补”。

> 先把一条请求讲明白，再让很多请求一起进来。
