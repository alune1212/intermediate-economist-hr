# interactive-learning-widgets Specification

## Purpose

提供节内边读边点的即时情境判断卡、微观经济供求曲线与价格弹性可动交互图表，以及章末自测的“逐题即时看解析”与“整卷交卷计分”双作答模式，将长文阅读拆解为有即时正反馈的渐进式学习过程。

## Requirements

### Requirement: Inline quick-check interactive cards
系统 SHALL 支持在章节正文的考点讲解后嵌入轻量情境判断卡，允许学习者点击选项后立即查看对错判断、原因解析与法规考纲依据，且不将节内练习记录写入正式错题本。

#### Scenario: Immediate feedback upon selecting an option
- **WHEN** 用户在“导学模式”下点击节内情境判断卡的任一选项
- **THEN** 卡片立即高亮用户选择与正确选项，并展开显示解析说明与对应依据出处

#### Scenario: Retry inline card without affecting mistake book
- **WHEN** 用户在节内情境判断卡中选错答案或点击重选
- **THEN** 全局错题本数量保持不变，且用户可重新点选其他选项查看对比反馈

### Requirement: Interactive supply-demand and elasticity sandbox
系统 SHALL 在微观经济供求与弹性章节中提供可交互的可视化图表沙盘，支持通过点选现实场景或调节价格参数，实时观察点动与线动差异、最高限价与保护价格造成的短缺或过剩，以及不同需求价格弹性下调价对总销售收入的影响。

#### Scenario: Visualize curve shift and government price control
- **WHEN** 用户在供求交互沙盘中切换“商品自身价格变动”“非价格因素变动”“最高限价”或“保护价格”场景
- **THEN** 图表实时更新曲线移动方式或价格管制线位置，并标示出均衡点变化、市场短缺或过剩区域及对应考纲结论

#### Scenario: Observe total revenue change across elasticity types
- **WHEN** 用户在弹性实验室中选择“富有弹性商品”或“缺乏弹性商品”并拖动价格滑块调整售价
- **THEN** 沙盘按弧弹性公式实时展示弹性绝对值，并同步更新调价前后的总销售收入面积与增减结论

### Requirement: Per-question instant feedback mode in chapter quiz
章末自测组件 SHALL 提供“逐题即时看解析”与“整卷交卷计分”两种作答模式切换，在“逐题即时看解析”模式下允许学习者每完成一题即刻核对答案与解析，同时保留错题自动收录规则。

#### Scenario: Check individual question in instant mode
- **WHEN** 用户在“逐题即时看解析”模式选中单选、多选或案例小题的选项，并点击「检查答案」
- **THEN** 系统立即展示该题的得分结果、正确答案、详细解析及依据标注，无需等待其余题目作答完毕；若该题未得满分则自动记入错题本

#### Scenario: Submit entire quiz in exam simulation mode
- **WHEN** 用户将章末自测切换为“整卷交卷计分”模式并作答
- **THEN** 系统在用户点击“提交并查看解析”前隐藏尚未判分题目的对错与解析，保留同一轮已判题目的结果。提交后按官方单选、多选与案例不定项计分规则统一汇总得分并更新最佳成绩记录
