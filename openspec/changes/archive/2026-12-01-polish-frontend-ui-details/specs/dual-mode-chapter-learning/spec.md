# Spec Delta

## MODIFIED Requirements

### Requirement: Guided narrative blocks collapse in review mode
章节讲义中的导学情境与白话推导容器 SHALL 在“导学模式”（界面标签「沉浸读书」）下完整展开，并在“背诵模式”（界面标签「备考冲刺」）下自动折叠为仅含合法行内元素的原生按钮摘要条，显式暴露 `aria-expanded` 状态且不粘连装饰性文本三角字符；核心考点定义、法规考纲依据标注、2026 版变动、易混对比表、速记卡与章末自测 MUST 在两种模式下始终保持可见。

#### Scenario: Switch from guided mode to review mode
- **WHEN** 用户在章节顶部将阅读模式从「沉浸读书」切换为「备考冲刺」
- **THEN** 页面 SHALL 自动折叠所有导学故事正文（保留可键盘聚焦的导学摘要按钮）并隐藏节内微练习卡片，同时完整呈现核心考点正文、依据标注、2026 版变动、对比表、速记卡与章末自测

#### Scenario: Temporarily expand a single guided block in review mode
- **WHEN** 用户处于「备考冲刺」模式下点击或用键盘激活某一已折叠的导学情境摘要条按钮
- **THEN** 系统 SHALL 单独展开该处导学内容并将触发按钮的 `aria-expanded` 更新为 `true`，再次激活则收起并更新为 `false`，且不影响其他已折叠的导学块与全局「备考冲刺」模式状态
