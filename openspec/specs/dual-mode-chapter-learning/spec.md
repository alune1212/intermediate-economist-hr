# dual-mode-chapter-learning Specification

## Purpose

提供章节讲义在“导学模式”与“背诵模式”之间的双视图切换能力，并规范四步阶梯式导学内容结构与自然易读的中文排版标准，兼顾第一轮零基础理解入门与后续间隔复习效率。

## Requirements

### Requirement: Chapter reading mode toggle and persistence
系统 SHALL 在每个章节页面顶部提供“导学模式”与“背诵模式”切换控件，默认启用“导学模式”，并将用户选择的阅读模式持久化保存在本地学习状态中，在跨章节浏览、页面刷新及状态导入导出时保持一致。

#### Scenario: Default guided mode on initial visit
- **WHEN** 用户首次访问任意章节页面且本地尚未保存阅读模式偏好
- **THEN** 页面顶部阅读模式控件激活“导学模式”，且章内所有导学情境块与节内微互动卡片默认展开显示

#### Scenario: Persist review mode across navigation and reload
- **WHEN** 用户在某章节顶部点击切换为“背诵模式”并刷新页面或跳转至另一章节
- **THEN** 系统保持“背诵模式”激活状态，无需用户重复切换

### Requirement: Guided narrative blocks collapse in review mode
章节讲义中的导学情境与白话推导容器 SHALL 在“导学模式”（界面标签「沉浸读书」）下完整展开，并在“背诵模式”（界面标签「备考冲刺」）下自动折叠为仅含合法行内元素的原生按钮摘要条，显式暴露 `aria-expanded` 状态且不粘连装饰性文本三角字符；核心考点定义、法规考纲依据标注、2026 版变动、易混对比表、速记卡与章末自测 MUST 在两种模式下始终保持可见。

#### Scenario: Switch from guided mode to review mode
- **WHEN** 用户在章节顶部将阅读模式从「沉浸读书」切换为「备考冲刺」
- **THEN** 页面 SHALL 自动折叠所有导学故事正文（保留可键盘聚焦的导学摘要按钮）并隐藏节内微练习卡片，同时完整呈现核心考点正文、依据标注、2026 版变动、对比表、速记卡与章末自测

#### Scenario: Temporarily expand a single guided block in review mode
- **WHEN** 用户处于「备考冲刺」模式下点击或用键盘激活某一已折叠的导学情境摘要条按钮
- **THEN** 系统 SHALL 单独展开该处导学内容并将触发按钮的 `aria-expanded` 更新为 `true`，再次激活则收起并更新为 `false`，且不影响其他已折叠的导学块与全局「备考冲刺」模式状态

### Requirement: Progressive explanation and clean prose style
标记为样板章的讲义正文 MUST 按照“真实情境引入、白话逻辑拆解、考纲与法条标准收口、考场易错点提示”的渐进顺序组织核心考点，且 MUST 控制排版加粗密度并消除公式化套话与破折号堆砌。

#### Scenario: Pilot chapter passes readability and structure check
- **WHEN** 内容校验工具检查标记为样板章的讲义文件
- **THEN** 该章节保留全站统一的二级标题骨架与节标题，包含导学情境块，且不出现破折号连接滥用或单段密集装饰性加粗
