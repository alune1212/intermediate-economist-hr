# Proposal

## Why

首页与科目目录完成「轻快课程路径舱」改版后，章节课堂内嵌微互动组件、数据备份确认、章末速记卡及速查/练习二级总览页仍残留旧版样式、原生阻塞弹窗与无障碍缺口；同时章末自测与节内快断卡漏渲染了题库已校验的法规考纲依据（`basis`），窄屏吸顶栏与粗指针热区也影响移动端体验。需要统一收口全站 UI 细节、无障碍语义、Hallmark 设计底线与页面分包边界。

## What Changes

- **修复依据展示回归**：在 `Quiz.vue`（逐题闯关与整卷总览解析区，覆盖章节自测与错题重做）、`QuickCheck.vue` 解析区及 `EconSupplyDemandLab.vue` 两个实验面板显式展示法规或考纲依据（`basis`），与全站 56 章 802 个作答单元的题库门禁对齐。
- **升级课堂微互动无障碍与键盘语义**：`QuickCheck.vue` 选项改为原生 `<button type="button">`（保留随时直接改选能力，补充文字对错徽标、`aria-live` 判分播报及「重选」后焦点回归首选项）；`GuidedBlock.vue` 在备考冲刺折叠态改用合法行内子节点的原生 `<button>` 并补齐 `aria-expanded`；`EconSupplyDemandLab.vue` 补齐实验切换与场景按钮 `:aria-pressed`、滑块 `<label for>` 绑定及 `<svg role="img">`；全局按钮 `:disabled`、`:hover`、`:active` 选择器同步兼容 `[aria-disabled="true"]`。
- **替换原生阻塞确认框并清理遗留组件**：将 `ProgressIO.vue` 清空数据的 `window.confirm()` 升级为原生模态 `<dialog closedby="closerequest">` 二次确认弹窗（默认聚焦「取消」，列全将被重置的进度、打卡、成绩、错题、考试日期与阅读/做题模式偏好，仅在确认按钮处理函数中同步执行一次清空以杜绝延迟关闭竞态）；直接移除已废弃的 `Dashboard.vue` 及其全局注册与 `.ehr-dash*` 死规则。
- **对齐 Hallmark 设计底线与双色表面阶梯**：将 `EconSupplyDemandLab.vue` SVG 内 7 种硬编码十六进制色值（共 30 处引用，含条件表达式）抽入 `tokens.css` 语义图表令牌，补齐 `.VPFooter` 文字色配对与 `.ehr-review-panel` 的 1px 边框；清理 `custom.css` 与 `Quiz.vue` 中脱离 4px 标尺的像素值、`<12px` 标签字号、粗左侧色条、粘连三角字符（`▲/▼`）及西文短横（`1–19`）；修复 `StudyPlan.vue` 与 `HomeWorkbench.vue` 自定义考试日期的首帧水合门控。
- **优化触控热区、整卡点击、多断点吸顶偏移与宽表体验**：为 `ChapterList.vue` 章节卡与首页高频工具卡补齐带明确 `position: relative` 边界的伪元素整卡热区；在 `@media (pointer: coarse)` 下扩大章节快捷方块、复习复选框与自测题号胶囊热区，含字控件统一用 `min-block-size` 替代固定 `height`；按单路径对齐 VitePress 脚本 `scrollOffset` 与目标 `scroll-margin-top`（覆盖 `<=959px` 与 `960–1279px` 局部目录条吸顶断点，避免双重叠加）；为全站 `.ehr-table-wrap` 增加横向滚动边缘阴影与双轴溢出键盘聚焦，并在 `LegalQuickDialog.vue` 单一滚动区内启用 `thead` 顶部吸顶与首列行标题实底吸顶。
- **补齐二级导览页卡片化、章末速记卡可勾选化与页面局部导入分包**：将 `04-cheat-sheets/index.md` 与 `03-practice/index.md` 入口裸表升级为统一导览卡片（保留练习页手工记录表）；在 Markdown 渲染管线将 56 章共 727 条 `## 速记卡` 待办项转换为保留粗体/代码格式的原生可勾选记忆项；参照首页 `HomeWorkbench` 模式将 `ChapterList`、`MistakeBook`、`StudyPlan`、`ProgressIO` 改为宿主页面局部导入并移出全局同步入口（同时移除 `ChapterList` 对 `useRoute()` 的耦合以保障冷缓存 `#part-*` 直达与本地搜索预览），为折叠面板补齐基于 `block-size` + `inert` 的 `interpolate-size` 渐进过渡。

## Capabilities

### New Capabilities

### Modified Capabilities

- `learning-theme-system`: 扩展语义令牌至图表 SVG 与页脚配对，规范单层卡片边框、4px 间距与 `≥12px` 字号底线、`[aria-disabled="true"]` 交互抑制、粗指针热区、覆盖 `1279px` 断点的单次吸顶避让、受控折叠容器尺寸过渡，以及单功能页组件脱离章节公共首载入口与移除废弃 `Dashboard`。
- `interactive-learning-widgets`: 补齐 `Quiz`（逐题闯关与整卷总览）、`QuickCheck` 与 `EconSupplyDemandLab` 的法规/考纲 `basis` 渲染，规范 `QuickCheck` 原生按钮随时改选、`aria-live` 判分播报与重选焦点管理，以及 `EconSupplyDemandLab` 标签关联、`aria-pressed` 与 SVG `role="img"` 语义。
- `dual-mode-chapter-learning`: 规范 `GuidedBlock` 在备考冲刺（背诵）模式下使用合法行内结构的原生 `<button>` 与 `aria-expanded` 暴露折叠状态，明确折叠态保留元素清单并以几何折角指示器替代粘连文本三角符号。
- `chapter-study-classroom`: 为全站响应式数据表补充横向滚动边缘提示与双轴溢出键盘聚焦，明确法条高频速览弹窗表格的 `thead` 与首列行标题实底吸顶，新增章末 `## 速记卡` 保留行内格式的可勾选转换要求，以及速查与练习总览页卡片化导览要求。
- `study-home-workbench`: 维持首页初始展示与整卡点击场景清晰分离，增补 `ProgressIO` 清空本地全部状态字段的同步安全确认 `<dialog closedby="closerequest">` 要求，以及复习面板边框与粗指针复选热区要求。
- `course-path-catalog`: 维持目录卡片初始元数据展示（含未自测状态）与整卡点击跳转分离，增补中文数字区间排版（`1 至 19`）与冷缓存 `#part-*` 分组直达及吸顶避让要求。

## Impact

- **主题与组件代码**：`.vitepress/theme/tokens.css`、`.vitepress/theme/custom.css`、`.vitepress/theme/Layout.vue`、`.vitepress/theme/index.ts`、`.vitepress/theme/dialog.ts`、`.vitepress/config.mts` 及 `HomeWorkbench.vue`、`ChapterList.vue`、`StudyPlan.vue`、`Quiz.vue`、`QuickCheck.vue`、`GuidedBlock.vue`、`EconSupplyDemandLab.vue`、`SyllabusBox.vue`、`ProgressIO.vue`、`LegalQuickDialog.vue`、`SourceBadge.vue`；删除 `.vitepress/theme/components/Dashboard.vue`。
- **内容与导览入口**：在 `01-economics-basics/index.md`、`02-hr-management/index.md`、`03-practice/mistakes/index.md`、`docs/study-plan.md` 切换为页面局部组件导入；更新 `04-cheat-sheets/index.md` 与 `03-practice/index.md` 导览卡片；全部 56 章讲义 `.md` 与 `data/quizzes/*.json` 零改动兼容。
- **测试与校验门禁**：在 `scripts/test-*.mjs` 与 `scripts/verify-build.mjs` 增补渲染回归、Markdown 令牌边界、弹窗竞态与分包归属校验，继续保持 `ehr:v1` 本地存储、GitHub Pages 基路径与 `npm run check` 全链路通过。
