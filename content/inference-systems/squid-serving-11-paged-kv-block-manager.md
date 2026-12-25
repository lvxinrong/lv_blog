+++
title = "手搓推理系统 11：KV 分页管理"
slug = "squid-serving-11-paged-kv-block-manager"
date = 2026-12-25T12:32:34+08:00
lastmod = 2026-12-25
draft = false
tags = ["LLM", "Squid-Serving", "推理系统", "Paged KV", "Block Manager", "KV Cache", "手搓推理系统"]
summary = "进入 S2-7：BlockManager 与 PagedKVStore 完成物理块管理、增量 Append 和完整模型 KV 后缀包装；真实 Qwen 单请求、Chunked Prefill 及 Continuous Runner 跨 Step Prefill 均与基线一致，全量 132 项通过。活跃 Batch Decode 尚未接入；单独记录每步 gather / Padding 的格式转换税，留作执行视图复用、成本测量与 PagedAttention 的后续优化点。"
[cover]
    image = "covers/squid-serving-11-paged-kv-block-manager.jpg"
    alt = "手搓推理系统 11：KV 分页管理"
    hiddenInList = true
    hiddenInSingle = true
+++

> 这是「手搓推理系统」的第 11 篇。
>
> Continuous Batching 与 Chunked Prefill 已解决“哪些请求一起执行、每步算多少”。S2-7 开始处理另一个问题：KV 到底放在哪里，有限的物理块怎样安全分配、复用和释放？

[第 10 篇](/inference-systems/squid-serving-10-chunked-prefill/)结束后，当前 SessionCacheEntry 仍以完整连续 `past_kv` 为主。连续 KV 简单且便于模型使用，但多请求动态变长、结束、取消和未来前缀共享需要更细粒度的物理资源管理。

本篇处于 **S2-7 施工中**，不提前宣称 Paged KV 已完整验收。

## 一、Block Manager 管什么

Paged KV 将 KV 划分为固定 Token 容量的物理块；Block Manager 只负责块号、映射和生命周期，不负责 Attention 计算：

```text
Block Pool：总共有多少物理块
Block Table：一条逻辑序列依次使用哪些物理块
Free List：哪些块当前可分配
引用计数：每个物理块还有多少存活引用
```

例如 `num_blocks=3、block_size=4`，表示池中有 3 个物理块，每块最多保存 4 个 Token 的 KV，总容量为 12 个 Token 槽位。`block_size` 不是字节数；实际字节还取决于层数、KV 头数、head_dim、K/V 两份数据和 dtype。

一条 10 Token 的序列需要 3 块，前两块装满，尾块只有 2 个有效槽位。物理块可以不连续，但逻辑顺序由 BlockTable 保持。

## 二、sequence_id、block_id 与 _tables

`sequence_id` 由外部传入，Block Manager 不负责决定业务身份。它可能对应一条执行序列，但不简单等同于多轮 Session 或 Batch 结果下标。

`block_id` 是当前块池内固定的物理位置编号，初始化 Free List 为：

```text
[0, 1, 2, ...]
```

`popleft()` 同时取出并删除队首块号，因此未释放前不会重复分配；释放后块号可以重新使用。它不是永久不复用的全局身份。

`_tables` 的结构为：

```text
sequence_id → 按逻辑顺序排列的物理块 ID 列表
```

`create_sequence()` 只初始化为空列表。`ensure_capacity()` 中 `_table_locked()` 返回原始列表引用，`table.append(block_id)` 等价于 `self._tables[sequence_id].append(block_id)`，不是按 block_id 给字典赋值。

内部是否将块元数据封装为 Block 对象可以后续重构；对外仍保留 block_id，有利于约束可变状态、序列化验收轨迹和未来多语言替换。真实 KV 张量则继续交给独立存储层。

## 三、ensure_capacity 只补缺少的块

`ensure_capacity(sequence_id, token_count)` 的 `token_count` 是**序列总 Token 数**，不是本次新增数。

总需求块数使用非负整数向上取整：

```text
required_blocks = (token_count + block_size - 1) // block_size
```

`token_count // block_size` 只计算装满的块，若有剩余 Token 必须再加一块；`+ block_size - 1` 又避免整除时多分配。

还缺多少块为：

```text
additional = required_blocks - len(table)
```

其中 `len(table)` 是已分配逻辑块数，不是 Token 数。容量已够时返回空元组，不重复分配，也不因传入较小总长度自动缩容。

扩容前先比较 `additional` 与 Free List 长度，保证本次扩容要么全部成功，要么不改变旧 BlockTable。定向测试覆盖池耗尽时旧映射保持不变，以及 release_sequence 可重复调用而不会双重释放。

## 四、token_capacity 不是有效 Token 数

`token_capacity(sequence_id)` 等于：

```text
已分配块数 × block_size
```

例如 3 块、每块 4 Token，容量为 12，但真实长度可能是 10。Block Manager 不保存这个 10，因此无法知道尾块有效槽位和内部碎片。

这也是引入 PagedKVStore 的原因：物理块容量和真实有效长度必须分开记录。有效长度应在 KV 真正写入成功后更新，不能随容量分配提前增加。

## 五、引用计数与两个释放入口

`retain_block()` 表示新增一个长期持有关系，不是读取一次 KV。未来 A、B 共享前缀块时，引用计数为 2；A 释放后减为 1，块不能回到 Free List，B 也释放后才真正空闲。

最初实现保留两个释放入口：

```text
release_sequence：删除整条 BlockTable，逐个释放块引用
release_block：只释放一个额外块引用，不更新 BlockTable
```

后者如果只凭块号调用，可能留下“BlockTable 仍指向已释放块”的悬空映射。为收紧边界，现已增加保护：块仍存在于任何 BlockTable 时，直接 release_block 必须报错，正常序列清理由 release_sequence 完成。

后续 Prefix Sharing 还需要明确的共享引用凭证，不能让任意调用方只凭块号释放其他拥有者的引用。

## 六、PagedKVStore 的两份核心状态

新增 PagedKVStore 后：

```text
_storage：block_id → 该物理块各层固定槽位 K/V 张量
_lengths：sequence_id → 该序列真实有效 KV Token 数
```

`create_sequence()` 只创建空 BlockTable 和长度 0，不分配物理块，也不创建 `_storage` 条目。

`_ensure_storage()` 为新块按 past_kv 的层数、dtype、设备和头部形状创建全零张量。当前仅支持 B=1：

```text
输入 Key：(1, n_kv_heads, num_tokens, head_dim)
块 Key：  (1, n_kv_heads, block_size, head_dim)
```

Value 同样处理。只对 new_blocks 初始化，避免清零旧块数据。

`key.new_zeros(shape)` 会继承 Key 的 dtype 和 device，立即分配真实空间并全部写零，不是只保存形状。`new_empty()` 只省略初始化，仍会立即分配空间；当前分配后马上写入，暂不引入惰性分配。显式写成 `torch.zeros(shape, dtype=key.dtype, device=key.device)` 也能表达相同配置，但 `new_zeros()` 更不容易漏掉设备或精度。

## 七、全量快照写入：全局 Token 坐标到块内局部槽位

`write_sequence()` 是全量快照写入，不是增量 Append。它遍历 BlockTable，每块计算：

```text
start = logical_index × block_size
end = min(start + block_size, token_count)
valid = end - start
```

`valid` 是当前块写入的 Token 数量，不是下标；块内有效槽位为 `0～valid-1`。当 `start >= token_count` 时，后续块都在有效范围之外，可以直接 break。内部碎片并没有因此消失，只是不会被误认为真实 KV。

复制关系为：

```text
来源：完整 past_kv 的全局区间 start:end
目标：物理块内的局部区间 0:valid
```

两者长度均为 valid。不能将目标写成 `block_key[:, :, start:end, :]`，因为物理块只有 block_size 个局部槽位，不存在全局 Token 下标 start。

使用 `copy_()` 原地覆盖固定槽位，而不是 torch.cat：cat 会创建新张量、改变形状并把空槽位也拼进去，破坏固定物理块语义。

全量写入仍是完整重建基线，但每次调用都会重写整条序列，复制成本随总长度增长。正常续写应只写新增区间。

## 八、读取：按层组织，按 Token 顺序拼接

物理块中保存的是若干 Token 在所有层上的 K/V，而模型需要每一层自己的完整历史：

```text
物理存储：
Block 0 → Layer 0、Layer 1 ...
Block 1 → Layer 0、Layer 1 ...

模型需要：
Layer 0 → Block 0、Block 1 ... 的 Token 序列
Layer 1 → Block 0、Block 1 ... 的 Token 序列
```

因此 read_sequence 外层按 layer 遍历，内层按 BlockTable 的逻辑 Token 顺序读取有效槽位，最后 `torch.cat(..., dim=2)` 在 Token 维拼接。layer 和 num_tokens 没有合并为一个维度。

输出恢复为标准 `(1, n_kv_heads, length, head_dim)` 的逐层 K/V。torch.cat 产生的是临时连续 KV，不写回 `_storage`，所以物理块仍是长期数据源。

## 九、增量 Append：只写新增后缀

`append_sequence()` 接收本次新增 KV，利用旧长度得到全局写入区间：

```text
new_length = old_length + new_token_count
逻辑块下标 = 全局 Token 位置 // block_size
块内槽位 = 全局 Token 位置 % block_size
```

例如块大小为 4、旧长度为 6、新增 5 个 Token：Block 0 保持不变，Block 1 补入全局 Token 6、7，新 Block 2 写入 Token 8、9、10。复制时同时区分全局区间、新 KV 的来源区间和块内目标区间，成功写入后才把有效长度更新为 11。

Append 只表达严格续写，不负责修改旧历史。定向测试覆盖跨块写入、旧数据保持、读取结果与连续 KV 拼接基线一致，以及物理块池耗尽时旧 KV、旧 BlockTable 和旧长度不变。任意显存分配或复制异常的完整回滚尚未覆盖。

## 十、完整 KV 包装与 RLock

模型通常返回包含旧历史的完整 `past_kv`。为避免每个调用方自行切片，新增 `append_full_sequence()`：根据已保存长度取 `[old_length:]`，再调用只接收新增 KV 的 `append_sequence()`。旧前缀是否仍与 Store 一致不做逐值校验；历史变化时仍须完整重建。

包装方法和内部 Append 都需要保护旧长度与写入过程。普通 Lock 会让同一线程在外层持锁后再次获取锁而自我等待，因此这里改用 RLock（Reentrant Lock，可重入锁）。同一线程可以嵌套获取，外层释放前其他线程仍被排除；获取与释放次数必须对应。当前只验证嵌套调用不死锁，尚未做多线程竞争验收。

## 十一、真实 Qwen：存储分页，执行视图暂时连续

当前模型仍接收逐层连续 KV，因此每次 Forward 前从 Store gather，Forward 后将完整返回 KV 的新增后缀 Append 回物理块。这里验证的是存储与模型接入正确性，不是 PagedAttention Kernel，也不预设 gather 路径有性能收益。

真实 Qwen3-0.6B、CPU、固定输入与贪心解码下，完整 Prefill + Decode Smoke：

```text
baseline_generated=[18, 19, 20]
paged_generated=[18, 19, 20]
baseline_calls=3
paged_calls=3
num_computed_tokens=7
max_kv_diff=0.0
block_table=(0, 1, 2, 3)
internal_fragmentation=1
```

Prompt 为 5、生成 3 个 Token，但最终 KV 为 7：Prefill 已产出第一个 Token，最后一个采样 Token 尚未作为输入进入模型，不计入 KV。

Chunked Prefill Smoke 使用相同 `chunk_size=2` 与现有连续基线对照。中间 Chunk 只积累 KV，最后一个 Chunk 才采样：

```text
baseline_generated=[18]
paged_generated=[18]
baseline_calls=3
paged_calls=3
num_computed_tokens=5
max_kv_diff=0.0
block_table=(0, 1, 2)
internal_fragmentation=1
```

两条路径最终都通过释放断言，物理块全部归还。Chunked Prefill 管每次 Forward 算多少 Token，Paged KV 管 KV 放在哪里；两者可以组合，不能混为同一个机制。

## 十二、Padding：最终保存已清理，逐步写回仍需处理

Batch 执行状态可能带左 Padding，但现有代码并非完全不做清理：动态合并前 `_active_entries()` 会拆除旧 Padding 再重新对齐；Continuous HTTP 最终写入 SessionCache 前，也用 `physical_length - num_computed_tokens` 计算 Padding 并移除。Runner 内部的 Batch 结果仍可能保留 Padding，真实 Smoke 也据此计算对照起点。

因此，未来每个 Decode 步都写回 PagedKVStore 时，不能直接把带 Padding 的 Batch 行交给 `append_full_sequence()`；必须按行去 Padding，再取该请求真实新增后缀。第一步 Runner 接入只替换 B=1 的跨 Step Chunked Prefill，暂时避开活跃 Batch Decode 的 Padding 写回。

## 十三、Continuous Runner：先接管跨 Step Prefill

Runner 新增可选 PagedKVStore。Paged 模式下，ContinuousPrefillProgress 不再用 `past_kv` 跨 Step 保存连续历史：每个 Chunk 从 Store gather，Forward 后写回物理块，最后一个 Chunk 再 gather 为现有 BatchStepState 的执行视图。完成或取消都会释放 Store 序列；请求加入活跃 Batch 后，Decode 仍走连续 KV。

新增三项测试覆盖跨 Step 前进与完成释放、分块途中取消释放，以及与活跃 Decode 交替时调度轨迹不变。`test_continuous_runner_join.py` 为 **12 passed in 0.75s**，全量为 **132 passed in 11.15s**。

真实 Qwen Continuous 三方对照中，Paged 只用于长 Prompt 的跨 Step Prefill：

```text
paged_calls=8
paged_max_input=2
paged_steps={'A': [0, 1, 2, 3], 'B': [3, 3, 4]}
paged_max_kv_diff=0.0
paged_free_blocks=3
```

Forward 次数、最大新增输入、A/B Token 调度轨迹均与连续 Chunked 基线一致，真实 KV 零差异，块全部归还。这证明跨 Step Prefill 接入正确，不等于活跃 Batch Decode 已由 Paged KV 接管。

## 十四、后续优化点：Dense Batch 的格式转换税

设计审查发现：如果活跃 Decode 每步都从 Store 完整重建 Batch 视图，会多出 gather、加 Padding、按行去 Padding 和写回。Paged KV 是存储组织机制，不会因为使用 BlockTable 就自动提速。

这些操作的成本不能混为一谈：

- `read_sequence()` 的 `torch.cat()` 会创建连续张量并复制数据；
- 加 Padding、重新组 Batch 通常也会分配和复制；
- 当前 `remove_left_padding()` 主要是切片视图，本身不一定复制；
- Append 新增 Token 有真实 `copy_()`，但只复制新增部分。

因此主要风险是：Decode 每步只新增一个 Token，却为大段历史重复 gather 和 Padding。历史越长，额外内存搬运越值得关注。当前尚未测量这些成本，不提前给出性能结论。

保留两条后续对照路线：

1. **正确性基线**：每步从 Store 重建，Store 始终是权威数据源，不长期保存另一份每请求连续 KV，但可能更慢；
2. **复用执行视图**：Batch 成员不变时沿用连续 Batch KV，只向 Store 追加每行最后一个真实 Token；加入、退出或恢复时再重建。这会保留执行副本，只能称为“Paged 持久存储 + 连续执行视图”，不能宣称消除了连续 KV。

左 Padding 只影响历史前缀，每行最后一个 Token 一定是本轮真实 Token；校验形状后可考虑直接取 `[:, :, -1:, :]` 调用增量 Append，避免为写回还原本来的完整前缀。

最终优化仍指向 PagedAttention：让 Kernel 根据 BlockTable 直接读取物理块，而不是先 gather 成完整连续 KV 再执行普通 Attention。后续实验应固定模型、请求长度和并发，对照连续 KV、每步重建与成员变化时重建，记录 Decode 延迟、吞吐、峰值内存以及分配 / 复制成本；不能只用 Block 数量和碎片率推断速度。

## 十五、当前测试与未完成边界

当前定向结果：

```text
BlockManager + PagedKVStore：8 passed in 0.60s
Continuous Runner join：12 passed in 0.75s
全量：132 passed in 11.15s
```

覆盖扩容原子性、序列释放幂等、共享引用保护、真实 KV 顺序恢复、尾槽隔离、全量与增量扩容失败保护、跨块 Append、完整 KV 后缀切片、非增长拒绝，以及 Paged Chunked Prefill 的完成 / 取消释放和调度一致性。

尚未完成：

- 活跃 Batch Decode 的 Store gather、Padding 处理、逐行写回与完成 / 取消生命周期；
- 部分分配失败、任意异常和共享引用的完整生命周期；
- 容量准入、LRU、内存压力和 Continuous 已有 Session 复用；
- RLock 多线程竞争、异常回滚和更大容量压力验收；
- Dense Batch 格式转换成本测量与执行视图复用对照；
- 真正 PagedAttention Kernel，留到 S3 或后续；
- 性能、显存和碎片收益测量。

> **先让物理块账本正确，再让真实 KV 按块读写；只有两者一致，Paged KV 才不是一层空抽象。**
