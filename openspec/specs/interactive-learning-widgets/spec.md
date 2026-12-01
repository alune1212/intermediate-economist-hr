# interactive-learning-widgets Specification

## Purpose

提供节内边读边点的即时情境判断卡、微观经济供求曲线与价格弹性可动交互图表，以及章末自测的“逐题即时看解析”与“整卷交卷计分”双作答模式，将长文阅读拆解为有即时正反馈的渐进式学习过程。

## Requirements

### Requirement: Inline quick-check interactive cards
系统 SHALL 支持在章节正文的考点讲解后嵌入轻量情境判断卡，使用原生按钮承载选项并保持选项可访问名称稳定，允许学习者通过鼠标或纯键盘随时选择或直接改选选项，即时呈现非纯色对错标识、礼貌级状态播报、原因解析与法规考纲依据，且不将节内练习记录写入正式错题本。

#### Scenario: Immediate feedback upon selecting an option
- **WHEN** 用户在“导学模式”下点击或通过键盘激活节内情境判断卡的任一选项
- **THEN** 卡片 SHALL 立即以颜色与文字状态标签双重区分正确选项与误选选项，通过无障碍状态区播报判分结果，并展开显示解析说明；当卡片配置了依据说明时 SHALL 一并展示具体依据出处

#### Scenario: Keyboard navigation, direct re-selection, and focus retention on reset
- **WHEN** 键盘用户按 Tab 键进入节内情境判断卡，按 Enter 或空格键作答后直接改选其他选项，或激活“重选”按钮清空选择
- **THEN** 判分后各选项按钮 SHALL 保持未锁定以便直接改选对比，激活“重选”按钮清空状态时焦点 SHALL 自动移回该卡首个选项按钮而不丢失至页面根节点

#### Scenario: Retry inline card without affecting mistake book
- **WHEN** 用户在节内情境判断卡中选错答案、直接改选或激活重选按钮
- **THEN** 全局错题本数量 SHALL 保持不变，且用户可反复点选不同选项查看对比反馈

### Requirement: Interactive supply-demand and elasticity sandbox
系统 SHALL 在微观经济供求与弹性章节中提供可交互的可视化图表沙盘，支持通过键盘或指针切换实验面板、切换场景与调节价格滑块，实时观察曲线移动、价格管制后果与总销售收入变化，并在两个实验面板均显式呈现无障碍状态语义与对应的考纲节次依据。

#### Scenario: Visualize curve shift and government price control
- **WHEN** 用户在供求交互沙盘的第一个面板中切换“商品自身价格变动”“非价格因素变动”“最高限价”或“保护价格”场景
- **THEN** 图表 SHALL 实时更新曲线移动方式或价格管制线位置，标示均衡点变化、市场短缺或过剩区域及考纲结论，暴露当前激活面板与场景按钮的选中状态，并在面板底部显示对应的 2026 版教材与考纲节次依据

#### Scenario: Observe total revenue change across elasticity types
- **WHEN** 用户切换至弹性实验室面板，选择“富有弹性商品”或“缺乏弹性商品”并操作已关联标签的价格滑块调整售价
- **THEN** 沙盘 SHALL 按弧弹性公式实时展示弹性绝对值，同步更新调价前后的总销售收入面积与增减结论，并在面板底部持续展示对应的 2026 版教材与考纲节次依据

#### Scenario: Screen reader and dark-mode chart accessibility
- **WHEN** 辅助技术用户或深色模式用户浏览供求与弹性交互图表
- **THEN** 两幅图表 SVG SHALL 均暴露图像角色与可访问名称，且所有曲线、管制区间与坐标标注均采用亮暗双色自适应语义颜色

### Requirement: Per-question instant feedback mode in chapter quiz
自测组件 SHALL 在章节自测与错题重做中提供「逐题闯关」（即时判分）与「整卷总览」（整卷交卷）两种作答模式切换，在两种模式的解析区域均完整展示得分结果、标准答案、详细解析、题源类别与法规或考纲依据（含案例小题继承或覆盖的依据），并使用单层细边框语义样式呈现解析面板。

#### Scenario: Check individual question in instant mode
- **WHEN** 用户在「逐题闯关」模式选中单选、多选或案例小题的选项，并点击「检查答案」
- **THEN** 系统 SHALL 立即展示该题的得分结果、正确答案、详细解析、来源标签及具体的法规或考纲依据标注，无需等待其余题目作答完毕；若在章节自测中该题未得满分则自动记入错题本

#### Scenario: Submit entire quiz in exam simulation mode
- **WHEN** 用户将自测切换为「整卷总览」模式并点击「提交整卷并查看解析」
- **THEN** 系统在交卷前 SHALL 隐藏尚未判分题目的对错与解析并保留同一轮已判题目的结果；提交后按官方单选、多选与案例不定项计分规则统一汇总得分、更新章节最佳成绩，并在每题解析区完整展示来源标签与法规或考纲依据
