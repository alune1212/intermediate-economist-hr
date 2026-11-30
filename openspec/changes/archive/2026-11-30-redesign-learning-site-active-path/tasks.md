# Tasks

## 1. 主题视觉系统与静态资源基础

- [x] 1.1 将定稿 3D 平衡天平雕塑静物 `design-demos/assets/dir2-hero-object.jpg` 复制并优化落盘至 `public/images/hero-equilibrium.jpg`，验证文件存在且在 VitePress `base: '/intermediate-economist-hr/'` 下可通过 `withBase` 正常访问
- [x] 1.2 新建 `.vitepress/theme/tokens.css` 声明「轻快课程路径舱」浅/深双色语义令牌（`--ehr-*`）、4px 间距阶梯、圆角层级、字体栈及 `--vp-*` 变量映射，并补齐 `color-scheme`、`accent-color`、`caret-color`、`::selection`、`scrollbar-color`、`overflow-x: clip`、即时 `:focus-visible` 与 `prefers-reduced-motion: reduce`；在 `.vitepress/theme/index.ts` 引入并验证无字面色值散落且 `npm run build` 无 CSS 错误
- [x] 1.3 更新学习导航及 `.vitepress/config.mts` 的发布范围。保留移动菜单、搜索和页脚，使用 `srcExclude` 排除 OpenSpec 与设计过程 Markdown。验证 `theme-color`、`color-scheme` 跟随有效主题，文本对比度至少 4.5:1，控件边框及焦点环至少 3:1，320px 至 1920px 下主操作可见且可达

## 2. 首页学习工作台与原生弹窗组件

- [x] 2.1 将 `index.md` 切换为 `layout: page` 并在主题注册 `<HomeWorkbench />`，保留 `<Dashboard />` 全局注册。验证首页及路由跳转无 SSR 水合警告
- [x] 2.2 在 `HomeWorkbench.vue` 实现方向二的主任务卡和复习卡，复用 `ehr:v1` 与现有打卡接口。验证空进度、双科均在学、仅经济基础在学、部分完成但无在学、两科全通关，以及复习含逾期、超过 8 项、最后一项打卡撤销和刷新后的状态
- [x] 2.3 落地日期设置与法条速览原生弹窗，将日期入口接入首页和默认 Layout 的桌面导航、移动菜单。分别验证两种弹窗通过按钮、Esc、遮罩关闭和焦点回退，覆盖原生及兼容关闭分支，确认取消后重开显示旧日期、保存后跨页及刷新仍生效，法条速览可跳完整速查页

## 3. 科目课程路径目录升级

- [x] 3.1 在章节元数据显式标记 2026 版重点变动，重构 `ChapterList.vue` 为分组卡片网格。验证人力 19 章、经济 37 章，以及卡片节数、考频、变动提示、状态与历史最佳分。核对重点变动和稳定章节样本、五星及未完成筛选、人力两种章序、空结果重置
- [x] 3.2 接入分组锚点、`filter` 查询参数和跨科入口。验证直接打开链接、刷新、同路径切换筛选、跨科保留筛选、前进后退，以及未知参数回到「全部」
- [x] 3.3 实现首页双科通关路径、四张工具卡、五阶段路线与备份入口。验证键盘切换科目、板块与章节深链、科目对应筛选数量与跳转、实时错题数，以及计划开始前、进行中、结束后的高亮状态

## 4. 章节精读课堂、响应式表格与双模式自测

- [x] 4.1 优化 `ChapterProgress.vue`、`SyllabusBox.vue` 和讲义导航，沿用组件签名及章节锚点。验证状态和打卡回写，以及首页可直达自测、自测可返回本章精讲和科目目录
- [x] 4.2 优化长文排印，在 Markdown 渲染期生成有名称的表格滚动区域。验证 320px 与 390px 下人力第 1 章医疗期表、法条速查页和法条速览表的表头语义、键盘横滚与页面宽度，并验证直接打开和站内来回切换时包装结果一致
- [x] 4.3 在 `Quiz.vue` 中实现双模式共享的本轮作答和判分状态，复用 `quiz.ts` 且兼容原有公开参数。添加回归检查，覆盖三类题型、空答、少选、重复检查、检查后切换模式交卷、提前离开、成绩仅保存一次和连续两轮重做后移出错题
- [x] 4.4 实现逐题闯关和整卷总览界面，分别验证案例材料可见、已判题锁定、分段反馈与本轮总结。仅用键盘完成题型选择、模式切换、检查、下一题及交卷，确认结果有可感知的文字反馈
- [x] 4.5 统一 `MistakeBook.vue`、`StudyPlan.vue` 与 `ProgressIO.vue` 的主题样式。验证错题题单在一轮内保持稳定，核对阶段高亮，并用键盘从旧版 JSON 导入再导出，核对章节状态、复习节点、历史成绩、错题记录和自定义日期

## 5. 全站集成校验与视觉收尾验收

- [x] 5.1 运行 `npm run check`，确认 56 章内容与题库校验通过、SSG 生产构建无新增警告，核对 `.vitepress/dist` 和搜索索引中保留学习页面及资源，OpenSpec 与设计过程 Markdown 已排除
- [x] 5.2 运行 `npm run preview`，在 `/intermediate-economist-hr/` 基路径实际加载主图，并搜索「劳动合同管理」打开讲义结果，覆盖压缩索引与 JSON 回退。验收 320px、390×844、1280×800、1440×900 与 1920px 下的浅深色、键盘操作与核心学习流程。用旧版 `ehr:v1` 检查初次加载和刷新后的状态及控制台，并核对 Hallmark Floor

## Workflow follow-up

- 实施验收通过后，记录 `huashu-design` 外观账本（`design_lint.py ledger add`）并视需要归档本 OpenSpec 变更。
