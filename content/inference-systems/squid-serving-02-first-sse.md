+++
title = "手搓推理系统 02：第一条 HTTP SSE，从生成函数到最小服务"
slug = "squid-serving-02-first-sse"
date = 2026-12-15T10:45:33+08:00
lastmod = 2026-12-15
draft = false
tags = ["LLM", "Squid-Serving", "推理系统", "HTTP", "SSE", "手搓推理系统"]
summary = "从空白仓库开始，以 uv 初始化 Squid-Serving，完成真实 Qwen3-0.6B 的 HTTP SSE、多轮 Session、跨轮 KV 复用、FIFO 单槽调度、KV 预算和手动淘汰后的完整重算。当前 34 项单元测试通过，另有两个后台请求的并发验证、小预算 503 与真实 KV 字节入账；Continuous Batching、自动淘汰策略和性能验收尚未实现。"
[cover]
    image = "covers/squid-serving-02-first-sse.jpg"
    alt = "手搓推理系统 02：第一条 HTTP SSE，从生成函数到最小服务"
    hiddenInList = true
    hiddenInSingle = true
+++

> 这是「手搓推理系统」的第 02 篇。
>
> 昨天只有架构图。今天从空白仓库开始，第一次用 curl 调通了一个真实模型的 HTTP SSE 生成请求。

昨天画完第一版架构以后，我特意提醒自己：不要一次性把图上的模块全部写完。

所以今天没有先写 Scheduler，也没有先处理复杂的 KV 生命周期，而是把入口缩到一条最小链路：

```text
一个请求
→ Prefill / Decode
→ 逐 Token 输出
→ SSE
→ done
```

## 一、从 uv init 开始

仓库最初只有 `.git`，没有 `pyproject.toml`，也没有实现代码。

这次使用 uv 初始化：

```bash
uv init --lib \
  --name squid-serving \
  --python 3.12 \
  --build-backend hatch \
  --no-readme \
  --vcs none .

uv add --editable ../squid-llms
uv add --group dev pytest
```

`squid-llms` 和 `squid-serving` 是两个独立 Git 工程，但 Serving 可以通过本地 editable 依赖使用模型侧源码：

```toml
[tool.uv.sources]
squid-llms = { path = "../squid-llms", editable = true }
```

Python 导入时看的是模块搜索路径，不是 Git 仓库边界。uv 把隔壁工程的源码位置接入当前 `.venv`，所以下面的导入可以成立：

```python
from squid.generate.engine import sample_next
```

editable 意味着仍然直接使用 `../squid-llms` 中的源文件，不复制第三份模型实现。如果只把 Serving 单独搬走而没有提供模型侧依赖，这个导入依然会失败。

初始化时还发现 `src/squid_serving/py.typed`。它是 uv 模板生成的 PEP 561 类型标记文件，不是需要执行的代码，保留即可。

## 二、先用 FakeModel 锁定停止边界

第一步没有加载真实模型，而是在 `src/squid_serving/runtime.py` 中实现最小 `run_generation`，配合指定 Token 输出的 FakeModel，验证三个边界：

- 首步 EOS：一次 Prefill，零次 Decode；
- 长度上限为 1：不额外执行 Forward；
- 连续生成：达到上限后，不为最后一个 Token 多算一步。

当前采用的计算进度语义是：

```text
Prefill 后：num_computed_tokens = Prompt 长度
普通 Token 送入下一次 Forward 后：计算进度才增加
```

因此，达到长度上限时，最后采样的普通 Token 尚未进入 KV。这是当前实现选择的语义，后面多轮复用时必须专门处理，不能只比较输出文本。

第一轮真实结果：

```text
3 passed in 0.3s
```

这三项只证明生成控制逻辑，不证明真实模型行为。

## 三、接入真实 Qwen3-0.6B

第二步新增 `scripts/smoke_generation.py`，在 CPU 上加载本地 Qwen3-0.6B，用相同 Prompt 和贪心参数，对比新 `run_generation` 与旧 `generate` 路径。

实际输出为：

```text
prompt: The future of artificial intelligence is
prompt_token_count: 6
new_token_ids: [264, 8544, 429, 702]
baseline_token_ids: [264, 8544, 429, 702]
new_text:  a topic that has
finish_reason: length
num_computed_tokens: 9
kv_token_count: 9
M0.2 real model smoke passed
```

这次对照确认两件事：

1. 新旧路径的四个 Token ID 完全一致；
2. 新路径的 `num_computed_tokens` 与真实 KV 长度一致。

数字也能直接对上：

```text
Prompt 6 个 Token
→ 1 次 Prefill + 3 次 Decode
→ num_computed_tokens = 6 + 3 = 9
```

旧实现达到长度后可能多做一次 Forward，所以没有把旧实现的 Forward 次数和最终 KV 长度当成新实现必须复制的标准。

## 四、把同步生成改成生成器

第三步新增 `stream_generation`，让每次采样后先 `yield token_id`，结束时再返回完整的 `GenerationResult`。

这里使用了 Python 生成器的两个不同出口：

```text
yield：把本次 Token 交给调用方
return：通过 StopIteration.value 交出完整结果
```

原来的 `run_generation` 保留为兼容包装，旧测试不需要修改；新增一个测试，逐个读取流式 Token，并检查生成器结束后的结果。

真实回归：

```text
4 passed in 0.38s
```

再次运行真实模型 smoke，输出仍保持：

```text
new_token_ids: [264, 8544, 429, 702]
num_computed_tokens: 9
kv_token_count: 9
```

## 五、Output Processor：Token ID 到 SSE 事件

接下来新增 `src/squid_serving/output.py`，负责两件事。

### 增量文本

没有简单地对每个 Token 单独解码，而是每次重新解码当前完整生成序列，再取尚未发送的后缀：

```text
完整生成 IDs 的解码文本
- 已经发送的文本
= 本次增量文本
```

这样处理是为了避免多 Token 字符被拆开。某个 Token 暂时没有形成新文本时，本次不发送事件，但生成和停止判断仍然继续。EOS 也不要求产生可见文本。

### SSE 帧

每条事件使用下面的格式：

```text
data: {"token_id":4,"text":" a"}\n\n
```

`data: ` 是 SSE 协议前缀，后面的空行表示一条事件结束。完成事件也使用同样的帧格式，只是内容改为 `done` 和 `finish_reason`。

增加增量文本、空文本 / EOS、SSE 帧测试后，结果为：

```text
7 passed in 0.39s
```

这些测试仍然没有启动 HTTP 服务。

## 六、第一次真正跑通 HTTP SSE

最后使用 Python 标准库 `HTTPServer` 和 `BaseHTTPRequestHandler`，实现：

```text
GET  /health
POST /v1/generate
```

没有引入 FastAPI 或其他 Web 框架。`HTTPServer` 单线程处理请求，暂时限制 batch=1，但它不等于 Scheduler。

模型和 Tokenizer 只在服务启动时加载一次。每个请求创建自己的 `OutputProcessor`，避免生成 Token 和已发送文本在不同请求之间串用。

健康检查：

```bash
curl http://127.0.0.1:8000/health
```

返回：

```text
{"status": "ok"}
```

真实生成请求：

```bash
curl -N -X POST http://127.0.0.1:8000/v1/generate \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"The future of artificial intelligence is","max_new_tokens":4}'
```

实际返回：

```text
data: {"token_id":264,"text":" a"}

data: {"token_id":8544,"text":" topic"}

data: {"token_id":429,"text":" that"}

data: {"token_id":702,"text":" has"}

data: {"done":true,"finish_reason":"length","num_computed_tokens":9}
```

到这里，客户端第一次通过 HTTP 驱动真实模型，并逐条收到了 SSE 事件。

## 七、今天真正完成了什么

今天完成的不是一套完整 Serving 系统，而是一条可调用、可对照的最小生成链路：

```text
FakeModel 停止边界
→ 真实 Qwen3 新旧生成对照
→ 生成器流式产出
→ 增量文本与 SSE 帧
→ HTTP 健康检查与真实 curl 请求
```

截至本次追加，这条链路又继续完成了：

```text
内存 SessionManager
→ 两轮真实 HTTP 请求
→ 固定历史的完整重算与独立基线对照
→ KVCacheManager 与前缀复用决策测试
```

固定历史的第二轮输入为 40 个 Token，生成 16 个 Token 后，`num_computed_tokens=55`，与真实 KV 长度一致；新旧路径生成的 16 个 Token IDs 完全一致。

随后又在真实 HTTP 请求中完成了跨轮 KV 复用：第一轮 `reused_token_count=0`，第二轮复用第一轮的 23 个 Token，`num_computed_tokens=55`。单元测试随后增加到 34 项，新增 Session 隔离、FIFO、KV 预算、Session 占用与释放检查。

FIFO Scheduler 也已接入 `ThreadingHTTPServer`：两个后台 curl 的 Token 事件没有交错，第二个后台任务先完成，第一个后台任务后完成，证明的是按实际 `submit` 顺序串行执行，而不是按终端中的命令顺序执行。

当前仍然不包含：

- Continuous Batching；
- TTL、LRU 等自动 Cache 淘汰策略；
- 取消、超时、慢客户端背压；
- 性能基线和生产级验收。

KV 专用预算和手动 DELETE 淘汰入口已经实现，但不等于完整的资源治理。

上午第一次跑通单请求时，`done` 只表示生成结束；接入多轮 Session 后，正常 HTTP 路径已经改为 **SessionCommit 成功后才发送最终 done**。

---

## 八、追加：采样得到 Token，不等于它已经写入 KV Cache

*2026 年 12 月 15 日 14:39 追加。*

实现 CacheReuse 时，我上午一直在纠结一个问题，最后的理解是：

> 下一个token是通过logits取出来的，但是在没有取之前，其实当前的kv cache是上一个进入model的 token的

这里原话中的“上一个进入 Model 的 Token”，更准确地说是：**此前所有实际进入过 Model 的 Token**，不是只有最后一个。

假设当前输入是 `A B C`：

```text
Forward(A B C)
→ 计算 A、B、C 的 K/V
→ 输出用于预测下一个 Token 的 Logits
→ 采样得到 D
```

此时只有 D 的 Token ID，还没有 D 自己的 K/V。因为模型还没有对 D 做过 Forward。

下一次 Decode 才会补算：

```text
Forward(D + 历史 KV)
→ 计算 D 的 K/V
→ 输出用于预测 E 的 Logits
```

所以时序是：

```text
历史 Token 的 K/V
→ Forward 当前输入
→ 当前输入的 K/V + 下一个位置的 Logits
→ 采样出下一个 Token ID
→ 下一次 Forward 时，才计算这个 Token 的 K/V
```

采样 D 时不需要 D 的 K/V，因为预测 D 只能看 A、B、C。等到预测 E 时，模型才需要看到 D，也才需要 D 的 K/V。

这也是为什么 EOS 会成为一个特殊例子：

```text
历史 Token IDs：1 2 3 4 15
KV 实际覆盖：   1 2 3 4
cached_count：  4
```

这里的 15 是假设的 EOS。它已经通过 Logits 被采样出来，但生成随即停止，没有机会进入下一次 Forward，所以不在 KV 中。

达到 `max_new_tokens` 时也可能出现同类情况：最后一个普通 Token 已采样，但当前实现不再为它额外执行一次 Forward。

CacheReuse 因而不是简单地区分“旧 KV”和“用户新输入”，而是区分：

```text
已有 KV 覆盖的前缀
vs
无论新旧、都必须补算的后缀
```

像 15 这样的历史 Token，虽然已经采样，也必须放在本轮待计算输入中。它不能只根据 Token IDs 判断，而要根据实际计算进度判断。

这条理解先落实为纯前缀决策测试，随后才继续完成真实跨轮复用。前缀决策测试通过，不等于真实复用已经验收，两个阶段不能混写。

> **Token ID 是从 Logits 中采样出来的；这个 Token 自己的 K/V，要等它作为输入进入下一次 Forward 时才产生。**

---

## 九、追加：真实跨轮 KV 复用落地

*2026 年 12 月 15 日 15:42 追加。*

真实模型对照中，第一轮输入 16 个 Token，生成 8 个 Token，实际进入 KV 的数量为 23。第二轮完整历史输入为 40 个 Token，复用前 23 个后，本轮只需计算 17 个。

这 17 个 Token 中包含上一轮已采样、但尚未进入 KV 的最后一个 Token，没有漏算，也没有重算前 23 个。

```text
第一轮：输入 16 + 生成 8，cached_token_count = 23
第二轮：完整输入 40，reused_token_count = 23
第二轮：delta_input_count = 40 - 23 = 17
```

跨轮 KV 复用与完整重算生成了完全相同的 16 个 Token IDs，两条路径的 `num_computed_tokens` 和真实 KV 长度都为 55。

接回 HTTP 后，第一轮返回 `reused_token_count=0`，第二轮返回 `reused_token_count=23`。这说明 Session 和 KV Cache 已经在真实请求中绑定，而不是只有脚本里能跑通。

`reused_token_count` 是逻辑上跳过的 Token 数，不是已经测得的性能提升。当前还没有性能对照、Cache 淘汰、显存预算和并发调度验收。

Session 隔离测试也补上了：A、B 两个 Session 即使 Token IDs 相同，也必须取得各自的 `past_kv`；前缀不匹配时，必须回退完整重算。至此已反馈的单元测试为 **20 passed**。

---

## 十、追加：FIFO Scheduler 的排队与执行槽

*2026 年 12 月 15 日 15:42 追加。*

Scheduler 没有继续堆在一个文件里，而是拆成：

```text
scheduler/base.py：通用接口与 slot
scheduler/fifo.py：第一种 FIFO 实现
```

这样以后可以保留 FIFO，再新增其他调度策略，不需要重写 Session、KVCache 和生成逻辑。接口只负责三个动作：

```text
submit：提交请求，获得 ticket
acquire：等待策略允许执行
release：结束执行并释放资源
```

### ticket 是号码牌，不是 Cache

`ScheduleRequest` 保存请求 ID、Session ID 和以后可能使用的优先级；`ticket` 则是调度器发给这次请求的排队号码牌。FIFO 只关心先后，不关心请求的优先级。

### waiting 和 running

FIFO 当前只维护两类状态：

```text
_waiting：等待执行的 ticket，保持 FIFO 顺序
_running：当前唯一持有执行位置的 ticket
```

`acquire` 只有在“当前没人执行，而且自己是队首”时才放行。`release` 则检查释放者确实是当前执行者，再清空 `_running` 并唤醒等待者。

### Condition 是全局同步工具

Condition 同时提供锁，以及等待和唤醒能力：

- `with self._condition`：进入时加锁，退出时释放锁；
- `wait()`：释放锁并睡下，被唤醒后重新获得锁；
- `notify_all()`：通知等待者重新检查条件，不代表所有请求都能执行。

等待者被唤醒后，还必须重新检查：当前是否有人执行、自己是否是队首。即使 B、C、D 同时醒来，也只有队首能继续，其余请求再次等待。

之所以不是只唤醒一个，是因为这个全局 Condition 不知道外部 `_waiting` 队列里谁排第一。唤醒所有再由 FIFO 条件筛选，是当前实现最简单可靠的方式。每个 ticket 配一个 Condition 也可以做精准唤醒，但状态管理会更复杂。

### slot 是执行位置，不是 Token 流

`slot()` 把完整执行周期包装起来：

```text
submit 排队
→ acquire 获得执行位置
→ 进入 with 中的业务代码
→ finally 释放执行位置
```

`@contextmanager` 让函数可以用于 `with`，其中的一次 `yield` 表示进入业务代码的边界，不是 `stream_generation` 中不断产出 Token 的 `yield`。

它很像 Java 7 的 try-with-resources：无论业务代码正常结束还是异常退出，都要释放执行位置，避免后续请求永久等待。

Scheduler 的三项测试随后已通过，随后加入的 KV 预算与释放测试也已通过，当前全量单元测试为 **34 passed**。FIFO 已接入 `ThreadingHTTPServer`，并用两个后台 curl 验证：HTTP 请求可以并发进入，生成过程仍由单个执行槽串行放行。执行槽目前持有到 SSE 写完，慢客户端背压和输出队列仍未实现。

> **一个全局 Condition 负责同步，一个队列负责公平，一个 running 负责互斥。**

---

## 十一、追加：MemoryBudgetManager 与真实 KV 账本

*2026 年 12 月 15 日 17:58 追加。*

MemoryBudgetManager 管理的是 **KV Cache 专用预算**，不把模型权重和 Forward 临时工作区混入同一本账。

当前 Qwen3-0.6B、FP32 配置下，每个 Token 的 KV 张量字节数为：

```text
28 层 × 2（K/V）× 8 KV Heads × 128 Head Dim × 4 B
= 229,376 B
```

请求开始前，根据复用位置、delta 输入长度和最大 Decode 步数，估算本轮最终 KV，并只预留相对旧 Session 的新增部分。提交时，再使用 `kv_cache_nbytes` 统计真实张量，把预留转换为 Session 长期占用。

账本区分：

```text
_reserved_bytes：执行中尚未提交的预留
_session_bytes：各 Session 已提交的 KV
available_bytes：总预算减去以上两部分
```

### 小预算拒绝

将 `SQUID_KV_BUDGET_BYTES` 临时设为 1,000,000 后，两个并发请求分别需要：

```text
7,110,656 B
3,899,392 B
```

两条请求都在 SSE 开始前返回 `insufficient_memory`，预算仍剩 1,000,000，说明没有扣减预留，也没有进入生成和 Session 提交。

### 正常预算入账

恢复默认 64 MiB 后，真实结果为：

```text
总预算：67,108,864 B

第一轮：
KV = 5,275,648 B
剩余 = 61,833,216 B
reused_token_count = 0

第二轮：
KV = 12,615,680 B
剩余 = 54,493,184 B
reused_token_count = 23
```

第二轮剩余预算按当前 Session 的实际 KV 总量计算，没有把第一轮与第二轮的 KV 重复累加。跨轮复用与预算账本是两条独立但必须一致的链路。

---

## 十二、追加：删除 KV 之后，为什么 reused_token_count 是 0

*2026 年 12 月 15 日 17:58 追加。*

为了验证释放与重算，增加了一个本地测试接口：

```text
DELETE /v1/sessions/{session_id}/cache
```

它只删除 KV Cache，不删除 Session 文本历史。删除动作也放入 Scheduler 执行槽，避免正在生成时释放当前请求正在使用的 KV。

第一轮实际 KV 为 5,275,648 B，执行 DELETE 后返回：

```text
cache_deleted = true
released_bytes = 5,275,648
budget_available_bytes = 67,108,864
```

随后使用同一个 `session_id` 再发请求，结果为：

```text
reused_token_count = 0
num_computed_tokens = 55
kv_cache_bytes = 12,615,680
budget_available_bytes = 54,493,184
```

这里不是新对话。`reused_token_count` 统计的是 KV 中跳过的 Token 数，不是文本历史是否被复用。

```text
文本历史：仍然保留
KV Cache：已被 DELETE 删除
```

因此下一轮仍能构造完整输入，但必须从位置 0 完整重算，并重新建立 KV 和预算占用。生成结果与之前的完整重算基线一致。

这个手动 DELETE 接口只是验证资源生命周期的测试入口，不是成熟的淘汰策略。TTL、LRU、显存压力触发和权限控制，留给后续设计。

至此，最小资源链路已经闭合：

```text
创建 KV
→ 跨轮复用
→ 删除 KV 并归还预算
→ 凭文本历史完整重算
→ 重新建立 KV 与预算占用
```

> **昨天用架构图建立认识，今天用一次真实请求证明：这个最小服务已经活了。**
