# 吕炘嵘的个人实验室 · 博客维护指南

2026-12-13 按新版首页、移动阅读页和交互导图重写。适用于 `lv_blog`。读到这里时，先看作者这次委托了什么，再按下表选流程。更新进度时以当下的原文和实测为准，本文的例子只说明维护方法。

> 写了十一年代码，重新做个学徒。

这个博客保留一个人怎样提出问题、走弯路、找到证据、修正理解。读者应当能沿着一个结论，回到当时那篇笔记的具体一节。后来的正确理解可以追加到原文，早期的误解、失败和暂停都有保留价值。

## 1. 接手前先分清这次要更新什么

| 作者的意思 | 优先打开 | 交付前看哪里 |
| --- | --- | --- |
| “今天的笔记写好了，帮我更新博客” | 对应文章、同栏目 `_index.md`，再按需看 `data/llm_stages.yaml` | 文章、栏目时间线、首页最新文章、手机常读笔记 |
| “这一步做完了，更新进度” | 验收原文、`content/roadmap.md`、`data/route.yaml` | 阶段首屏、卡片、矩阵、原始进度记录 |
| “这个想法先留痕” | `content/experiments/_index.md` 或对应随想 | 候选区、执行状态，不增加主线完成数 |
| “实验跑完了，结果不太对” | 原实验文章、实验室目录、`data/lab.yaml` | 实验时间线、首页问题、原文回链、仍待验证的条件 |
| “把这个问题放到首页” | `data/lab.yaml` 和证据文章对应小节 | `/#q-问题ID`，按需加入导图未解问题 |
| “换一组首页实测图” | 原始表格、`data/lab.yaml` 的 `figure`、`layouts/_partials/lab_figure.html` | 各指标、单位、设备列、原始记录链接 |
| “调整阅读体验” | `layouts/` 与 `assets/css/extended/`，见第 7 节 | 桌面和手机截图、真实文章、明暗主题 |
| “更新乌贼研究院” | `content/squid/`、`data/squid.yaml`、`data/squid_projects/`，见第 7 节 | 总览旧锚点、项目主页、手记原文、设定集大图 |

### 每次开始

1. 确认工作目录是博客根目录。常见相邻项目 `squid-llms` 另有学习协作规则。博客维护本身不需要更改实现、运行训练或替作者做实验。
2. 看 `git status --short -uall` 和相关文件的差异。已有改动可能来自作者或另一位伙伴，保留它们。先读文章、当前索引和相邻一条记录，避免只凭文件名或上次对话猜进度。
3. 摘出四件事——发生了什么、证据在哪里、这次能下什么结论、仍有哪些条件没验证。用户只委托样式或同步时，保留正文和第一人称。涉及代写、发布、改路线等事项，遵循这次明确的授权。
4. 对冲突做局部处理。能确认的先更新，关键信息缺失就保留原状态，向作者说明具体差异。例如“有运行截图，尚无基线对照，先记为已执行，是否达到目标待确认”。不要为了让几个页面看起来一致而升级结论。

**区分四套口径**。发布了一篇文章、完成了一次实验、验收了一个里程碑、回答了一个研究问题，可以发生在四个不同的日子。即使实验结果为负，也可能已经完整执行。即使里程碑收官，研究问题也可能仍然开放。

## 2. 日更笔记与栏目

### 归属先看文章在回答什么

- `content/llm/` 放模型结构、训练、后训练、能力与评估等连载。`content/ai/` 放 AI 随想。`content/reading/` 放读书记录。对工程经历、事故和复盘，先看 `content/craft/` 以及对应 Skill 栏目。
- `content/source/` 放源码阅读。读 DeepInfer 的一次请求，和亲自实现一次请求，可以有两份归属不同的记录。
- `content/inference-systems/` 放手搓推理系统的实际设计、实现与验收，例如 Squid-Serving 单请求基线。首次确有实践文章时，核对这里的 `status`、首段“筹备中”、规划表和 `content/llm/_index.md` 的并列系列介绍。只修改已经发生变化的部分。已有读书和源码文章继续留在原处。
- `content/experiments/` 收独立实验，进入条件见第 4 节。模型审查稿应保持各自独立，未验证内容不要替作者背书。
- `hugo.yaml` 的 `params.mainSections` 管主要栏目。新增栏目需要 `content/<栏目>/_index.md`、标题、描述、`columnKind`，并核对导航 `menu.main`、栏目总览、归档及手机入口。连载用 `serial`，专栏用 `column`。连载状态可用 `planning / ongoing / paused / complete`。仅改一篇文章时通常不用动这些设置。

### 新增与追加

优先复用同栏目最近一篇的结构。以下为草稿示意，编号、日期、标题、标签、摘要均要换成真实内容。不要把示例提交为占位文章。

```toml
+++
title = "手搓 LLM 笔记 00：示例标题"
slug = "replace-with-unique-slug"
date = 2026-12-13T09:00:00+08:00
draft = true
tags = ["LLM", "学习笔记"]
summary = "这次尝试了什么，观察到什么，哪些条件仍未验证。"
+++
```

- `title` 保留标准编号，如 `手搓 LLM 笔记 38：V5 Forge——…`。`layouts/_partials/note_title.html` 提取编号和版本，原始标题仍用于分享等场景。`slug` 用稳定、唯一的英文短名。文件名可以是中文。跨栏目迁移保留原发布时间和旧地址，例如笔记 22 迁入实验室后保留 `aliases = ["/llm/llm-22-qwen3-compatibility/"]`。再更新站内直链，别依赖旧地址转跳到小节。
- `date` 记录首次发表时间。追加实质内容时写真实 `lastmod`，必要时更新摘要，在新段落标明时间、原判断、反例和修正。不要靠改发布日期把旧文顶到最新。未来日期在普通构建里可能不出现。发布前核对 `draft`、`placeholder`、`hiddenInRss`、`searchHidden` 等开关的原意，避免无意公开草稿。
- 中文散文使用弯引号，代码保持原样。留意标点包在加粗末尾又紧接汉字时的渲染。章节用一至三级标题方便目录定位。有公式按需加 `math = true`，行内用 `\( ... \)`，块级用 `$$ ... $$` 或 `\[ ... \]`。文章根字段要写在 TOML 的 `[cover]` 等表之前。
- 正文图片放 `static/<栏目>/`，Markdown 写根路径，如 `![示意图](/llm/example.png)`。分享图放 `static/covers/`，`[cover]` 下写 `image = "covers/<slug>.jpg"`、`alt`，按本站惯例可设 `hiddenInList = true` 和 `hiddenInSingle = true`。需要生成时先看 `scripts/mkcover.py` 的支持范围与依赖，限定到 `python3 scripts/mkcover.py --only 实际slug --write-frontmatter`，它会写文件。无独立封面时检查实际 `og:image` 和站点兜底图。微信分享要检查标题、摘要与图片地址。
- 文章关联阶段时查 `data/llm_stages.yaml` 的 `notes`。例如确认归属后可写 `llm-38-v5-forge-mamba-selective-ssm: { phase: "3", code: S1-E }`。阶段键是字符串，番外可加 `extra: true`。该表服务于时间线徽章及 LLM 文章侧栏，不驱动导图计数。历史映射并不齐全，别根据编号自动补全整个系列。

### 哪些位置会自动变

| 页面 | 取数与容易忽略的差异 |
| --- | --- |
| 桌面首页主线 | `layouts/home.html` 分别取 `llm` 和 `inference-systems` 中按 `Date` 最新的非草稿、非占位文章。没有符合条件的文章就没有该行。 |
| 桌面“最新笔记” | `mainSections` 内经首页过滤后按 `Lastmod` 倒序取 7 篇。实质修订旧文也可能出现在这里。 |
| 手机首页 | `llm`、`ai`、`inference-systems` 各按 `Date` 取最近 3 篇，空栏目不显示。这里的三项在模板中明确列出。 |
| 栏目页和归档 | `series_status.html` 统计非草稿、非占位文章，最近更新取 `Lastmod`。栏目用 `timeline.html`，全站归档用 `archives.html`，均按发表时间分组。`_index.md` 正文里的说明、表格、更新日志和 `curatedNote` 需人工核对。 |
| 导图与首页问题 | 发布文章不会自动写验收卡、更新阶段导读、增加研究问题或替换实测图。按下面各节判断是否有对应任务。 |

## 3. 同步实现导图

从 `content/roadmap.md` 找到实际卡片，再向上检查阶段、向外核对导读。`data/route.yaml` 保存导读和引用关系。`data/llm_stages.yaml` 只是文章徽章映射。三者职责不同。

### 3.1 一次进度更新的顺序

1. **核对证据。** 阅读作者给出的验收范围和对应文章。记下可复查的输入、对照、输出、设备、精度与未覆盖项。只有代码、计划或别的设备上跑过的旧测试时，如实写到那一步。
2. **更新原始卡片。** 在 `content/roadmap.md` 搜 `milestone id="…"`。保留稳定的 `id` 和 `code`。同步 `status`、`status_label`、`date`、`question`、`summary`、正文和笔记链接。`note1_title / note1_url`、`note2_title / note2_url` 成对填写，更多材料可放正文。卡片日期用 `YYYY-MM-DD`。`status` 可用 `planning`、`todo`、`optional`、`next`、`done`。标签先写简短状态，再补范围，例如“✓ 已验收 · 最小实现”。列表会截取前半段，完整限定要保留在明细里。
3. **核对父项与阶段。** 子卡用 `sub="true"`。核对父卡摘要、验收清单、前置依赖，以及 `phase_drawer` 的摘要。只在主里程碑状态确实变化时改变主计数。`roadmap_progress` 的 `steps` 写法为 `锚点id:编号:简称:状态`，多项用英文逗号分开，例如 `s1:S1:架构进阶:done`。用可跳转的实际 ID，不加空格或重复的井号。核对 `current / delivered / next / rules / unit` 与 `done / total`。
4. **核对全篇叙述。** 检查顶部 `summary`、`lastmod`、`roadmap_overview` 的 `phases` 和 `north_star_evolution`、阶段前导语、后续依赖及文末支线。搜一遍旧状态词，区分仍在描述“现在”的句子与有日期的历史记录。切换阶段时，`roadmap_progress` 应只有一个 `phase_state="active"`，其余为 `done` 或 `planning`。按事实填开始、结束日期。仅有方向的阶段可用 `hide_bar="true"`，不用编造分母。
5. **更新导读。** `data/route.yaml` 的 `phases` 依次对应 `phase-01` 到 `phase-08`。`ask` 是这个阶段要解决的问题，`lead` 解释准备怎么验证。`links` 每行是 `[本阶段卡片ID, 栏目名, 一句导读, 可选状态条件]`。例如 `[s2, 下一站, 沿 DeepInfer 源码走完一次推理请求, next]`。条件与卡片的 `is-…` 不符、卡片不在该阶段，链接就会消失。文字不会自动改写。若下一站已开工，主动检查标签和目标。“最近验收”也是手选。`cards` 只给需要缩写的卡片配置 `[短标题, 可选问题]`。
6. **双向点一遍。** 从阶段首屏进入卡片，再从 `/roadmap/#matrix` 点击同一主项，核对状态、数字、原文链接和限定词。直接刷新 `/roadmap/#s1-mamba` 等旧链接，确认定位正确。展开“阶段目标、依赖与完整进度记录”查看原始进度条。不要只看增强后的漂亮界面。

**全局时间轴**　`/roadmap/#timeline` 保留完整历史，最近轨迹按时间倒序取同一份数据的最后 8 条。只有阶段 steps 中已收官的主项使用绿色实心点。有日期且 `status="done"` 的主卡、子卡和番外自动进入，按日期升序排列。仅在没有独立验收卡时，才把立项或已完成的具体实验按原文 slug、编号、内容和类型补入 `data/route.yaml` 的 `history_notes`，时间使用原文发布日期。后来补建同一成果的完成卡时删除重复的笔记项。短标题可在 `history_titles` 里覆盖。不要把整个施工中的节点写成已完成，记录条数不计入主阶段进度。

### 3.2 为什么有时数字对，颜色却错了

- `layouts/_shortcodes/roadmap_progress.html` 取显式 `done` 与 `steps` 内 `done` 数量的较大值，分母来自 `total`。回退里程碑时只改 `steps` 会留下过大的数字。若活动阶段没有显式 `next`，原始进度条会把首个 `todo` 提示为下一站。
- `assets/js/roadmap.js` 从上述阶段控制台取数字，矩阵的格子来自 `steps` 的链接，格子颜色主要看目标 `milestone` 的状态。`done` 和 `next` 有独立颜色，其余归入待做色。更新时检查阶段计数、步骤和卡片三处。
- 卡片上方的“最近的笔记”只从已完成且有笔记按钮的卡片里按日期选取。同日优先正文中靠后的卡片，该卡取最后一个笔记按钮。它与首页按文章发布日期选“最新”可能不同。

### 3.3 用真实场景检验判断

以下为交接时的例子，后续先看仓库现状。

- **S1-F 只是增加一条学习记录。** 先看 `#s1-ngram-ple` 与 `#s1`，区分候选、已开始、已验收。即使后来验收 S1-F，S1 仍只算一个主里程碑。若其他主项没变，第三阶段仍是 1/10。不要因新增笔记把 S0 或 S2 一起标为完成。
- **S0 和 S2 同为 `next`。** 交接时前者有未回填基线，后者是下一站。首屏文字要能解释两者。若 S2 只是开始读源码，不能据此写成推理引擎已实现。
- **I6 已收官。** 第二阶段施工计数可为 7/7，真实 Java 缺陷稳定修复依然待验证。保留 `#i6` 的验收边界及 `/#q-java` 的问题状态。
- **新阶段出现。** 先核对实际路线。变更阶段数量时还要检查 `roadmap_guide.html` 中 SVG 的 `$ys` 高度列表、画布宽度与无障碍说明、`layouts/home.html` 自动读取的阶段数、徽章映射和导图脚本。单次进度同步不需要改这些。

## 4. 手搓实验室

`content/experiments/_index.md` 是目录说明和候选板，实际文章在同目录。先读这里的收录边界。问题需要有可反驳的假设、独立变量或对照。能指出什么观察会推翻自己的猜想，比给实验起一个响亮的名字更重要。

| 已有证据 | 文章与目录怎么写 | 不应推导的结论 |
| --- | --- | --- |
| 一句想法或待定方向 | 按委托放进 `lab_board` 内的 `lab_candidate`，写清问题和缺失条件。仅有摘要时可以没有 URL。 | 未执行，不新建空文章，不加主线进度。 |
| 有可复查的设计或勘察 | 可留独立文章，标题、摘要、首段、候选标签明确标注“设计阶段，未执行”。候选卡补 `url` 与 `urlLabel`。 | 已发表设计稿不能计为已完成实验。 |
| 有部分输出、异常或中断 | 在原文追加日期、实际设置、失败现场、仍缺的对照。同步候选区，避免继续笼统标“全部未执行”。 | 一次成功输出不能代替完整验收。 |
| 按设计执行完毕 | 记录基线、变量、原始结果、复现方式、结论和局限。移出“尚未开始”列表，保留原设计和失败记录。 | 目标未达仍可算一次完整执行。结论只覆盖实际测过的条件。 |

### 例子 · Token ID 实验收到第一轮结果时

1. 先读 `content/experiments/token-id-swap.md` 里的同步交换和故意漏一步两组设计。确认作者实际做了哪一组，模型、Token 对、输出映射、比较指标和容差是否有记录。示例里的“猫”和“狗”不能充当真实输入。
2. 在原文按日期追加。保留第一次的假设，更新摘要、开头的当前状态和 `lastmod`。若只有同步交换那一组，明确写“反向对照尚未执行”，不能提前宣称已经证实了 Token 的本质。
3. 同步第 7 节工坊中的实验条目，再打开 `content/experiments/_index.md`，检查 `curatedNote`、候选标题、`lab_board note`、该项的 `tag` 与正文、下方“收录边界”里的篇数和名单。交接时是 5 篇文章，其中 3 篇已做、2 篇设计，另有仅列在候选板的设想。以后按真实记录重数。原文追加不会凭空增加文章篇数。
4. 对照 `data/lab.yaml` 中 `id: tokens`，按证据更新 `status / tone / steps / boundary`。再看 `data/route.yaml` 的 `questions` 与导图支线文字。研究问题仍开放就保留，解决后可撤出“仍然悬而未决”，原文和旧问题 ID 留下。
5. 验收路径为 `/experiments/` → `/experiments/token-id-swap/` → `/#q-tokens` → 原文指定小节。未获实验执行委托时，仅同步已有材料。

### 实验记录最小模板

```markdown
## YYYY-MM-DD · 第 N 轮
- 问题和原假设，出现什么结果会推翻它
- 基线、唯一改动、保持不变的条件
- 代码版本、模型与权重、设备、精度、输入、随机性
- 运行方式、样本数与统计方式、原始数值及单位
- 实际观察，含失败、异常与代价
- 目前的解释、替代解释、尚未验证的部分
- 复现材料和下一次最小对照
```

不知道的字段写未记录，缺少的对照标待补。不要从别人的论文、其他模型回复或一次旧运行里填补本轮数据。公开原始输出前检查凭据、个人信息、公司内部地址与未公开材料。

## 5. 首页研究问题与未解问题

入口在 `data/lab.yaml`。`questions` 按文件顺序展示。一个问题可以跨文章，也可以多次引用同篇文章的不同段落。选择能串出思考变化的证据，不需要每篇都上首页。以下是现有 `tokens` 的精简示意，修改已有项时保留其他步骤，不要再创建同名 ID。

```yaml
questions:
  - id: tokens
    title: 交换「猫」和「狗」的编号，模型会察觉吗？
    status: 未执行
    tone: open
    experiment: token-id-swap
    subject: 一个关于 Token 身份的思想实验
    steps:
      - slug: token-id-swap
        anchor: 对照设计
        label: 故意漏掉一步
        text: 计划只换分词和解码映射，保留模型内部参数作为对照。
    boundary: 目前只有设计，模型与 Token 对还没选定。
```

- `id` 是问题的永久地址 `/#q-tokens` 中的 `tokens`。`slug` 是文章 front matter 中的短名。`anchor` 是渲染后小节的 HTML `id`，不带 `#`。三者与导图卡片 ID 各自独立。改标题后要重查锚点，尤其是带编号、空格、中文标点和重复标题的章节。链接到整篇时可省略 `anchor`。
- `title` 用读者能理解的问题，`subject` 概括这一轮探索。`steps` 的 `label` 说这一步在做什么，`text` 陈述观察或明确写“计划”。日期从文章读取。`boundary` 说清当前证据能支持到哪，还有什么解释没排除。`status` 是读者看到的短文案，`tone` 控制视觉。沿用 `open` 未执行、`partial` 部分验证或暂停、`negative` 目标未达、`verified` 在限定条件内通过或实测。不能用绿色替代对条件的说明。
- `layouts/_partials/lab_index.html` 只收录 `llm / experiments / ai / inference-systems` 中有显式 slug 的非草稿、非占位文章。**任何一步找不到文章，整道问题都会被过滤。** Hugo 仍可能构建成功。纯源码阅读等其他栏目暂不在索引内，不要为显示问题而擅自搬文章。锚点写错通常不会触发过滤，只会让链接落不到对应段落。
- `experiment` 可选，填实验室文章的 slug，供 `timeline.html` 显示该实验状态。每篇实验尽量只设一个负责展示状态的问题。还要将原文列入 `steps`，文章末尾的回链按 `steps` 反查。`layouts/single.html` 目前只对 `llm`、`experiments` 输出回链。`ai`、`inference-systems` 可作证据来源，但不会自动出现这个区块。
- `data/route.yaml` 的 `questions` 单独选择导图里仍要追的问题。`[java, I6, i6]` 表示指向 `#i6`。`[tokens, Token ID 实验]` 省略第三项，右侧借用 `experiment` 找文章。仅有问题尚无实验时，可指向有效的相关里程碑或暂不列入。`tone` 变化不会自动决定这份名单。
- 更新步骤后，打开 `/#questions` 和具体 `/#q-…`，点步骤回原文，检查段落与数字。手机常规首页优先显示笔记，点列表后的“个人实验室与实测图”可打开 /#lab。直接分享研究问题的锚点也应能打开相应面板。

## 6. 首页实测图与原始记录

`data/lab.yaml` 的 `serving_trace` 对应推理系统第 10 篇 §六，每行数组按生成顺序记录 A 或 B 的输出步号。重复步号表示同一步有多个输出，不能去重。检查整段和分块的点位、步号、图注与原文链接。步号不能折算成毫秒。两篇来源齐全时，首页默认展示推理调度，可切到模型性能，缺一篇时只展示另一份。

`figure` 指向笔记 38 的 MPS / CUDA 对照。新文章出现时这张图不自动换。更换前先确认作者需要换图，并找到可公开复核的原始表格。

1. `slug / anchor` 指向证据小节，`title` 写比较的问题，`setup` 交代模型差异、设备、精度、输入与输出长度、重复次数和统计量。原文缺失时先解决引用，别只保留数值。
2. `metrics` 每组含 `label / unit / ceiling / caption / rows`。每行顺序固定为 `[模型, MPS 数值, CUDA 数值]`。`ceiling` 为正且不小于该组最大值。单位注明越大或越小越好。总耗时、首 Token 延迟和 Decode 吞吐分开解释。
3. `layouts/_partials/lab_figure.html` 目前写死了“V5 实测”、两列设备名和两位小数。换模型代际、设备数量或数值精度时先核对模板。若任务只更新文章，不顺便重做图。
4. 切换每个指标，逐行对照设备、数值、方向和结论。检查图标题旁的链接与“原始记录”都落在正确小节。即便柱长合理，两列写反也可能看不出来。

## 7. 修改界面时的文件地图

站点是 Hugo 静态站，主题 PaperMod 已放在 `themes/PaperMod/`。先看站点自己的覆盖文件。普通更新尽量在内容与数据层完成。

| 区域 | 维护位置 |
| --- | --- |
| 站点设置、导航、默认主题 | `hugo.yaml`、`layouts/baseof.html`、`layouts/_partials/header.html`、`layouts/_partials/extend_footer.html` |
| 首页实验室、研究问题、沿途手记 | `layouts/home.html`、`layouts/_partials/lab_*.html`、`assets/css/extended/lab.css`。宣言和两条引文在首页模板里。 |
| 文章页、标题、上下篇、侧栏 | `layouts/single.html`、`layouts/_partials/note_title.html`、`post_nav_links.html`、`series_rail.html`、`series_context.html` |
| 列表、栏目、归档 | `layouts/list.html`、`layouts/columns.html`、`layouts/archives.html`、`layouts/_partials/timeline.html`、`series_status.html` |
| 实验室候选板 | `layouts/_shortcodes/lab_board.html`、`lab_candidate.html`。阅读入口看 `series_reading.html`。 |
| 导图原始内容 | `layouts/_shortcodes/roadmap_overview.html`、`roadmap_progress.html`、`phase_drawer.html`、`milestone.html` |
| 导图交互 | `layouts/_partials/roadmap_guide.html`、`assets/js/roadmap.js`、`assets/css/extended/route.css` |
| 通用样式与设备差异 | `assets/css/extended/custom.css`、`desktop.css`、`mobile.css`。检查最终计算样式和选择器优先级。 |
| 分享、订阅、搜索、评论 | `layouts/_partials/templates/opengraph.html`、`layouts/rss.xml`、`layouts/sitemap.xml`、首页 `/index.json`、`layouts/_partials/comments.html` |

### 归档与关于

- 这两页共用 `assets/css/extended/folio.css`。归档按发表时间倒序，默认取 `mainSections` 中已发表的非占位文章。月度篇数、栏目入口会自动更新。栏目按篇数排序，手机上的手搓 LLM、AI 随想快捷键由样式中的栏目 ID 指定。
- `assets/js/archive.js` 在本页筛标题、编号、栏目名和标签。栏目可用 `/archives/?section=llm` 分享，关键词只留在页面。验收一次组合筛选、摘要、空结果和重置。保留旧锚点（如 `#timeline-2026-6`，月份不补零），无脚本时应能按月翻阅全部文章。
- 自述、栏目导读和联系方式只改 `content/about.md`。`layouts/about.html` 按六个二级标题读取正文。“我和 AI”紧接“沿途的三句话”展示，链接为 `/about/#about-ai`。“我是谁”第一段以中文逗号分隔姓名与介绍。若增删章节或改标题，调整模板并检查是否退回普通正文。导读中的栏目名与栏目标题相同才会自动链接。`assets/js/about.js` 给联系方式里的微信号加复制按钮。
- 关于页的手稿复用陈列馆缩略图。“沿途的三句话”在模板里按原文 slug 取日期和链接。改引文时先读原文核实，保留当时的说法。改完检查三处原文链接、栏目导读和手机换行。

### 手搓工坊和数字陈列馆

- `/workshop/` 展示四个栏目和“第一次”。`layouts/workshop.html` 渲染工坊。`layouts/list.html` 只把四个栏目入口交给 `layouts/_partials/workshop_section.html`，旧栏目说明保留在折叠区。新增或改名时检查 `hugo.yaml` 菜单与 `layouts/home.html` 的直达链接。
- 版本导读在 `data/workshop.yaml` 的 `versions`。按演进顺序排列，默认展示末项。保留旧 ID，例如 `/llm/#v2`。核对 `source` 对应仓库目录、`notes` 对应文章 slug、`proof` 对应原始里程碑。切换版本只改变导读和精选链接，时间线按 `data/llm_stages.yaml` 阶段筛选。新版本先与实际源码对照，标明可选项与组合验收的区别。手机默认折叠，直接打开版本链接应能展开。
- 新增实验或执行变化时，同步第 4 节之外的 `data/workshop.yaml → experiments`。按文章 slug 配置 `run`、名称、对照设计和一句观察。仅有设计用 `design`，完成执行用 `done`（含负结果）。未归类的已发布文章显示在其他记录中，不计入已执行。时间线状态、详情和证据仍取 `data/lab.yaml`。不要在两个地方分别给出相互冲突的结论。
- `firsts` 手选第一次动手的故事，图片复用原文，表格是独立的历史快照。增加故事后看手机选择栏能否排下。日期取笔记发表时间。不要拿今天的结果改写旧场景。
- `/museum/` 是独立图录。更新 `data/museum.yaml` 时按展柜追加 `[原文slug, /原图路径, 标题, 注记]`。先查看原图与上下文，确认可公开且确实出现在来源文章。展品序号和总数自动计算，日期来自原文。当前展柜有 `#paper`、`#screen`、`#figures` 三个锚点。无需复制图片。
- `hugo.yaml` 把 `static/llm` 与 `static/images` 额外挂载到 `assets/exhibits` 下，同时保留站点原有的 assets。预览图由 `workshop_photo.html` 生成，原图 URL 不变。缺图会构建报错；来源文章未进入 `lab_index.html` 的条目会被跳过。改路径时一起核对原文、工坊故事和图录。
- 样式在 `assets/css/extended/workshop.css`，交互在 `assets/js/workshop.js` 和 `assets/js/museum.js`。验收时从菜单进入总览，切换版本、筛选阶段、展开实验、直达旧栏目锚点。验证图录缩略图、放大翻页、Esc、触屏按钮与原文回链。禁用脚本时版本和故事可顺序阅读，缩略图直达原图。

### 乌贼研究院

- `content/squid/_index.md` 保留总览与名字由来。页面用 `layouts/squid*.html` 和 `layouts/_partials/squid/`，专栏样式与交互在 `assets/css/squid.css`、`assets/js/squid.js`。总览是 section，`layouts/index.json` 单独将它加入搜索。栏目页不计入文章归档和 RSS。
- 新项目参照 `office.md` 和 `data/squid_projects/office.yaml`，以相同英文文件名关联。在 `data/squid.yaml` 的 `projects` 里加入工程名，在 `hugo.yaml` 的 `institute` 菜单下添加入口。工程导航自动选用布局为 `squid-project` 的子项。Institute 只在总览说明文档职责。
- 核对可公开的工程文档、对应分支与原始验收记录，再更新 `state`、`evidence`、`stages`、`sources`、页面 `lastmod` 及总览 `asof`。分清目标设计、原型、实现和正式验收。私人黑板、内部记录和待确认计划不写入博客。验收现场在 `cases` 追加，用 `projects` 关联工程，保留原有 ID。
- 手记按“乌贼研究院”标签跨栏目收录，排除草稿和占位文。原文留在原栏目。总览取最新三篇，项目页用 `notes` 按原文 slug 精选。
- 设定集在 `data/squid_art.yaml` 分组追加，`featured` 同步到总览。原图复用 `static/ai`、`static/squid`，从研究院 `04-art` 选用的公开图转成 WebP 放在 `static/squid/art/`。Hugo 生成缩略图。保留历版雨夜全景和 OF-021 院长鲜艳的彩虹发。
- 验收两组二级菜单、手机翻图与放大、无脚本原图链接，直接打开 `/squid/#squid-relay`、`#case-5`、`#director` 并核对定位与折叠状态。

### 已经做过的取舍

- PC 端让读者看清作者、当前研究、证据和未解问题。保留“写了十一年代码，重新做个学徒。”。默认夜间，支持白天切换，`pref-theme` 会记住读者选择。断言默认主题前先用干净的浏览器上下文。
- 手机以晚上读笔记和从微信直达文章为先。`mobile.css` 在 768px 及以下切换常读列表。检查栏目、归档、文章目录、代码横滑、表格和长标题。避免加自动续读、强制跳转、弹窗或占屏仪表盘。测试分享链接时用新标签页直接打开。
- 导图通过 Hugo 先输出完整原文，JS 再组织成两种视图。`.route-ready` 表示增强成功。无脚本时应仍能读原始卡片。若突然变成长文，先查阶段顺序与 ID、活动阶段和 `.roadmap-phase-drawer-body` 的直接子元素。当前抽屉只接受里程碑卡片。顶层分隔线、控制台与“支线探索”标题参与分组，不随意插入新分隔线。保留 `.ms-card`、`.ms-card-body`、`.ms-note-link` 等脚本依赖的结构。
- 导图的固定链接需要自动打开多层折叠。主题的 `details::details-content` 高度过渡曾使定位偏移，导图内已单独关闭。改吸顶栏时检查锚点是否被遮挡。改内容宽度时一起检查左右目录、短页页脚与手机滚动。
- `hugo.yaml` 中 `outputs.home` 的 JSON 供搜索使用。`hiddenInRss` 只影响 RSS，勿用作保密开关。Giscus 按 `og:title` 关联评论，改标题前评估旧讨论。不要把 `public/`、`resources/`、本地临时预览或调试截图当作源码提交。

## 8. 本地验证和交付

交接时本机为 Hugo v0.167.0 extended。先用 `hugo version` 看实际环境。旧记录提到的 0.147.7 属于早期部署历史。以下命令从博客根目录运行。

### 8.1 构建与内容体检

```bash
git status --short -uall
hugo version
out=$(mktemp -d) && HUGO_RESOURCEDIR="$out/resources" hugo --minify --noBuildLock --destination "$out/site" --cacheDir "$out/cache"
git diff --check
git diff --stat
```

分开看每条命令的退出码和 Hugo 警告。隔离输出方便确认旧文件真的消失，也避免覆盖已有预览。不要用 `--quiet` 隐藏错误。`git diff` 不包含未跟踪文件，已有暂存内容另看 `git diff --cached --check`。生产构建不带 `-D` 和 `-F`，草稿预览单独做。

文章修改后运行 `python3 scripts/check-content.py "实际文章路径.md"`，多个路径可一起传。检查中文加粗、引号、代码围栏、TOML、slug、日期与封面。未传参数时只扫 `content/*/*.md` 中部分文件，会漏根目录导图、栏目索引和更深层级。脚本要求单篇封面，有些既有文章只有站点兜底图。区分既有提示与本次引入的问题，别批量改历史文章。检查器不核对 YAML 关系、实验数据和锚点。

```bash
hugo server --bind 127.0.0.1 --port 1313 --renderToMemory
```

本地预览用 `http://127.0.0.1:1313/`。预览草稿可加 `-D`。保持 `--renderToMemory`，避免与生产构建争用 `public/`，导致本地点链接跳到线上。不要为预览改全站 `baseURL`、`publishDir` 或新增环境配置。勿停掉作者已经启动的服务。

### 8.2 导图快速自检

在本地 `/roadmap/` 打开浏览器控制台，运行以下只读检查。它不会更改进度。

```js
(() => {
  const all = s => Array.from(document.querySelectorAll(s))
  const phases = all('.route-stage')
  const cards = all('.route-step')
  const cells = all('.route-cell')
  const byId = id => document.getElementById(id)
  const missing = all('.route a[href^="#"]')
    .map(a => decodeURIComponent(a.getAttribute('href').slice(1)))
    .filter(id => id && !byId(id))
  const ids = all('.route [id]').map(node => node.id)
  const duplicate = ids.filter((id, i) => ids.indexOf(id) !== i)
  const mismatch = cells.filter(a => {
    const target = byId(a.getAttribute('href').slice(1))
    return !target?.matches('.route-step') || target.dataset.state !== a.dataset.state
  }).map(a => a.hash)
  return {
    enhanced: !!document.querySelector('.roadmap-page.route-ready'),
    phases: phases.length, active: phases.filter(p => p.dataset.state === 'active').length,
    cards: cards.length, cells: cells.length, missing, duplicate, mismatch
  }
})()
```

预期 `enhanced` 为真、`active` 为 1，三个异常列表为空。2026-12-13 交接时有 8 个阶段、52 张卡、35 个矩阵格，三种数值含义不同，此后以实际内容为准。这段检查只验证已渲染的元素，不能发现被过滤掉的问题或遗漏的文案，也不能替代点击验证。

### 8.3 按改动选验收路径

- **新笔记**。核对实际文章 URL、标题编号、摘要、日期、目录、代码、公式、封面与上下篇。检查栏目和首页位置。普通文章增加时，旧文日期和旧链接应保持不变。
- **研究问题**。对照 `data/lab.yaml` 预期 ID 与首页实际的 `.lab-panel`。直接打开 `/#q-state`，点击每一步，核对 URL 中的片段确实对应目标标题。改过标题时尤其容易断。返回文章末尾检查相关问题回链。
- **实验**。点候选卡、时间线状态和文章，核对“发表篇数、设计篇数、已执行数量、目标达成情况”。设计转执行时再搜一遍旧的“尚未开始”“未执行”和中文数字。
- **导图**。点顶部节点、侧栏、阶段卡片、工程矩阵、未解问题和支线。试 `/roadmap/#phase-03`、`#matrix`、`#s1-mamba`、`#s7`、`#open-questions`、`#branches`。从长明细中段切换视图，刷新、后退、前进，并验证旧链接。断开脚本时核对原文仍可读。
- **界面**。样式或模板有变动时实际截图看效果，建议 1440×900、390×844，必要时加 320、768、1024 宽度。用浏览器设备模拟或真实手机核对 `innerWidth`。检查横向溢出、吸顶遮挡、深浅主题、键盘与触控。模拟检查与微信真机验证分开报告。

### 8.4 提交前告诉作者什么

可以按下面四行简短交付。只报告亲自核对的结果。

```text
更新了哪些文章、导图卡片或问题，给出文件和访问路径。
哪几项状态有变化，依据哪篇文章或哪次输出，哪些刻意保留。
执行了哪些检查，有哪些警告、未测试环境或需要本人确认的判断。
工作区还有哪些新文件，是否提交、推送或部署。
```

旧部署记录为 Cloudflare Pages 监听 `main`，推送可能直接触发公开发布。默认把修改留在工作区供作者验收，提交、推送和部署按当次明确指示执行。避免将他人的未提交工作一起带入。别把本地构建成功写成线上已发布。

---

遇到与本文不符的情况，先看当前作者要求、源码、配置和渲染结果。以后调整字段、入口或验收办法时，顺手修订本文对应小节。旧版长文可从 `git show 0edb294:Agent.md` 查阅。
