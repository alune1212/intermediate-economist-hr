# Proposal

## Why

当前「中级经济师（人力资源管理方向）系统学习站」直接沿用 VitePress 默认技术文档主题：首页呈现开源项目 Hero 与 Markdown 表格，科目目录为纯数据表格，章节页由冗长技术框堆叠，导致整体观感偏向硬核 API 文档而非简洁易用的学习网站。经三方向视觉原型评审与打磨，已确认采用 **方向二「轻快课程路径舱（Active Path Academy）」**（最终样板见 `design-demos/dir-2.html`），需要将其系统化落地到 VitePress 主题层，让考生一打开首页即可完成「今日复习打卡 + 一键继续下一站学习」。

## What Changes

- **全新学习站视觉系统**：以「薄雾冰蓝白 `#F3F6FB` + 深钴海蓝 `#1E4EC7` + 松石青绿 `#0E6E52` + 暖杏金 `#8F4F04`」建立浅色和深色语义令牌、4px 间距标尺及单层容器层次，落实正文与说明文字 4.5:1、控件边框与焦点环 3:1 的对比度要求与键盘操作。
- **重设计首页学习工作台（替代默认 Hero + Markdown 表格）**：
  - 首屏左侧聚焦「下一站学习任务」主卡，展示定制 3D 平衡天平雕塑、实际章节学习状态及一键继续/直达自测操作。
  - 首屏右侧提供「今日到期复习（D+2 / D+7 / D+21）」清单，覆盖逾期复习，支持直接勾选与当次撤销。
  - 下方呈现按 `docs/study-plan.md` 组织的双科「科学通关路径」、高频工具、错题本、五阶段备考路线与进度导入导出。人力实务按专业理论、实务、政策法规的顺序组织。
  - 考试日期修改与法条数字快速速览升级为原生 `<dialog closedby="any">` 模态弹窗，消除 `window.prompt()` 或行内突兀输入框。
- **重设计科目课程目录**：升级为卡片式课程地图，支持「全部 / 五星高频 / 2026 变动 / 未完成」筛选和带筛选条件的首页直达链接。人力实务默认采用科学推荐顺序，支持切换为教材章序。
- **升级章节精读与交互自测课堂**：
  - 重排 `ChapterProgress.vue`、`SyllabusBox.vue` 与长文讲义排印（舒适行长、清晰 2026 新增考点提示、基于 `@container` 的响应式数据表）；
  - 为 `Quiz.vue` 新增「逐题闯关」与「整卷总览」，同一轮共享作答与判分结果。沿用考试计分和错题本规则，每道题每轮只记一次。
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
  - `.vitepress/config.mts`（学习导航、浏览器主题色、讲义表格渲染及发布与中文搜索的内容范围）
  - `.vitepress/data/chapters.ts`（在章节元数据中显式标记 2026 年重点变动）
  - `.vitepress/theme/index.ts`、新增 `.vitepress/theme/tokens.css`、重构 `.vitepress/theme/custom.css`
  - `.vitepress/theme/components/` 下七个现有学习组件及新增首页、弹窗组件（`HomeWorkbench.vue`、`ExamDateDialog.vue` 等），保留 `Dashboard` 全局注册
  - `public/images/hero-equilibrium.jpg`（落盘定稿 3D 平衡天平学习主视觉静态资源）
  - 首页复用 `.vitepress/theme/store.ts` 的现有接口读写 `ehr:v1`，兼容现有进度和 JSON 备份
- **不受影响 / 明确范围外**：
  - 56 篇章节 Markdown 正文内容、`data/quizzes/*.json` 题库内容、`scripts/validate.mjs` 校验规则及 GitHub Actions 部署流程不做破坏性变更。
  - 暂不引入后端账号同步或跨设备云存储（仍坚持零后端纯静态站点 + 本地 JSON 导入导出）。
