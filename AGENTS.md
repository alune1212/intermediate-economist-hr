# Repository Guidelines

## 项目结构

- `01-economics-basics/` 和 `02-hr-management/` 存放两科讲义。`03-practice/`、`04-cheat-sheets/`、`05-logs/` 和 `docs/` 分别存放练习、速查、复盘和学习指南。
- `.vitepress/theme/` 存放 Vue 组件、样式和学习逻辑，`.vitepress/data/chapters.ts` 集中维护章节清单。题库在 `data/quizzes/`，公开图片在 `public/images/`，校验和测试脚本在 `scripts/`。

## 本地开发与构建

- 使用 `.node-version` 指定的 Node.js 24，运行 `npm ci` 按锁文件安装依赖。
- `npm run dev` 启动热更新服务，访问 `http://localhost:5173/intermediate-economist-hr/`。
- `npm run build` 生成 `.vitepress/dist/`，随后用 `npm run preview` 预览构建结果。
- 提交前运行 `npm run check`，依次执行内容校验、`vue-tsc` 类型检查、单元测试、生产构建和产物验证，与 CI 一致。

## 代码与内容规范

- TypeScript、Vue 和 JSON 使用两个空格缩进。TypeScript 沿用单引号和无分号风格。Vue 组件文件使用 `PascalCase`，如 `ChapterProgress.vue`。
- 讲义按 `chXX-english-slug.md` 命名，结构参照 `templates/chapter-site.md`。调整章节时同步核对清单、讲义的 `id` 和同名题库，例如 `data/quizzes/hr-03.json`。
- 修改法条、数字或样板章题目时，按 `docs/methodology.md` 核对依据，并在对应的依据徽章或题库字段中标注。

## 测试

`npm test` 通过 Node.js 内置测试框架运行 `scripts/test-*.mjs`，覆盖自测计分、复习打卡和 Markdown 表格可访问性。修复缺陷时，在对应文件补回归用例。可用 `node --test scripts/test-quiz-session.mjs` 单独运行自测用例，或用 `npm run validate -- --only hr-03` 单独校验指定章节。

## 提交与拉取请求

提交标题沿用 `feat:`、`fix:`、`docs:` 或 `chore:`，后接简短中文说明，例如 `fix: 修复自测计分`。PR 面向 `main`，说明改动和验证结果，有关联议题时附链接，界面改动时附截图。
