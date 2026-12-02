# 中级经济师（人力资源管理方向）系统学习站

基于 **VitePress** 的静态学习站，用于系统备考 **全国经济专业技术资格考试（中级）· 人力资源管理专业**。内容依据 **2026 版官方教材与 2026 年考试大纲**，目标考试为 2028 年 11 月。

- 📚 两科 **56 章原创讲义**：经济基础 6 部分 37 章，人力实务 3 部分 19 章（2026 版新结构）
- 📝 **章节自测**：单选、多选、案例不定项，按真实规则计分，附解析
- ✅ **进度追踪**：章节状态、D+2/D+7/D+21 间隔复习提醒、考试倒计时、阶段计划看板
- ❌ **错题本**：未满分自动收录。章节自测与错题重做均累计连对，重做答满分且累计连对至少 2 次时移出
- 🔎 **中文全文搜索**，以及公式、易混对比、法条数字速查页

## 本地运行

本地开发与 CI 使用 [.node-version](./.node-version) 指定的 Node.js 版本。校验脚本直接加载 TypeScript，最低支持版本由 [package.json](./package.json) 的 `engines.node` 声明。

```bash
npm ci
npm run dev       # 本地开发预览 http://localhost:5173/intermediate-economist-hr/
npm run typecheck # TypeScript 与 Vue 组件静态类型检查
npm test          # 运行回归单元测试
npm run check     # 全量门禁：内容校验 + 类型检查 + 单元测试 + 生产构建 + 产物烟雾验证
npm run preview   # 预览构建结果
```

## 部署到 GitHub Pages

1. 推送到 `main` 分支。拉取请求也会运行同一套 `npm run check` 门禁。
2. 在仓库 **Settings → Pages** 中，把 **Source** 设为 **GitHub Actions**。
3. `.github/workflows/ci.yml` 会在验证与构建通过后自动发布到 `https://<用户名>.github.io/intermediate-economist-hr/`。

## 考试科目总览

| 科目 | 时长 | 满分 / 合格线 | 题型 |
| --- | --- | --- | --- |
| 《经济基础知识》 | 90 分钟 | 140 / 84 | 单选 70 题 + 多选 35 题 |
| 《人力资源管理专业知识和实务》 | 90 分钟 | 140 / 84 | 单选 60 题 + 多选 20 题 + 案例分析 20 题 |

成绩两年滚动有效。

## 目录结构

```text
intermediate-economist-hr/
├── index.md                         # 站点首页（仪表盘）
├── 01-economics-basics/             # 科目一：经济基础（6 部分 37 章）
│   ├── 01-economics/ … 06-law/      # 每章一个 chXX-*.md
├── 02-hr-management/                # 科目二：人力实务（3 部分 19 章）
│   ├── 01-policy/                   # 第一部分 我国人力资源与社会保险政策（第 1–6 章）
│   ├── 02-theory/                   # 第二部分 人力资源管理专业理论（第 7–12 章）
│   └── 03-practice/                 # 第三部分 人力资源管理实务（第 13–19 章）
├── data/quizzes/                    # 每章自测题 JSON（hr-01.json …）
├── 03-practice/                     # 错题本、模考记录
├── 04-cheat-sheets/                 # 公式、易混对比、法条数字、教材版本变更记录
├── 05-logs/                         # 周复盘日志
├── docs/                            # 考试指南、学习计划、学习方法
├── templates/                       # 章节/错题/周复盘模板（不发布到站点）
├── scripts/validate.mjs             # 内容校验脚本
└── .vitepress/                      # 站点配置、章节清单、主题组件
```

## 维护

- 章节清单统一在 `.vitepress/data/chapters.ts` 中维护。
- 每年新教材发布后的更新流程见 [docs/methodology.md](./docs/methodology.md)。
- 模块边界、状态所有权与治理记录见[架构地图](./docs/architecture/README.md)。

> 讲义与自测题为原创整理，依据 2026 版官方教材与考试大纲；法条与数字请以正版教材为准。
