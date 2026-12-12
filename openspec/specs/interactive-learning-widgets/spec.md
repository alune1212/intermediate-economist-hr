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

### Requirement: 专题练习允许先判断再验证
系统 SHALL 在经济基础第 2、24 章和人力实务第 5、7 章提供与本节例题对应的练习，允许键盘操作和重复验证。专题练习不写入章测成绩与错题本。

#### Scenario: 预测咖啡需求变化
- **WHEN** 用户切换影响咖啡销售的条件
- **THEN** 图表 SHALL 在用户作出预测后显示新位置与解释。更换情境清除前一次选择和标记，避免提前泄露答案

#### Scenario: 调整最高工资观察中位数
- **WHEN** 用户切换奇数或偶数人数例题，选出中间位置并调整最高工资
- **THEN** 练习 SHALL 分别核对一个或两个中间位置，展示中位数的求法与平均数变化。滑块范围内最高工资始终排在最后

#### Scenario: 区分约定时间与实际履行时间
- **WHEN** 读者在试用期例题中改变实际履行月数并选择工资基数
- **THEN** 练习 SHALL 分开显示本例的法定上限与已实际履行的超期部分，解释基数选择，显示计算过程与条文依据

#### Scenario: 根据工单线索判断原因
- **WHEN** 用户尝试解释不同条件下工单处理受阻的原因
- **THEN** 练习 SHALL 就环境、能力或激励的判断给出相应反馈，答对后开放下一条线索。收起后可继续，全部完成后可重练

### Requirement: Per-question instant feedback mode in chapter quiz
自测组件 SHALL 提供「逐题闯关」与「整卷总览」。判分后先展示得分、标准答案、考点和简短理由。完整解析及可用的题源、法规或考纲依据须能在同一题查看，案例小题可继承或覆盖共同依据。

#### Scenario: Check individual question in instant mode
- **WHEN** 用户在「逐题闯关」模式选中单选、多选或案例小题的选项，并点击「检查答案」
- **THEN** 系统 SHALL 立即展示该题的得分结果、正确答案与判断理由，无需等待整卷完成。长解析和依据可按需展开，未满分的章测题自动记入错题本

#### Scenario: Submit entire quiz in exam simulation mode
- **WHEN** 用户将自测切换为「整卷总览」模式并点击「提交整卷并查看解析」
- **THEN** 系统 SHALL 在交卷前隐藏未判题的对错与解析，保留同一轮已判结果。提交后按各题型规则统一汇总得分，逐题提供解析及可用依据。只有完整章测才更新章节成绩，错题重做不得覆盖章测成绩
