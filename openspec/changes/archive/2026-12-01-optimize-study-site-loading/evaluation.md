# 加载优化验证与选型评估

## 页面启动依赖

对照基线提交 `fe0054f` 与本次变更，两次使用 Node.js 24.16.0 和同一份生产锁文件。读取各页生成的 HTML，以 `script[type="module"]` 和 `link[rel="modulepreload"]` 引用的本地 JS 为入口，用 Rollup `parseAst` 递归遍历静态 import 和重新导出，再按文件去重。每个文件用 Node.js `gzipSync(buffer, { level: 9 })` 压缩，表内汇总字节数换算为 KiB。动态加载的题库、搜索和路由预取单独核对。

汇总命令接收上述步骤得到的去重文件路径，输出总字节数。

```zsh
node -e 'const fs = require("node:fs"), zlib = require("node:zlib"); console.log(process.argv.slice(1).reduce((sum, file) => sum + zlib.gzipSync(fs.readFileSync(file), { level: 9 }).length, 0))' "${measure_files[@]}"
```

| 页面 | 基线静态启动 JS（KiB） | 本次静态启动 JS（KiB） | 本页额外异步 JS（KiB） |
| --- | ---: | ---: | ---: |
| 首页 | 105.8 | 103.4 | 0 |
| 人力实务第 1 章 | 114.1 | 102.3 | 0 |
| 经济基础第 2 章 | 114.4 | 102.6 | 5.0（沙盘） |

复审构建的公共主题分块由 59.5 KiB 降至 47.6 KiB。工作台实现仅出现在首页模块，沙盘实现单独成块，且只在供需章节挂载时请求。加上沙盘分块，经济基础第 2 章共约 107.6 KiB。表中的异步 JS 只统计本次拆出的组件，题库和搜索另计。

## 错题本与进度

题库仍从原始分章文件构建，改为通过带内容哈希的 JSON URL 读取。Fetch 可以在当前页面重新请求首次加载失败的资源，重做会话仍能保留。生产构建将 56 份题库独立输出，并在构建验收中核对每章资产。

Chrome 158 在正式子路径下测得，空错题本的题库请求从 **56 次降至 0 次**。导入两个章节的合成旧备份后请求 **2 次**，匹配 3 道有效题（含案例小题），可筛选并按章或全量重做。失败章显示错误提示，恢复网络后可重试。放行前一标签页变更前发出的旧请求后，概览继续显示最新记录。最后一题连续两次拿满分后移出错题本，本轮解析仍可查看。

集成验收复现了一处基线缺陷。首次从章节组件载入本地状态时，持久化监听会随该组件在站内换页时停止。已把监听绑定到应用生命周期并补回归测试。终版从讲义答错后站内跳转至错题本重做，连对次数写入本地，刷新后仍保留。三条代表路由均通过直接访问和站内往返验收，首页续读、讲义自测锚点、阅读模式和沙盘反馈正常。

复审确认，结果页与概览的开练入口共用当前筛选下的有效错题。最后一题移出后，结果页保留本轮解析并隐藏开练按钮。仍有适用题目时，可按 Enter 开启新一轮，焦点移至新题单提示。章节自测的整卷重开仍清除旧判分。以上场景均使用生产预览和合成进度验证。

## 中文全文搜索对照

2026 年 12 月 1 日，使用 `fe0054f` 同一生产内容快照。MiniSearch 取自冻结的 VitePress 1.6.4 构建。Pagefind 1.6.0 Extended 试验从该索引的文档路径反查同一提交 Markdown，由相同 VitePress Markdown 渲染器生成候选索引。两边共覆盖 70 个页面，包含 56 章、5 个速查页面、2 个科目目录、3 个练习页面、1 个复盘索引及 3 个指南。核对了现行索引的 1,852 个标题锚点都出现在用于候选索引的正文。候选生成了 70 个页面分片。首页工作台、404、导航和 OpenSpec 等内部资料不属于两边索引范围。两套预览都在子路径 `/intermediate-economist-hr/` 运行。[Pagefind 中文支持](https://pagefind.app/docs/multilingual/) · [索引构建](https://pagefind.app/docs/running-pagefind/) · [候选界面](https://pagefind.app/docs/search-ui/)

使用 Node.js 24.16.0 本地静态服务和 Chrome 158 无头桌面会话，视口 1440 × 900。每轮使用新浏览器上下文并禁用缓存，Pagefind 每轮独立启动 Chrome 进程，通过 DevTools 模拟 150 ms 延迟、500,000 B/s 下行、90,000 B/s 上行。触发器取得焦点后用 Enter 打开，搜索框就绪后输入整词，记录到首个可见可点击结果的时间。候选页面在激活时动态加载官方弹窗的 CSS、JS 和搜索实例，并等待初始化后输入。两者使用相同限速配置。下面字节数为首个可用结果时已发起的搜索资源压缩响应体总量，含界面、脚本、索引及候选的 Worker、WASM 和已请求的摘要，排除页面资源、外部字体和 HTTP 头。该值来自本地响应 Content-Length，不是该时刻浏览器已经接收到的字节数。

| 查询 | 引擎 | 搜索资源中位数（B） | 首个可用结果中位数及各轮（ms） | 有效轮数 |
| --- | --- | ---: | ---: | ---: |
| 劳动合同管理 | MiniSearch | 2,926,309 | 7,606（7581 / 7687 / 7606） | 3/3 |
| 劳动合同管理 | Pagefind | 412,162 | 1,920（1920） | 1/3 |
| 需求价格弹性 | MiniSearch | 2,926,309 | 7,643（7626 / 7643 / 7649） | 3/3 |
| 需求价格弹性 | Pagefind | 432,350 | 1,921（1987 / 1921 / 1909） | 3/3 |
| 工伤认定 | MiniSearch | 2,926,309 | 7,625（7625 / 7605 / 7633） | 3/3 |
| 工伤认定 | Pagefind | 359,332 | 1,666（1794 / 1623 / 1666） | 3/3 |

### 引擎排名与数据锚点

MiniSearch 记录浏览器界面显示的前三条小节结果。Pagefind 记录引擎返回的前三个页面，以及每个页面数据中首个带锚点的 `sub_results` 条目。锚点与冻结生产 HTML 逐项核对。Pagefind 界面实测链接和键盘跳转路径见下文。

**劳动合同管理 · MiniSearch**

- 法条数字速记 > 一、劳动合同管理与特殊用工（人力第 1 章） > 1.1 劳动合同订立、试用期与无固定期限合同，`04-cheat-sheets/legal-numbers#_1-1-劳动合同订立、试用期与无固定期限合同`（锚点存在）。
- 第 1 章 劳动合同管理与特殊用工 > 正文精讲 > 第二节 劳动合同解除与终止，`02-hr-management/01-policy/ch01-labor-contract#第二节-劳动合同解除与终止`（锚点存在）。
- 第 1 章 劳动合同管理与特殊用工，`02-hr-management/01-policy/ch01-labor-contract#第-1-章-劳动合同管理与特殊用工`（锚点存在）。

**劳动合同管理 · Pagefind**

以下排名由 Pagefind 官方 API 在 Node 中以 `zh-CN` 读取同一静态索引获得。

- 第 1 章 劳动合同管理与特殊用工 → 第 1 章 劳动合同管理与特殊用工，`02-hr-management/01-policy/ch01-labor-contract#第-1-章-劳动合同管理与特殊用工`（锚点存在）。
- 第 19 章 劳动关系 → 第 19 章 劳动关系，`02-hr-management/03-practice/ch19-labor-relations#第-19-章-劳动关系`（锚点存在）。
- 第 4 章 劳动争议调解仲裁 → 第 4 章 劳动争议调解仲裁，`02-hr-management/01-policy/ch04-labor-dispute#第-4-章-劳动争议调解仲裁`（锚点存在）。

**需求价格弹性 · MiniSearch**

- 第 2 章 市场需求、供给与均衡价格 > 正文精讲 > 第四节 弹性 > 第一本账：需求价格弹性与“大反小同”的总收入秘密，`01-economics-basics/01-economics/ch02-supply-demand#第一本账-需求价格弹性与-大反小同-的总收入秘密`（锚点存在）。
- 易混对比表 > 一、《经济基础知识》（18 张） > 第一部分 经济学基础（第 1–10 章） > 表 3：需求价格弹性与总销售收入关系（第 2 章），`04-cheat-sheets/comparison-tables#表-3-需求价格弹性与总销售收入关系-第-2-章`（锚点存在）。
- 第 2 章 市场需求、供给与均衡价格 > 正文精讲 > 第四节 弹性 > 第四本账：供给价格弹性（时间是首要因素），`01-economics-basics/01-economics/ch02-supply-demand#第四本账-供给价格弹性-时间是首要因素`（锚点存在）。

**需求价格弹性 · Pagefind**

以下排名取自浏览器内的 Pagefind 搜索实例数据。

- 第 2 章 市场需求、供给与均衡价格 → 第 2 章 市场需求、供给与均衡价格，`01-economics-basics/01-economics/ch02-supply-demand#第-2-章-市场需求、供给与均衡价格`（锚点存在）。
- 公式速查 → 1. 经济学基础，`04-cheat-sheets/formulas#_1-经济学基础`（锚点存在）。
- 第 10 章 劳动力市场理论及其应用 → 本章导读，`02-hr-management/02-theory/ch10-labor-market#本章导读`（锚点存在）。

**工伤认定 · MiniSearch**

- 易混对比表 > 二、《人力资源管理专业知识和实务》（18 张） > 第一部分 我国人力资源与社会保险政策（第 1–6 章） > 表 22：工伤认定（应当认定） vs 视同工伤 vs 不得认定（第 3 章），`04-cheat-sheets/comparison-tables#表-22-工伤认定-应当认定-vs-视同工伤-vs-不得认定-第-3-章`（锚点存在）。
- 第 3 章 社会保险体系 > 正文精讲 > 第三节 工伤保险 > 工伤认定程序、举证倒置与劳动能力鉴定，`02-hr-management/01-policy/ch03-social-insurance-system#工伤认定程序、举证倒置与劳动能力鉴定`（锚点存在）。
- 第 3 章 社会保险体系 > 正文精讲 > 第三节 工伤保险 > 工伤认定的“7 + 3 - 3”铁律与 2026 司法界定新尺子，`02-hr-management/01-policy/ch03-social-insurance-system#工伤认定的-7-3-3-铁律与-2026-司法界定新尺子`（锚点存在）。

**工伤认定 · Pagefind**

以下排名取自浏览器内的 Pagefind 搜索实例数据。

- 第 3 章 社会保险体系 → 本章导读，`02-hr-management/01-policy/ch03-social-insurance-system#本章导读`（锚点存在）。
- 第 1 章 劳动合同管理与特殊用工 → 本章导读，`02-hr-management/01-policy/ch01-labor-contract#本章导读`（锚点存在）。
- 第 5 章 法律责任与行政执法 → 本章导读，`02-hr-management/01-policy/ch05-legal-liability#本章导读`（锚点存在）。

### 浏览器捕获的 Pagefind 小节链接

每份浏览器快照最多保留界面中的前 15 条链接，部分样本只捕获了前三组中的一部分。下表摘录成功样本中真实渲染的可点击小节。实际键盘跳转路径另见下节。

| 查询 | 捕获的结果组 | 浏览器中可点击的小节 |
| --- | --- | --- |
| 劳动合同管理 | 第 2 组，第 19 章 劳动关系 | `02-hr-management/03-practice/ch19-labor-relations#什么是劳动关系-看清本质、主体与四大双面特征` |
| 需求价格弹性 | 第 1 组，第 2 章 市场需求、供给与均衡价格 | 首个可点击小节是 `01-economics-basics/01-economics/ch02-supply-demand#核心脉络`。同组也显示 `01-economics-basics/01-economics/ch02-supply-demand#第一本账-需求价格弹性与-大反小同-的总收入秘密`。 |
| 工伤认定 | 第 3 组，第 5 章 法律责任与行政执法 | `02-hr-management/01-policy/ch05-legal-liability#第四节-行政争议处理` |

### 键盘与候选风险

- MiniSearch「劳动合同管理」可用 Enter 从焦点触发器打开，Esc 关闭后焦点未回到触发器，⌘K 在该轮打开。方向键及 Enter 的最终地址为 `02-hr-management/01-policy/ch01-labor-contract#第二节-劳动合同解除与终止`（锚点存在）。
- MiniSearch「需求价格弹性」可用 Enter 从焦点触发器打开，Esc 关闭后焦点未回到触发器，⌘K 在该轮打开。方向键及 Enter 的最终地址为 `04-cheat-sheets/comparison-tables#表-3-需求价格弹性与总销售收入关系-第-2-章`（锚点存在）。
- MiniSearch「工伤认定」可用 Enter 从焦点触发器打开，Esc 关闭后焦点未回到触发器，⌘K 在该轮打开。方向键及 Enter 的最终地址为 `02-hr-management/01-policy/ch03-social-insurance-system#工伤认定程序、举证倒置与劳动能力鉴定`（锚点存在）。
- Pagefind「劳动合同管理」可用 Enter 从焦点触发器打开，Esc 恢复到触发器，⌘K 在该轮打开。方向键及 Enter 的最终地址为 `02-hr-management/01-policy/ch01-labor-contract`（页面顶部）。
- Pagefind「需求价格弹性」可用 Enter 从焦点触发器打开，Esc 恢复到触发器，⌘K 在该轮未可靠重开。方向键及 Enter 的最终地址为 `01-economics-basics/01-economics/ch02-supply-demand`（页面顶部）。
- Pagefind「工伤认定」可用 Enter 从焦点触发器打开，Esc 恢复到触发器，⌘K 在该轮未可靠重开。方向键及 Enter 的最终地址为 `02-hr-management/01-policy/ch03-social-insurance-system#工伤认定的-7-3-3-铁律与-2026-司法界定新尺子`（锚点存在）。

- 候选首次使用时需要显式设置 `base-url`，且索引只保存站点内相对路径。用带基路径的索引地址叠加组件的基路径会产生双重前缀。
- 早期试跑在搜索框初现时交付整词，出现过输入保留但词索引未启动。正式测量等待实例初始化并计入等待时间。「劳动合同管理」的三次独立冷启动中有两次在 13 秒内未显示结果，未完成的首结果不参与中位数。另一次前置调试有 1,993 ms 的有效样本，未并入正式组。候选的成功轮显著缩短加载，但该结果不可视作已消除冷启动可靠性问题。

建议维持现行生产搜索。Pagefind 有明显的冷缓存资源优势，正式替换前应确保候选面向 Pages 的配置、快速输入、键盘和小节排序达到现有学习流程的要求。

## 构建工具兼容性

2026-12-01 核对 npm 官方标签，VitePress 稳定版为 `1.6.4`，声明 Vite `^5.4.14`。预发布版 `2.0.0-alpha.21` 声明 Vite `^8.3.4`，此次隔离安装实际解析到 **Vite 8.4.0** 和 **@vitejs/plugin-vue 6.0.11**。Vite 8.4 仍获常规补丁，Vite 5 已超出官方支持范围。[Vite 支持政策](https://vite.dev/releases) · [VitePress 1.6.4 依赖](https://github.com/vuejs/vitepress/blob/v1.6.4/package.json) · [VitePress 2.0.0-alpha.21 依赖](https://github.com/vuejs/vitepress/blob/v2.0.0-alpha.21/package.json)

从 `fe0054f` 导出临时副本，随后覆盖本次前端源码和测试改动。复审用 Node.js **24.16.0** 与精确锁定的 VitePress 候选运行 `npm run check`，内容校验、类型检查、13 个测试、生产构建和产物校验均通过。产物含 11 个核心页、56 章讲义与各章独立题库，搜索 Gzip 和 JSON 双资产解压内容一致。

Chrome 158 在 1440 像素和 375 像素视口均能从正式基路径直达讲义的 `#自测题`，并经首页工作台原地导航到推荐章节的自测小节。桌面顶栏和移动菜单的倒计时均可见。用「劳动合同管理」搜索时默认请求 `search-index.*.bin`，禁用 `DecompressionStream` 后请求 `search-index.*.json`，两次均返回 200，并能用方向键和回车跳到第 1 章「劳动合同解除与终止」小节。本轮采用本地生产预览，浏览器覆盖为桌面 Chrome 和窄屏模拟。

当前候选的主要采用约束是预发布状态。建议生产继续使用当前稳定版，在上游提供依赖受维护 Vite 的稳定版时，以其精确版本重新运行构建与浏览器回归。候选构建同时提示未来的 Vite 原生配置加载器不接受 `.vitepress/config.mts` 对 `./data/chapters` 和 `./local-search-assets` 的无后缀导入。后续试升时可补齐 `.ts` 后缀，并验证原生加载器。隔离安装的依赖只存在于试验目录。

## 集成验收

- Node.js 24.16.0 下 `npm run check` 通过，包括 56 章和 802 个可作答单元的内容校验、类型检查、13 个测试、生产构建和产物验收。产物含 11 个核心页、56 章讲义和独立题库，以及内容一致的搜索 Gzip 和 JSON 资源。
- `openspec validate optimize-study-site-loading --strict` 与 `git diff --check` 均通过。生产锁文件与发布工作流沿用原版本，Pagefind 和 VitePress 候选仅在临时目录安装。
