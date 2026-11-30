# Proposal

## Why

当前「中级经济师（人力资源管理方向）系统学习站」直接沿用 VitePress 默认技术文档主题：首页呈现开源项目 Hero 与 Markdown 表格，科目目录为纯数据表格，章节页由冗长技术框堆叠，导致整体观感偏向硬核 API 文档而非简洁易用的学习网站。经三方向视觉原型评审与打磨，已确认采用 **方向二「轻快课程路径舱（Active Path Academy）」**（最终样板见 `design-demos/dir-2.html`），需要将其系统化落地到 VitePress 主题层，让考生一打开首页即可完成「今日复习打卡 + 一键继续下一站学习」。

## What Changes

- **全新学习站视觉系统**：以「薄雾冰蓝白 `#F3F6FB` + 深钴海蓝 `#1E4EC7` + 松石青绿 `#0E6E52` + 暖杏金 `#8F4F04`」取代默认 VitePress 青绿色技术文档皮肤，建立完整亮/暗双色 `:root` 语义令牌、4px 间距标尺、单层非套娃容器层次、现代浏览器 UI 主题化与 WCAG AA（≥4.5:1）无障碍规范。
- **重设计首页学习工作台（替代默认 Hero + Markdown 表格）**：
  - 首屏左侧聚焦「下一站学习任务」主卡（集成定制 3D 平衡天平雕塑静物主视觉、当前章节进度与一键继续/直达刷题操作）；
  - 首屏右侧提供单层清爽的「今日到期复习（D+2 / D+7 / D+21）」勾选清单，支持在首页直接完成打卡并联动进度；
  - 下方呈现按 `docs/study-plan.md` 科学顺序组织的「科学通关路径」（人力实务推荐先专业理论、再实务、后政策法规）及高频速查、错题本、五年期阶段路线与进度导入导出；
  - 考试日期修改与法条数字快速速览升级为原生 `<dialog closedby="any">` 模态弹窗，消除 `window.prompt()` 或行内突兀输入框。
- **重设计科目课程目录（替代纯 `<table>` 列表）**：将 `ChapterList.vue` 升级为可按「全部 / 五星高频 / 2026 变动 / 未完成」实时筛选的卡片式课程地图，支持在人力实务默认「科学推荐顺序」与「教材自然章序」间切换，并清晰标示考频星级、2026 变动精要、学习状态与自测最佳分。
- **升级章节精读与交互自测课堂**：
  - 重排 `ChapterProgress.vue`、`SyllabusBox.vue` 与长文讲义排印（舒适行长、清晰 2026 新增考点提示、基于 `@container` 的响应式数据表）；
  - 为 `Quiz.vue` 新增「逐题闯关（一题一屏、即时判分与解析、顶部进度分段条）」与「整卷总览」双模式切换，保持真实考试计分规则（单选 1 分、多选/案例少选每个正确选项 0.5 分）与错题本自动收录逻辑不变；
  - 同步升级 `MistakeBook.vue`、`StudyPlan.vue`、`ProgressIO.vue` 视觉与交互一致性。
- **零侵入内容与数据兼容**：不修改 56 篇章节 Markdown 讲义的标题结构与组件标签，完全保留 `localStorage` 存储键 `ehr:v1` 结构及 `npm run check`（`validate.mjs` + `vitepress build`）校验兼容性。

## Capabilities

### New Capabilities
- `learning-theme-system`: 轻快课程路径舱视觉设计系统、亮/暗双色语义令牌、单层容器层级、简洁学习导航栏与现代无障碍/浏览器 UI 规范。
- `study-home-workbench`: 以行动优先主任务卡、首页直接复习打卡、科学通关路径导航、高频速查弹窗与原生日期设置弹窗为核心的首页学习工作台。
- `course-path-catalog`: 支持科学顺序/教材顺序切换、多维筛选（五星高频、2026 变动、未完成）与学习状态可视化的科目课程目录。
- `chapter-study-classroom`: 章节精读排印优化、紧凑进度与大纲组件、`@container` 响应式数据表，以及支持逐题闯关与整卷总览双模式的交互自测系统。

### Modified Capabilities
<!-- 无既有 specs 变更 -->

## Impact

- **受影响文件**：
  - `index.md`（切换为定制全宽学习工作台首页布局，保留语义结构）
  - `.vitepress/config.mts`（优化顶部导航标签、深色主题 `theme-color`、`color-scheme` meta 及精简技术文档元素）
  - `.vitepress/theme/index.ts`、新增 `.vitepress/theme/tokens.css`、重构 `.vitepress/theme/custom.css`
  - `.vitepress/theme/components/` 下全部 8 个 Vue 组件及新增首页/弹窗组合组件（`HomeWorkbench.vue`、`ExamDateDialog.vue` 等）
  - `public/images/hero-equilibrium.jpg`（落盘定稿 3D 平衡天平学习主视觉静态资源）
  - `.vitepress/theme/store.ts`（扩展首页直接勾选单条到期复习的便捷写入能力，保持 `ehr:v1` JSON schema 100% 向后兼容）
- **不受影响 / 明确范围外**：
  - 56 篇章节 Markdown 正文内容、`data/quizzes/*.json` 题库内容、`scripts/validate.mjs` 校验规则及 GitHub Actions 部署流程不做破坏性变更。
  - 暂不引入后端账号同步或跨设备云存储（仍坚持零后端纯静态站点 + 本地 JSON 导入导出）。
