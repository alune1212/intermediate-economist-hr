# 学习站架构

这是一个部署在 GitHub Pages 子路径下的 VitePress 静态站。两科共 56 章，每章有 Markdown 讲义和独立的 JSON 题库。学习进度保存在当前浏览器。站点没有后端 API、账户、服务端缓存、环境变量配置或远端学习数据采集。

产品行为以 [OpenSpec 主规范](../../openspec/specs/) 为准。历史变更见 [归档](../../openspec/changes/archive/)，当前治理见[进度](progress.md)、[决策](decisions.md)和[任务池](backlog.md)。读者验证可用[试读记录](reading-trial.md)。本目录由构建排除。

## 模块与权威来源

| 职责 | 权威来源与调用接口 | 主要调用方 |
| --- | --- | --- |
| 科目、部分、章节、教材版次与推荐顺序 | `.vitepress/data/chapters.ts` 中的 `subjects`、`parts`、`chapters`、排序和科目、分组、章节路径函数 | VitePress 侧栏、目录、工作台、章节组件、内容和产物校验 |
| 学习内容与依据 | 两科 Markdown 讲义、`data/quizzes/` 中的题库、`04-cheat-sheets/` 的速查内容，更新规则见 [讲义与题库维护](content.md) | Markdown 编译、搜索、章节自测与错题重做 |
| 章节提问与复习 | `lessons.ts` 汇集 56 章开场、变式和迁移题，`recall.ts` 提供逐条速记问句。`study-markdown.ts` 编译节号、原始卡片和本节保存操作 | `LearningPrompt.vue`、`SectionFinish.vue`、`RecallCard.vue` |
| 模考与复盘 | `journal-data.ts` 校验手录分项和周记录，`journal.ts` 取本地实际数据汇总 | 练习、模考与周复盘 |
| 考试日期与计划 | `.vitepress/data/plan.ts` 提供默认目标、复习间隔和阶段。`calendar.ts` 计算自然日。`study.ts` 计算任务与阶段。`study-clock.ts` 发布客户端日期与倒计时 | 全局导航、工作台、章节进度、学习计划 |
| 作答与错题 | `quiz-core.ts` 定义题库结构、题号、拆题和单题计分。`quiz-session.ts` 提供一轮作答和判分操作。`mistake-identity.ts` 识别新旧错题键。`QuizOptions.vue` 与 `QuizExplanation.vue` 呈现两个作答模式的共同内容 | 题库读取、内容校验、`Quiz.vue`、`MistakeBook.vue`、存档解码、测验回归测试 |
| 题库读取 | `quiz.ts` 按章从静态资源请求 JSON。`mistake-quizzes.ts` 管理错题页的章节缓存、并发与重试 | `Quiz.vue`、`MistakeBook.vue` |
| 学习状态与存档 | `study-state.ts` 定义学习记录、偏好、默认值、最佳成绩和错题移出规则。`store.ts` 提供深只读快照与写入操作。`store-data.ts` 解析、迁移与合并完整记录 | 主题组件、备份导入导出、跨标签页同步 |
| 路由与页面壳层 | `config.mts` 设置站点、侧栏和浏览器主题色。`catalog.ts` 持有目录筛选与分享规则。`theme/index.ts` 注册全局课堂组件和路由钩子。`navigation.ts` 同步历史和锚点。`Layout.vue` 接入壳层与主题色同步 | Markdown 页面、VitePress 主题、目录与工作台链接 |
| 页面专属 UI | Markdown 宿主页局部导入 `HomeWorkbench`、`ChapterList`、`MistakeBook`、`StudyPlan`、`ProgressIO`。供需沙盘由主题异步加载 | 首页、两科总览、错题本、学习计划、供需章 |
| 语义样式与交互 | `tokens.css` 承载亮暗主题、字号、间距等令牌，`custom.css` 负责跨页样式。`dialog.ts` 管理原生模态框，`scrollable-tables.ts` 管理滚动区停靠点，`ManualTabs.vue` 管理手动激活选项卡 | 主题壳层、课堂、速查及进度备份 |
| Markdown 与搜索 | `study-markdown.ts` 注册标题锚点、速记卡与表格规则。`validate-chapter.mjs` 读取真实的 Markdown 组件与结构。`local-search-assets.ts` 输出等价 JSON 和 Gzip 索引并在压缩链路失败时回退 | 构建、讲义、VitePress 本地搜索 |
| 校验与发布 | `package.json` 定义 `npm run check`。`validate.mjs`、`npm test`、`verify-build.mjs` 分别检查内容、回归和产物。GitHub Actions 执行同一入口并发布站点 | 开发者、Pull Request 验证及 `main` 发布 |

## 依赖方向

箭头从调用方指向依赖。`test-architecture.mjs` 检查内容数据和纯规则的导入边界及运行时本地依赖环。产物审计独立观察启动入口、分包和 Markdown 渲染结果。

```mermaid
flowchart TD
  Pages[讲义 Markdown 与宿主页] --> UI[主题壳层与学习组件]
  UI --> Domain[学习计划与测验规则]
  UI --> Store[浏览器学习状态]
  UI --> Quiz[静态题库读取与错题页缓存]
  Domain --> Catalog[章节清单与计划数据]
  Quiz --> Bank[分章 JSON 静态资产]
  Quiz --> Domain
  Store --> Persistence[存档校验、迁移与合并]
  Store --> Browser[本地存储、跨标签锁与事件]
  Persistence --> Domain
  Build[VitePress 构建与搜索] --> Pages
  Build --> Catalog
  Verify[内容、类型、回归与产物门禁] --> Catalog
  Verify --> Bank
  Verify --> Build
```

## 状态所有权

| 状态 | 读写所有者与生命周期 | 兼容契约 |
| --- | --- | --- |
| 学习状态、节书签、答题证据、速记自评、加练、复习打卡、错题、章节成绩、模考和周记、考试日期与偏好 | `Layout.vue` 挂载后启动存档。`store.ts` 独占响应式存档写入，组件读深只读快照并通过操作更新。`store-data.ts` 管理解析和合并。浏览器 Web Locks 优先，IndexedDB 事务串行化为备用路径 | 保留 `ehr:v2`、`ehr:v1` 迁移、v1 备份、进度旧备份、导入与重置世代、旧错题键及存储失败后的备份与恢复 |
| 作答、判分、当前题和重做题单 | `Quiz.vue` 持有当前轮次，`quiz-session.ts` 执行写入规则，`MistakeBook.vue` 持有当前重做快照 | 两种作答视图共享本轮状态，每题每轮仅记录一次，跨标签页整份替换会结束旧轮次 |
| 到期清单与本次打卡可撤销视图 | 时钟由壳层启动。到期由 `study.ts` 派生，工作台保留本次操作对应的短生命周期标记 | D+2、D+7、D+21，按浏览器本地自然日比较 |
| 路由筛选、导航和页面锚点 | URL 查询和片段是跨页权威，`navigation.ts` 同步客户端，`ChapterList.vue` 持有人力实务的本地排序 | 支持链接分享、前进后退、VitePress 基路径以及 Markdown 锚点 |
| 展开、课堂快测、沙盘和速记卡 | 各课堂组件或原生控件就地管理。阅读模式来自学习存档 | 展开动作和随堂题作答只在当前页面生效。速记自评与开场题、到期题记录单独持久化 |
| 加载、错误与重试 | `Quiz.vue` 管理章节请求与取消，`mistake-quizzes.ts` 管理错题页请求。壳层报告存储错误，构建脚本以非零退出码阻止发布 | 保留题库按需加载及错误重试。局部失败保留成功章节的缓存，重做待故障恢复 |

## 历史约束

- `04142f0` 奠定精读与复习双模式。`53181ec` 保留本地搜索并优化索引与错题题库加载。`f6424e2` 增加键盘交互、速记卡和路由分包验证。`006628e` 补齐跨标签页存档、错题身份和成绩分母兼容。架构调整应核对此后的已有行为。
- 页面链接和旧错题键已经被浏览器数据及外部收藏持有。构建分包、原生对话框焦点、移动版表格溢出行为和 Markdown 结构都是可观察契约。
- `.node-version` 给出开发和 CI 的目标 Node 版本，`engines` 声明最低兼容版本。VitePress alpha、Vue、TypeScript 和 `vue-tsc` 的工作组合由锁文件固定。
- `design-spec.md`、方向稿、截图和历史 OpenSpec 描述当时的视觉和实现决策。现行样式以主题源码及现行规范为准。
