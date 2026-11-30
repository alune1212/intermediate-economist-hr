# Tasks

## 1. 主题视觉系统与静态资源基础

- [ ] 1.1 将定稿 3D 平衡天平雕塑静物 `design-demos/assets/dir2-hero-object.jpg` 复制并优化落盘至 `public/images/hero-equilibrium.jpg`，验证文件存在且在 VitePress `base: '/intermediate-economist-hr/'` 下可通过 `withBase` 正常访问
- [ ] 1.2 新建 `.vitepress/theme/tokens.css` 声明「轻快课程路径舱」浅/深双色语义令牌（`--ehr-*`）、4px 间距阶梯、圆角层级、字体栈及 `--vp-*` 变量映射，并补齐 `color-scheme`、`accent-color`、`caret-color`、`::selection`、`scrollbar-color`、`overflow-x: clip`、即时 `:focus-visible` 与 `prefers-reduced-motion: reduce`；在 `.vitepress/theme/index.ts` 引入并验证无字面色值散落且 `npm run build` 无 CSS 错误
- [ ] 1.3 重构 `.vitepress/theme/custom.css` 与 `.vitepress/config.mts`（更新 `theme-color` 为 `#1E4EC7`、添加 `<meta name="color-scheme" content="light dark">`、优化顶部导航文案并弱化开源技术文档装饰），启动本地开发服验证浅/深色切换下导航栏、本地中文搜索、正文对比度（≥4.5:1）与 375px–1920px 零横向滚动

## 2. 首页学习工作台与原生弹窗组件

- [ ] 2.1 新建 `.vitepress/theme/components/ExamDateDialog.vue` 与法条速记速览弹窗（采用原生 `<dialog closedby="any">` + `showModal()`、`dialog:modal` 与 `dialog::backdrop` `overscroll-behavior: contain`、`close` 事件清理 `returnValue` 以及 Safari `!('closedBy' in HTMLDialogElement.prototype)` 边界坐标 light-dismiss 降级），验证支持点击外部遮罩、按 Esc 与保存日期后焦点回退及倒计时实时持久化
- [ ] 2.2 新建 `.vitepress/theme/components/HomeWorkbench.vue` 落地方向二定稿首页：首屏左侧「下一站学习任务」主卡（集成 `hero-equilibrium.jpg` 羽化过渡、自动定位学习中/推荐顺序首章、单主填充按钮 + 透明描边次按钮）与右侧单层细线「今日到期复习」实时勾选打卡（当次保留已复习态并同步写回 `store.ts` `ehr:v1`），下方实现无外层套娃白框的「科学通关路径」（`role="tablist"` + 伪元素下划线指示）、4 张雾蓝无边框高频工具卡（实时错题数 + 原生速查弹窗）、无盒顶线五阶段备考路线带与轻量 `ProgressIO` 入口；验证空状态与全 56 章通关态均展示正常
- [ ] 2.3 重写 `index.md` 为 `layout: page` 挂载 `<HomeWorkbench />`，并在 `.vitepress/theme/index.ts` 注册新组件（保留 `Dashboard.vue` 兼容导出），验证首页在 1440×900 与 375×812 视口下首屏核心行动完整可见且无 SSR 水合警告

## 3. 科目课程路径目录升级

- [ ] 3.1 重构 `.vitepress/theme/components/ChapterList.vue` 为分组卡片网格，支持「全部 / 五星高频 / 2026 变动 / 未完成」实时筛选、URL query 参数（如 `?filter=changed`、`?filter=star5`）自动联动以及人力实务「推荐学习顺序（先理论实务、后政策法规） / 教材章序」切换，验证在 `/02-hr-management/` 与 `/01-economics-basics/` 两页均正确渲染全部 56 章、考频星级、2026 变动要点、学习状态与自测最佳分，且空筛选状态提供一键重置

## 4. 章节精读课堂、响应式表格与双模式自测

- [ ] 4.1 重设计 `.vitepress/theme/components/ChapterProgress.vue` 与 `.vitepress/theme/components/SyllabusBox.vue` 为紧凑单层样式，保持组件 props 与标签签名 `<ChapterProgress id="..." />`、`<SyllabusBox id="..." />` 不变，验证状态切换与 D+2/D+7/D+21 打卡实时回写首页与科目目录
- [ ] 4.2 在 `.vitepress/theme/custom.css` 优化 `.vp-doc` 中文长文排印（舒适行长与 1.85 行高、`::: tip` / `::: warning` 高对比柔和卡片）并在客户端路由切换时渐进式为 `.vp-doc table` 注入可键盘聚焦滚动（`tabindex="0" role="region"`）的响应式包装容器，验证在 390px 移动端查看第 1 章医疗期表与 `04-cheat-sheets/legal-numbers` 均不产生整页横向溢出
- [ ] 4.3 升级 `.vitepress/theme/components/Quiz.vue` 支持「逐题闯关（默认，含顶部颜色分段条、单题/案例材料同屏展示、即时检查答案与法条解析、下一题推进与总结卡）」与「整卷总览」双模式切换，保持 `quiz.ts` 真实计分规则（单选 1 分、多选/案例少选每个 0.5 分）、错题本收录与连续做对 2 次移出逻辑不变，并在真实章节页（含单选/多选/案例不定项）与错题本页验证两种模式计分一致
- [ ] 4.4 统一 `.vitepress/theme/components/MistakeBook.vue`、`StudyPlan.vue` 与 `ProgressIO.vue` 的视觉令牌与无障碍状态，验证错题重做、五阶段高亮与 JSON 导入导出备份在浅/深色模式下均工作正常

## 5. 全站集成校验与视觉收尾验收

- [ ] 5.1 运行 `npm run check`（`node scripts/validate.mjs && vitepress build`），确认 56 章内容与题库校验 0 错误、SSG 生产构建 0 警告且本地中文搜索索引正常生成
- [ ] 5.2 启动 `npm run preview`，在桌面端（1440×900、1280×800）与移动端（390×844）完整验收首页工作台、两科课程目录、第 1 章讲义精读与双模式自测、速查页、错题本、浅/深色切换及既有 `ehr:v1` 本地进度兼容，确认控制台零报错且 Hallmark Floor 核对通过

## Workflow follow-up

- 实施验收通过后，记录 `huashu-design` 外观账本（`design_lint.py ledger add`）并视需要归档本 OpenSpec 变更。
