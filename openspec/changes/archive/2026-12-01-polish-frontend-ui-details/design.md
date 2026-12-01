# Design

## Context

当前基线提交为 `c909891`（见 `proposal.md - Why`）。站点基于 VitePress 1.6（Vue 3 SSG + 客户端水合）构建并部署于 GitHub Pages 子路径 `/intermediate-economist-hr/`，本地状态存储在 `localStorage` 的 `ehr:v1` 键下。`scripts/validate.mjs` 对全部 56 章讲义与 802 个自测作答单元实施结构、组件白名单、正文禁用 `<SourceBadge>` 及题库 `origin` / `basis` 校验。

结合代码库与交叉审查，设计必须正面解决六项技术约束：
1. **依据链路断层**：`SourceBadge.vue` 因正文去噪被写死 `v-if="false"`，误伤了 `EconSupplyDemandLab.vue` 的两处调用；重写后的 `Quiz.vue` 与 `QuickCheck.vue` 均漏渲染了 `basis`。
2. **关闭过渡竞态**：`dialog.ts` 的 `closeModalDialog` 在不支持离散顶层退出过渡的浏览器中最多延迟 `260ms` 调用 `dialog.close(returnValue)`，若把危险清空绑在 `@close` 的 `returnValue` 上，快速关闭重开会跨会话误删数据。
3. **分包、锚点与搜索预览耦合**：VitePress 换页后仅在单次 `nextTick` 中定位 `#hash`，若将 `ChapterList` 设为异步组件会导致冷缓存 `#part-*` 滚回页首；而改为目录页局部导入时，`VPLocalSearchBox` 会将页面组件挂载进无路由注入的独立 Vue 实例，必须消除 `ChapterList.vue` 对 `useRoute()` 的依赖；同时 `StudyPlan.vue` 与 `HomeWorkbench.vue` 的 `examDate` /「（暂估）」分支必须受 `mounted` 门控以避免自定义日期水合不匹配。
4. **吸顶双路径叠加与断点**：VitePress 站内链接使用脚本 `getScrollOffset()` 滚动，而 `Quiz.vue` 使用原生 `scrollIntoView()`；同时设置 `html { scroll-padding-top }` 与目标 `scroll-margin-top` 会双重叠加，且带大纲讲义页在 `960–1279px` 仍有吸顶 `VPLocalNav`。
5. **速记卡行内令牌保护**：全站 56 章共 727 条速记项中有 230 条在 `- [ ] ` 后紧跟加粗或行内代码，编译规则必须只裁剪首文本前缀而不破坏后续子节点。
6. **全局表格 `!important` 覆盖**：`custom.css` 中 `.vp-doc .ehr-table-wrap th/td { background-color: transparent !important }` 会压掉吸顶单元格的实色背景，且混杂了仍被现役组件复用的 `.ehr-subject-head`、`.ehr-bar`、`.ehr-quiz-actions` 样式。

## Goals / Non-Goals

**Goals:**
- 在保持 `ehr:v1` 存储结构、组件公开 Props 及 56 篇章节 Markdown 源码不变的前提下，消除依据漏渲染、键盘无障碍缺口、弹窗竞态、水合不一致、吸顶遮挡与 Hallmark 门禁告警。
- 让 56 章普通讲义的公共首载依赖彻底剥离 `ChapterList`、`MistakeBook`、`StudyPlan`、`ProgressIO` 与废弃的 `Dashboard`，同时保证冷缓存 `#part-*` 直达与全文搜索预览零回归。

**Non-Goals:**
- 不将章末「速记卡」勾选状态写入 `ehr:v1`（保持单次阅读轻量自检定位，避免讲义条目增删导致存储错位）。
- 不为 Markdown 正文普通数据表强加固定高度内滚动或改写 `04-cheat-sheets/legal-numbers.md` 源码结构；双向吸顶聚焦于具备独立滚动容器的法条高频速览弹窗表格。

## Decisions

### 1. 恢复三处依据标注展示并与正文去噪门禁解耦

- **方案**：
  - 在 `Quiz.vue` 的「逐题闯关」与「整卷总览」两处 `.ehr-explain` 底部渲染 `<p v-if="u.basis" class="ehr-explain-basis"><strong>依据：</strong>{{ u.basis }}</p>`（覆盖章节自测、错题重做及案例小题继承/覆盖的 `basis`），并将 `.ehr-explain` 从 `3.5px` 粗左侧色条改为 `1px` 语义细边框。
  - 在 `QuickCheck.vue` 的 `.ehr-explain` 底部渲染 `props.basis`。
  - 移除 `SourceBadge.vue` 的 `v-if="false"` 并对齐 4px 间距令牌，使 `EconSupplyDemandLab.vue` 两个实验面板底部的 `<SourceBadge>` 正常渲染；`scripts/validate.mjs` 对章节 `## 正文精讲` 禁止 `<SourceBadge>` 的校验保持不变。
- **备选方案对比**：若删除 `SourceBadge.vue` 改为硬编码段落，会破坏主题已注册组件与白名单契约；解耦修复最小且最稳妥。

### 2. 原生按钮承载即时快断卡，补齐受控尺寸折叠、图表令牌与 `aria-disabled`

- **方案**：
  - `QuickCheck.vue`：采用 `<div role="group" :aria-label="title">` 包裹原生 `<button type="button" class="ehr-quick-opt" :aria-pressed="picked === i">`。选项按钮在判分后**保持未禁用**以支持随时直接改选；对错文字徽标（`正确` / `误选`）设为 `aria-hidden="true"` 以保持按钮可访问名称稳定，同时通过组件内礼貌级 `role="status"` 区域播报判分结果；激活「重选」按钮时在清空 `picked` 后通过 `nextTick` 将焦点显式移回首个选项按钮，防止 `v-if` 卸载按钮导致焦点丢失。
  - `GuidedBlock.vue`：在 `isReview`（备考冲刺）模式下渲染原生 `<button type="button" class="ehr-guided-head clickable" :aria-expanded="expanded" :aria-controls="bodyId">`，并将内部标题容器由 `<div>` 改为合法行内 `<span class="ehr-guided-title">`；统一以 `aria-hidden="true"` 的纯 CSS 旋转折角替代 `GuidedBlock`、`SyllabusBox`、`EconSupplyDemandLab` 文案末尾的 `▲` / `▼`。
  - **受控折叠尺寸过渡**：在 `:root` 声明 `interpolate-size: allow-keywords`；将 `GuidedBlock`、`SyllabusBox`、`EconSupplyDemandLab` 的折叠体由 `v-show`（`display: none` 无法插值尺寸）改为受控折叠容器类（展开态 `block-size: auto`，折叠态 `block-size: 0; padding-block: 0; opacity: 0; overflow: clip` 并绑定 `:inert="!expanded"` 与 `:aria-hidden="!expanded"`），在 `@media (prefers-reduced-motion: no-preference)` 下过渡 `block-size` 与 `opacity`，在减少动效或不支持浏览器中瞬时切换。
  - `EconSupplyDemandLab.vue`：在 `tokens.css` 定义亮/暗双套 `--ehr-chart-*` 语义色令牌（确保深色下曲线对比度 `>= 3:1`、文字 `>= 4.5:1`），替换 SVG 内全部 7 种硬编码十六进制颜色的 30 处引用（含条件三元表达式）；补齐两处 `<svg role="img">`、`useId()` 驱动的 `<label :for>` 及实验/场景按钮 `:aria-pressed`。
  - `aria-disabled` 同步：在 `custom.css` 将按钮禁用样式扩展为 `:is(:disabled, [aria-disabled="true"])`，并将 `:hover` / `:active` 限定为 `:not(:disabled):not([aria-disabled="true"])`，保留 `:focus-visible` 轮廓。
- **备选方案对比**：`QuickCheck` 不使用 `<input type="radio">`，以免键盘方向键移动焦点时立即触发判分（违反 WCAG 3.2.2）。

### 3. 确认按钮同步单次清空消除 `<dialog>` 竞态，精准移除 `Dashboard.vue`

- **方案**：
  - 在 `ProgressIO.vue` 内置 `<dialog class="ehr-dialog compact" closedby="closerequest">`，默认 `autofocus` 置于「取消」按钮，正文完整列出将被清除的 6 类本地状态（章节进度、复习打卡、自测成绩、错题记录、自定义考试日期及阅读/做题模式偏好），并提供「先导出 JSON 备份」快捷按钮。
  - **消除延迟关闭竞态**：仅在「确认清空」按钮的点击处理函数中同步执行一次 `resetState()` 并直接调用原生 `dialog.close()`；取消按钮与 `Esc` 走无副作用关闭；`@close` 事件仅负责清空 `returnValue` 并调用 `restoreOpenerFocus` 归还本次实际触发按钮的焦点。同时在 `dialog.ts` 的 `closeModalDialog` 中增加 `close` 事件清理与会话令牌守卫，一旦弹窗已提前关闭或重开即刻作废旧的 `260ms` 定时器。
  - 删除 `.vitepress/theme/components/Dashboard.vue` 及其全局注册；在 `custom.css` 中仅删除 `.ehr-dash`、`.ehr-dash-grid`、`.ehr-big`、`.ehr-part-row`、`.ehr-next`，保留 `MistakeBook`、`StudyPlan`、`ProgressIO` 共享的 `.ehr-subject-head`、`.ehr-bar`、`.ehr-quiz-actions`。
- **备选方案对比**：不在 `@close` 中依据 `returnValue === 'confirm'` 触发业务写操作，从根源上切断异步退出过渡与重开会话的耦合。

### 4. 严格令牌边界的编译期「速记卡」转换与搜索兼容

- **方案**：在 `.vitepress/config.mts` 的 `md.core.ruler` 新增 `ehr_flashcard_checklist` 规则：
  - **作用域边界**：仅按顶层（`level === 0`）`h1`/`h2` 切分小节，在匹配顶层二级标题 `## 速记卡` 后开启，遇到下一个顶层 `h1` 或 `h2` 或文档结束时立即关闭；仅处理顶层无序列表（`bullet_list_open` `level === 0`）直属列表项（`list_item_open` `level === 1`）的首块段落（排除围栏代码块等前置单令牌块后的次段、引用块、自定义容器及嵌套子列表），绝不影响其他小节列表或 `ehr_table_wrap` 表格包装规则。
  - **保留行内格式令牌**：对作用域内无序列表项的首个 `inline` 令牌，仅检查 `children[0]`（`type === 'text'`）是否匹配 `/^\[([ xX])\]\s+/`；若匹配则仅裁剪 `children[0].content` 的前缀（若裁剪后为空则移除该空文本节点），**原样保留后续全部 `strong_open`、`code_inline` 等子节点**，在 `list_item` 首尾注入 `<label class="ehr-flashcard-item"><input type="checkbox" class="ehr-flashcard-check" [checked] /><span class="ehr-flashcard-text">` 与闭合标签，为外层 `<ul>` 添加 `ehr-flashcard-list` 类。
  - **全文搜索兼容**：编译期剥离 `[ ] ` 后，MiniSearch 索引不再收录裸方括号噪音；在搜索结果预览中复选框不绑定持久化副作用，`#速记卡` 标题锚点保持原样可跳转。
- **备选方案对比**：相比修改 56 篇讲义源码或手写字符串正则替换，基于 `inline.children` 首个文本节点的精确裁剪可零损保留 230 处首词加粗与公式代码。

### 5. 单路径吸顶避让、明确边界的整卡热区与弹窗表格双轴吸顶

- **方案**：
  - **单路径吸顶偏移**：不在 `html` 上设置 `scroll-padding-top`（避免与目标 `scroll-margin-top` 在 `scrollIntoView()` 中叠加）。统一在目标元素（`.vp-doc :where(h1, h2, h3, h4, h5, h6)[id]`、`.ehr-catalog-group`、`.ehr-quiz [tabindex="-1"]`）设置基于 `--ehr-sticky-offset` 的 `scroll-margin-top`（其中自带 `24px` 顶部内边距的 `.vp-doc h2[id]` 扣除 `24px` 以对齐上分隔线）：`<= 1279px` 且存在非空 `VPLocalNav` 时为 `calc(var(--vp-nav-height) + 48px + 24px)`（双层吸顶 `136px`），`960px–1279px` 无局部目录页及 `>= 1280px` 桌面视口为 `calc(var(--vp-nav-height) + 24px)`（单层吸顶 `88px`）；同时在 `.vitepress/config.mts` 配置 `scrollOffset: { selector: ['.VPLocalNav[data-ehr-visible]', '.VPNavBar'], padding: 24 }` 并在路由钩子与首帧同步标记可见栏，使冷缓存直达、VitePress 脚本路由滚动与原生滚动严格对齐且只补偿一次。
  - **整卡点击边界**：为 `.ehr-ch-card`、`.ehr-tool-card` 及 `04-cheat-sheets/index.md`、`03-practice/index.md` 的 `.ehr-hub-card` 显式声明 `position: relative` 作为定位容器，主链接/主按钮 `::after` 铺满卡片并保留 `:focus-visible` 可见轮廓与链接修饰键/右键行为。
  - **粗指针热区**：在 `@media (pointer: coarse)` 下将 `.ehr-ch-node` 提升至 `36px`，将 `.ehr-seg-pill` 提升至最小 `38px` 块向尺寸，为 `.ehr-due-checkbox` 限制在首列网格单元内扩展触控热区以免侵入右侧 `.ehr-due-link`。
  - **响应式表格与弹窗双轴吸顶**：去掉 `custom.css` 中对单元格背景的粗暴 `!important`（改用低优先级默认透明或显式吸顶选择器覆盖），为 `.ehr-table-wrap` 增加纯 CSS 左右滚动边缘阴影，并在 `Layout.vue` 与 `LegalQuickDialog.vue` 中按 `scrollWidth > clientWidth + 1 || scrollHeight > clientHeight + 1` 判定 `tabindex="0"`；`LegalQuickDialog.vue` 将 `.ehr-dialog-inner` 设为纵向 flex 不滚动，由 `.ehr-legal-table-wrap` 担任唯一滚动容器，启用实底 `thead th` 顶部吸顶与 `tbody th[scope="row"]` 起始侧吸顶（左上角 `thead th:first-child` 最高层级）。

### 6. 宿主页面局部静态导入实现无竞态分包与确定性水合

- **方案**：
  - 放弃全局 `defineAsyncComponent` 对目录与计划页的包装，改为与首页 `index.md` 一致的**宿主 Markdown 页面 `<script setup>` 局部静态导入**：
    - `01-economics-basics/index.md`、`02-hr-management/index.md` 局部导入 `ChapterList.vue`；
    - `03-practice/mistakes/index.md` 局部导入 `MistakeBook.vue` 与 `ProgressIO.vue`；
    - `docs/study-plan.md` 局部导入 `StudyPlan.vue`；
    - 从 `.vitepress/theme/index.ts` 移除 `ChapterList`、`MistakeBook`、`StudyPlan`、`ProgressIO`、`Dashboard` 的全局导入与注册（仅保留 56 章共用的轻量课堂组件及 `EconSupplyDemandLab` 异步注册）。
  - **消除路由上下文耦合与水合错位**：移除 `ChapterList.vue` 中的 `useRoute()`（`routeSearch` 已由 `index.ts` 的 `router.onAfterRouteChange` 与 `popstate` 监听全局同步），使目录分组 DOM 随页面模块同步挂载（冷缓存 `#part-*` 一次到位）且在 `VPLocalSearchBox` 独立 Vue 实例预览中零报错；在 `StudyPlan.vue` 与 `HomeWorkbench.vue` 中将 `examDate` 显示值与「（暂估）」条件统一纳入 `mounted` 门控，确保 SSG 输出与客户端水合首帧完全一致。
- **备选方案对比**：相比全局 `defineAsyncComponent`，宿主页面局部静态导入同时消除了 56 章公共入口体积负担、冷缓存 `#part-*` 异步漏滚以及异步水合时序窗口三类问题。

## Risks / Trade-offs

- **[Risk] Markdown 导览卡片手写根路径导致 GitHub Pages 子路径 404** → **Mitigation**：`04-cheat-sheets/index.md` 与 `03-practice/index.md` 中的导览链接使用 Markdown 相对路径或通过 `withBase()` 生成，并在 `/intermediate-economist-hr/` 生产预览下逐卡点击核验。
- **[Risk] Hallmark `sloplint` 对 Vue 模板大写常量名产生静态误报** → **Mitigation**：`ExamDateDialog.vue` 中 `{{ DEFAULT_EXAM_DATE }}` 会被静态正则误判为全大写英文文案（Gate 67），在任务门禁中明确本次必须清零全部真实 FAIL / REFLEX 并核对已知模板插值误报边界。

## Migration Plan

1. 全部改动限于前端主题、配置与 6 个非章节入口 Markdown 文件，不触碰 `ehr:v1` 数据结构与 56 章讲义源码，支持含自定义考试日期与错题的旧版备份无缝读取。
2. 如需回退，按提交还原对应主题与入口文件并执行 `npm run build` 即可。
