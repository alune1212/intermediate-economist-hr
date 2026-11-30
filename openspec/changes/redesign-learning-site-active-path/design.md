# Design

## Context

参见 [proposal.md](./proposal.md) 了解背景与目标。当前项目是基于 **VitePress 1.6.3 + Vue 3.5.13** 的纯静态学习站，核心现状与硬约束如下：

1. **数据源集中单一**：全部 56 章元数据统一定义于 `.vitepress/data/chapters.ts`，五阶段计划与默认考试日期定义于 `.vitepress/data/plan.ts`，自测题位于 `data/quizzes/*.json`，浏览器状态以 `ehr:v1` 存储在 `localStorage`（`.vitepress/theme/store.ts`）。
2. **严格内容校验脚本**：`scripts/validate.mjs` 强制要求 56 篇章节 Markdown 必须包含 `<ChapterProgress id="..." />`、`<SyllabusBox id="..." />`、`<Quiz id="..." />` 三个精确标签与固定 7 个二级标题。因此 UI 重设计**必须完全在 VitePress 主题与布局层完成**，零侵入 56 篇讲义源码。
3. **定稿视觉原型**：已确认并经 Hallmark（`sloplint.mjs` 0 FAIL / 0 REFLEX）与 4 轮看图打磨的高保真定稿原型位于 `design-demos/dir-2.html`，定制生成的 3D 平衡天平雕塑静物位于 `design-demos/assets/dir2-hero-object.jpg`。

## Goals / Non-Goals

**Goals:**
- 将方向二「轻快课程路径舱」的完整视觉令牌、布局层次、交互范式无缝植入 VitePress 自定义主题，同时兼容 VitePress 原生本地中文搜索（`localSearchAssets`）、深色模式切换与移动端响应式。
- 在不改变 56 章 Markdown 源码及 `ehr:v1` 存储格式的前提下，落地首页工作台、课程路径目录、双模式自测与原生 `<dialog>` 弹窗体验。
- 将 `modern-web-guidance`（`tabs`、`dialog`、`light-dismiss-a-dialog`、`responsive-table`、`dark-mode`、`browser-ui-theming`）与 Hallmark Floor 工程规范固化为主题代码标准。

**Non-Goals:**
- 不引入 Tailwind CSS、UI 组件库或后端服务，保持项目轻量零额外运行时依赖（沿用纯 Vue 3 SFC + 现代原生 CSS）。
- 不改动 `data/quizzes/*.json` 题目结构、`scripts/validate.mjs` 校验逻辑及 GitHub Pages 部署流水线（`.github/workflows/deploy.yml`）。
- 不重写 VitePress 底层路由与侧边栏引擎，而是通过主题 Layout 插槽、CSS 令牌覆盖与业务 Vue 组件重设计实现脱胎换骨的学习站体验。

## Decisions

### 1. 主题样式架构：独立 `tokens.css` + 精炼覆盖 VitePress 默认变量
- **决策**：在 `.vitepress/theme/` 新增 `tokens.css` 统一声明「轻快课程路径舱」浅/深双色语义令牌（`--ehr-*`）与 4px 间距阶梯，并将其映射到 VitePress 主题变量（`--vp-c-bg`、`--vp-c-bg-soft`、`--vp-c-brand-1`、`--vp-c-text-1`、`--vp-c-divider` 等），在 `custom.css` 中移除一切字面色值与 `transition: all`。
- **原因**：直接覆盖 `--vp-*` 与自定义 `--ehr-*` 双层映射，既能让导航栏、侧边栏、本地搜索框、分页导航自动统一成薄雾冰蓝学习站气质，又能满足 Hallmark Floor（零散落色值、4px 间距阶梯、`overflow-x: clip`、`:focus-visible` 即时焦点环与 `prefers-reduced-motion`）。
- **备选方案**：完全抛弃 `DefaultTheme` 从零写整个 VitePress Layout。否决原因：本地中文搜索 UI、章节大纲（TOC）和移动端抽屉维护成本过高，且只需针对性覆写样式与定制首页 `layout: page` 即可彻底消除技术文档感。

### 2. 首页架构：改用 `layout: page` + 全新 `HomeWorkbench.vue` 替代默认 `layout: home`
- **决策**：将 `index.md` 从 `layout: home`（开源文档 Hero + Markdown 表格）改为 `layout: page`，挂载全新的 `HomeWorkbench.vue` 组件（并保留 `<Dashboard />` 兼容导出以防外部引用）。`HomeWorkbench.vue` 复用 `store.ts` 与 `chapters.ts`、`plan.ts`，渲染：
  - 首屏非对称双栏：左 1.55fr「下一站学习任务」主卡（集成 `public/images/hero-equilibrium.jpg` 与左羽化过渡遮罩、自动定位当前学习中或按科学推荐顺序的下一未学章、一键直达讲义或自测锚点 `#自测题`）；右 0.85fr「今日到期复习」清零卡（单层细分隔行，直接调用 `toggleReview(chapterId, reviewIdx)` 打卡）。
  - 科学通关路径：立于画布之上（去外层套娃白框），通过符合 ARIA `role="tablist"` + 伪元素下划线指示的科目切换标签展示《人力实务》「推荐 3 站（专业理论 → 实务 → 政策法规）」和《经济基础》6 板块节点卡。
  - 高频速查与备考节律：4 张雾蓝无边框工具卡（法条数字速记触发原生 `<dialog>` 速览并附完整速查页跳转、2026 变动、实时错题数、五星高频冲刺）+ 无盒顶线五阶段备考路线带 + 紧凑折叠/轻量化的 `ProgressIO`。
- **原因**：彻底摆脱 VitePress `VPHero` 的开源项目官网模板感，将首页主动作聚焦到「今日复习打卡 + 继续下一章」。

### 3. 交互弹窗现代化：原生 `<dialog closedby="any">` + Safari 边界降级
- **决策**：新增轻量复用弹窗能力（如 `ExamDateDialog.vue` 与法条速记速览弹窗），采用 HTML 原生 `<dialog closedby="any">` + `showModal()`，严格遵循 `modern-web-guidance` `dialog` / `light-dismiss-a-dialog`：
  - 不添加冗余 `role="dialog"` / `aria-modal`；
  - 用 `dialog:modal { overscroll-behavior: contain; }` 与 `dialog::backdrop { overflow: hidden; overscroll-behavior: contain; }` 防止背景穿透滚动，绝不锁 `body` 的 `overflow: hidden`；
  - 监听 `close` 事件读取 `dialog.returnValue` 后立即重置为 `''`；
  - 仅在 `!('closedBy' in HTMLDialogElement.prototype)` 时绑定 `pointerdown` + `pointerup` 矩形边界坐标判定实现 Safari light-dismiss 降级。
- **原因**：取代原 `Dashboard.vue` 局促的行内日期输入框或阻塞式 `prompt`，获得原生顶层渲染、焦点回退与 `Esc` 键关闭能力。

### 4. `Quiz.vue` 双模式架构：默认「逐题闯关」+ 一键切「整卷总览」
- **决策**：保持 `Quiz.vue` 对外 Props（`id` / `units` / `mode: 'chapter' | 'mistakes'`）与 `quiz.ts` 的 `scoreUnit` / `fullScore` 计分逻辑 100% 不变，在内部增加响应式 `viewMode: 'step' | 'paper'` 切换器：
  - **逐题闯关（默认）**：顶部渲染逐题颜色分段条（未答/当前/正确/少选/错误），一次聚焦一道题（含案例分析题共享材料区展示），选完点击「检查答案」即时展示本题得分、标准答案、考点与解析，实时写入错题本记录；全部完成后展示总结卡并同步更新 `state.quiz[id]` 最佳分。
  - **整卷总览**：保留一次性做完全章后统一交卷的能力，满足考前限时刷题习惯。
  - 切换控件遵循 `modern-web-guidance` `tabs` 规范（`<button type="button" role="tab" :aria-selected>` + 伪元素底边线指示）。
- **原因**：既保留中级经济师真实多选/案例少选 0.5 分的严谨规则，又将传统长文档底部的冗长题墙转化为轻快、高反馈的现代刷题体验。

### 5. `ChapterList.vue` 课程地图与 `store.ts` 最小扩展
- **决策**：
  - `ChapterList.vue` 重构为分组卡片网格，新增筛选栏（全部 / 五星高频 / 2026 变动 / 未完成）以及人力实务专属顺序切换（默认「科学推荐顺序：理论 → 实务 → 政策」/「教材章序 1–19」），并从 `chapters.ts` 自动识别显著变动章节（支持在 URL query 如 `?filter=changed` 或 `?filter=star5` 承接首页工具卡跳转过滤！）。
  - `store.ts` 保持 `ehr:v1` 持久化格式不变，仅在 `Dashboard` / `HomeWorkbench` 待复习列表数据项上携带 `{ chapterId, reviewIndex }` 以直接调用现有 `toggleReview(id, i)` 实现首页一键勾选打卡。
  - 在 `.vitepress/config.mts` 中：精简 `nav` 为学习导向名称（今日学习 / 课程路径下拉或人力实务与经济基础 / 速查 / 错题本 / 学习计划），在 `head` 注入 `<meta name="color-scheme" content="light dark">` 与更新 `theme-color` 为 `#1E4EC7`；移除顶部非必要的 GitHub 开发者社交图标以弱化开源文档气质（保留页脚免责声明）。

### 6. 讲义长文与响应式数据表增强
- **决策**：在 `custom.css` 中针对 `.vp-doc` 长文讲义优化中文阅读体验（舒适行高 `1.85`、标题 `text-wrap: balance`、正文 `text-wrap: pretty`、自定义 `::: tip` / `::: warning` 容器去除厚重技术风改用高对比柔和色卡）；并在主题增强脚本（或 `Layout` onMounted / route watch）中为 `.vp-doc table` 自动包一层带 `tabindex="0"` 与 `role="region"` 的 `.ehr-table-wrap`（设置 `container-type: inline-size` 与窄屏清晰滚动/表头粘性，不破坏 Markdown 源码）。
- **原因**：56 篇讲义和 4 篇速查页包含大量原生 Markdown 表格，通过样式与轻量渐进增强包装即可一次性改善全站表格可读性而无需手工改写 60 个 `.md` 文件。

## Risks / Trade-offs

- **[Risk] VitePress 静态资源基路径 `base: '/intermediate-economist-hr/'` 导致主图 404** → **Mitigation**：将 `hero-equilibrium.jpg` 放入 `public/images/hero-equilibrium.jpg`，在 Vue 组件中始终通过 VitePress `withBase('/images/hero-equilibrium.jpg')` 引用，并在 `npm run build && npm run preview` 下实测验证。
- **[Risk] 深色模式下浅色背景的 3D 平衡雕塑图片显得突兀** → **Mitigation**：在深色模式 `.dark` 下为图片容器应用柔和暗场羽化遮罩与适度亮度收敛（`brightness(0.88) contrast(1.04)` + 边缘渐变融入 `--surface-mission`），确保视觉和谐。
- **[Risk] VitePress SSR 构建阶段访问 `window` / `document` / `localStorage` 报错** → **Mitigation**：所有 `localStorage`、`<dialog>` 降级探测与 DOM 表格包装逻辑严格放在 `onMounted` 客户端钩子内并做好 `typeof window !== 'undefined'` 守卫，通过 `npm run build` 完整 SSG 验证。
- **[Risk] 首页直接勾选到期复习时，若勾选后条目立刻从列表消失会让人失去确认感** → **Mitigation**：当次会话内勾选的到期项保留在当前列表并切换为删除线 + 绿色「已复习」标签（允许误点取消勾选），刷新页面后由计算属性自然归档移出。

## Migration Plan

1. 本次变更属于纯前端主题与交互升级，零数据结构破坏；旧用户浏览器内的 `localStorage['ehr:v1']` 将自动沿用。
2. 实施完成后依次运行 `npm run validate`（校验 56 章内容与题库完整性）、`npm run build`（校验 SSG 与搜索索引生成）以及在本地 `vitepress preview` 实测浅/深色模式、1440px / 390px 视口与完整交互流程。
3. 如需回滚，仅需 `git revert` 本次主题变更提交，不涉及任何数据迁移清理。
