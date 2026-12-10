+++
title = "手搓 LLM 笔记 37：V5 Forge——Gated DeltaNet 从 State 读取到 Delta 纠错"
date = 2026-12-10T17:13:09+08:00
lastmod = 2026-12-10
draft = false
slug = "llm-37-v5-forge-gated-deltanet"
tags = ["LLM", "V5 Forge", "Gated DeltaNet", "Delta Rule", "State", "学习笔记"]
summary = "从 State、外积与 predicted_v 入门 Delta Rule，再引入 alpha 衰减与 beta 纠错；保留原话、错误推导和逐次修正。另附 Attention 直觉回看：从一个 Token 的 Q 查询其他 Token 的 K，到按权重混合 V，再由 out_head 把最终 hidden 映射为词表 logits。当前 Gated DeltaNet 仅完成概念推导，代码实现与测试尚未开始。"
+++

今天从 Linear Attention 进入 **Gated DeltaNet**。

Linear Attention 子阶段已经完成实现、V5 接入、训练与 checkpoint 验收，以及 GQA / MLA 对照。现在开始研究：如果 State 不只能累加历史，还可以读取旧内容、计算误差并修正旧关联，它会怎样工作。

这篇笔记记录 **Delta Rule 与 Gated Delta Rule 的概念起步**，并特别保留原话、错误推导和逐次修正。alpha 门控已经引入，但 Gated DeltaNet 的代码实现与测试尚未开始。

## 一、从直接累加转向按误差修正

普通 Linear Attention 的状态更新是：

```text
S = S + k.T @ v
z = z + k
```

新 Token 到来时，只需要把新的外积累加进去。

Delta Rule 多了一步：**写入之前，先用当前 key 读取旧状态，看看旧状态已经记住了什么。**

```text
p     = k @ S_old
error = v - p
S_new = S_old + beta * k.T @ error
```

它实际在做：

```text
当前 key 从旧状态读取预测 value
→ 真实 value 减去旧预测
→ 把还差的那部分误差写回 State
```

所以 Delta Rule 的重点不是单纯“写入新 KV”，而是**根据预测误差修正关联**。

## 二、p 到底意味着什么

假设：

```text
k：     [1, dk]
S_old： [dk, dv]
v：     [1, dv]
```

那么：

```text
p = k @ S_old：[1, dv]
```

`p` 是当前 key 从旧状态中读出的 `predicted_v`，也就是旧状态对当前 key 的回答。

当前拿到一对新的 `(k, v)` 时，k 是地址，v 是内容。写入前先读取，是为了判断：

- 这是一个新方向，需要写入新关联；
- 还是已有方向，需要修正旧答案；
- 或者旧状态已经给出正确答案，不需要重复写入。

`p = 0` 时：

```text
error = v - 0 = v
```

这表示不需要减去旧预测，完整的当前 value 都作为误差写入。但 `p = 0` 不是严格的“key 不存在”检查，也可能是旧内容恰好为零或相互抵消。

`p` 也不一定是某个历史 Token 的真实 value。State 是有损、混合的，所以它叫 `predicted_v`，不是 `old_v`。

## 三、为什么读取不转置，写入却转置

假设：

```text
k：      [1, 2]
S_old：  [2, 3]
v：      [1, 3]
```

读取时：

```text
k @ S_old
[1, 2] @ [2, 3] → [1, 3]
```

得到 value 方向的预测。

计算误差后：

```text
error：[1, 3]
```

写回时：

```text
k.T @ error
[2, 1] @ [1, 3] → [2, 3]
```

得到与 `S_old` 同形状的更新矩阵。

因此：

```text
读取：行向量 k 从左边乘 State，得到 value 行向量
写入：k.T 变成列向量，与 error 行向量做外积，得到状态更新矩阵
```

转置不只是“让矩阵能够乘”，更是在选择外积写入。即使某些维度碰巧相等，不转置也可能得到点积标量，而不是需要的状态矩阵。

## 四、外积保留的不是对角项，而是所有两两组合

点积把对应位置的乘积加成一个数；外积不求和，而是把所有两两乘积摆成矩阵。

例如：

```text
a = [1, 2]
b = [3, 4]
```

点积：

```text
a · b = 1 * 3 + 2 * 4 = 11
```

外积：

```text
a.T @ b = [
  [1 * 3, 1 * 4],
  [2 * 3, 2 * 4],
]
        = [
            [3, 4],
            [6, 8],
          ]
```

所以外积可以看成矩阵乘法的一种特殊情况：列向量乘行向量，中间用于求和的维度只有 1，每个位置只保留一次乘法。

放回 KV：

```text
k.T：[dk, 1]
v：  [1, dv]
结果：[dk, dv]
```

矩阵第 `i` 行、第 `j` 列是：

```text
k 的第 i 个特征 × v 的第 j 个分量
```

例如：

```text
k = [1, 2]
v = [10, 20, 30]

k.T @ v = [
  [10, 20, 30],
  [20, 40, 60],
]
```

这里不仅有 `k1*v1、k2*v2`，还有 `k1*v2、k1*v3、k2*v1` 等全部组合。

因此，key 和 value 的维度不必相同：

```text
k 是 [1, dk]，v 是 [1, dv]
→ k.T @ v 是 [dk, dv]
```

只有 `dk == dv` 时，结果才是方阵。

## 五、State 不是逐 Token 的 KV 仓库

可以把一张外积矩阵理解成一张“key 方向与 value 内容如何绑定”的写入表：

```text
行：key 的各个特征方向
列：value 的各个特征方向
单元格：两个方向之间的写入强度
```

但 State 不是“按维度把每个 Token 的 KV 独立保留下来”。它是许多外积经过累加、纠错、覆盖后形成的固定关联状态。

暂时拿掉更新规则，只看基本组成，可以用下面的式子建立直觉：

```text
S = k1.T @ v1 + k2.T @ v2 + ...
```

这个简化适合理解 State 的基本材料，但不能当成 Delta Rule 的精确展开。普通 Linear 是直接累加；Delta 会在后续写入时修改旧内容。

所以更准确的说法是：

> **State 按“key 特征 × value 特征”保存融合后的关联强度，而不是按 Token 保存原始 KV。**

通常无法从 State 反推出每个历史 Token 各自的 K、V。

## 六、beta 控制的是纠错步长

先用标量例子。第一次写入：

```text
S0 = 0
k1 = 1
v1 = 10
beta = 1
```

得到：

```text
p = 1 * 0 = 0
error = 10 - 0 = 10
S1 = 0 + 1 * 1 * 10 = 10
```

第二次使用同一个 key，但 value 变成 20：

```text
k2 = 1
v2 = 20
```

正确更新是：

```text
p = 1 * 10 = 10
error = 20 - 10 = 10
S2 = 10 + 1 * 1 * 10 = 20
```

这里最容易犯的错误，是最后又写回完整的 `v2`：

```text
错误：S2 = 10 + 20 = 30
正确：S2 = 10 + error = 20
```

普通 Linear 会得到 `S=30、z=2`，归一化读取为 `15`；这个标量 Delta 示例则把同一个 key 的回答修正为 `20`。

再看反向误差：

```text
S_old = 20
v = 5
k = 1
beta = 0.5
```

得到：

```text
p = 20
error = 5 - 20 = -15
S_new = 20 + 0.5 * (-15) = 12.5
```

在 `k = 1` 的标量特例中：

```text
S_new = S_old + beta * (v - S_old)
      = (1 - beta) * S_old + beta * v
```

所以：

```text
beta = 0    → 保留旧状态
beta = 1    → 完全修正到当前 value
beta = 0.5  → 旧状态与当前 value 各取一半
```

beta 控制的是当前方向的纠错步长，不是时间衰减。

## 七、多维情况不能直接丢掉整个旧状态

推导完整公式时，需要特别区分：

```text
k @ k.T：[1, dk] @ [dk, 1] → [1, 1]
k.T @ k：[dk, 1] @ [1, dk] → [dk, dk]
```

如果 key 已做 L2 归一化：

```text
k @ k.T = 1
```

但 `k.T @ k` 通常是秩一矩阵，不是标量 1，也不是单位矩阵。

因此多维情况下：

```text
S_new
= S_old + beta * (k.T @ v - k.T @ k @ S_old)
```

当 `beta = 1`：

```text
S_new
= k.T @ v + (I - k.T @ k) @ S_old
```

它修改当前 key 对应的方向，并保留其他方向，不是把整个 `S_old` 丢掉。

例如：

```text
k = [1, 0]
v = [30, 300]
S_old = [
  [10, 100],
  [20, 200],
]
```

当 `beta = 1`，更新后：

```text
S_new = [
  [30, 300],
  [20, 200],
]
```

当前 key 对应的第一行被更新，另一行原样保留。

所以多维 Delta Rule 的准确画面是：

> **针对当前 key 的方向纠错，而不是整份 State 重置。**

## 八、加入 alpha：先衰减，再基于衰减后的状态纠错

对照原始论文 [Gated Delta Networks](https://arxiv.org/html/2412.06464) 后，按当前笔记的行列约定，可以把 Gated Delta Rule 写成：

```text
S_decay = alpha * S_old
p       = k @ S_decay
error   = v - p
S_new   = S_decay + beta * k.T @ error
```

这里最容易写错的是：`p` 读取的是 `S_decay`，不是最初的 `S_old`。

两个门控的分工：

```text
alpha：整份旧状态保留多少
beta：当前 key 方向纠错多少
```

边界情况：

```text
alpha = 1  → 旧状态不衰减，退回 Delta Rule
beta = 0   → 不做 Delta 写入，S_new = alpha * S_old
alpha 接近 0 → 旧状态先被清空，p 接近 0，error 接近完整 v
```

一个用于确认顺序的例子：

```text
S_old = 20
k = 1
v = 5
alpha = 0.5
beta = 0.5

S_decay = 0.5 * 20 = 10
p       = 1 * 10 = 10
error   = 5 - 10 = -5
S_new   = 10 + 0.5 * (-5) = 7.5
```

这里的 `7.5` 是按公式补全的结果，不记成课堂口答结果。关键不是数值，而是必须先衰减，再用衰减后的状态计算旧预测。

## 九、原始推理与修正轨迹

这一节保留学习现场。原话中有错误、有笔误，也有为了建立直觉而做的主动简化。它们不是同一类问题，复盘时不应全部归为“概念不清”。

### 9.1 前两步算对，最后却把 error 写回了 v

最初的计算原话：

> p = k2 * S1 = 1 *10 = 10  
> e = v2 - p = 20 - 10 = 10  
> s2 = s1 + beta * k2 * v2 = 10 + 1 * 1 * 20 = 30

前两步是正确的，第三步却把 Delta Rule 的 `error` 换回了原始 `v2`，于是退回成普通累加。

修正为：

```text
S2 = S1 + beta * k2.T @ error
   = 10 + 1 * 1 * 10
   = 20
```

这次错误留下的价值是：**Delta Rule 写入的是“还差多少”，不是“当前 value 全量是多少”。**

### 9.2 自己展开 beta，却卡在 k.T @ k

原始推导中，先把公式展开为：

> s_new = s_old + beta * (k.t @ (v - k @ s_old))  
> s_new = s_old + beta * (k.t @ v - k.t @ k @ s_old)

展开本身成立。随后出现：

> 我记得 k.t @ k = 1

这里混淆了矩阵乘法顺序：

```text
k @ k.T → 标量；key 归一化时等于 1
k.T @ k → 秩一矩阵；一般不是 1，也不是单位矩阵
```

原推导最后得到：

> s_new = 0.5 * s_old + 0.5 * (k.t @ v)

它在 `k = 1` 的标量特例里成立，但在多维情况下不成立。多维 `beta = 1` 也不是丢掉整个旧状态，而是：

```text
S_new = k.T @ v + (I - k.T @ k) @ S_old
```

即定向修改当前 key 对应的方向，保留其他方向。

这次修正把两个问题分开了：

- 标量例子里，beta 可以表现为旧值与新值的插值；
- 多维情况下，beta 控制的是当前 key 方向的纠错步长。

### 9.3 试图删掉 p，随后说明这是主动简化

中途提出：

> 那我们简化一下，我认为这个公式的意义在于 s_new = s_old + beta * (k.t @ v) 可以么

作为 Delta Rule 的精确公式，这不可以，因为它删掉了 `p` 和 `error`，也删掉了定向纠错。

随后又澄清：

> 我知道，我特意没考虑beta。就是为了方便理解

这句话很重要。它说明后面的求和写法是有意选择理解层级，不完全是记错公式。

最后保留的边界是：

```text
状态的基本材料：可以暂时看成 k.T @ v 外积的融合
状态的精确更新：必须保留 p、error 以及旧状态被修正的部分
```

所以复盘时不应写成“曾经不懂 State 由外积构成”，而应写成“曾经把用于建立组成直觉的简化式，暂时放到了精确更新公式的位置”。

### 9.4 真正卡住的地方不是 error，而是 p 的含义

原话是：

> 那我需要再理解一下，p的含义了。  
> 我感觉是卡在 p = k @ s_old 上了，因为我不知道 k @ s_old到底意义是什么。为什么要用当前的k去之前的kv里面找

随后逐步形成了这个画面：

```text
S_old 是可以用 key 读取 value 的关联状态
k 决定地址，v 决定内容
写入前先用当前 k 读取旧预测，才能知道需要修正多少
```

之后又把 p 理解成干扰：

> p = k @ s_old 不是预测，而是再用当前k去检查  
> 这个东西对于现在的k.t @ v而言就是干扰和偏差值。所以需要去掉这一部分

这里又向前走了一步，但“干扰”说得过头了：

- “检查”和“预测”不矛盾，p 是旧状态的读取结果；
- p 与 v 一致时，error 为零，不需要修改；
- p 不是天然要清除的干扰，而是决定修正量的旧基准；
- v 是当前目标，error = v - p 才是二者的偏差。

`error` 的方向也由此明确：既然更新项前面是加号，就需要用 `v - p` 让状态向目标 value 靠拢，而不是 `p - v`。

### 9.5 外积：从“点积的合”到“每一行都是完整的 v”

最初的问题是：

> 所谓的外积 是不是就是 点积的合？

修正为：

- 点积把对应位置的乘积加成一个标量；
- 外积不最后求和，而是把所有两两乘积摆成矩阵。

随后自己写出了正确的矩阵形式：

> [a1 * b1, a1 * b2], [a2 * b1, a2 * b2]

最后把 KV 外积重新表述为：

> k.t @ v 相当于是把 k_1 * v 保留在第一行，k_2 * v 保留在第二行。

这次理解是准确的：

```text
第 i 行 = k_i * 完整的 v
```

它不只是保存 `k1*v1、k2*v2` 这些对角项，而是保存所有 `ki*vj` 的组合。

### 9.6 State：从“保存每个 KV”到“保存计算后的融合内容”

中途的表述是：

> 所以这个state可以说是按照维度保留了每个kv的值。  
> state就是融合了过去所有的kv值。并且是计算过的kv值

这里“融合”和“计算过”是对的，“保留每个 KV 的值”容易让人误以为还能逐项找回原始 KV。

随后自己修正：

> 对，我表述的时候有问题，是保存下来所有kv计算之后的内容了。

最终沉淀为：

> **State 不是 KV 的仓库，而是历史 KV 经过投影、外积和状态更新后形成的当前工作状态。**

它按“key 特征 × value 特征”组织关联强度，不是按 Token 独立保存原始 KV。

### 9.7 为什么沿 k → v，而不是 v → k

最初提出的问题是：

> 为什么是k找state，不是v去找呢，v找了之后，修正k是不是也是等价的

随后自己从注意力方向重新解释：

> 在数学上行的通，不意味着在注意力机制上行的通  
> 多个k的值都是v。会导致混乱。

这里的主干判断是对的：`k → v` 与 `v → k` 是两个不同任务，多对一时反向查找不唯一。

需要保留的边界是：

- 可以学习反向映射，但不再是当前 Delta Rule 的目标；
- 后续 query 要根据 key 方向读取 value，如果必须先知道 v 才能查询，就形成循环；
- Hash / Bloom Filter 可以辅助理解方向性，但机制不同，不能作为等价证明；
- Q、K、V 不只是名字，它们是由投影和计算位置决定的不同角色。

期间还把 `sqrt(dk)` 误敲成了 `sqrt(t)`，这是一次公式笔误，单独修正，不归入概念误解。

## 十、复盘时怎样看这条轨迹

今天的错误并不都在同一层：

```text
把 error 写成 v
→ 对 Delta 更新还不熟，普通累加的惯性覆盖了新公式

混淆 k.T @ k 与 k @ k.T
→ 矩阵乘法顺序与形状边界没有钉牢

把 State 说成保存每个 KV
→ 从“融合后的表示”误滑向“逐项保存原始数据”

把 p 说成干扰
→ 已经理解读取动作，但把旧预测的作用绝对化了

主动忽略 beta
→ 有意选择理解层级，不应与概念错误混为一谈

提出 v → k
→ 对映射方向和注意力目标的追问，不等于反向映射没有研究价值
```

这条轨迹真正有价值的地方，是每次修正都没有只替换一个答案，而是把适用范围说得更清楚：标量还是多维、组成直觉还是精确更新、旧预测还是天然干扰、正向关联还是反向关联。

## 十一、当前状态与下一步

当前已经完成的是 Delta Rule 与 Gated Delta Rule 的概念推导：

- `S_old` 是可以用 key 读取 value 的关联状态；
- `p` 是旧状态对当前 key 的预测；
- `error = v - p` 是需要写回的修正量；
- `k.T @ error` 用外积形成状态更新矩阵；
- beta 控制当前方向的纠错步长；
- alpha 控制整份旧状态的保留程度；
- Gated Delta Rule 先衰减，再基于衰减后的状态纠错；
- 多维更新是定向修改，不是整体覆盖；
- State 融合历史计算结果，不逐 Token 保留原始 KV；
- `k → v` 是当前关联学习目标，`v → k` 是另一种反向映射。

**尚未开始、尚未验收：**

- Gated DeltaNet 代码；
- alpha / beta 的输入相关投影与参数化；
- 全序列与增量 Decode 一致性测试；
- 训练 smoke、checkpoint 和性能测量；
- V5 接入。

下一步先把 Gated Delta Rule 落成不依赖投影的最小标量、向量核心，再用直接展开和递推测试确认更新语义。

## 十二、Attention 直觉回看：Q 和 K 决定读取多少 V

这一节不是新的模型实现，而是在学习 Delta Rule 的过程中，回头重新理解 Attention。尽量保留我自己的提问方式和推理轨迹。

### 12.1 一个 Token 的 query 开始查询了

我现在对一个 Token 的查询过程这样理解：

> **一个 Token 的 query 开始查询了。查询什么？查询其他 Token 的 key。两个匹配以后，决定取对应 Token 里面多少 value。**

在因果 Self-Attention 里，“其他 Token”需要限定为过去 Token 和当前 Token 自己，不能读取未来。

Q、K、V 不再只是三个名字：

```text
Q：我现在想找什么
K：我身上有什么可以被匹配的地址
V：匹配以后，你能从我这里取走什么内容
```

Q 和 K 先得到一个匹配结果，再根据这个结果去 V 里取内容。匹配度低，就少取一点；匹配度高，就多取一点。不同 Token 的 value 按权重混合起来，Token 和 Token 的信息也就结合起来了。

### 12.2 更细粒度地看 q @ k.T：先加起来，得到一个分数

假设：

```text
q = [q1, q2, q3]
k = [k1, k2, k3]
```

我最初的直觉是：分别计算 `q1*k1、q2*k2、q3*k3`，再用它们决定 value 每个维度取多少。

这里需要修正。`q @ k.T` 不是保留三个独立乘积，而是把它们加起来：

```text
score = q @ k.T
      = q1*k1 + q2*k2 + q3*k3
```

结果是一个标量，表示当前 query 和这一个 key 的整体匹配程度。

如果有三个历史 Token，就有三个 key：

```text
q · k1 → score1
q · k2 → score2
q · k3 → score3
```

Softmax 在这些 Token 位置之间分配权重：

```text
[score1, score2, score3]
→ Softmax
→ [a1, a2, a3]
```

然后对每个 Token 的整份 value 加权：

```text
output = a1 * v1 + a2 * v2 + a3 * v3
```

例如：

```text
Token B 的权重 = 0.8
Token C 的权重 = 0.2

output = 0.8 * vB + 0.2 * vC
```

所以不是：

```text
[q1*k1*v1, q2*k2*v2, q3*k3*v3]
```

而是：

> **Q、K 决定每个 Token 的整份 value 占多少权重，不是决定 value 的每个维度分别取多少。**

取回来的内容也不是“放进自己的 V 里”。当前 Token 的 K、V 仍然留给其他 Token 查询；它通过 Q 读回来的是一份新的上下文表示。

### 12.3 但是，emb_dim 怎么变成词表里的一个词？

把注意力输出看成一个向量以后，我又遇到了下一个问题：

> value 是多维的，可我们最后要的是下一个词。emb_dim 最终怎么就到了 vocab_size 里面的一个词？

这里最初把 `out_proj` 和 `out_head` 想混了，也把 Attention 的 value 当成了候选词分数。

现在把两个投影分开：

```text
out_proj：
融合多个 head 各自读回来的 context

out_head：
把最终 hidden 映射成每个候选词的 logits
```

完整过程是：

```text
多个 head 各自读取 Value，得到各自的 context
→ 拼接多个 head 的 context
→ out_proj 融合各头信息
→ 残差、FFN、后续 Block 继续加工
→ final_norm
→ out_head 计算词表 logits
```

所以 `out_head` 接的不是某一层 Attention 刚算出的 value，而是经过全部 Block 和 `final_norm` 后的最终 hidden。

### 12.4 out_head 就是根据 hidden 计算每个 vocab 的分数

如果只看一个 Token：

```text
hidden：[1, emb_dim]
logits：[1, vocab_size]

logits = out_head(hidden)
```

数学上可以理解成：

```text
[1, emb_dim] @ [emb_dim, vocab_size]
→ [1, vocab_size]
```

每个候选词都得到一个分数。对候选词 `w`，可以理解为：

```text
logit_w = hidden 与 out_head 中第 w 行权重的点积
```

在 PyTorch 的 `nn.Linear(emb_dim, vocab_size)` 中，权重实际保存为 `[vocab_size, emb_dim]`，计算时使用相应的转置形式。

这里还要修正一个说法：不是“把计算得到的 V 转换成 tok_emb”，而是“把最终 hidden 转换成 vocab logits”。

```text
tok_emb：
Token ID → emb_dim，负责输入侧的词嵌入

out_head：
最终 hidden → vocab logits，负责输出侧的候选词打分
```

V5 可以让二者共享权重，即 `tie_word_embeddings=True`，但它们的输入、输出角色不同。

### 12.5 两个 Softmax 不是一回事

现在能清楚区分两个 Softmax：

```text
Attention 内的 Softmax：
在 Token 位置之间分配读取权重

输出端的 Softmax：
在候选词之间分配预测概率
```

logits 是原始候选词分数，不是概率。生成时：

```text
取最后一个位置的 logits
→ 按温度缩放
→ 可选 top-k 等过滤
→ Softmax 得到概率
→ 贪心选择或随机采样下一个 Token
```

贪心甚至可以直接选最大 logit，不必显式计算概率。

### 12.6 这次重新理解 Attention 后，留下的完整画面

```text
一个 Token 的 Q 发起查询
→ 与过去 Token 和自己的 K 计算匹配分数
→ Softmax 把分数变成 Token 之间的读取权重
→ 按权重混合这些 Token 的 V
→ 得到当前 Token 的上下文表示
→ out_proj 融合多个 head 的结果
→ 残差、FFN 和后续 Block 继续更新 hidden
→ final_norm
→ out_head 把最终 hidden 映射成 vocab logits
→ 生成策略选出下一个 Token
```

这次最重要的修正有四条：

1. `q @ k.T` 是把各维度的乘积加成一个匹配分数，不是给 value 每个维度分别生成权重。
2. Attention 的 value 输出仍是隐藏表示，不是候选词概率。
3. `out_proj` 融合多头，`out_head` 才负责把最终 hidden 映射为词表分数。
4. `out_head` 不是固定换算表，而是需要随模型一起学习的参数层。

### 12.7 out_head 也需要模型学习

`out_head` 不是一个人为规定、训练时永远不变的词表映射。它和前面的 Attention、FFN 一样，也需要通过训练调整参数。

训练时：

```text
hidden 经过 out_head 得到 logits
→ 与正确 Token 的目标一起计算交叉熵损失
→ 反向传播
→ 调整 out_head 和前面各层的参数
→ 让目标 Token 的预测逐渐更合适
```

这里学习的是“怎样让正确 Token 的分数相对更合适”，不是保证每一次 `context_vec @ out_head` 都一定选中正确 Token。

当前 V5 中：

```python
self.out_head = nn.Linear(emb_dim, vocab_size, bias=False)

if tie_word_embeddings:
    self.out_head.weight = self.tok_emb.weight
```

因此 `out_head` 与 `tok_emb` 可以共享同一组可学习权重。更新这组权重时，会同时影响输入侧的词嵌入和输出侧的词表打分；如果取消权重共享，则可以有独立的输出投影参数。

回到 Gated DeltaNet 的主线，这个理解也很有帮助：无论使用 Softmax Attention、Linear Attention 还是 Delta Rule，都要继续问清楚——**用什么做地址，怎样读取，读取以后取回什么内容，表示下一步流向哪里，以及哪些参数会通过学习不断调整。**

### 12.8 我为什么会卡在 context_vec 到 Token：把 out_head 误当成了查表

我对这次卡点的原话总结是：

> 我一开始误以为 out_head 是查表。其实不是。out_head 是模型学习出来的，为了让每一个context_vec都能更加精准的匹配到正确的token上去。

这里真正打通的是：**out_head 不是静态的“隐藏向量 → Token ID”索引，而是一组通过训练不断调整的匹配参数。**

尤其是 `tok_emb` 与 `out_head` 共享权重时，同一张词向量表有两种不同用法：

```text
输入侧 tok_emb：
给定 Token ID → 取出对应的一行，这是查表

输出侧 out_head：
用 context_vec 与所有候选 Token 的权重分别计算分数
→ 得到整个词表的 logits，这不是按 ID 查表
```

训练时，out_head 和前面的网络一起调整：

- 让正确 Token 的分数相对更高；
- 让 hidden 学会携带更有区分度的信息；
- 让输出权重学会更好地区分候选 Token。

“让每一个 context_vec 都精准匹配”是训练希望逼近的目标，不是必然结果。更准确的说法是：**模型通过学习，提高 context_vec 与正确 Token 匹配的概率。**

所以，这次卡住不是只因为不知道一个矩阵形状，而是因为把“可学习的打分映射”理解成了“静态查表”。一旦把这两个概念分开，context_vec 到 Token 的链路就通了。

## 十三、今日阶段停点（2026-12-10 18:32）

今天不为了赶进度，把 Gated DeltaNet 仓促标成完成。

已经完成：

- Linear Attention 最小实现、V5 接入、训练、checkpoint、性能对照与全量回归，详见笔记 36；
- Delta Rule 的 State、predicted_v、error 与外积更新直觉；
- beta 的纠错步长与多维定向更新；
- alpha 的衰减作用，以及先衰减再纠错的 Gated Delta Rule；
- 从原始错误到修正结论的完整思考轨迹；
- Attention 从 Q/K 匹配、V 加权，到 out_head 学习词表打分的重新理解。

仍未完成：

- Gated DeltaNet 的最小代码核心；
- alpha / beta 的输入相关投影；
- 全序列与增量 Decode 一致性测试；
- 训练 smoke、checkpoint、V5 接入与性能验收。

今天的停点不是“Delta Rule 学完了”，也不是“Gated DeltaNet 做不出来”，而是：**概念推导已经留下，工程实现尚未开始。**

下一次从这里继续即可：先实现不依赖投影的最小 Gated Delta Rule，再逐步补测试与 V5 接入，不需要重新赶一遍今天的概念。

