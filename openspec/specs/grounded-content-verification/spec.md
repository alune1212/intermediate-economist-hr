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
- **THEN** 解析区域除展示正确选项与推理过程外，同时显示来源标签（如“历年真题考法·2026新规核验”或“2026大纲原创”）及具体依据出处

#### Scenario: Adapted past-exam pattern conforms to current 2026 rules
- **WHEN** 样板章题库纳入源自历年回忆真题的高频考法题目
- **THEN** 题干、选项、标准答案与解析均已按现行有效法律法规和 2026 版大纲重新核验且原创表述，不含失效旧法结论

### Requirement: Automated validation gate with backward compatibility
内容校验脚本 SHALL 支持新增学习组件标签白名单，并对标记为样板章的讲义及配套题库执行增强校验（检查导学与微互动组件、文风排版约束以及题库全量来源与依据字段），同时保持尚未升级为样板章的其余章节继续通过现有校验规则。

#### Scenario: Reject pilot quiz item missing basis or origin
- **WHEN** 标记为样板章的配套题库中存在任意题目缺失 `origin` 或 `basis` 字段，或 `basis` 过短，并运行校验脚本
- **THEN** 校验脚本报错并以非零状态码退出，指明缺失依据的具体题目编号

#### Scenario: Existing non-pilot chapters remain green
- **WHEN** 在仅将 `econ-02` 与 `hr-01` 标记为样板章的状态下运行全站校验与构建命令
- **THEN** 样板章通过增强校验，其余 54 章通过原有结构与题量校验，且 VitePress 生产构建成功并自动忽略 `openspec/` 目录下的规划文档
