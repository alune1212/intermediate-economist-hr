# dual-mode-chapter-learning Specification

## Purpose

初学时展开案例和讲解，复习时突出考点与判断依据。切换阅读模式后，读者仍能找到原来的小节、练习和复习记录。

## Requirements

### Requirement: Chapter reading mode toggle and persistence
系统 SHALL 在每章开场题后的阅读设置中提供「沉浸读书」与「备考冲刺」切换，默认「沉浸读书」。选择保存在本地学习状态中，跨章节浏览、刷新及状态导入导出时保持一致。

#### Scenario: Default guided mode on initial visit
- **WHEN** 用户首次访问任意章节页面且本地尚未保存阅读模式偏好
- **THEN** 阅读模式摘要 SHALL 显示「沉浸读书」，默认展开章内导学情境块与节内练习，考纲可按需展开

#### Scenario: Persist review mode across navigation and reload
- **WHEN** 用户在某章节切换为「备考冲刺」并刷新页面或跳转至另一章节
- **THEN** 系统 SHALL 保持「备考冲刺」并展开考纲。仅切换阅读模式不改变书签、学习进度或成绩

### Requirement: Guided narrative blocks collapse in review mode
章节讲义中的导学情境与白话推导容器 SHALL 在「沉浸读书」下完整展开，在「备考冲刺」下折叠为可通过键盘操作的摘要按钮，并显式提供 `aria-expanded` 状态。核心定义、依据、教材变动、易混对比、速记卡问题与章末自测在两种模式下都能访问。

#### Scenario: Switch from guided mode to review mode
- **WHEN** 用户在章节顶部将阅读模式从「沉浸读书」切换为「备考冲刺」
- **THEN** 页面 SHALL 折叠导学故事并隐藏节内随堂判断卡。专题互动练习允许在冲刺模式下单独展开，章首问题与节末保存入口仍可使用

#### Scenario: Temporarily expand a single guided block in review mode
- **WHEN** 用户处于「备考冲刺」模式下点击或用键盘激活某一已折叠的导学情境摘要条按钮
- **THEN** 系统 SHALL 单独展开该处导学内容并将触发按钮的 `aria-expanded` 更新为 `true`，再次激活则收起并更新为 `false`，且不影响其他已折叠的导学块与全局「备考冲刺」模式状态

### Requirement: Progressive explanation and clean prose style
标记为样板章的讲义正文 MUST 按照“真实情境引入、白话逻辑拆解、考纲与法条标准收口、考场易错点提示”的渐进顺序组织核心考点，且 MUST 控制排版加粗密度并消除公式化套话与破折号堆砌。

#### Scenario: Pilot chapter passes readability and structure check
- **WHEN** 内容校验工具检查标记为样板章的讲义文件
- **THEN** 该章节保留全站统一的二级标题骨架与节标题，包含导学情境块，且不出现破折号连接滥用或单段密集装饰性加粗
