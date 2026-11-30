# Proposal

## Why

现有 56 章讲义采用高密度冲刺摘要体编写，术语堆砌且满屏加粗，章节末尾才提供一次性交卷自测，导致第一轮备考体验枯燥生硬、缺少阶段性正反馈。本次变更选取《经济基础知识》第 2 章（`econ-02`）与《人力资源管理专业知识和实务》第 1 章（`hr-01`）打造样板间，在严守现行法律法规与 2026 版考试大纲依据的前提下，验证“故事阶梯导学 + 边读边练微互动 + 可动图表 + 导学/背诵双模式切换”的学习体验。

## What Changes

- 新增章节级“导学模式 / 背诵模式”阅读状态切换：导学模式展开职场与生活案例、白话逻辑拆解和节内互动；背诵模式收起叙事铺垫，仅保留核心考点骨架、对比表与速记卡，兼顾一轮慢学与后期D+2/D+7/D+21间隔复习。
- 新增节内微互动组件（`<GuidedBlock>` 导学情境容器、`<QuickCheck>` 边读边点情境判断卡）以及针对微观经济曲线与弹性难点的可动交互图表组件（`<EconSupplyDemandLab>`）。
- 升级章末 `<Quiz>` 自测组件：支持“逐题即时看解析”与“整卷交卷计分”两种作答模式，并展示题目来源类型与明确依据出处。
- 建立内容依据溯源与文风规范：讲义与案例必须锚定现行有效法律法规原文及 2026 版考纲与讲义考点基线；吸收历年回忆真题的高频考法与计算母题并按 2026 新规逐题核验；正文按去 AI 腔规范控制加粗密度、消除套话与破折号堆砌。
- 重构样板章 `01-economics-basics/01-economics/ch02-supply-demand.md`、`02-hr-management/01-policy/ch01-labor-contract.md` 及其配套题库 `data/quizzes/econ-02.json`、`data/quizzes/hr-01.json`。
- 升级 `scripts/validate.mjs` 校验脚本与 `.vitepress/config.mts` 构建排除配置，支持新组件白名单、样板章依据字段强校验，并防止 `openspec/**` 被编译进站点页面。

## Capabilities

### New Capabilities

- `dual-mode-chapter-learning`: 支持章节讲义在“导学模式”与“背诵模式”间切换并持久化偏好，规范四步阶梯式叙事结构与自然流畅的中文排版文风。
- `interactive-learning-widgets`: 提供节内边读边点情境判断卡、经济学供求与弹性可动交互沙盘，以及支持逐题即时解析与整卷计分切换的章末自测组件。
- `grounded-content-verification`: 规范考点讲解、教学推演情境与真题改编题目的法规及考纲依据标注，并通过校验脚本实施自动化门禁检查。

### Modified Capabilities

## Impact

- 站点配置与状态层：`.vitepress/config.mts`（`srcExclude` 排除 `openspec/**`）、`.vitepress/theme/store.ts`（新增阅读模式与做题偏好持久化）、`.vitepress/theme/index.ts`、`.vitepress/theme/custom.css`。
- 主题交互组件：修改 `.vitepress/theme/components/ChapterProgress.vue`、`.vitepress/theme/components/Quiz.vue`、`.vitepress/theme/quiz.ts`；新增导学块、节内快断卡与供求弹性交互图组件。
- 样板内容与题库：`01-economics-basics/01-economics/ch02-supply-demand.md`、`02-hr-management/01-policy/ch01-labor-contract.md`、`data/quizzes/econ-02.json`、`data/quizzes/hr-01.json`、`templates/chapter-site.md`。
- 校验工具链：`scripts/validate.mjs`（组件白名单扩展、结构与依据字段校验，保持未改造的其余 54 章向后兼容）。
