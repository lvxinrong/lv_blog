+++
title = "LLM 认知盲区审计"
description = "多个模型基于 squid-llms 源码与学习笔记，独立审查能力地图、候选认知盲区与待验证问题；按审查日期组织，结论未经本人验证。"
columnKind = "column"
recursivePages = true
curatedNote = "1 个审查日期（AI 生成 · 未经本人验证）"
+++

**这是什么审查**：多个模型各自独立阅读 squid-llms 源码与个人学习笔记，输出能力地图、候选认知盲区与待验证问题；再做一份交叉汇总，比对共识、分歧与意外盲区。

**审查材料**来自代码、学习笔记、实验记录与失败修正现场；审查为静态阅读，不重跑测试、训练或 benchmark。

**状态声明：全部报告为 AI 生成、未经本人验证（`verification_status = "unverified"`），不是已确认的学习路线。** 多模型独立审查不等于多数票真理：交叉一致只能确认材料的边界，个人能否脱稿推出结论，以自测结果为准，最终由本人验证。

## 按审查日期进入

| 审查日期 | 参与模型 | 状态 | 入口 |
| --- | --- | --- | --- |
| 2026-12-11 | gpt · deepseek v4.1 flash · MiniMax-M4 · Qwen4-Max | unverified | [进入当日审查](/reviews/llm-cognitive-blindspot-audit/2026-12-11/) |

新增审查日期时直接复制一个日期目录（`YYYY-MM-DD/_index.md` + 当日报告），在本表登记一行即可，不改变结构。