+++
title = "手搓推理系统 07：Batch HTTP——把组批执行接到真实请求"
slug = "squid-serving-07-batch-http"
date = 2026-12-22T10:21:17+08:00
lastmod = 2026-12-22
draft = false
tags = ["LLM", "Squid-Serving", "推理系统", "Batch", "HTTP", "Session", "手搓推理系统"]
summary = "新增实验性 POST /v1/batch_generate，以独立 JSON 接口把 Batch Executor 接到真实 HTTP。整个请求组共享 Scheduler 执行槽，各 Session 分别准备与提交；全量回归 85 项通过，真实 Qwen 首轮与跨轮 Batch 均返回 200，第二轮分别复用 19 与 21 个 Token。非法参数、未知 Session 与混合缓存状态均验证无副作用。SSE、动态组批、取消、超时、预算和 Continuous Batching 尚未接入。"
[cover]
    image = "covers/squid-serving-07-batch-http.jpg"
    alt = "手搓推理系统 07：Batch HTTP"
    hiddenInList = true
    hiddenInSingle = true
+++

> 这是「手搓推理系统」的第 07 篇。
>
> 静态与变长 Batch 已在独立 Runtime 和 Executor 中闭环，这一步把它接到真实 HTTP，同时保留单请求接口作为基线。

此前 `/v1/generate` 一次只处理一个请求，Batch 能力则通过 Smoke 和单元测试验证。现在新增：

```text
POST /v1/batch_generate
```

它允许一次 HTTP 调用携带固定请求组，复用已有的 `prepare → execute → commit`，但不宣称多个客户端请求已由 Scheduler 动态组批。

## 一、为什么第一版选择 JSON，而不是 SSE

当前 Batch Runtime 返回的是每个请求的最终结果：

```text
generated_token_ids
past_kv
num_computed_tokens
finish_reason
```

它还没有把每个采样 step 作为逐请求事件暴露出来。因此第一版采用 JSON，先验证 HTTP 的身份映射、Session 提交和缓存写回，不伪造“流式输出”。

如果接入 SSE，需要进一步改造 Batch Runtime，让每个采样事件携带原始 `request_id`，再进入对应输出链路。

## 二、实验性接口契约

请求示例：

```json
{
  "max_new_tokens": 4,
  "requests": [
    {
      "request_id": "request-a",
      "prompt": "My favorite number is 42."
    },
    {
      "request_id": "request-b",
      "session_id": "existing-session",
      "prompt": "Please explain in detail why the sky is blue."
    }
  ]
}
```

第一版要求：

- 固定包含 2 个请求；
- 每个请求有唯一 `request_id`；
- `session_id` 可缺省，缺省时创建新 Session；
- 共享 `max_new_tokens` 和 EOS 配置；
- 响应按原始请求顺序返回文本、Token IDs、结束原因、计算数量和复用数量。

原 `/v1/generate` 保持不变。

## 三、HTTP 中的生命周期

Handler 首先校验 JSON，再创建一个代表整个 Batch 的 `ScheduleRequest`，在 FIFO 中占用一个执行槽。

获得执行槽后：

```text
逐个请求 prepare_turn
→ 分别通过 Chat Template 构造完整 Token IDs
→ 创建 BatchRequestContext
→ prepare_batch
→ execute_batch
→ begin_commit
→ 分别 commit_turn
→ commit_batch_results
→ FINISHED
→ 返回 JSON
```

`BatchRequestContext` 继续保存：

```text
request_id
session_id
original_index
input_ids
```

因此，Batch 行如何变化，文本和 KV 都能回到正确 Session。

`execute_batch()` 会根据形状选择已有路径：

```text
等长输入与历史：run_static_batch
不同历史长度：run_variable_batch
不同新增输入长度：run_staged_batch
```

`commit_batch_results()` 负责把每请求结果拆回 B=1，并按需要剔除 Padding。

## 四、FakeModel HTTP 回归

新增测试验证：

- HTTP 200 与 JSON 结构；
- 两个请求按 request_id 独立返回；
- 每个请求生成各自的文本和 Token IDs；
- 新 Session 的文本历史正确提交；
- KV 写回后 Batch 维为 1；
- Batch Scheduler 状态最终为 FINISHED。

真实结果：

```text
tests/test_http_concurrency.py：6 passed
全量回归：82 passed
```

这证明接口接入没有破坏原有单请求和 Batch 逻辑，但真实模型行为仍需独立 Smoke。

## 五、真实 Qwen 首轮 Batch HTTP

启动真实服务后，一次请求携带两个不同长度 Prompt，两个 Session 均为新建。

返回核心结果：

```text
batch_id=08a02c5d91ca4daab72e8743c568b236

request-a
session_id=48f1292f9cf045c7b17197e6defd20f6
generated_token_ids=[151667, 198, 32313, 11]
text="<think>\nOkay,"
finish_reason=length
num_computed_tokens=19
reused_token_count=0

request-b
session_id=6fb7de28dcd24d2c84c2df6698f7d072
generated_token_ids=[151667, 198, 32313, 11]
text="<think>\nOkay,"
finish_reason=length
num_computed_tokens=21
reused_token_count=0
```

两个请求返回 200，Session 身份独立，计算数量分别为 19 和 21。相同输出只是当前贪心采样结果，不表示 Batch 行串数据。

这两个新 Session 的 Prompt 长度不同，真实路径覆盖了分路 Prefill + 共享 Decode。

## 六、真实跨轮 Batch HTTP

随后沿用两个 session_id 发起第二轮请求：

```text
A：What is my favorite number?
B：Summarize your answer in one sentence.
```

返回核心结果：

```text
request-a-2
generated_token_ids=[151667, 198, 32313, 11]
num_computed_tokens=39
reused_token_count=19

request-b-2
generated_token_ids=[151667, 198, 32313, 11]
num_computed_tokens=44
reused_token_count=21
```

A、B 分别复用了上一轮保存的 19 和 21 个 Token，session_id 保持不变，计算数量独立增长。

这一步证明 Batch HTTP 已同时跑通：

```text
新 Session
跨轮 Session
不同新增输入长度
不同历史长度
每请求独立提交与缓存写回
```

模型文本质量不属于本轮验收目标。

## 七、异常路径与无副作用验收

新增三条 HTTP 异常测试：

1. 非法参数在 Scheduler 注册前返回 400，不留下 ticket、Session 或 CacheEntry；
2. 第一个请求创建候选 Session、第二个请求使用未知 Session 时，整体返回 404，两个请求均不提交；
3. 一个请求有缓存、另一个无缓存时，当前限制明确返回 400，已有文本与 KV 不变，新 Session 不留下半轮历史。

三条路径还验证了 Scheduler 执行槽能够释放，失败请求进入 FAILED，而不是停留在 RUNNING。

真实结果：

```text
tests/test_http_concurrency.py：9 passed
全量回归：85 passed
```

这说明当前固定 Batch HTTP 在成功路径之外，也具备了最基本的无副作用失败边界。

## 八、当前边界

已经完成：

- 独立 `/v1/batch_generate` JSON 接口；
- 固定请求组的 Scheduler 执行槽；
- Batch Executor 的真实 HTTP 接入；
- Session 文本与 KV 的独立提交；
- 真实 Qwen 首轮与跨轮 Batch 请求；
- 非法参数、未知 Session 和混合缓存状态的异常验收；
- 最近一次全量回归 85 项通过。

尚未完成：

- 逐 Token Batch 事件流与 SSE；
- 多客户端动态组批和 Continuous Batching；
- Batch 请求超时、取消、背压与 KV 预算接入；
- 生产级性能、吞吐和资源一致性验收。

下一步进入动态组批：先定义请求在 Batch 执行期间到达、加入和退出的调度场景，再实现最小 Continuous Batching，而不是继续扩展固定数组接口。

> **Batch HTTP 的难点不只是把请求放进数组，而是让每个结果都能回到正确的请求、Session 和缓存。**
