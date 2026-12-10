+++
title = "手搓 LLM 笔记 35：V5 Forge——MTP 从训练目标到投机解码"
date = 2026-12-08T22:45:00+08:00
lastmod = 2026-12-09
draft = false
math = true
slug = "llm-35-v5-forge-mtp"
tags = ["LLM", "V5 Forge", "MTP", "投机解码", "KV Cache", "学习笔记"]
summary = "MTP 从训练目标、融合表示到投机解码与 Cache 回滚：完成接受/拒绝/拒绝后一致性、逐轮 trace 和多组 Prompt 验收；用单序列、多起点与扩大覆盖三组实验沉淀训练决策方法。MPS 与 CUDA 均有收益：Decode TPS 提升约 17.6%～37.2%、总耗时下降约 10.2%～21.6%，TTFT 与 Cache 成本增加；真实峰值显存相同，但不等于零开销。当前仅合成 +1 任务，不推广到自然语言。"
+++

今天进入 **V5-C MTP**（Multi-Token Prediction）。

MTP 和 MoE、MLA 都不一样：它不改 Attention，也不改 FFN，而是**在主干之外多接一个预测头，让模型一次多预测一个 token**。它同时牵动训练目标、推理流程和系统收益三件事，所以我把验收拆成三层：

```text
第一层 训练语义：多步预测目标、标签偏移、因果性、梯度路径
第二层 推理语义：候选生成、主模型验证、接受/拒绝、Cache 回滚、与贪心基线一致
第三层 系统收益：接受率、TTFT、Decode TPS、显存、Goodput
```

今天跑完了前两层，第三层只起了个头。

但今天最大的收获不是这些数字，而是**终于理解了 MTP 的本质**。这一节我按自己的理解重写一遍，因为这条线不抓住，后面全是 `+1`、`+2`，越看越乱。

## 一、MTP 的本质：模拟 h_11

虽然大家都说 MTP 是"草稿"，但我在代码层面围观了一遍之后，才明白这里为什么绕。

假设我们要生成 3 个 token：10、11、12。

10 这个 token 的生成，依赖于 10 的前置条件，也就是 10 的 hidden，我们叫它 `h_10`。正常逻辑是：

```text
h_10 → final_norm → out_head → next-token
```

**但草稿不是这么干的。**我现在理解的是训练侧：

拿到 `h_10` 之后，会把 `h_10` 和 11 这个 token 一起扔给 MTP。注意，**这里的 11 不是预测出来的，是标准答案**。

MTP 拿到 `h_10` 和 `t_11` 之后，干了一件事情：**模拟 `h_11` 的内容**。对，就是模拟，近似。`h_11` 里包含两个信息：`h_10` 的信息，和 `t_11` 的信息。MTP 再用这个模拟出来的 `h_11`，去学习和预测 12 这个词。

到这里，也就是所谓的"生成一个词之后，草稿也一起生成了下一个词的预测草稿"。

所以我觉得 MTP 最核心的地方在于：

> 模型生成好一个 token 之后，告诉 MTP：我把当前词的残差流给你，我也把当前残差流的 next-token 的标准答案也告诉你，你来预测 next-token 的 next-token。

不管是"模拟"还是"融合"，都是在**没有拿到 `h_11`** 的情况下，把 `h_10` 和 `t_11` 的信息融合起来，让 MTP 去预测 `t_12`。

### 推理的时候没有 t_11，那 t_11 怎么来

顺着这条线继续往下：推理的时候确实没有 `t_11`，但 `t_11` 可以根据 `h_10` 拿到（主 head 出的权威 token），再放入 MTP。

推理侧我还没有完全理解，因为还要考虑回滚和 cache 处理，这个后面再继续。但 MTP 的本质我应该是抓到了。

## 二、为什么 MTP 里需要两个 norm

这也解释了我之前没想明白的一件事：为什么 MTP 里要 `enorm` 和 `hnorm` 两个 norm。

因为它接收的是**两个不同维度的向量**：

```text
enorm：作用在 token embedding（t_11 这一路）
hnorm：作用在主干 hidden（h_10 这一路）
```

它们的作用是：**把两个来源不同、尺度不同的向量拉到同一个量级，再让 `eh_proj` 去学怎么混合它们。**

如果只用一个 norm、或者不 norm，MTP 头会退化成主模型的一个额外层，失去"利用下一个 token 的 embedding"这个核心机制。

## 三、为什么这么绕：抓住"当前 token 来自上一次 hidden"

说实话，这块理解起来真的好绕。

我在尝试单线程理解的时候，总是给我往矩阵上扯，到最后我都生气了，明确说了：现在是单线程，我们单线程模型，不要往矩阵扯。然后才算理解通顺。

不过说心里话，MTP 绕就绕在：**如果没有理解"当前 token 来自于上一次 hidden"，理解起来就很难受。**我也是抓住这条线之后才理解的。不然全是 `+1`、`+2`。

直接看这两行真的会懵逼：

```python
hidden[:, :-2],      # h_0 .. h_{T-3}
input_ids[:, 1:-1],  # ids[1] .. ids[T-2]
```

## 四、训练侧和推理侧是两个物种，权重是唯一的连接点

今天还有一个更大的感悟。

LLM 在外部人员看来是一个概念、一个整体。但在我看来是**区分训练和推理**的。而且最关键的是，我认为同一个 LLM 在训练侧和推理侧可以认为是**两个物种**。

它们之间的联系不是代码，而是**权重**。权重才是连接训练侧和推理侧的那个点，其他都不是，代码更不是。

今天这个 MTP 就是一个特别具体的例子：

```text
训练侧：t_11 是标准答案（label 里的下一个 token）
推理侧：t_11 是主 head 刚刚算出来的权威 token
```

同一份权重、同一段 MTP 代码，两边喂进去的 `t_11` 来源完全不同。今天我只把训练侧想通了，推理侧（回滚、cache）后面继续。

## 五、MTP 最小形态：只多预测一个 token

当前实现是最小形态：单层、单次应用、只多预测一个 token（`t+2`）。

`V5MTPModule` 的结构：

```text
enorm：给 token embedding 做 RMSNorm
hnorm：给主干 hidden 做 RMSNorm
eh_proj：nn.Linear(2D, D, bias=False)，把 [emb ; hidden] 拼起来投影回 D
block：一个 V5TransformerBlock（dense FFN + GQA）
```

三个设计决定值得记下来：

1. **共享模块通过 forward 参数传入**，不注册成子模块。`tok_emb`、`final_norm`、`out_head` 都从参数进来，这样 `state_dict` 里不会出现重复的键。
2. **hidden 取 `final_norm` 之前**。MTP 要的是主干表示，不是已经归一化过、准备进输出头的那份。
3. **MTP 层内部固定 dense FFN + GQA**，不产生 router_info，所以 MoE 的 aux loss 不受影响。

训练侧在 `gpt.py` 里加了三个入口：

```python
def forward_features(self, x, past_kv=None, position_offset=None, return_router_info=False):
    """跑完主干所有 block，返回 final_norm 之前的 hidden。"""

def mtp_logits(self, input_ids, hidden):
    # 第 t 行用 hidden[:, t] + emb(ids[t+1]) 预测 ids[t+2]
    # 切片：hidden[:, :-2] 与 input_ids[:, 1:-1]
    # T < 3 时没有可用的行，直接抛 ValueError

def forward_train(self, input_ids):
    # 一次主干 → (logits, mtp_logits, router_infos)
```

原来的 `forward` 复用 `forward_features`，返回契约一字未改。

第一层的验收项（都已真实跑过）：关闭时零新增参数、无 `mtp.` 键、logits 与原模型一致；启用时新增键全在 `mtp.*`、同 seed 下主干参数逐位相同；`T<3` 抛错、`T=3` 只出一行；改 `ids[k]` 时行 `t ≤ k-2` 不变；`mtp_loss` 单独 backward 能到达 MTP 全部参数、主干第 0 层全部参数和 `tok_emb.weight`；50 步 smoke 中 task 与 mtp 两条损失都下降且全部有限；checkpoint 往返一致且 `config["mtp_enabled"]` 随存。

## 六、位置规则：内容错一位，编号跟 h 对齐

MTP 第 t 行**装的内容**是 `ids[t+1]`（错后一位），但它**用的 RoPE 位置**是 `h` 的主序列位置。

```text
训练侧：MTP 行 t 用 h_t → 位置 t，天然满足
推理侧：position_offset = 已提交长度 - 1
```

为什么不能用"MTP 自己的连续计数"？因为接受草稿之后，MTP 看到的内容之间的相对距离会被压缩，独立计数就对不上了。

三条测试把这条规则钉住：

- 增量调用（带 `past_kv` + `position_offset`）与全序列逐位一致；
- RoPE 整体平移不改变 MTP 输出（绝对编号无关）；
- `position_offset=1` 与 `2` 结果不同（跳位必须体现在编号上）。

## 七、推理语义：一轮草稿 + 一次验证

以已提交长度 `L`、最后位置下标 `L-1` 为准，一轮的时间线是：

```text
1. 主 head 在 h_{L-1} 上出权威 token a
2. MTP 用 (h_{L-1}, a) 出草稿 b —— 它猜的是 ids[L+1]
3. 主模型一次前向吃 [a, b]，past_kv 长度 L，在 a 的位置出权威 a'
4. a' == b → 接受 a、b，h_last = verify_hidden[:, -1:]
   a' != b → 只接受 a，用 a'，h_last = verify_hidden[:, 0:1]
5. 拒绝后主 cache 沿 token 轴截回 L+1
6. 单层 MTP 的自身 cache 不回滚
7. b' 不必算 —— 下一轮主 head 会在 h_last 上算出同值
```

两个必须记住的点：

- **必须严格比 token id**（`argmax` + `torch.equal`），不能用交叉熵。交叉熵是训练侧的东西。
- **接受/拒绝/回滚只针对 MTP 的产物**，主干产物永远算数。

```python
def truncate_cache(past_kv, length):
    """沿 token 轴（dim=2）截断 GQA 主 cache。"""
    return [
        (keys[:, :, :length], values[:, :, :length])
        for keys, values in past_kv
    ]
```

## 八、一个测试通过，不等于分支被覆盖

第一个投机解码测试通过了：

```text
uv run pytest -q tests/test_v5_mtp.py::test_mtp_speculative_matches_greedy_baseline -s
stats: {'rounds': 8, 'accepted': 0, 'rejected': 8}
1 passed in 0.66s
```

输出与贪心基线逐 token 一致，看起来没问题。但断言只有两条：`torch.equal(actual, expected)` 和 `stats["rounds"] > 0`。8 轮对应 `max_new_tokens=8`，每轮只出 1 个 token —— **接受分支一次都没走到**。

也就是说，"与贪心基线一致"这句话，在拒绝路径上成立，在接受路径上完全没被验证。随机初始化的 MTP 草稿几乎不可能撞上主模型的权威预测，这是必然结果，不是偶然。

于是加了一个"强制接受"的测试：把草稿换成永远等于主模型权威预测的桩。

```python
class OracleDraft(torch.nn.Module):
    """草稿永远等于主模型在 a 位置的权威预测，用来强制走接受分支。"""

    def __init__(self, model, state):
        super().__init__()
        # 用 dict 存引用：直接 self.model = model 会把 model 注册成子模块，成环
        self.ref = {"model": model, "state": state}

    def forward(self, h_last, a, tok_emb, final_norm, out_head,
                past_kv=None, position_offset=None):
        model = self.ref["model"]
        state = self.ref["state"]
        # mtp_decode 传进来的是 h_last 的主序列位置 = 已提交长度 - 1
        committed_len = position_offset + 1
        state["recording"] = False      # 自己这次前向不能覆盖记录
        hidden, _, _ = model.forward_features(
            a,
            past_kv=state["past_kv"],
            position_offset=committed_len,
        )
        state["recording"] = True
        logits = out_head(final_norm(hidden))
        return logits, past_kv          # MTP 自身 cache 原样传回
```

四个设计点：

1. **桩必须是 `nn.Module`**：`self.mtp` 是注册过的子模块，用普通类覆盖会抛 `TypeError: cannot assign ... as child module`。
2. **`committed_len = position_offset + 1`** 来自 `mtp_decode` 里那句 `position_offset=idx.shape[1] - 1`，不依赖 cache 的 `shape[2]`（MLA 的 cache 布局不同）。
3. **`recording` 开关**：桩自己也要跑一次主干前向，这次调用不能覆盖"已提交 cache"的记录。
4. **`max_new_tokens=7` 取奇数**：每轮接受 2 个 token，4 轮产出 8 个，末尾 `idx[:, :prompt_len + max_new_tokens]` 才真的执行。

断言写成 `stats == {"rounds": 4, "accepted": 4, "rejected": 0}`，而不只是"输出一致"。

```text
uv run pytest -q tests/mtp/test_v5_mtp.py
15 passed in 8.04s
```

顺带排掉一个坑：`out_head` 与 `tok_emb.weight` 是绑定的（`gpt.py:81`），所以不能靠"把 `out_head` 权重改成常数头"来制造 100% 接受 —— 那样会把 embedding 一起毁掉，而且常数头下 `h_last` 写错也测不出来。

这一节的小结：**测试通过和分支被覆盖是两件事。断言写什么，测试就只能证明什么。**

## 九、目录整理：先让结构看得清

今天还把两个目录按"名词"整理成一级子包。

`v5_forge` 拆成三个子包，文件名一律不改：

```text
src/squid/model/v5_forge/
  attention/  attention.py  mla.py  mla_attention.py
  moe/        moe.py  moe_sparse.py  moe_metrics.py
  mtp/        mtp.py
  block.py  rope.py  moe_params.py  gpt.py   ← 留根
```

`tests` 则是 83 个根目录测试文件移进 17 个概念子包：

```text
attention  moe  mtp  rope  model  quantization  tokenizer  data
generate   benchmark  eval  train  checkpoints  weight_edit
cases      edit  env
```

原有的 `test_qwen/`、`test_qwen3/` 保留成模型家族目录，只去掉 `test_` 前缀；每个子包都有空 `__init__.py`，一共 20 个。

整理里真正有技术含量的不是移动，而是**路径修正**：

- 33 个从根目录下沉的文件里，`Path(__file__).resolve().parents[1]` 改成 `parents[2]`（共 37 处）。这些测试用 `runpy.run_path` 在模块顶层加载 `scripts/*.py`，下沉一层后仓库根就变了。
- `test_pretrain_model.py` 的 `Path(__file__).resolve().parent` 改成 `.parents[1]`，`test_content_file/` 留在 `tests/` 不动。

真实结果：

```text
uv run pytest --collect-only -q tests   →  282 tests collected in 2.77s
uv run pytest -q tests                  →  282 passed in 529.24s (0:08:49)
```

收集没有报错，本身就说明路径修正生效了 —— 那些 `runpy.run_path` 是在模块顶层执行的，导入阶段就已经真跑过一次。

两点必须说清楚：

- 这是**第一次全量跑**，没有移动前的全量基线可比；既然全绿，也就不需要。
- 分组前后的 V5 子集最后一次真实结果是 `57 passed in 8.34s`（历史 44 + MTP 13）。测试数量的变化来自 MTP 测试本身增加，**不是分组带来的**。

## 十、第三层起步：先有真实权重，再谈接受率

第三层要量的是系统收益，但有一个前提：**随机初始化的 MTP 接受率必然接近 0** —— 上面 `accepted: 0 / 8` 已经看到了。拿随机权重去测 TTFT/TPS，只能测出"额外开销"，测不出"收益"。

所以先存一份真实训练过的权重。`scripts/v5_mtp_smoke_checkpoint.py` 沿用 smoke 的训练配方（单条 8 token 序列、50 步），但把配置显式写全：

```text
n_layers = 2
context_length = 32
mtp_enabled = True
```

真实输出：

```text
step=10 task=11.624491 mtp=3.098601 aux=1.057558 total=11.944926
step=20 task=6.856529  mtp=1.150211  aux=1.064605 total=6.982196
step=30 task=3.269764  mtp=0.372663  aux=1.054977 total=3.317580
step=40 task=1.309995  mtp=0.093188  aux=1.024109 total=1.329555
step=50 task=0.163816  mtp=0.043047  aux=1.009169 total=0.178213
saved: data/model_pth/v5_forge/mtp_smoke.pt
```

两个坑：

- `save_checkpoint` 不建目录，要先 `path.parent.mkdir(parents=True, exist_ok=True)`；
- 加载必须用 `load_checkpoint` + `GPTModelV5(checkpoint["config"])`，**不能用 `store.load_model`** —— 它在 `store.py:32` 硬编码了 v1 的 `GPTModel`。

然后是 `scripts/v5_mtp_acceptance_probe.py`：prompt 用训练序列的前缀 `[1, 2, 3]`，生成 5 个 token，和同配置贪心基线对比。

```text
meta: {'created_at': '2026-12-08T22:34:13', 'steps': 50,
       'data': 'single sequence [[1, 2, 3, 4, 5, 6, 7, 8]]',
       'task_loss': 0.16381625831127167, 'mtp_loss': 0.04304652288556099}
has_optimizer: True
mtp_enabled: True n_layers: 2
baseline: [[1, 2, 3, 4, 5, 6, 7, 8]]
mtp     : [[1, 2, 3, 4, 5, 6, 7, 8]]
stats   : {'rounds': 3, 'accepted': 2, 'rejected': 1}
acceptance_rate=0.667 tokens_per_round=1.667
```

口径先定死：

```text
acceptance_rate  = accepted / rounds          每轮草稿被接受的概率
tokens_per_round = max_new_tokens / rounds    一轮平均产出几个 token（上限 2）
```

这次确认了三件事：

1. 50 步确实把这条序列背住了，贪心基线接着输出 `4,5,6,7,8`；
2. **在真实训练过的权重上，投机解码仍与贪心基线逐 token 一致**；
3. `has_optimizer: True` 且加载没报错 —— `load_checkpoint` 的 `weights_only=True` 能吃带 `optimizer_state_dict` 的 checkpoint。

同时也要说清楚这个 0.667 **不能**说明什么：

- 它是 3 轮里 2 轮接受，样本只有 1 条 prompt、5 个 token，统计上几乎没有信息量；
- 它是**背书序列上的接受率**，prompt 是训练序列的前缀，模型只是在续写它背下来的东西；不能和真实语料上大模型的接受率相比；
- 拒绝发生在哪一轮、错成什么，现在看不到：`stats` 只计数，没有记录每轮的 `a / b / a'`；
- **没有计时**，所以今天不谈任何提速。

## 十一、当前边界与下一步

当前真实状态：

- MTP 训练语义（第一层）已验收；
- MTP 推理语义（第二层）已验收：拒绝路径与接受路径都与贪心基线逐 token 一致；
- `v5_forge` 与 `tests` 已按概念整理成一级子包，全量 `282 passed`；
- 第三层只有一次 3 轮样本的接受率，还不构成结论；
- **S1-C 前两层可以验收，S0-E 仍需等 MTP 接入同口径基线，S0 整体仍未收官。**

仍未验证：

- 加了"强制接受"测试之后，全量回归没有重跑（按收集数应为 283）；
- `generate_with_mtp` 的两个守卫没有测试：`model.mtp is None` 抛 `RuntimeError`、`idx.shape[0] != 1` 抛 `ValueError`；
- MLA + MTP decode 没跑过。`truncate_cache` 的 `[:, :, :length]` 对 MLA 的 `(B, 1, T, dim)` 布局在结构上对得上，但没有测试；
- 接受路径用的是桩，真实 MTP 模块的自身 cache 在"接受后继续"的场景下只有间接证据。

下一步优先：

1. 把推理侧也按今天这条线想通：回滚与 cache 处理，`t_11` 在推理时由主 head 提供；
2. 扩大接受率样本：多条前缀 prompt 累加 rounds / accepted，再加一条分布外 prompt，看接受率是否塌掉；
3. 如果要让接受率不再依赖"背一条序列"，把训练数据换成多条序列后重训重存；
4. 之后再设计 TTFT / Decode TPS / 显存 / Goodput 的口径（warmup、重复次数、同口径基线），不预设提速。

今天留下的不只是 MTP 的三段代码和两个脚本。真正让我觉得"值了"的，是这两句：

> **MTP 的本质，是在没有 h_11 的情况下，把 h_10 和 t_11 的信息融合起来，让它去预测 t_12。**

> **同一个 LLM 在训练侧和推理侧是两个物种，而权重是它们之间唯一的连接点。**

## 十二、理解修正：近似表示不是重建目标（2026-12-09 追加）

继续把推理侧走通以后，我需要给前面的两处理解补上边界。

第一，“MTP 模拟 \(h_{11}\)”可以作为直觉，但不能写成严格的训练目标。真正的 \(h_{11}\) 要由主干消费 Token 11 后才会产生，当前没有一项要求 MTP 逐值重建它的损失。更准确的说法是：

> **MTP 融合 \(h_{10}\) 与 Token 11 的 Embedding，构造一个用于预测 Token 12 的表示。这个表示可以近似理解成 \(h_{11}\)，但训练目标是预测 \(t_{12}\)，不是重建 \(h_{11}\)。**

第二，`enorm / hnorm` 主要对齐的是两路向量的**来源和分布**，不是简单因为“维度不同”。两路向量可以具有相同的 hidden size，但一路来自主干表示，一路来自 Token Embedding，尺度和分布可能不同。

Norm 有助于稳定融合和训练，但 MTP 的核心机制是**注入下一个 Token 的 Embedding**。不能把“不 Norm”直接写成“机制必然失效”，这是实现选择，不是定理。

## 十三、推理侧：拒绝时到底谁被保留、谁被回滚

我用一个具体例子把拒绝路径重新走了一遍。

假设当前已提交序列是 `[10]`：

```text
主 head：h_10 → a = 11
MTP：h_10 + Embedding(11) → 草稿 b = 12
主模型验证 [11, 12]：在位置 11 给出裁判值 c = 99
```

这里 `99` 不是特殊值，只是用来表示“主模型在位置 11 上真正想输出的、与草稿不同的 Token”。

因为 `c != b`，所以当前轮：

```text
接受 a = 11
拒绝 b = 12
下一轮才生成 99
```

最终状态为：

```text
idx = [10, 11]
主 Cache 保留 [10, 11]
h_last = h_11
下一轮从 h_11 生成 99
```

主模型在验证时已经算出了真实的 \(h_{11}\)，所以拒绝时不需要重算 11；只需要删除错误草稿 12 在主 Cache 中留下的状态。

MTP 自己的 Cache 则不同：生成草稿时它只处理了 `h_10 + Embedding(11)`，没有把 12 作为输入，因此当前实现里**不需要回滚 MTP Cache**。如果未来一次生成多个候选并把它们继续喂给 MTP，那么被拒绝的候选进入过 MTP Cache，就需要按接受位置截断。

我最后把原则收成一句：

> **不是两个 Cache 机械地一起回滚，而是哪个 Cache 被错误草稿污染，就回滚哪个。后续计算只能使用已确认的历史。**

MTP Cache 与主干 Cache 也不能互相替代。MTP 内部还有自己的 GQA Block，它保存的是融合表示经过 MTP 自身权重计算出的 K/V，而不是主干现成的 K/V。

## 十四、接受率探针：从单条 Prompt 到 near / OOD 分组

为了看到每轮发生了什么，给 `generate_with_mtp` 增加了默认关闭的 `return_trace`：

```python
{
    "round": 0,
    "a": 11,   # 主 head 的权威 Token
    "b": 12,   # MTP 草稿
    "c": 12,   # 主模型裁判值，即 a_prime
    "accepted": True,
}
```

默认返回保持不变，新增测试只检查逐轮记录与汇总一致、`accepted == (b == c)`：

```text
uv run pytest -q tests/mtp/test_v5_mtp.py
16 passed in 8.38s
```

接受率探针统一使用 `max_new_tokens = 8`，并要求每条 Prompt 都满足 `baseline == mtp_output`：

```text
acceptance_rate  = accepted / rounds
tokens_per_round = (2 × accepted + rejected) / rounds
```

`accepted` 是被接受的草稿数，接受一轮推进 2 个 Token，拒绝一轮推进 1 个 Token。接受率只表示草稿与主模型贪心预测的一致程度，不表示回答正确率，也不表示提速。

## 十五、三组训练对照：把问题从欠训练追到覆盖不足

这次没有一上来改架构，而是沿着“行为不满足 → 看 Train / Validation Loss → 单变量修改 → 回到行为复测”走了三组实验。

| 实验 | 关键 Loss | near 接受率 | OOD 接受率 | 说明 |
|---|---|---|---|---|
| 单序列、50 步 | task 0.1638 | 18.5% | 0% | 会背部分序列，无法迁移 |
| 四起点、50 步 | task 2.4723；validation 12.5850 | 3.2% | 0% | 训练集都未充分拟合，像欠训练 |
| 四起点、1000 步 | task 0.00135；validation 10.8247 | 100% | 0% | 近域拟合很好，未见起点仍严重失败 |
| 扩大起点覆盖、1000 步 | validation task 0.01778；mtp 0.15928 | 100% | 100% | 当前小任务上形成可迁移的 `+1` 行为 |

前两组 near Prompt 与 OOD Prompt 的含义必须分清：

- near 只是接近训练分布，不等于真正泛化。
- OOD 只表示相对当前合成训练集的分布外，不代表现实自然语言。

第三组四起点实验中，虽然 near 达到 100%，但 Validation Loss 仍高达 `10.8247`，所以不能把“near 变绿”直接写成泛化成功。直到扩大起点覆盖后，Validation Loss 与 OOD 行为才一起改善。

这里还有一个重要边界：`20 / 30 / 50` 被反复用于方案比较，已经从 untouched OOD 变成了开发集。最终仍需要另留一批不参与任何方案选择的新起点，只做最终确认。

## 十六、沉淀下来的训练决策方法论

这次真正可以复用的，不是“Loss 高就加步数，Loss 低就加样本”，而是下面这条决策链：

> **先看行为，再分别看 Train / Validation Loss，判断问题类型，每次只改一个变量，最后回到行为验收。**

| 观察状态 | 优先怀疑 | 下一步 |
|---|---|---|
| Train / Validation 都高 | 优化不足、欠训练；先排除标签和数据契约错误 | 增加步数或检查优化配置 |
| Train 很低、Validation 很高 | 过拟合或训练覆盖不足 | 改善数据覆盖与多样性，不盲目加步数 |
| Train / Validation 都低，行为仍不满足 | 推理、Cache、评估契约或训练目标 | 查实现与验收方式 |
| 行为满足、接受率稳定 | 具备系统收益测量条件 | 再测 TTFT、TPS、显存与 Goodput |

这次的每一步都有证据支撑：

- `50 → 1000` 步，是在 Train Loss 仍高时判断欠训练。
- 四起点扩展到更多起点，是在 Train Loss 已很低、Validation Loss 仍高时判断覆盖不足，而不是继续堆步数。
- 最后回到生成行为与接受率，而不是只看 Loss 就宣布成功。

“增加样本”也不是简单复制更多数据，而是让训练覆盖更多目标分布。**有时候真正缺的不是数据量，而是数据覆盖的位置。**

## 十七、当前边界与下一步

当前真实状态：

- 训练语义与推理语义已经跑通，拒绝、接受、回滚和逐轮 trace 都有实现与测试。
- 多组 Prompt 下 `baseline == mtp_output` 均成立。
- 合成 `+1` 任务上，扩大起点覆盖后 near / OOD 均达到 100% 接受率，`tokens_per_round = 2`。
- **尚未计时，不能声称提速，也不能推广到自然语言任务。**

仍需补齐：

1. 用新的 untouched holdout 做最终泛化确认，不再反复参与方案选择。
2. 当前 checkpoint 的 `meta.data` 仍显示旧的 `starts [1, 4, 7, 10]`，没有同步扩大起点后的真实数据列表，提交实验记录前需要修正元数据。
3. 最近只重跑了 MTP 的 `16 passed`，新增 trace 后的完整回归仍需重新执行。
4. 两个 decode 守卫、`MLA + MTP`、真实 MTP 自身 Cache 的接受后续路径仍待专项验收。
5. 之后再测量 TTFT、Decode TPS、总耗时、峰值内存和 Goodput。即使 `tokens_per_round = 2`，实际速度也未必是 2 倍。

下一步先做元数据修正和最终独立确认，再进入性能测量，不用一次把生产级投机解码全部铺开。

## 十八、系统收益实测：Decode 加速，但 TTFT 与 Cache 都增加（2026-12-09 追加）

使用 `scripts/v5_mtp_generation_benchmark.py`，在相同 checkpoint、Prompt、FP32、贪心解码、`max_new_tokens = 8` 下，对比普通 Decode 与 MTP Decode。`2` 次 warmup，`5` 次正式测量，报告中位数。

输出报告：`data/reports/v5-mtp-generation-benchmark.json`。

| 指标 | 普通贪心 | MTP | 变化 |
|---|---:|---:|---|
| TTFT | 6.66 ms | 15.50 ms | 变慢约 133% |
| Decode TPS | 183.27 | 255.67 | **提升约 39.5%** |
| Decode 耗时 | 38.19 ms | 27.38 ms | **减少约 28.3%** |
| 总耗时 | 51.13 ms | 42.97 ms | **减少约 16.0%** |
| Cache 估算 | 1408 B | 1664 B | 增加 256 B，约 18.2% |
| 接受率 | — | 100% | 全部接受 |
| Tokens / Round | — | 2.0 | 每轮推进 2 个 Token |

这次终于把三层验收串起来了：

```text
训练语义正确
→ 推理输出与贪心一致
→ 接受率足够高
→ 再测真实系统收益
```

Decode 的收益是明确的：`183.27 → 255.67 tokens/s`，提升约 `39.5%`。但 TTFT 从 `6.66ms` 增加到 `15.50ms`，说明 MTP 前向、验证与初始化增加了首 Token 成本。最终总耗时只下降约 `16%`，并没有因为每轮推进两个 Token 就获得两倍速度。

Cache 也必须单独记账。当前单层 MTP 的理论 Cache 估算比主干多 `256B`，约 `18.2%`。这是**布局估算，不是峰值显存实测**，不能把 Cache 增加直接写成整卡显存增加。

性能脚本还暴露过一个报告组装错误：`StopIteration` 来自输出一致性断言的索引和位置，不是模型或 MTP 语义错误。修复后，同一轮 baseline 与 MTP 输出仍逐 Token 一致。

因此，当前更准确的结论是：

> **在当前合成 `+1` 任务上，MTP 确实让 Decode TPS 提升约 39.5%，总耗时下降约 16%；但它同时增加 TTFT 和 Cache 开销，不能把接受率 100% 等同于自然语言任务或生产环境一定提速。**

后续只做两个小扩展：

1. `max_new_tokens = 16`，观察首 Token 的额外成本能否被更长生成摊薄。
2. 用 OOD Prompt `[20,21,22]` 重复同口径测量，检查接受率和 Decode 收益是否稳定。

测量命令：

```bash
uv run python scripts/v5_mtp_generation_benchmark.py \
  --max-new-tokens 16 \
  --output data/reports/v5-mtp-generation-16.json

uv run python scripts/v5_mtp_generation_benchmark.py \
  --prompt-ids 20,21,22 \
  --max-new-tokens 16 \
  --output data/reports/v5-mtp-generation-ood-16.json
```

真正值得关注的是：接受率是否维持、Decode 收益是否扩大、TTFT 是否逐渐不再是主要成本，而不是只追求一个漂亮的 TPS 数字。

## 十九、20 轮复测：收益仍在，但不能只看首轮最好数字（2026-12-09 追加）

`max_new_tokens = 16` 时，首轮 5 次测量显示 near 总耗时下降约 `11.8%`、OOD 总耗时下降约 `3.6%`，说明小模型毫秒级生成很容易被计时波动影响。因此把正式测量增加到 20 次，warmup 增加到 4 次，继续用中位数，而不是挑选表现最好的单轮。

| 指标 | near：baseline → MTP | OOD：baseline → MTP |
|---|---:|---:|
| TTFT | 6.26 → 13.72 ms，约 **+119.2%** | 6.19 → 14.67 ms，约 **+136.8%** |
| Decode TPS | 205.39 → 241.46，约 **+17.6%** | 192.69 → 232.14，约 **+20.5%** |
| Decode 耗时 | 73.03 → 62.12 ms，约 **-14.9%** | 77.84 → 64.62 ms，约 **-17.0%** |
| 总耗时 | 84.88 → 76.26 ms，约 **-10.2%** | 89.97 → 79.91 ms，约 **-11.2%** |
| Cache 估算 | 2432 → 2944 B，约 **+21.1%** | 2432 → 2944 B，约 **+21.1%** |
| 接受率 / Tokens per Round | 100% / 2.0 | 100% / 2.0 |

报告：

- `data/reports/v5-mtp-generation-near-16-r20.json`
- `data/reports/v5-mtp-generation-ood-16-r20.json`

这组 `4 warmup + 20 measure` 的结果，比单次或 5 次测量更适合作为当前主要性能证据。它支持三个结论：

1. **Decode 收益是稳定存在的**：TPS 提升约 `17.6%～20.5%`，Decode 耗时下降约 `14.9%～17.0%`。
2. **总耗时下降约 `10.2%～11.2%`，不是接近两倍加速**。
3. **TTFT 与 Cache 成本仍然存在**：首 Token 变慢，Cache 估算增加约 `21.1%`。

同时也修正了 `max_new_tokens = 16` 时的一组波动：OOD 总耗时降幅从 `3.6%` 变为 `11.2%`。这不是模型突然变强，而是测量次数增加后，单次噪声对结论的影响变小。

因此不能把首轮 `39.5%` 当成普遍收益，也不能仅凭某一组 `3.6%` 就否定收益。更准确的写法是：

> **在当前合成 `+1` 任务上，20 轮中位数显示 MTP 的 Decode TPS 提升约 17.6%～20.5%，总耗时下降约 10.2%～11.2%；收益存在但幅度随 Prompt 与负载波动，TTFT 和 Cache 开销同时增加。**

本轮不再继续增加测量次数追求更好看的数字。后续用这组结果做性能验收，并保留首轮结果作为“为什么要 warmup 和多次中位数”的反例。

## 二十一、TTFT 的口径：回调时机也构成首 Token 成本（2026-12-09 红队批注）

当前 TTFT 记录的是**第一次 `on_token` 回调的时间**，而回调发生在 MTP 草稿生成与主模型验证完成之后。这意味着它测到的是“用户第一次看到提交结果”的时间，不是主 head 最早能够产出权威 Token `a` 的时间。

主 head 在验证之前已经确定了 `a`，而且 `a` 无论草稿是否被接受都会保留，因此**可以先交付 `a`，再验证 `b`**。当前实现把 `a` 也推迟到验证之后交付，所以 TTFT 变慢的一部分来自交付顺序，而不只是额外的模型计算。

后续若优化流式输出，可以拆成：

```text
主 head 产出 a → 先交付 a
MTP 产出 b → 主模型验证 → 接受时交付 b / 拒绝时不交付
```

因此，当前 TTFT 的准确口径是：**在本实现的回调顺序下，首个可见 Token 的延迟增加；不能把它全部解释成 MTP 必然增加的纯计算延迟。**

这个修正不改变本轮结果的方向：MPS 与 CUDA 的总耗时中位数都下降，Decode 收益仍然成立，但 TTFT 还需要按交付语义单独优化。

## 二十、CUDA 复测：Decode 收益更明显，真实峰值却没有差异（2026-12-09 追加）

为了确认 MTP 的收益是否只存在于 MPS 的环境噪声中，把相同代码、配置和 checkpoint 复制到 WSL / CUDA，继续使用 FP32、`max_new_tokens = 16`、`4 warmup + 20 measure`。

CUDA 前置验收：

```text
uv run pytest -q tests/mtp/test_v5_mtp.py → 17 passed
uv run python scripts/v5_mtp_acceptance_probe.py
→ near / OOD 全部接受，baseline == mtp_output
```

### CUDA 与 MPS 的性能对照

| 指标 | MPS near | MPS OOD | CUDA near | CUDA OOD |
|---|---:|---:|---:|---:|
| Baseline TTFT | 6.26 ms | 6.19 ms | 3.38 ms | 3.33 ms |
| MTP TTFT | 13.72 ms | 14.67 ms | 7.92 ms | 8.16 ms |
| Baseline Decode TPS | 205.39 | 192.69 | 338.91 | 335.84 |
| MTP Decode TPS | 241.46 | 232.14 | 464.97 | 458.66 |
| TPS 提升 | +17.6% | +20.5% | **+37.2%** | **+36.6%** |
| Decode 耗时变化 | -14.9% | -17.0% | **-27.1%** | **-26.8%** |
| 总耗时变化 | -10.2% | -11.2% | **-21.6%** | **-20.6%** |
| Cache 估算变化 | +21.1% | +21.1% | +21.1% | +21.1% |

报告：

- `data/reports/v5-mtp-generation-cuda-near-16-r20.json`
- `data/reports/v5-mtp-generation-cuda-ood-16-r20.json`

这组结果说明：**MTP 的收益不是只在 MPS 上成立，CUDA 上同样成立，而且 Decode 与总耗时收益更明显。**但不同后端的收益比例不同，不能把任何一组数字直接推广成普遍加速比例。

### 真实显存：峰值相同，不等于零开销

CUDA 的真实显存记录为：

```text
load_memory:
  allocated = 96,768 B
  reserved  = 2,097,152 B

第一次生成后的记录:
  current_allocated = 8,616,960 B
  peak_allocated    = 8,635,392 B
  peak_reserved     = 23,068,672 B

baseline / MTP 两组各自最大峰值:
  peak_allocated = 8.641024 MB
  peak_reserved  = 23.068672 MB
```

baseline 与 MTP 的 `peak_allocated / peak_reserved` 完全一致，但这**不能证明 MTP 没有显存开销**：

1. 本轮 MTP Cache 理论增量只有 `512B`，在 `8.64MB` 峰值中不可见。
2. 主干 prefill、权重加载、隐藏状态和分配器行为占据主导，MTP 的小额 Cache 无法决定峰值。
3. baseline 也使用 `mtp_enabled=True` 的模型，MTP 模块权重在两条 arm 中都已加载。这里比较的是“是否使用投机解码”，不是“有无 MTP 模块”的显存差异。

所以这里要同时保留三本账：

```text
理论 Cache 布局估算增加
真实峰值 allocated / reserved 相同
是否真正零额外开销：当前无法判定
```

如果以后要专门研究 Decode 显存，需要在 Decode 前重置峰值统计，分离 prefill 与 decode，而不是只看整段生成的峰值。

**国产化之路 任重而道远。mps和cuda的差距上已经可以看出来，在限定了所有变量的情况下，cuda真的很强。越对照验证，越感觉到国产化之路这五个词所带来的分量，不是简单比较 CUDA 和 MPS 谁强谁弱，而是通过对照，理解一套成熟推理生态为什么强，以及我们还需要补哪些环节。诸君共勉**

### 当前 S1-C 的证据边界

到这里，MTP 已经具备：

- 训练语义：标签偏移、因果性、梯度路径与 checkpoint。
- 推理语义：候选、验证、接受/拒绝、Cache 截断、贪心输出一致。
- 接受率：合成任务上 near / OOD 均可达到 100%。
- 系统收益：MPS 与 CUDA 的 Decode 与总耗时均改善，但 TTFT 和 Cache 成本需要单独承担。
- 真实显存：当前小模型下没有可区分差异，不能据此宣称零开销，也不能直接拿理论 Cache 值替代实测。

这些结论都只覆盖当前合成 `+1` 任务，不外推为自然语言、真实大模型或生产环境的普遍结论。后续再进入 Linear Attention / Gated DeltaNet 时，继续沿用这套“正确性、接受率、时间、显存分开验收”的方式。
