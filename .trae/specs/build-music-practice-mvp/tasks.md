# Tasks

- [x] Task 1: 初始化 Vite + React + TypeScript 工程与全局样式
  - [x] SubTask 1.1: 创建 `package.json`、`vite.config.ts`、`tsconfig.json`、`index.html`、`src/main.tsx`、`src/App.tsx`，配置 `dev` / `build` / `test` 脚本
  - [x] SubTask 1.2: 使用国内源（`https://registry.npmmirror.com`）安装 `react`、`react-dom`、`react-router-dom` 及开发依赖 `vite`、`@vitejs/plugin-react`、`typescript`、`vitest`、`@types/react`、`@types/react-dom`
  - [x] SubTask 1.3: 编写全局样式与设计变量（移动端优先、底部导航布局、响应式断点、无外部字体/图片依赖）
  - [x] SubTask 1.4: 确认 `npm run build` 可通过

- [x] Task 2: 实现纯 TS 乐理核心模块与单元测试
  - [x] SubTask 2.1: 定义核心类型 `src/core/types.ts`（音高、谱号、难度、模块、题目、作答结果等）
  - [x] SubTask 2.2: 实现 `src/core/notes.ts`（音名/唱名、八度、MIDI、常见变化音、格式化与解析）
  - [x] SubTask 2.3: 实现 `src/core/staff.ts`（高/低音谱号下音高的五线谱位置、加线计算）
  - [x] SubTask 2.4: 实现 `src/core/intervals.ts`（13 种音程定义、半音数、由根音与音程构造目标音并正确拼写、变化音范围约束）
  - [x] SubTask 2.5: 编写 Vitest 测试覆盖谱表位置、音名唱名转换、音程构造与半音数校验

- [x] Task 3: 实现题目生成与判分
  - [x] SubTask 3.1: 实现 `src/core/generator.ts` 的音符认读出题：按入门/进阶/挑战控制谱号、音域与变化音，生成 7 个不重复选项
  - [x] SubTask 3.2: 实现音程识别出题：按难度控制音程池、是否含变化音、谱面/键盘题型，生成对应选项池与打乱后的选项
  - [x] SubTask 3.3: 实现每轮 10 题的组卷与去重（避免同轮重复与连续相同题目）
  - [x] SubTask 3.4: 实现 `src/core/grading.ts` 判分与反馈文案数据（音名/唱名、音程名称、半音数、两音构成）
  - [x] SubTask 3.5: 编写测试验证各难度出题范围、答案与题目参数一致、同轮题目不重复

- [x] Task 4: 实现数据存储、错题本与统计逻辑
  - [x] SubTask 4.1: 定义 `PracticeRepository` 接口、数据结构（`schemaVersion`、`updatedAt`、`settings`、`mistakes`、`history`）及 `localStorage` 实现，另提供内存实现用于测试
  - [x] SubTask 4.2: 实现 `src/data/progress.ts`：记录答题、计算今日进度、累计题数、总正确率、各模块正确率、近 7 天练习量、连续打卡
  - [x] SubTask 4.3: 实现错题本逻辑：按模块+难度+题目签名去重写入、错误次数累计、答对移出、单条移除、按模块筛选
  - [x] SubTask 4.4: 编写测试覆盖刷新持久化、连续打卡跨天、错题去重与移出、历史记录上限 1000 条

- [x] Task 5: 实现通用 UI 组件与音频播放
  - [x] SubTask 5.1: 实现 `StaffNote` SVG 组件：高/低音谱号、符头、加线、升降号、单音与和声音程（二度横向错开）布局
  - [x] SubTask 5.2: 实现 `PianoKeyboard` 组件：绘制两个八度键盘并高亮指定琴键
  - [x] SubTask 5.3: 实现 Web Audio 音高播放模块（单音、先后两音、同时两音），首次用户交互后初始化，支持静音设置
  - [x] SubTask 5.4: 实现进度条、结果统计、错题列表等通用展示组件

- [x] Task 6: 实现首页与练习会话流程
  - [x] SubTask 6.1: 实现首页：今日目标进度、连续打卡、两个模块卡片与难度选择入口、错题本数量提示、设置（显示模式/声音开关/每日目标）
  - [x] SubTask 6.2: 实现练习页：进度显示、按题型渲染五线谱/键盘题干与选项、即时判分与反馈、解析展示、试听、下一题
  - [x] SubTask 6.3: 实现结算页与流程控制：正确率、答对题数、用时、错题列表、再练一组、重练本轮错题、返回首页；中途退出保留已答题记录
  - [x] SubTask 6.4: 接入路由（首页、练习、错题本、统计）与底部导航，练习页不显示导航

- [x] Task 7: 实现错题本页面
  - [x] SubTask 7.1: 错题列表展示（模块、题干预览/五线谱或键盘、正确答案、错误次数），支持按模块筛选
  - [x] SubTask 7.2: 支持单条移除与「重练错题」（最多 10 题组成一轮），重练结果回写错题本

- [x] Task 8: 实现统计页面
  - [x] SubTask 8.1: 展示累计题数、总正确率、连续打卡、各模块正确率
  - [x] SubTask 8.2: 展示近 7 天每日练习量柱状图（纯 CSS/SVG，无图表库依赖）

- [x] Task 9: 联调、响应式适配与验证
  - [x] SubTask 9.1: 检查 360px–1440px 宽度下各页面布局，无横向滚动、无遮挡
  - [x] SubTask 9.2: 运行 `npm test` 与 `npm run build` 并确保全部通过
  - [x] SubTask 9.3: 在浏览器中冒烟验证：音符认读完整一轮、音程识别完整一轮（含键盘题与试听）、错题本重练、统计刷新后保留

# Task Dependencies
- Task 2 依赖 Task 1
- Task 3 依赖 Task 2
- Task 4 依赖 Task 2（可与 Task 3 并行）
- Task 5 依赖 Task 1、Task 2
- Task 6 依赖 Task 3、Task 4、Task 5
- Task 7 依赖 Task 4、Task 5、Task 6
- Task 8 依赖 Task 4、Task 5
- Task 9 依赖 Task 6、Task 7、Task 8
