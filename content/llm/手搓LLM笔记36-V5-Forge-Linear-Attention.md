+++
title = "手搓 LLM 笔记 36：V5 Forge——Linear Attention 从 KV Cache 到固定状态"
date = 2026-12-10T09:50:54+08:00
lastmod = 2026-12-10
draft = false
math = true
slug = "llm-36-v5-forge-linear-attention"
tags = ["LLM", "V5 Forge", "Linear Attention", "KV Cache", "学习笔记"]
summary = "从标量递推、线性核与状态混叠入手，完成 Linear Attention 核心、V5 接入、增量 Decode、因果性、训练 smoke 与 checkpoint 验收；在 MPS / FP32 下对照 GQA、MLA，验证固定 Cache、约 3 倍 Decode TPS 与顺序 Prefill 成本。最新全量 297 passed；S1-D 的 Gated DeltaNet 尚未开始。"
+++

今天进入 **S1-D：Linear Attention / Gated DeltaNet**。先只攻 Linear Attention，不把 Gated DeltaNet 一起塞进来。

一大早先脑暴了 Squid-Quant。触发点是：**RoPE 不同维度的旋转频率，和 K 线按不同周期划分时间，似乎有异曲同工之妙。**它们都在用不同尺度观察时间。

所有脑暴随想单独放在：

```text
/Users/lv/stock_repo
```

那里是发散空间，不急着实验、评审或收敛。现在收回心思，回到学习主干。这篇笔记前半保留概念推导，后半记录真实实现与验收；脑暴不计入学习主干成果，测试与性能数字只采用真实输出。

## 一、这一步要理解什么

普通自注意力的 KV Cache 会保存每个历史 Token 各自的 K、V。序列越长，缓存越大；生成一个新 Token 时，还要读取这些历史状态。

Linear Attention 换了一条路：

> **把随序列增长的历史，写入一个固定大小、随时间递推的状态。**

这一小步的学习顺序仍然是：

```text
标量
→ 下标与 for 循环
→ 单 Token 状态更新
→ 二维 query 读取
→ 全序列因果计算与逐 Token 递推对齐
→ 最后才恢复矩阵实现
```

学习时先不接 V5，也不谈 kernel 优化。先把“为什么能这样做”和“这样做失去了什么”弄明白，再进入真实模块与性能测量。

## 二、标量例子：历史如何变成两个累加值

先让所有量都是标量，暂时令 \(\phi(x)=x\)，不使用 softmax。

已有三个 Token：

```text
k = [1, 2, 3]
v = [10, 20, 30]
当前 query q = 1
```

直接计算带归一化的注意力：

\[
y=\frac{1\times10+2\times20+3\times30}{1+2+3}
=\frac{140}{6}
\]

把 \(q\) 乘进去：

\[
y=\frac{q\times(1\times10+2\times20+3\times30)}
        {q\times(1+2+3)}
\]

定义两个历史状态：

```text
S = 所有 k_i * v_i 的累加 = 140
z = 所有 k_i 的累加       = 6
```

于是：

\[
y=\frac{qS}{qz}
\]

第 4 个 Token 到来时，不需要重新遍历前三个 Token，只需要：

```text
S = S + k4 * v4
z = z + k4
```

这就是最小形式的状态递推。

但要马上补一个边界：**“标量状态”只是玩具例子。**恢复成向量后，`S` 通常是矩阵，`z` 是向量。准确说法不是“把 KV Cache 换成一个标量”，而是：

> **把逐 Token 的 KV Cache 换成固定尺寸的递归状态。**

## 三、为什么线性核能提取 q，softmax 不能直接这样做

我一开始只能直觉上感觉“这和线性计算有关”，具体说不上来。落成公式以后，关键其实就是乘法分配律：

\[
\sum_i(qk_i)v_i
=(qk_1)v_1+(qk_2)v_2+\cdots
=q\sum_i k_iv_i
\]

每一项都含有公共乘数 \(q\)，所以可以先累加与 query 无关的历史，再等 query 到来后读取。

恢复成矩阵以后，常说的“利用矩阵乘法结合律”，也是重新安排求和与乘法，让公共的 query 与历史前缀状态分开计算。

softmax 核则是：

\[
\sum_i e^{qk_i}v_i
\]

这里的 \(q\) 不是每一项外面的公共乘数，而是待在每个不同的指数里。它不能直接写成：

\[
q\sum_i f(k_i)v_i
\]

### 我记反的指数法则

推导时还把指数乘法与加法记反了。重新验算后，正确的三条是：

\[
e^q\cdot e^k=e^{q+k}
\]

\[
e^{q+k}\neq e^q+e^k \quad \text{（通常不成立）}
\]

\[
e^{qk}=(e^q)^k=(e^k)^q
\]

同底数幂相乘，指数相加；指数位里的乘法，对应幂的乘方。

严格来说，也不是“指数里的乘法完全不能变形”，而是**不能提取出一个与所有历史 \(k_i\) 无关的公共乘数**。虽然：

\[
e^{qk_i}=(e^q)^{k_i}
\]

每一项都有公共底数 \(e^q\)，但不同 Token 的 \(k_i\) 不同，对应不同次幂。公共底数不等于公共乘数。

所以两者的根本代数差别是：

> **线性核中的 q 是每一项的公共乘数，可以用分配律提取；softmax 中的 q 位于每个指数项的指数位置，不能提取为与历史 key 无关的公共乘数。**

这不代表 softmax 永远无法优化。有些方法会近似拆解 softmax 核，但那已经引入额外近似，不是这里的恒等变形。

## 四、二维例子：query 如何读取固定状态

一维归一化形式里，标量 \(q\) 会在分子分母中约掉，看不出 query 的选择作用。换成二维：

```text
k1 = [1, 0]    v1 = 10
k2 = [0, 1]    v2 = 20
```

仍然令 \(\phi(x)=x\)。累加后：

\[
S=k_1^Tv_1+k_2^Tv_2=
\begin{bmatrix}
10\\
20
\end{bmatrix},
\qquad
z=k_1^T+k_2^T=
\begin{bmatrix}
1\\
1
\end{bmatrix}
\]

不同 query 读取同一个状态：

```text
qa = [1, 0]  →  y = 10 / 1 = 10
qb = [0, 1]  →  y = 20 / 1 = 20
qc = [1, 1]  →  y = (10 + 20) / (1 + 1) = 15
```

二维形式的分母和分子是：

\[
\frac{q_1S_1+q_2S_2}{q_1z_1+q_2z_2}
\]

\(q_1,q_2\) 是不同特征方向的权重，不是整个式子的共同倍数，所以不再简单约掉。

这里形成的画面是：

> **写入历史时，不需要知道未来的 query；读取状态时，不同 query 会激活历史的不同方向。**

## 五、固定状态付出了什么代价

历史被融合以后，一般不能再承诺逐 Token 精确回溯。

例如：

```text
历史 A：k = [1, 1]，v = [10, 20]
历史 B：k = [1, 1]，v = [15, 15]
```

两者都会得到：

```text
S = 30
z = 2
```

状态完全相同，但第二个 Token 的 value 分别是 `20` 和 `15`，已经无法从状态中区分。这就是信息融合后的**混叠**。

前面的二维正交例子能够读出 `10`、`20`，并不矛盾：两个 key 恰好落在正交方向上，没有碰撞。它展示的是“按特征方向读取”，不是“按 Token 身份精确取回”。

因此，Linear Attention 的收益与代价要一起记：

```text
得到：固定尺寸状态、逐 Token 递推、不必扫描全部历史 KV
失去：对任意历史 Token 的精确寻址与完整还原能力
```

普通累加状态也不天然等于“越近权重越高”。只有加入门控、衰减或特定状态转移后，才能显式表达遗忘与近期偏好。

## 六、与 MTP 的类比只能走到这里

刚接触状态时，我联想到了 MTP 对 \(h_{10}\) 与 Token 11 Embedding 的融合：两者确实都通过线性变换和加法合并信息。

但机制不同：

- MTP 融合的是**同一时刻的两路信息**，用于预测下一个 Token；
- Linear Attention 累加的是**不同时间步的信息**，用于后续 query 读取。

前者不是为了压缩历史缓存，也不构成时间递推。Linear Attention 的关键词应该是：

> **递归写入，固定状态，按需读取。**

## 七、从单 Token 递推到全序列因果计算

下面把 `q、k` 看作行向量。若 `v` 也是行向量，则：

$$
S_t=S_{t-1}+\phi(k_t)^Tv_t
$$

$$
z_t=z_{t-1}+\phi(k_t)^T
$$

$$
y_t=\frac{\phi(q_t)S_t}{\phi(q_t)z_t+\varepsilon}
$$

单个 Token 的代码对应为：

```python
kt = phi(k[t])
S = S + kt[:, None] * v[t][None, :]
z = z + kt
```

其中 `kt[:, None] * v[t][None, :]` 是外积，形状为 `[D, Dv]`。

两条规则必须守住：

1. **先写入当前 Token，再读取**，位置 `t` 可以看见自己；
2. `S、z` 只由 K、V 更新，query 只负责读取，不写入状态。

训练时也不能拿整个序列最终的 \(S_T,z_T\) 直接计算所有位置。因为最终状态已经包含未来 Token，用它计算前面的位置会造成未来信息泄漏。每个位置只能读取自己的前缀状态 \(S_t,z_t\)。

## 八、最小代码闭环：纸笔、直接计算与递推对齐

先用 `tests/linear_test_temp.py` 把纸笔例子落成代码。`test_causal` 修改第三个 Token 的 value，真实输出为：

```text
baseline = [10.0, 20.0, 22.5]
changed  = [10.0, 20.0, 57.5]
```

前两个输出不变，第三个输出改变。随后增加 `direct_causal`，让每个位置直接遍历自己的历史切片，与 `causal_loop` 对照：

```text
2 passed in 0.56s
```

加入 `ELU + 1` 特征映射后，直接计算与递推计算仍然一致：

```text
3 passed in 0.56s
```

这些测试只证明 Linear Attention 在自身核定义下等价，不证明它与 Softmax Attention 等价，也不证明原始逐 Token 信息能够完整恢复。

随后把正式核心写入：

```text
src/squid/model/v5_forge/attention/linear_attention.py
tests/attention/test_v5_linear_attention.py
```

核心拆成两个函数：

- `linear_attention_direct`：显式构造 `T × T` 分数并用因果 Mask 置零，作为参照；
- `linear_attention_recurrent`：逐个 Token 更新固定状态，并返回最终 `(S, z)`。

正式核心使用随机批量、多头、二维 Value 和 `float64` 验收：

```text
q: [B, H, T, D]
v: [B, H, T, Dv]
S: [B, H, D, Dv]
z: [B, H, D]
```

加入 `past_state` 后，一次处理完整序列，与每次只处理一个 Token 并携带状态前进，输出和最终状态都一致：

```text
核心直接计算与因果性：2 passed
加入全量 / 增量一致性后：3 passed
```

## 九、φ 是什么，ELU 是不是衰减

公式里的 \(\phi\) 只是一个函数名，在当前代码中就是：

```python
def positive_feature(x):
    return F.elu(x) + 1.0
```

所以看到 `φ(q)、φ(k)`，直接读成 `positive_feature(q)、positive_feature(k)` 即可。它负责把 Q、K 换一种表示，再计算 `φ(q) · φ(k)`，本身没有训练参数。

当前映射为：

```text
x > 0：ELU(x) + 1 = x + 1
x ≤ 0：ELU(x) + 1 = exp(x)
```

数学上只有负无穷大的极限才是零；浮点计算中，足够负的输入也可能因下溢得到 `0.0`。

`ELU + 1` 是经典 Linear Transformer 的常见选择，但不是 Linear Attention 的定义，也不是唯一标准。它让相似度非负、归一化分母更稳定，同时改变原点积几何；极负区域会被压缩，而且当前形式不能表达负相关权重。

因此它是否伤害任务能力，需要后续训练与对照实验回答。当前的等价性测试不为特征映射的效果背书。

ELU 也不是时间衰减函数。真正的历史衰减需要类似：

```text
S = decay * S + 当前写入
```

而当前最小实现只是 `S = S + 当前写入`，没有按时间遗忘历史。

## 十、Online Softmax 的联想：都是累加，但更新规则不同

学习中联想到 Online Softmax：它也流式保存中间结果，并在读取完成后做归一化。

两者的共同点是流式累加与延迟归一化，区别在于：

- 当前 Linear Attention 累加历史 K、V，未来不同 query 都能读取 `S、z`；
- Online Softmax 针对当前 query 累加 Softmax 分子和分母；
- Online Softmax 遇到更大 logit 时，要用缩放因子修正旧状态；
- 当前 Linear Attention 只做直接累加，没有动态最大值与重缩放。

Online Softmax 不改变原 Softmax 的数学结果，也不负责消灭逐 Token KV Cache；当前 Linear Attention 则改变了相似度核和历史组织方式。

## 十一、V5 模块：Cache 不再带 Token 轴，位置编号怎么办

`V5LinearAttention` 沿用 GQA 的 Q/K/V 投影、QK RMSNorm、RoPE 和 `out_proj`，最小实现先展开 KV，再按 query head 保存状态。

GQA 能从 Cache 的 Token 轴推出历史长度，但 Linear 的 `S、z` 没有 Token 轴，因此 Cache 定义为：

```text
(S, z, position)
```

`position` 是下一个 RoPE 位置计数，不是逐 Token 历史。这样即使生成链路没有显式传 `position_offset`，模块也能从自己的 Cache 继续推进位置。

全序列和逐 Token Decode 都会调用 `linear_attention_recurrent`。先写当前 K、V，再用当前 Q 读取，保证当前位置能看见自己，却不能看见未来。

随后在 `gpt.py` 增加：

```python
if attention_type == "linear":
    return V5LinearAttention(cfg)
```

模块级真实结果：

```text
6 passed：核心 + 模块输出、因果性、全量 / 增量一致
7 passed：加入 GPTModelV5 全量 / 增量一致
31 passed：tests/attention 与 tests/model 相关回归
```

通用 `kv_cache_nbytes()` 原来默认 Cache 每一项都是张量，会被 Python `position` 整数卡住。现在只统计张量负载，位置元数据不计入设备张量字节数；`v5_generation_benchmark.py` 也开放了 `--attention-type linear`。

## 十二、训练、存档与 benchmark 验收

训练 smoke 使用 dense FFN，先隔离 MoE 变量。真实检查包括：

- 单序列 5 步训练 Loss 有限且下降；
- `W_query / W_key / W_value / out_proj` 梯度存在、有限且非零；
- 原有 GQA / MLA 训练 smoke 继续通过。

checkpoint 往返验证：config 能重建 Linear 模型，权重能完整加载，相同输入的 logits、重新生成的 `S、z、position` 全部一致。

这一阶段真实输出：

```text
11 passed in 0.89s
```

benchmark 集成测试还覆盖了 GQA / Linear 同 seed 参数对齐、Linear Cache 字节统计以及真实固定长度生成：

```text
17 passed in 0.64s
```

此后新增的 GQA / Linear 参数逐位一致测试，也包含在最终全量回归中。

## 十三、最新全量回归与图窗阻塞

最终完整回归：

```text
uv run pytest -q tests
297 passed in 1283.12s (0:21:23)
```

这次全量确实通过了，但 `21:23` 不能全部解释为计算耗时。`src/squid/train/common.py` 的 `plot_losses()` 在保存 `loss-plot.pdf` 后调用 `plt.show()`，两个预训练测试会等待人工关闭图窗。

当前解决方式是人工关闭图窗，测试继续并完成。非交互后端或可选 `show=False` 是后续独立修正项，本次没有把它写成已经修复。

## 十四、GQA / MLA / Linear 同协议测量

测量条件：

```text
设备：MPS
精度：FP32
FFN：dense
模型：4 层，emb_dim=128，n_heads=8，n_kv_heads=4，head_dim=16
生成：单请求、KV Cache、贪心
新 Token：16
warmup：2 次
正式测量：5 次，报告中位数
Prompt：64 / 512
```

GQA 与 Linear 的参数报告均为 `1,115,392`，同 seed 参数对齐有测试覆盖。MLA 为 `955,264`，且当前配置 `qk_nope_head_dim=2`、`qk_rope_head_dim=2`、`v_head_dim=4`，与 GQA / Linear 的内部维度不同，因此只是相同输入和测量协议下的架构基线，不是相同投影权重的严格控制组。

### 时间与吞吐

| 指标 | GQA | MLA | Linear |
|---|---:|---:|---:|
| TTFT，64 | 4.93 ms | 4.66 ms | 15.05 ms |
| TTFT，512 | 8.36 ms | 8.13 ms | 105.40 ms |
| Decode TPS，64 | 241.25 | 251.95 | 743.25 |
| Decode TPS，512 | 245.23 | 249.69 | 734.90 |
| Decode 耗时，64 | 62.18 ms | 59.54 ms | 20.18 ms |
| Decode 耗时，512 | 61.17 ms | 60.07 ms | 20.41 ms |
| 总耗时，64 | 72.06 ms | 69.32 ms | **37.17 ms** |
| 总耗时，512 | **74.68 ms** | **72.59 ms** | 127.61 ms |

### Prefill Cache 张量负载

| Attention | 64 Token | 512 Token | 增长方式 |
|---|---:|---:|---|
| GQA | 131,072 B | 1,048,576 B | 8× |
| MLA | 6,144 B | 49,152 B | 8× |
| Linear | 34,816 B | 34,816 B | 不变 |

报告文件：

```text
data/reports/v5-linear/gqa-p64-n16-fp32.json
data/reports/v5-linear/linear-p64-n16-fp32.json
data/reports/v5-linear/mla-p64-n16-fp32.json
data/reports/v5-linear/gqa-p512-n16-fp32.json
data/reports/v5-linear/linear-p512-n16-fp32.json
data/reports/v5-linear/mla-p512-n16-fp32.json
```

## 十五、怎样解释这组结果

第一，**固定状态不等于任何长度下都最小。**当前 64 Token 时 MLA Cache 小于 Linear，512 Token 时 Linear 才小于 MLA。按当前维度理论估算，GQA / Linear 的交点约为 17 Token，MLA / Linear 的交点约为 363 Token。是否节省空间必须结合序列长度和状态维度算账。

第二，**Linear 的 Decode 收益持续存在，但 Prefill 成本同样真实。**两种 Prompt 下，Linear 的 Decode TPS 都接近 GQA / MLA 的 3 倍；但 512 Token 时，顺序建立状态的 Prefill 成本已经压过 Decode 收益，总耗时反而比 GQA 增加约 70.9%。

第三，**Prefill 与 Decode 必须分开理解。**Prefill 要完整处理 Prompt 并建立状态，当前 Linear 每层都执行 Python `for` 循环；Decode 则复用固定 `S、z`。当前实现用更慢的 Prefill 换取了固定状态 Decode 的收益，不是全面更快。

第四，这组结果只覆盖 MPS、FP32、小模型、单请求和当前 Python 递推实现。它不能推广为 CUDA、生产 kernel、真实大模型或任意负载下的普遍加速比例，也没有回答模型质量是否受损。

## 十六、当前完成状态与下一步

到这里，**Linear Attention 最小子阶段已经完成实现与验收**：

- 标量与二维概念推导；
- 直接计算、状态递推、因果性、全量与增量一致；
- V5 Attention 与 GPT 主干接入；
- RoPE 位置随固定状态 Cache 正确推进；
- 训练 Loss、梯度与 checkpoint 往返；
- GQA / MLA / Linear 同协议 Cache 与性能对照；
- 最新全量 `297 passed`。

仍未完成：

- Gated DeltaNet，S1-D 整体仍在进行；
- 分块或并行扫描 Prefill；
- 不同特征映射对模型质量与泛化的影响；
- Linear + MTP 的组合验收；
- CUDA、BF16、真实大模型与生产 kernel；
- 用更长生成长度测量 Prefill 成本与 Decode 收益的负载拐点。

S0-E 的整体边界不因这一次三方测量自动收官。

下一步进入 Gated DeltaNet，重点不再只是累加历史，而是让模型学习：**写什么、写多少、留多少，以及怎样修正旧状态。**

这一步最值得留下的是：

> **Linear Attention 利用线性核的可分解性，把历史写成固定状态；它赢得了不随序列长度增长的状态，却不再天然拥有 KV Cache 那种逐 Token 的精确回忆。**

