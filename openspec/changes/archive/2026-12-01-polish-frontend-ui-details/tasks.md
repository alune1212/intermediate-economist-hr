# Tasks

## 1. 语义令牌、多断点吸顶偏移与废弃仪表盘清理

- [x] 1.1 在 `.vitepress/theme/tokens.css` 与 `.vitepress/config.mts` 补充亮/暗双套 `--ehr-chart-*` 图表令牌、覆盖 `<=959px` / `960–1279px` / `>=1280px` 三档断点的 `--ehr-sticky-offset`、VitePress `scrollOffset: { selector: ['.VPLocalNav[data-ehr-visible]', '.VPNavBar'], padding: 24 }` 以及 `:root { interpolate-size: allow-keywords }`（仅在目标元素设置 `scroll-margin-top` 以免与 `scroll-padding-top` 双重叠加，并在 `prefers-reduced-motion: reduce` 下禁用尺寸、位移与平滑滚动）；检查确认 `tokens.css` 外无新增裸写色值。
- [x] 1.2 删除未引用的 `.vitepress/theme/components/Dashboard.vue` 及其在 `.vitepress/theme/index.ts` 的注册，清理 `.vitepress/theme/custom.css` 中废弃的 `.ehr-dash`、`.ehr-dash-grid`、`.ehr-big`、`.ehr-part-row`、`.ehr-next` 死规则（完整保留 `MistakeBook`、`StudyPlan`、`ProgressIO` 复用的 `.ehr-subject-head`、`.ehr-bar`、`.ehr-quiz-actions`），运行 `npm run typecheck` 验证零断链引用。
- [x] 1.3 收口 `.vitepress/theme/custom.css` 与 `.vitepress/theme/Layout.vue` 全局样式：为 `.VPFooter` 显式配对文字色，将含字按钮/导航/胶囊的固定 `height` 改为 `min-block-size`，将按钮 `:disabled`、`:hover`、`:active` 选择器同步扩展至 `[aria-disabled="true"]`（保留 `:focus-visible` 轮廓且禁用期间无悬停变色与按压下沉），并将课堂组件全部非 4px 间距与 `<12px` 字号对齐至语义标尺；运行 Hallmark v2.0.0 `node /Users/alune/.agents/skills/hallmark/scripts/sloplint.mjs .vitepress/theme --genre modern-minimal --scope app` 验证达到 `0 REFLEX`，且除 `ExamDateDialog.vue:106` 模板常量名 `{{ DEFAULT_EXAM_DATE }}` 已知静态误报外 `0 FAIL`。

## 2. 依据标注渲染回归修复与课堂微互动无障碍升级

- [x] 2.1 在 `Quiz.vue`（「逐题闯关」与「整卷总览」两处解析区）和 `QuickCheck.vue` 底部渲染 `basis` 依据行，将 `Quiz.vue` 的 `.ehr-explain` 改为 1px 语义细边框；移除 `SourceBadge.vue` 的 `v-if="false"` 恢复 `EconSupplyDemandLab.vue` 两个实验面板底部的考纲出处；在 `scripts/` 新增渲染与数据联动回归测试，验证章节自测、错题重做、案例小题依据继承/覆盖及沙盘双面板均输出依据文本，并运行 `npm run validate && npm test` 通过。
- [x] 2.2 重构 `QuickCheck.vue` 为 `<div role="group">` 下的原生 `<button type="button">` 选项列表：判分后保持选项未锁定以支持直接改选，对错文字徽标（`正确 / 误选`）设 `aria-hidden="true"` 以稳定按钮可访问名称，新增礼貌级 `role="status"` 播报判分结果，并在激活「重选」清空后用 `nextTick` 将焦点移回首个选项按钮；在 `scripts/` 补充单测验证「Tab → Enter/Space 判分 → 直接改选 → 重选回焦」及 `state.mistakes` 零污染，运行 `npm test` 通过。
- [x] 2.3 重构 `GuidedBlock.vue` 在「备考冲刺」折叠态使用内部仅含合法行内元素（`<span class="ehr-guided-title">`）的原生 `<button type="button" :aria-expanded="expanded" :aria-controls="bodyId">`，将 `GuidedBlock`、`SyllabusBox`、`EconSupplyDemandLab` 的折叠体由 `v-show` 改为基于 `block-size`（`0` <-> `auto`）与 `:inert="!expanded"` 的受控折叠容器并替换末尾粘连的 `▲/▼` 为纯 CSS 旋转折角；运行 `npm run typecheck` 并验证正常与减少动效下的展开收起行为。
- [x] 2.4 扫描整个 `EconSupplyDemandLab.vue` SVG（含条件三元表达式），将全部 7 种硬编码十六进制颜色的 30 处引用替换为 `--ehr-chart-*` 语义令牌，为两幅 `<svg>` 补齐 `role="img"`，用 `useId()` 显式关联价格滑块 `<label :for>` 与 `<input :id>`，并为面板切换与场景按钮补齐 `:aria-pressed`；静态检查确认组件内零十六进制色值残留，并在浅色/深色模式下核验图表曲线（`>=3:1`）与标注文字（`>=4.5:1`）对比度。

## 3. 安全同步确认弹窗、整卡热区、触控适配与宽表双轴吸顶

- [x] 3.1 在 `ProgressIO.vue` 内置 `<dialog class="ehr-dialog compact" closedby="closerequest">` 替代 `window.confirm()`，初始 `autofocus` 聚焦「取消」，正文完整列出将被清除的 6 类状态（章节进度、复习打卡、自测成绩、错题记录、自定义考试日期及阅读/做题模式偏好）并提供「先导出 JSON 备份」按钮；仅在确认按钮处理函数中同步执行一次 `resetState()` 并调用 `dialog.close()`，`@close` 仅负责归还本次实际触发按钮焦点，同时为 `dialog.ts` 的 `closeModalDialog` 增加提前关闭清理守卫；在 `scripts/` 补充时序回归测试覆盖「确认 / Esc 关闭 / 260ms 内快速重开」竞态、取消、遮罩点击与焦点归还，运行 `npm test` 通过。
- [x] 3.2 修复 `StudyPlan.vue` 与 `HomeWorkbench.vue` 中 `examDate` 及「（暂估）」分支的 `mounted` 水合门控；为 `HomeWorkbench.vue` 的 `.ehr-review-panel` 补上 `1px solid var(--ehr-border)`，将 `HomeWorkbench.vue` 与 `ChapterList.vue` 中的西文短横 `1–19` 统一为 `1 至 19`；为 `.ehr-tool-card` 与 `.ehr-ch-card` 显式声明 `position: relative` 并实现 `::after` 整卡点击热区（保留链接修饰键/右键菜单与法条按钮弹窗行为）；在 `@media (pointer: coarse)` 下扩大 `.ehr-ch-node`、`.ehr-seg-pill`、`.ehr-check` 及首列隔离的 `.ehr-due-checkbox` 触控热区且不与相邻 `.ehr-due-link` 重叠，通过 `npm run typecheck` 验证。
- [x] 3.3 移除 `custom.css` 中表格单元格背景的 `!important` 覆盖，为全站 `.ehr-table-wrap` 增加纯 CSS 横向滚动边缘阴影，并在 `Layout.vue` 与 `LegalQuickDialog.vue` 中按双轴溢出（`scrollWidth > clientWidth + 1 || scrollHeight > clientHeight + 1`）设置 `tabindex="0"`；将 `LegalQuickDialog.vue` 的 `.ehr-legal-table-wrap` 设为弹窗内唯一滚动容器，启用实底 `thead th` 顶部吸顶与 `tbody th[scope="row"]` 起始侧吸顶；在宽屏矮窗仅纵滚与 `320px` 双向滚动、浅色与深色模式下核验不透底且键盘可滚动。

## 4. 章末速记卡令牌级转换与二级总览页卡片化

- [x] 4.1 在 `.vitepress/config.mts` 新增作用域严格限定于 `## 速记卡` 至下一同级/上级标题之间的 `ehr_flashcard_checklist` 规则，仅裁剪无序列表项首个 `inline.children[0]` 文本节点的 `[ ] ` / `[x] ` 前缀（`[x]` 映射初始 `checked`），完整保留后续加粗与 `code_inline` 令牌并输出原生 `<label><input type="checkbox">...</label>` 结构；在 `scripts/test-markdown-tables.mjs` 增加混合输入测试（普通列表 + 含粗体/代码的速记卡 + 带 `{#id .class}` 属性的数据表），验证 `ehr_table_wrap` 语义完好且速记卡格式零丢失，运行 `node --test scripts/test-markdown-tables.mjs` 通过。
- [x] 4.2 将 `04-cheat-sheets/index.md` 与 `03-practice/index.md` 顶部的入口裸表升级为带 `position: relative` 整卡热区且兼容 `/intermediate-economist-hr/` 基路径的 `.ehr-hub-grid` 语义导览卡片组，完整保留 `03-practice/index.md` 下方的手工记录表，核验深浅色与键盘跳转正常。

## 5. 宿主页面局部导入分包与生产基路径全链路验收

- [x] 5.1 在 `01-economics-basics/index.md`、`02-hr-management/index.md` 局部静态导入 `ChapterList.vue`（移除 `ChapterList.vue` 中的 `useRoute()` 以兼容本地搜索独立 Vue 实例预览，并由主题路由层统一在布局稳定后对齐冷直达与站内哈希锚点），在 `03-practice/mistakes/index.md` 局部导入 `MistakeBook.vue` 与 `ProgressIO.vue`，在 `docs/study-plan.md` 局部导入 `StudyPlan.vue`，并从 `.vitepress/theme/index.ts` 移除上述四组件及 `Dashboard` 的全局同步导入；扩展 `scripts/verify-build.mjs` 以 AST 追踪入口脚本、`.lean.js`、`modulepreload` 与递归静态导入，同时逐章核对全站 56 章构建 HTML 共生成 727 个速记卡复选框且零未转换前缀残留，运行 `npm run build && npm run verify:build` 通过。
- [x] 5.2 运行完整 CI 门禁 `npm run check` 与 `openspec validate polish-frontend-ui-details --strict`；随后启动生产预览在正式基路径 `/intermediate-economist-hr/` 下逐项实测验收：(1) 冷缓存直达与站内跳转两科目录 `#part-*` 分组定位；(2) 预置含自定义考试日期的 `ehr:v1` 数据冷直达首页与 `/docs/study-plan` 零水合错误；(3) 本地中文搜索检索速记卡关键词、核对详情预览零报错并跳转 `#速记卡`；(4) `959/960px` 与 `1279/1280px` 断点锚点避让及 `prefers-reduced-motion` 瞬时降级；(5) 清空进度确认弹窗的键盘/Esc/快速重开安全性。
