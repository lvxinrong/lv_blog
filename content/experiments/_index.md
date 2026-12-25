+++
title = "手搓实验室"
description = "不只问“它是什么”，还要问“怎样亲手验证”。收录独立于主线的模型、权重、性能与设备对照实验，保留假设、基线、真实结果、失败与修正现场。"
columnKind = "serial"
status = "ongoing"
featured = 3
curatedNote = "3 篇已完成实验自手搓 LLM 迁入 · 3 篇设计阶段未执行"
+++

**只收录满足全部以下条件的实验**：有明确、可证伪的问题；有独立对照基线或实验变量；有真实执行、测量或审计结果；允许负结果；不阻塞任何主线。番外、问答与规划不会因为改名为“实验”而进入本系列。一个实验对应本目录下一篇文章；处于设计或勘察阶段的文章必须清楚标注未执行状态，不计入已完成实验；规划摘要与占位文章不算实验成果。

{{< series_reading firstLabel="进入首项" latestLabel="进入最新" >}}

## 候选实验（尚未开始 · 不与已完成混算）

{{< lab_board note="以下六项均未执行。Squid-Serving、Loop 和 Token ID 互换已有设计稿，其余三项仅有规划摘要。" >}}
{{< lab_candidate title="Squid-Serving 换掉 Python，能多接多少请求？" tag="设计阶段 · 未执行" url="/experiments/squid-serving-language-vs-design/" urlLabel="实验大纲" >}}
等纯 Python 服务层收官，先改调度设计，再用 Rust 对照相同策略。逐 Token 核对输出，用模拟执行器和真实模型分别测吞吐量、尾延迟和最大达标并发。
{{< /lab_candidate >}}
{{< lab_candidate title="Loop / Looped Transformer：共享中间层的参数效率与迭代计算对照" tag="设计已记录 · 未实现未训练" url="/experiments/looped-transformer-recurrent-depth/" urlLabel="实验文章" >}}
实验设计与 squid-llms 只读代码勘察已记录于[实验文章](/experiments/looped-transformer-recurrent-depth/)（设计阶段）；未实现、未训练、未验收，不计入已完成实验。原始论文与准确名称待核对；比较独立层与共享中间层循环执行；区分参数效率、计算成本、质量和推理性能四类口径。与[实现导图](/roadmap/)支线探索中的同名候选对应，不计入主线里程碑。

第二阶段扩展方向（个人研究假设，同样尚未开始）：动态 Loop：Token 级自适应计算深度——因果 Observer 按每个 Token 的因果信息决定跳过、执行一次、继续循环或进入下一层，区别于 MoE Router 的“由哪个专家计算”；只使用当前及过去信息，动态跳层的 KV 语义与路由塌缩必须定义并报告；按静态基线 → 人工跳层探针 → Observer 渐进，第一版只做训练或单步前向观察。详见[实现导图](/roadmap/)支线探索。
{{< /lab_candidate >}}
{{< lab_candidate title="Token ID 互换：同步交换 Tokenizer / Embedding / out_head / 解码映射" tag="设计已记录 · 未执行" url="/experiments/token-id-swap/" urlLabel="实验文章" >}}
同步交换两个 Token 的 ID、Tokenizer 映射、Embedding 行、out_head 行与解码映射，检查模型语言行为是否保持不变，借此区分 ID 的标签作用与训练得到的表示、关系和计算。当前仅有[实验设计](/experiments/token-id-swap/)，未选择模型与 Token 对，未执行权重交换或生成，不计入已完成实验。
{{< /lab_candidate >}}
{{< lab_candidate title="Block Expansion / Depth Up-Scaling：恒等初始化的深度扩展对照" >}}
后续选修；研究恒等初始化、冻结与逐步解冻；与 LoRA、全参数训练做同数据对照。
{{< /lab_candidate >}}
{{< lab_candidate title="阿里云 L=8192 双模型 KV Cache 对照" >}}
两个模型身份尚未确认；dtype、batch、输出长度与占比分母待定义；理论 KV 与设备实测分开报告。
{{< /lab_candidate >}}
{{< lab_candidate title="Mac 48GB 运行 Qwen3.5-35B-A3B 量化模型" >}}
当前仅为讨论候选；运行时与模型支持尚未验证；能加载、能生成、长上下文运行与训练分别定义，不承诺速度。
{{< /lab_candidate >}}
{{< /lab_board >}}

{{< series_details title="收录边界、写作约定与归属说明" >}}

**当前状态：已开展、持续进行。** 本目录现有 6 篇实验文章，按发布时间倒序进入本页时间线（最新在前）：3 篇已完成实验（权重空间算术、Windows CUDA 对照、Qwen3 兼容性）原载[手搓 LLM](/llm/)，于 2026-12-06 迁入本目录，旧 URL 以 aliases 保留跳转，迁出后手搓 LLM 连载不再计入这 3 篇；3 篇为设计阶段（[Squid-Serving 语言与设计对照](/experiments/squid-serving-language-vs-design/)、[Loop Transformer 的 0.6B 最小复现](/experiments/looped-transformer-recurrent-depth/) 与 [Token ID 互换](/experiments/token-id-swap/)，均标注未执行）。未来每个实验对应本目录下一篇文章。

## 不纳入本系列的内容

- Qwen 谱系表：模型谱系研究，不是独立实验。
- DeepSeek V4.1 Flash 配置解读：配置分析，可作为未来实验的前置研究。
- Embedding / GPT 细节问答：概念学习番外。
- A4 纸默写 GPTModel：学习方法记录。
- [S4 长上下文与高效注意力架构](/roadmap/#s3-long-context) 属于推理系统主线，按十个子阶段推进。
- Agent Team 软件交付沙盘：属于多角色软件交付支线。

以上内容的原有归属不变，不为扩大本系列而迁移或改名。

## 未来实验文章的写作约定

进入本目录的新文章建议保留以下结构（只是未来写作约定，不回改旧文章）：

- 问题与假设；
- 对照基线与变量；
- 环境、模型、数据与配置；
- 真实执行和原始结果；
- 失败、负结果与边界；
- 复现材料；
- 后续追加的修正记录。

所有实验文章按发布时间倒序进入本页时间线（最新在前），已完成与设计阶段混排但状态各自标注。设计阶段的文章标注未执行状态，不进入已完成口径。

主线施工顺序与阶段状态以[实现导图](/roadmap/)为准；本系列不阻塞主线，也不改变任何主线里程碑计数。

{{< /series_details >}}