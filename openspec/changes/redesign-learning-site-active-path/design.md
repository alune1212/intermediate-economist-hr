# Design

## Context

参见 [proposal.md](./proposal.md) 了解背景与目标。当前项目是基于 **VitePress 1.6 + Vue 3.5** 的纯静态学习站，核心现状与约束如下：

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
  - 首屏非对称双栏。左侧主卡展示带羽化过渡的 `hero-equilibrium.jpg` 和 `getProgress()` 返回的章节状态，链接直达讲义或现有 `#自测题`。推荐候选按人力推荐章序（第 7–19、1–6 章）和经济教材章序交替合并，人力第 7 章、经济第 1 章依次开始。先在两科中找首个「学习中」，再找首个「未开始」。两科均完成时转向错题本或速查。现有数据可提供章节状态，原型中的阶段百分比、预计用时和上次访问顺序属于演示数据。
  - 右侧清单沿用本地自然日算法，根据 `firstDate` 和 `REVIEW_DAYS` 收录到期日小于或等于今天的未勾选节点，并按到期日从早到晚展示。用 `{ chapterId, reviewIndex }` 标识每一行并调用现有 `toggleReview`。待复习总数覆盖全部未打卡节点，全部节点均可在首页访问。当前首页中打卡的行保留且可撤销，待复习计数实时变化。
  - 路径区沿用方向二的无外框布局。人力三站与经济六板块均显示真实完成数和可达的目录或讲义链接，板块链接定位到对应目录分组。科目切换与自测模式使用有名称的 `tablist`，关联 `tab` 与 `tabpanel`，允许方向键、Home/End 移动焦点和 Enter/空格激活。
  - 四张工具卡分别打开法条速览、2026 变动筛选、错题本与五星筛选。筛选入口初始采用路径区当前科目，目录提供保留筛选的跨科入口。五阶段路线和学习计划看板共同采用 `plan.ts` 的配置日期，计划开始前或结束后显示对应状态。目标日期调整同步倒计时和目标日期文案。备份入口复用 `ProgressIO` 并保留键盘可操作的导入控件。
- **原因**：彻底摆脱 VitePress `VPHero` 的开源项目官网模板感，将首页主动作聚焦到「今日复习打卡 + 继续下一章」。

### 3. 交互弹窗现代化：原生 `<dialog closedby="any">` + Safari 边界降级
- **决策**：新增轻量复用弹窗能力（如 `ExamDateDialog.vue` 与法条速记速览弹窗），采用 HTML 原生 `<dialog closedby="any">` + `showModal()`，严格遵循 `modern-web-guidance` `dialog` / `light-dismiss-a-dialog`：
  - 考试日期入口通过默认 Layout 的桌面导航和移动菜单插槽提供，与首页入口共享 `state.examDate` 及 `DEFAULT_EXAM_DATE`。弹窗名称来自可见标题，仅确认保存有效日期时更新状态。取消后重开显示已保存日期。
  - 法条速览选取现有法条数字速记页中的条目，并保留可直达完整版的链接。关闭任一弹窗后焦点回到相应触发器。
  - 不添加冗余 `role="dialog"` / `aria-modal`；
  - 用 `dialog:modal { overscroll-behavior: contain; }` 与 `dialog::backdrop { overflow: hidden; overscroll-behavior: contain; }` 防止背景穿透滚动，绝不锁 `body` 的 `overflow: hidden`；
  - 监听 `close` 事件读取 `dialog.returnValue` 后立即重置为 `''`；
  - 仅在 `!('closedBy' in HTMLDialogElement.prototype)` 时绑定 `pointerdown` + `pointerup` 矩形边界坐标判定实现 Safari light-dismiss 降级。
- **原因**：取代原 `Dashboard.vue` 局促的行内日期输入框或阻塞式 `prompt`，获得原生顶层渲染、焦点回退与 `Esc` 键关闭能力。

### 4. `Quiz.vue` 双模式架构：默认「逐题闯关」+ 一键切「整卷总览」
- **决策**：保持 `Quiz.vue` 对外 Props（`id` / `units` / `mode: 'chapter' | 'mistakes'`）与 `quiz.ts` 的 `scoreUnit` / `fullScore` 计分逻辑 100% 不变，在内部增加响应式 `viewMode: 'step' | 'paper'` 切换器：
  - **逐题闯关（默认）**：当前题含案例材料、可用键盘作答的原生单选或多选控件。检查后锁定本题作答，显示得分、答案、考点及解析，以文字和颜色区分当前、未判、正确、少选和错误，并立即写入错题结果。所有题目检查完后展示总结。
  - **整卷总览**：交卷只判本轮尚未判分的题。沿用原有留空按零分计入错题的规则。两种模式共享本轮答题、判分与完成状态，已判题可查看解析。重新作答、开始新的错题重做或离开后重新进入练习时开启新一轮。
  - 以题号和本轮判分状态限制每题写入一次。未满分记错并重置连对，已入册题目在章节自测和错题重做中答满分均沿用现有连对累积规则，达到门槛时在错题重做中移出。错题重做沿用本轮题目快照，移出错题本的题目仍可查看本轮解析。
  - 完成章节自测整轮时只写一次 `state.quiz[id]`，更新最近得分与历史最佳分。离开未完成的逐题自测时，已检查题目的错题记录已经生效，章节成绩仍为原记录。讲义继续使用原有 URL 和锚点，由主题提供精讲、自测、科目目录的互达入口。
- **原因**：既保留中级经济师真实多选/案例少选 0.5 分的严谨规则，又将传统长文档底部的冗长题墙转化为轻快、高反馈的现代刷题体验。

### 5. 课程地图、学习导航与发布范围
- **决策**：
  - `ChapterList.vue` 使用共享的人力推荐分组顺序，保留经济基础教材顺序。对照现有教材变更记录与定稿的标记，在 `chapters.ts` 的章节元数据中显式标注 2026 版重点变动。首页实时数量、目录筛选和卡片提示共用标记。原有 `changes2026` 继续提供章节说明，其中也包括微调或内容稳定的章。
  - 以目录 URL 的 `filter` 参数表示单选筛选状态，支持 `star5`、`changed`、`todo`，缺省或未知值回到「全部」。客户端同步首次加载、同路径查询变化及浏览器前进后退，覆盖只读 `route.path` 时无法感知的变化。保留两科现有 URL，切换时携带筛选。课程入口沿用 `withBase` 和 `chapterLink`。
  - 在 `.vitepress/config.mts` 精简学习导航并保留原搜索、移动菜单和页脚免责声明。设置浅色 `theme-color` 为 `#1E4EC7`，深色值由有效主题驱动，`color-scheme` 与站内主题一起切换。`srcExclude` 过滤 `openspec/**` 及根目录的 `design-spec.md`、`direction-approved.md`、`directions.md`、`polish-log.md`，使生产页面和中文索引聚焦学习内容。定稿图通过 `public/images/` 单独发布。

### 6. 讲义长文与响应式数据表增强
- **决策**：在 `custom.css` 优化 `.vp-doc` 中文长文行长、`1.85` 行高和提示块对比度。通过 VitePress Markdown 渲染配置为讲义和速查数据表生成 `.ehr-table-wrap`。使用题注或附近标题为表格区域命名，通过 `@container` 调整窄容器的表格密度。外层作为唯一横向滚动容器，覆盖 VitePress 内表默认的滚动和焦点样式，并让实际溢出的容器可用键盘聚焦。保留表格与表头语义以及现有讲义锚点。法条速览表采用同一滚动与命名规则。
- **原因**：渲染期包装让首次直入与站内导航生成同一结构，并界定作用范围为 Markdown 讲义和速查表。错题本等 Vue 组件可继续管理自身 DOM。

## Risks / Trade-offs

- **[Risk] VitePress 静态资源基路径 `base: '/intermediate-economist-hr/'` 导致主图 404** → **Mitigation**：将 `hero-equilibrium.jpg` 放入 `public/images/hero-equilibrium.jpg`，在 Vue 组件中始终通过 VitePress `withBase('/images/hero-equilibrium.jpg')` 引用，并在 `npm run build && npm run preview` 下实测验证。
- **[Risk] 深色模式下浅色背景的 3D 平衡雕塑图片显得突兀** → **Mitigation**：在深色模式 `.dark` 下为图片容器应用柔和暗场羽化遮罩与适度亮度收敛（`brightness(0.88) contrast(1.04)` + 边缘渐变融入 `--surface-mission`），确保视觉和谐。
- **[Risk] VitePress SSR 构建阶段访问浏览器 API 报错** → **Mitigation**：本地状态读取、弹窗能力探测与表格溢出测量在客户端挂载后执行。表格包装由 Markdown 渲染生成。通过生产构建和预览检查初次加载及站内导航。
- **[Risk] 复习清零后立即替换列表会中断反馈和撤销操作** → **Mitigation**：本次首页停留期间保留已打卡行和「已复习」标签。勾完最后一项时显示待复习数为 0，重新进入或刷新后再按持久状态重建待办列表。

## Migration Plan

1. 本次变更属于纯前端主题与交互升级，零数据结构破坏；旧用户浏览器内的 `localStorage['ehr:v1']` 将自动沿用。
2. 实施后运行 `npm run check` 校验 56 章及生产构建，并在 `npm run preview` 的 GitHub Pages 基路径下实测中文搜索、课程链接、浅深色切换及 320px 至 1920px 视口中的核心交互。用旧版 `ehr:v1` 和导出的 JSON 验证进度、复习、最佳分、错题和自定义日期可沿用。
3. 如需回滚，仅需 `git revert` 本次主题变更提交，不涉及任何数据迁移清理。
