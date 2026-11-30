# Tasks

## 1. 状态底座与校验工具链升级

- [x] 1.1 在 `.vitepress/config.mts` 的 `srcExclude` 中添加 `'openspec/**'`，运行 `npm run check` 验证 OpenSpec 规划文档不会作为站点页面被编译
- [ ] 1.2 扩展 `.vitepress/theme/store.ts` 与 `.vitepress/theme/quiz.ts`，新增 `readingMode`（`guided` / `review`）、`quizMode`（`instant` / `exam`）持久化状态及题目 `origin`、`basis` 类型定义，确认兼容既有 `ehr:v1` 本地数据且构建无类型错误
- [ ] 1.3 升级 `scripts/validate.mjs`，将 `GuidedBlock`、`QuickCheck`、`SourceBadge`、`EconSupplyDemandLab` 加入组件白名单，并为 frontmatter 标记 `pilot: true` 的章节新增导学组件计数、文风排版检查（限制单段密集加粗与破折号滥用）及配套题库 `origin`/`basis` 必填校验；运行 `node scripts/validate.mjs` 验证现有 56 章全部通过

## 2. 双模式阅读与微互动组件开发

- [ ] 2.1 创建 `.vitepress/theme/components/GuidedBlock.vue` 与 `SourceBadge.vue`，升级 `ChapterProgress.vue` 增加“导学模式 / 背诵模式”切换控件，在 `.vitepress/theme/index.ts` 注册并完善 `custom.css` 浅色与深色样式，验证切换“背诵模式”时导学块自动收起且点击摘要条可单独展开
- [ ] 2.2 创建 `.vitepress/theme/components/QuickCheck.vue` 节内情境判断卡组件，实现点击选项即时展示对错、原因与依据且不写入全局错题本，在“背诵模式”下自动隐藏，并通过 `npm run build` 验证 SSR 水合无报错
- [ ] 2.3 创建 `.vitepress/theme/components/EconSupplyDemandLab.vue` 零依赖原生 SVG 交互沙盘，实现“供求点动/线动与最高限价/保护价格”及“需求价格弹性与总销售收入面积对比”双面板，验证场景按钮与价格滑块联动计算准确且适配移动端与深色模式
- [ ] 2.4 升级 `.vitepress/theme/components/Quiz.vue`，新增“逐题即时看解析 / 整卷交卷计分”切换，并在解析区展示题目 `origin` 来源标签与 `basis` 法规考纲依据，验证逐题核对与整卷提交下的计分及错题本收录移出逻辑均正确

## 3. 经济基础样板章（econ-02）重构与核验

- [ ] 3.1 对照 2026 版考试大纲与讲义考点基线重构 `01-economics-basics/01-economics/ch02-supply-demand.md`（添加 `pilot: true`），按四步阶梯写法融入生活消费与调价情境、`<SourceBadge>` 依据标注、`<QuickCheck>` 微互动卡及 `<EconSupplyDemandLab>` 可动图表，消除满屏黑体与套话，运行 `node scripts/validate.mjs --only econ-02` 验证通过
- [ ] 3.2 核验并扩充 `data/quizzes/econ-02.json`，纳入经 2026 大纲复核的历年真题高频考法（中点弧弹性计算、最高限价与保护价格后果、弹性与总销售收入关系等），为全部题目补齐 `origin` 与 `basis` 字段，运行 `node scripts/validate.mjs --only econ-02` 验证零报错

## 4. 人力实务样板章（hr-01）重构与核验

- [ ] 4.1 对照现行《劳动合同法》《劳动合同法实施条例》《工伤保险条例》《劳务派遣暂行规定》及 2025 年 9 月施行的《最高人民法院关于审理劳动争议案件适用法律问题的解释（二）》条文原文重构 `02-hr-management/01-policy/ch01-labor-contract.md`（添加 `pilot: true`），用连贯职场用工推演情境、具体法条 `<SourceBadge>` 与 `<QuickCheck>` 决策卡串联考点，运行 `node scripts/validate.mjs --only hr-01` 验证通过
- [ ] 4.2 核验并扩充 `data/quizzes/hr-01.json`，纳入经现行法条与 2026 新规复核的历年真题经典考法与综合案例题，全量补齐法条条款号 `basis` 与 `origin` 字段，并同步在 `templates/chapter-site.md` 与 `docs/methodology.md` 补充样板章双模式组件与依据标注规范，运行 `node scripts/validate.mjs --only hr-01` 验证零报错

## 5. 全站集成与构建验收

- [ ] 5.1 运行 `npm run check` 执行全站 56 章校验与 VitePress 生产构建，检查构建产物中不包含 `openspec/` 路由且中文搜索索引生成正常
