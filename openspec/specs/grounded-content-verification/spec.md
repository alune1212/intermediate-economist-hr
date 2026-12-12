# grounded-content-verification Specification

## Purpose

确保所有考试知识点讲解、教学案例推演与历年真题考法改编题均具备可查证的现行有效法律法规或 2026 版考试大纲依据，并通过自动化校验门禁杜绝凭空捏造与过期法条混入。

## Requirements

### Requirement: Authoritative basis attribution for explanations and scenarios
样板章中的所有法定条件、数字时限、核心公式与考纲专属分类 MUST 与现行有效法律法规原文及 2026 版考试大纲和讲义基线保持严格一致，并在核心结论处显式标注法规条款或大纲节次依据；用于串联考点的教学情景 MUST 明确标示为情景推演且其裁判或分析结论完全由所标注依据推导得出。

#### Scenario: Statutory rule displays explicit legal citation
- **WHEN** 用户阅读样板章中涉及法定时限、赔偿计算或司法解释新规的考点段落
- **THEN** 页面显式展示对应的法律、行政法规或司法解释名称与具体条文号（或 2026 版考纲节次）

#### Scenario: Pedagogical scenario stays strictly within cited basis
- **WHEN** 样板章使用虚拟职场人物或生活消费场景辅助解释考点
- **THEN** 该场景明确标识为教学情景推演，不包含虚假机构事件或编造的宏观统计数据，且最终判断结论与紧随其后的法规考纲依据完全一致

### Requirement: Verified quiz provenance and statutory basis metadata
样板章节题库中的每一道题目（含单选、多选与案例小题）MUST 记录题目来源类别（区分经 2026 新规核验的历年真题高频考法与大纲考点原创题）以及非空的法规或考纲依据说明，且系统 SHALL 在解析区域向用户展示这两项信息。

#### Scenario: Show provenance badge and basis in quiz explanation
- **WHEN** 用户在样板章自测中查看任意已作答或已提交题目的解析
- **THEN** 解析区域 SHALL 展示正确选项、判断理由和来源标签，提供完整推理与具体依据。长解析可主动展开

#### Scenario: Adapted past-exam pattern conforms to current 2026 rules
- **WHEN** 样板章题库纳入源自历年回忆真题的高频考法题目
- **THEN** 题干、选项、标准答案与解析均已按现行有效法律法规和 2026 版大纲重新核验且原创表述，不含失效旧法结论

### Requirement: Automated validation gate with backward compatibility
内容校验脚本 SHALL 支持新增学习组件标签白名单，并对标记为样板章的讲义及配套题库执行增强校验（检查导学与微互动组件、文风排版约束以及题库全量来源与依据字段），同时保持尚未升级为样板章的其余章节继续通过现有校验规则。

#### Scenario: Reject pilot quiz item missing basis or origin
- **WHEN** 标记为样板章的配套题库中存在任意题目缺失 `origin` 或 `basis` 字段，或 `basis` 过短，并运行校验脚本
- **THEN** 校验脚本报错并以非零状态码退出，指明缺失依据的具体题目编号

#### Scenario: 全站讲义与章节题库共同校验
- **WHEN** 运行全站内容校验、测试与构建
- **THEN** 校验 SHALL 按各章实际标记执行样板章增强检查，全部章节保留标题结构、节数和题量检查。每个正文小节至少有一道随堂练习，生产构建排除 `openspec/` 中的规划文档

### Requirement: 逐题回看依据有效
系统 SHALL 按计分题核对考点和回看位置，保留题库标识与展示顺序的区别，允许读取没有新增可选字段的旧题。

#### Scenario: 案例中的小题考查不同条件
- **WHEN** 校验当前发布题库中的普通题或案例分问
- **THEN** 每个计分单元 SHALL 具有本章有效小节和明确考点。同一案例的分问各有具体考点，不得全部复用材料标题。依据只指定一节时应与回看节一致，配置的易混表号必须有对应表

#### Scenario: 变动选项或更新题库
- **WHEN** 新题库更改选项内容或题目考法
- **THEN** 编写者 SHALL 按新选项核对答案下标与解析。旧错题只能关联可确认的题目版本，无法核对的记录保留待查，不转给同号新题

### Requirement: 解析指向具体对比行
生成的对比表 SHALL 在原表锚点之外为每个正文行提供独立定位。

#### Scenario: 题目对应单行
- **WHEN** 题目有合法表号和正文行号
- **THEN** 解析 SHALL 链接到对应行，打开后有可见高亮。跨行问题保留表级入口，未指定表号时不得携带行号
