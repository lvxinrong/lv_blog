+++
title = "Squid Sandbox"
slug = "sandbox"
layout = "squid-project"
date = 2026-12-30T00:00:00+08:00
description = "隔离执行 · 两份副本，怎样互不干扰地做实验？"
caption = "听雨轩 · 摆进第一张桌子之前，空房设定"
[cover]
  image = "squid/art/room.webp"
  alt = "空出来的听雨轩，木地板上还没有摆放工位"
+++

**拿到执行句柄，算开工了吗？** S1 的 Manager 通过宿主注入的 Provider 验证控制流程。调用 `start` 返回时只占用了执行槽，收到 `started` 才能确认模拟许可。这里用的是测试后端。下面的两次原生实验另有各自的脚本和记录。
