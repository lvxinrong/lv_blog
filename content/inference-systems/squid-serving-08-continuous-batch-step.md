+++
title = "手搓推理系统 08：Continuous Batching 的第一步——单步执行与动态加入"
slug = "squid-serving-08-continuous-batch-step"
date = 2026-12-22T11:44:28+08:00
lastmod = 2026-12-23
draft = false
tags = ["LLM", "Squid-Serving", "推理系统", "Continuous Batching", "Scheduler", "手搓推理系统"]
summary = "从固定 Batch 走向动态调度：实现可断言的调度轨迹、BatchStepState、start / merge / decode / finalize，再把新请求 C 合并进运行中的 A、B。自动 Continuous Runner 已通过定向测试、87 项全量回归和真实 Qwen 串行对照：A、B、C 的 Token 与 KV 一致，串行 10 次 Forward、Runner 5 次。后加入请求当步 Decode 的语义暂保留并记录长度边界；真实动态 submit、连续 Batch HTTP / SSE 和性能验收仍待完成。"
[cover]
    image = "covers/squid-serving-08-continuous-batch-step.jpg"
    alt = "手搓推理系统 08：单步执行与动态加入"
    hiddenInList = true
    hiddenInSingle = true
+++

> 这是「手搓推理系统」的第 08 篇。
>
> 固定 Batch 已能处理变长历史、变长输入和交错 EOS。下一步是让新请求在 Batch 运行途中到达并加入。

此前的 `/v1/batch_generate` 是一次调用携带固定请求组，不能表示：

```text
A、B 正在生成
→ C 随后到达
→ C 在下一个调度边界加入
→ A 先结束，B、C 继续
```

这就是 Continuous Batching 要解决的第一个最小场景。

## 一、先建立可观察的调度轨迹

新增 `ContinuousBatchScheduler`、`ContinuousRequestSpec` 和 `ContinuousScheduleEvent`，先把请求到达、Prefill、Decode 和 Finish 组成可断言的事件序列。

命名上与已有类型分开：

```text
ScheduleRequest：当前 FIFO / HTTP 的调度请求
ContinuousRequestSpec：连续调度实验输入
ContinuousScheduleEvent：连续调度轨迹事件
BatchRequestContext：Batch 执行上下文
```

测试场景中，A 需要 3 个 Token，B 需要 4 个，C 在 step 2 到达并需要 3 个。

真实轨迹为：

```text
(0, prefill, [A, B])
(0, decode, [A, B])
(1, decode, [A, B])
(2, prefill, [C])
(2, decode, [A, B, C])
(2, finish, [A])
(3, decode, [B, C])
(3, finish, [B])
(4, decode, [C])
(4, finish, [C])
```

这里验证了 C 的动态加入、A 的独立退出，以及活跃 Batch 的顺序保持。

但轨迹模型只回答“调度顺序是什么”，不证明模型已经执行。

## 二、为什么一次性 Runtime 不够

`run_variable_batch()` 会一次执行到所有请求结束，无法在中途暂停并插入 C。

Continuous Batching 需要可暂停、可恢复的单步状态，因此新增：

```text
BatchStepState
├─ contexts
├─ active_indices
├─ next_tokens
├─ past_kv
├─ position_offsets
├─ history_mask
└─ results
```

`decode_one_step()` 每次只执行一次 Decode Forward：

```text
使用 next_tokens 与 past_kv 执行 Forward
→ 更新位置、Mask 和每请求计算数量
→ 采样下一个 Token
→ 处理 EOS 与活跃行过滤
→ 返回下一步仍可继续使用的状态
```

真实 Qwen 对照证明，拆成单步后，Token IDs、num_computed_tokens 和 KV 与一次性 Batch 生成一致。

## 三、新请求也要进入同一种状态

新增 `start_batch_step()`，让请求完成 Prefill 和首 Token 采样后直接生成 `BatchStepState`。

对于无缓存新请求：

```text
Prefill 后 position_offset = 输入长度
history_mask = 当前有效输入
num_computed_tokens = 输入长度
next_tokens = 首 Token
```

真实 Qwen 验证中，C 的启动状态与独立单请求首 Token 和 KV 一致：

```text
request_c_first_token=[691]
New request prefill produces a valid BatchStepState
```

这样初始 A、B 和后续 C 都可以用同一种状态描述，不再为首请求和后到请求维护两套执行结构。

## 四、合并正在运行与新到达的状态

`merge_batch_step_states()` 负责把 C 合并进 A、B。

关键步骤是：

```text
识别并去除旧 Padding
→ 按当前真实历史长度重新左 Padding
→ 重建 history_mask
→ 拼接 next_tokens
→ 对齐 position_offsets
→ 保持 original_index → Session / Result 映射
```

合并时，A、B、C 的下一个位置分别为 5、7、2，活跃 Batch 为 `[0, 1, 2]`。

这也意味着 Batch 行位置和原始请求身份继续分离：C 加入后，不需要改变任何已有 Session 的标识。

## 五、活跃结果不能沿用旧 KV 快照

第一版合并后出现 KV 形状不一致，原因不是 Mask，而是结果对象复用：

- A、B 在之前已经 finalize，past_kv 不是 None；
- 合并继续 Decode 后，finalize 只在 past_kv is None 时写入；
- 因而 A、B 保留了合并前的旧 KV 快照。

修复为：

```text
活跃请求每次 finalize 都根据当前 state.past_kv 刷新结果
EOS 请求已退出 active_indices，保留 EOS 当时的快照
```

这条边界保证了状态可以暂停、合并、继续执行，而不会把旧资源误认为当前结果。

## 六、真实 C 动态加入

合并后只执行一次共享 Decode，A、B 生成第四个 Token，C 生成第二个 Token。

真实输出：

```text
merged_request_0_generated=[2, 9, 2, 9]
merged_request_0_max_kv_diff=0.0003662109375

merged_request_1_generated=[323, 279, 2732, 315]
merged_request_1_max_kv_diff=0.00030517578125

merged_request_2_generated=[691, 14]
merged_request_2_max_kv_diff=0.0002899169921875

C joins A and B before one shared decode step
```

A、B、C 的 Token IDs、计算数量和去除 Padding 后的 KV 分别与独立串行结果一致。

全量回归保持：

```text
86 passed
```

这一步不再只是轨迹模拟：C 已在真实 Batch 执行中加入，并与 A、B 共享了一次 Forward。

## 七、自动 Runner 初版：调度名单与执行状态

随后给出 `ContinuousBatchRunner` 初版，把前面的调度模拟与真实 BatchStepState 组合起来。本轮没有继续增加功能，而是逐行阅读并核对其语义。

Runner 的关键数据分为：

```text
pending：尚未到 arrival_step 的请求
waiting：已经到达、等待 Batch 空位的请求
state：当前真实执行状态，包含活跃行、KV、位置、Mask 与结果
finished：已经结束请求的 request_id 集合
all_results：request_id → BatchRequestResult 的结果汇总
events：实际 Runner 的调度轨迹
step：本次运行内所有请求共享的调度时间轴
```

`ContinuousExecutionRequest` 将调度 spec 与执行 context 组合起来；`ContinuousRunResult` 同时返回事件轨迹和每请求真实结果。

当前 Runner 仍是一个有限输入的实验执行器：构造时传入完整 requests，一次 run 处理完整组请求。真实服务需要长生命周期 Runner 与动态 submit，不能按调度步重新创建。

## 八、本轮代码阅读确认的执行语义

### `had_active` 是本轮开始时的快照

它表示本轮准入前是否已经存在活跃 Batch，不等于准入后的 `state.active_indices`。

如果本轮从空闲状态启动新 Batch：

```text
had_active = False
→ start_batch_step 已完成 Prefill 和首 Token
→ 跳过额外 decode_one_step
→ 避免新 Batch 在本轮多生成一个 Token
```

如果本轮开始前已有活跃 Batch：

```text
had_active = True
→ 新到请求可以单独 Prefill 并 merge
→ 对合并后的完整 state 执行一次 decode_one_step
```

Decode 事件在真正调用 decode_one_step 之前记录，是为了保留本步开始时的参与者名单；否则 EOS 请求在执行后退出，事件会漏掉它实际参与过本步 Decode 的事实。

### 新 Batch 与运行途中加入的语义并不完全相同

当前实现中，新 Batch 启动时，每个请求本轮只经过 Prefill 和首 Token；但 C 加入已有 Batch 时，会先单独 Prefill，再跟随 A、B 参与合并后的 Decode，因此 C 在同一调度步可能产生两个 Token。

这不是理解错误，而是当前 Runner 明确存在的不对称：

```text
新 Batch 启动：Prefill + 首 Token，本轮不额外 Decode
已有 Batch 加入：Prefill + 合并后立即参与 Decode
```

如果希望统一为“新请求每轮最多产生一个 Token”，后续应让旧 Batch 先 Decode，再 Prefill 和合并新请求，或在合并当步不让新请求参与 Decode。当前先把这一语义记录下来，不在代码阅读阶段悄悄改变行为。

### 当前输入限制与后续优化

初始组批仍要求 input_ids 等长，以形成规则 `[B, T]` 张量。真实服务需要接入已有的分路 Prefill + 共享 Decode，或实现输入 Padding、逐行位置和有效 Mask。

运行途中准入当前每次取一个 waiting 请求，分别 Prefill 和 merge，能够自然支持不同长度。后续可按剩余空位批量准入，让同长度新请求共享 Prefill，但应先有性能证据再优化。

## 九、晚间逐行复查：把单步状态的时序钉牢

Runner 主流程读完后，复习回到 `batch_step.py`。这一遍没有新增实现，也没有把代码阅读当成新的运行验收；目的是把每个字段什么时候写入、什么时候过滤、什么时候才真正推进说清楚。

### `_sample_and_filter()`：采样与过滤是两类动作

Prefill 或 Decode 输出的 `logits` 形状为 `(B, T, vocab_size)`，其中保存的是词表原始分数，不是 Softmax 后的概率。取最后一个 Token 位置时：

```text
logits[:, -1, :]：(B, T, vocab_size) → (B, vocab_size)
sample_next()：按词表维 argmax，并用 keepdim 保留维度 → (B, 1)
reshape(-1).tolist()：展开成一维 Python 整数列表，供逐行记录
```

这里再次确认：整数索引 `-1` 会删除序列维；如果要用最后一个位置并保留 `(B, 1)`，应写切片 `-1:`。

`_sample_and_filter()` 每次都会采样并记录新 Token、更新 `state.next_tokens`；只有出现 EOS 时，才会保存退出请求的单行 KV，并按 `continuing_rows` 过滤 `next_tokens`、`past_kv`、`active_indices`、`position_offsets` 和 `history_mask`。

它不会自行推进位置或追加历史 Mask。没有 EOS 时，这些字段只保留原状；有 EOS 时，也只是过滤活跃行。

### `start_batch_step()`：Prefill、首 Token 与状态初始化

函数入口不是只做 Prefill，而是完成：

```text
完整 Prompt Prefill
→ 得到初始 KV Cache 与 logits
→ 采样并记录首 Token
→ 初始化后续 Decode 所需的 BatchStepState
→ 处理首 Token 即 EOS 的边界
```

创建 state 时，`next_tokens=input_ids[:, :1]` 只是 `(B, 1)` 的占位值，提供正确的形状、数据类型和设备信息；它并不表示 Prompt 的第一个 Token 是预测结果，随后会被真实采样结果覆盖。

`position_offsets=[input_length] * batch_size` 表示当前等长 Batch 的下一次 Decode 都从 `input_length` 位置开始。首 Token 虽然已经采样，却尚未作为输入送入模型，所以这里不是 `input_length + 1`。

初始 `history_mask` 是 `(B, T)` 的全 `True` 布尔张量，只表示等长 Prompt 没有 Padding、每个位置都是有效 Token。它不是完整 Attention Mask，因果遮罩仍由模型负责。

每个请求同时拥有独立的 `BatchRequestResult`：

```text
generated_token_ids=[]：首 Token 尚未写入，随后由采样阶段追加
past_kv=None：运行中的 KV 统一保存在 state.past_kv，退出时再拆成单行结果
num_computed_tokens=input_length：只记录已经过模型计算的 Prompt
finish_reason="length"：默认结束原因，不表示此刻已经结束；EOS 时再改写
```

因此，`start_batch_step()` 末尾调用 `_sample_and_filter()` 时，不会再次计算 KV，也不会推进 `position_offsets` 或给 `history_mask` 增加一列；首 Token EOS 只会触发结果保存与活跃行过滤。

### `decode_one_step()`：先消费旧 Token，再提交状态变化

Decode 的时序可以压缩成一句话：**先用旧状态把当前 Token 送入模型，再提交这个 Token 带来的 KV、位置和 Mask 变化，最后采样下一个 Token。**

把本次输入 Token 记为 `t`：

```text
Forward 前：
next_tokens = t
past_kv / history_mask = t 之前的历史
position_offset = t 本次应使用的位置

Forward(t) 后：
past_kv 已包含 t
position_offset += 1，为下一次 Decode 做准备
history_mask 在序列维追加一个 True，标记 t 已成为有效历史
num_computed_tokens += 1，因为 t 真正经过了一次模型计算

最后：
根据新 logits 采样下一个 Token
更新 next_tokens，并处理新 Token 为 EOS 的情况
```

Mask 拼接的形状变化为：

```text
(B, T) + (B, 1) → (B, T + 1)
```

新追加的 `True` 对应刚刚被消费的 `t`，不是尚未采样的下一个 Token。同理，新采样的 Token 要等下一次 Decode 真正进入模型后，才计入 `num_computed_tokens`。

`state.results` 按请求的原始身份保存，因此 Decode 后通过 `active_indices` 找到对应结果并累加计算量；已经结束的请求不再参与 Forward，也不会继续增加。

### `_active_entries()`：合并前先拆行、去旧 Padding

晚间复习停在 `merge_batch_step_states()` 的第一个辅助函数。它把 state 中的活跃请求逐个拆成独立的 `SessionCacheEntry`，去除已有左 Padding，并返回对应的全局原始下标。

这里需要区分三个下标：

```text
row：当前紧凑活跃 Batch 张量中的行号，用来取 past_kv
local_index：当前 helper 用它索引 state.contexts / state.results
context.original_index：请求在 Runner 原始请求列表中的全局身份
```

取出一行 KV 后，函数用第一个 KV 张量的 `shape[2]` 得到物理序列长度，再与真实计算长度比较：

```text
existing_padding = physical_length - num_computed_tokens
```

例如物理长度为 8、真实计算长度为 5，说明左侧已有 3 个 Padding，需要先删除。若差值为负数，说明 KV 与结果计数已经出现不一致，应直接报错，不能继续合并。

返回的 `entries` 携带去 Padding 后的 `past_kv` 和 `cached_token_count`；这里的 `token_ids` 置空，合并所依赖的核心数据是 KV 与真实缓存长度。`active_global_indices` 则按相同顺序保存 `context.original_index`。

这一步只完成了合并前的标准化：**拆行、去旧 Padding、记录身份**。不同请求如何重新左 Padding、重建 Mask 并拼回一个 state，留给下一次继续阅读。

## 十、次日复查：合并、结果拆分与自动 Runner 验收

### `merge` 的本质是身份与张量的双重对齐

`context_map` 用字典推导式建立全局身份到上下文的映射：

```python
context_map = {
    context.original_index: context
    for context in left.contexts + right.contexts
}
```

它等价于逐项执行 `context_map[context.original_index] = context`，因此后续可以不依赖当前 Batch 行号，直接通过 `original_index` 找回请求上下文。重复的全局下标会覆盖旧值，所以身份唯一性是前提。

整个合并可以概括为：把两个 state 整理成一个新的、可以统一 Decode 的 state。普通字段解决“这一行是谁”，张量字段解决“怎样组成相同形状”，位置和计算数量则继续保持真实逻辑进度。无论字段怎样处理，同一个 Batch 行在所有字段中都必须对应同一个请求。

### `finalize` 只负责拆回每请求结果

复杂的状态推进已经在 start、decode 和 merge 中完成，finalize 不再调用模型，只把批次 KV 拆回各请求结果：

```text
local_index：active_indices 中的局部位置，决定写入 results 中的哪个请求
context.original_index：Runner 分配的全局身份，不直接作为紧凑 results 的数组下标
row：决定从当前 state.past_kv 中取哪一行
```

活跃请求每次取得当前最新 KV；已经因 EOS 退出的请求保留退出时的快照，不被后续状态覆盖。

这里进一步明确：finalize 拆出的单请求 KV 仍可能保留执行态左 Padding，真正提交 Session 时才按 `pad_lengths` 剔除。因此自动 Runner Smoke 使用 `physical_length - num_computed_tokens` 动态求出对照时需要跳过的 Padding，而没有假设 finalize 后一定为零。

### Runner 定向与全量回归

次日首先执行自动 Runner 的新增测试：

```text
tests/test_continuous_runner.py：1 passed in 0.73s
```

随后执行全量回归：

```text
87 passed in 5.40s
```

相比前一日的 86 项，新增 Runner 测试已经纳入全量，且既有静态 Batch、变长 Batch 和 HTTP 测试保持通过。

本轮决定暂时保留“后加入请求在 Prefill 当步继续参与合并 Decode”的语义，把 `step` 视为一次调度循环，而不是每个请求相同的 Token 配额。严格 TTFT / Decode 测量时再统一语义。

保留语义不等于边界消失：如果把 `num_tokens` 当作严格 `max_new_tokens`，后加入请求设置 `num_tokens=1` 时，仍可能在 Prefill 首 Token 后再 Decode 一个 Token，然后才检查长度结束。因此这既是未来指标测量的前提，也是尚待处理的生成长度边界。

### 真实 Qwen 自动 Runner 对照

当前自动 Runner 只接收无缓存新请求，不能直接复用手工 Smoke 中已经带有 `past_a / past_b` 的 A、B。为保持实现不变，新增一组全新输入：

```text
A=[1, 2]，step 0 到达，生成 3 个 Token
B=[5, 6]，step 0 到达，生成 4 个 Token
C=[13, 14]，step 2 到达，生成 3 个 Token
```

A、B 初始输入等长，C 在已有 Batch 运行途中加入。三者分别与独立 `run_generation()` 对照 Token IDs、计算数量、结束原因和 KV。

真实输出：

```text
auto_request_0_generated=[1096, 374, 264]
auto_request_0_pad_length=0
auto_request_0_max_kv_diff=0.0002288818359375

auto_request_1_generated=[82, 6, 323, 364]
auto_request_1_pad_length=0
auto_request_1_max_kv_diff=0.0002593994140625

auto_request_2_generated=[691, 14, 16]
auto_request_2_pad_length=1
auto_request_2_max_kv_diff=0.0002899169921875

auto_serial_calls=10
auto_runner_calls=5
Automatic continuous runner matches serial Qwen generation
```

串行执行为 A 3 次、B 4 次、C 3 次 Forward，共 10 次；自动 Runner 通过初始组批和两次共享 Decode 合计 5 次。C 的 `pad_length=1` 说明它退出时仍携带合并阶段留下的执行态 Padding，去除该位置后 KV 与串行结果一致。

这组数字证明当前有限场景中的执行正确性和 Forward 复用，不是吞吐或时延基准。

## 十一、动态 `submit()`：不再依赖预设到达时间

### 先分离局部执行下标与全局请求身份

动态提交暴露出此前一个隐藏限制：旧请求全部结束后，新请求的全局下标不应被迫再从 0 开始，但 `merge` 和 `_remove_finished()` 原先都依赖连续下标。

现在明确：

```text
active_indices：当前 BatchStepState 内的局部位置
context.original_index：Runner 分配的全局请求身份，可以非连续
```

`merge_batch_step_states()` 将全局身份映射为合并后的局部位置；`_remove_finished()` 也先把全局结束名单转换为当前 state 的局部位置，再保存 KV 和过滤活跃行。新增测试分别覆盖非连续身份合并、非连续身份退出，保证 Decode、Finalize 和结果归位不依赖 0 开始的连续编号。

### 一次性 `run()` 拆成可暂停的 `run_step()`

原先 `run()` 的局部现场全部提升为 Runner 字段：

```text
pending / waiting / state
events / finished / all_results / step
```

`run_step()` 只执行原调度循环的一轮，保存现场并返回本步事件；`run()` 变成不断调用 `run_step()`、直到 `_has_work()` 为假的外壳。原有事件轨迹和真实结果保持不变，全量回归在重构后继续通过。

这一变化让外部可以在两次 Step 之间观察现场、提交请求，而不丢失 KV、位置、Mask 或结果对象。

### `submit()` 直接进入等待队列

新的单线程接口由 Runner 分配全局身份，并将请求直接追加到 `waiting`：

```text
submit(request_id, session_id, input_ids, num_tokens)
→ original_index = 当前 requests 数量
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

### 真实 Qwen 动态提交对照

真实 Smoke 也改为空 Runner 启动：先提交 A、B，执行两次 `run_step()`，再调用 `submit()` 提交 C，最后由 `run()` 排空剩余工作。C 不再携带预设到达时间。

真实结果与预设到达版本完全一致：

```text
auto_request_0_generated=[1096, 374, 264]
auto_request_1_generated=[82, 6, 323, 364]
auto_request_2_generated=[691, 14, 16]
auto_serial_calls=10
auto_runner_calls=5
Automatic continuous runner matches serial Qwen generation
```

三者的计算数量、结束原因和去 Padding 后 KV 也继续与独立串行结果一致。这里完成的是**单线程、可复用 Runner 的动态 submit 最小闭环**；外部提交只能发生在两次 `run_step()` 之间，尚不支持在模型 Forward 期间从另一个线程安全提交。

## 十二、当前完成边界

已经完成：

- 可断言的连续调度轨迹；
- 可暂停与恢复的 BatchStepState；
- start / merge / decode / finalize 的真实模型验证；
- 真实 Qwen 中 C 手工动态加入并共享 Decode；
- 自动 Continuous Runner 主流程与 batch_step 单步函数逐行复查；
- 局部执行下标与全局请求身份解耦；
- `run_step()` 单步推进、空 Runner 启动、动态 `submit()` 与空闲后复用；
- Runner 5 项定向测试及全量 91 项回归；
- 真实 Qwen 动态提交与三个独立串行生成结果对照。

尚未完成：

- 新请求 Decode 语义统一，以及严格 `max_new_tokens=1` 的加入边界；
- 后台调度循环、线程安全提交与并发生命周期；
- 自动 Runner 对已有 Session 缓存和不等长初始输入的支持；
- 动态加入过程中的 Session 提交、HTTP 输出与资源清理；
- 逐 Token Batch 事件、Batch SSE、取消、超时、预算与背压；
- 性能、吞吐、TTFT 与 Decode 时延验收。

当前 Runner 已不再是只能处理预设请求的有限一次性执行器：同一个实例可以空启动、逐步推进、动态提交并在空闲后复用。但它仍不是在线服务；下一步需要明确后台循环、线程安全边界和结果消费方式。SSE 也不能直接复用最终结果接口，必须先暴露逐 Token 事件。

> **Continuous Batching 的第一步，不是让请求永远同时开始，而是让它们能在正确边界加入、独立结束。**
