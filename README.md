# 乐理练习 Music Theory Practice

一个专注乐理基础训练的 Web 应用，包含「音符认读」「音程识别」「和弦识别」「音阶与调式」四个练习模块，支持看谱 / 听音两种练习方式、错题本、学习统计，以及邮箱账号登录与多端云同步。

- 在线体验：<https://yuellx.top>
- 源码仓库：<https://github.com/FRE-entropy/music-theory-practice>
- 反馈 QQ：2655998023

## 功能特性

- **音符认读**：高音 / 低音谱号，入门 / 进阶 / 挑战三档难度，含变化音与加线练习。
- **音程识别**：谱面与键盘两种题型，覆盖二度到八度、增四 / 减五度及变化音。
- **和弦识别**：大三 / 小三 / 减三 / 增三和弦与常见七和弦（大小七、大七、小七、半减七、减七），包含转位；谱面与键盘两种题型，听音模式支持同时播放与分解播放。
- **音阶与调式**：大调（伊奥尼亚）、自然小调（爱奥利亚）、和声小调、旋律小调、大调五声（宫）、小调五声（羽）、多利亚 / 弗里几亚 / 利底亚 / 混合利底亚 / 洛克里亚中古调式，以及和声大调、布鲁斯音阶、全音阶、半音阶、日本都节 / 琉球音阶；看谱展示完整上行音阶，听音统一上行播放，主音随机但不进入答案；自定义难度可选择任意音阶、谱号与是否含变化音主音。
- **看谱 / 听音模式**：首页一键切换，听音模式自动合并等音与三全音选项，避免歧义；所有听音题提供「标准音」按钮，可在设置中开启自动播放标准音。
- **完整练习闭环**：每轮 10 题、即时判分与解析、固定底部操作栏、轮次结算。
- **错题本**：自动收录错题，支持错题重练与移除。
- **学习统计**：今日进度圆环、连续打卡天数、最近 7 天趋势、分模块正确率。
- **个性化设置**：音名 / 唱名 / 两者显示、音效开关、自动播放标准音、每日目标、音程默认先后 / 同时播放。
- **账号与云同步**：邮箱密码注册登录；首次登录自动合并本机与云端记录，之后每次作答与设置变更防抖上传；支持多端实时同步与手动立即同步。
- **响应式界面**：适配手机与桌面浏览器，钢琴音色可离线播放。

## 技术栈

- [Vite 8](https://vite.dev/) + [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- [React Router 7](https://reactrouter.com/)
- [Vitest](https://vitest.dev/) 单元测试
- [Supabase](https://supabase.com/)（Auth + Postgres + Realtime）
- [Cloudflare Workers](https://workers.cloudflare.com/) 静态资源部署

## 本地运行

要求 Node.js 22 及以上。

```powershell
npm install
npm run dev      # 启动本地开发服务器
npm test         # 运行单元测试
npm run build    # 生产构建，产物在 dist/
npm run preview  # 预览构建产物
```

## 环境变量与云同步配置

应用在未配置 Supabase 时会自动降级为纯本地模式（数据保存在浏览器 localStorage），登录与同步入口会显示配置说明。

### 1. 环境变量

参考 [.env.example](.env.example)，在项目根目录创建 `.env`：

```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-publishable-key
```

生产构建使用仓库中的 [.env.production](.env.production)（Vite 的 production 模式会读取它）。如果你 Fork 了本项目，请替换成自己的 Supabase 项目配置。

> `VITE_SUPABASE_ANON_KEY` 使用的是 Supabase 的 publishable / anon key，设计上就是公开给浏览器端使用的；数据安全由数据库 RLS 策略保证。**切勿**把 `service_role` 密钥放进前端或提交到仓库。

### 2. 初始化数据库

在 Supabase 控制台的 SQL Editor 中执行 [supabase/schema.sql](supabase/schema.sql)，会创建 `practice_states` 表、开启 RLS、创建仅允许用户访问自己记录的策略、补充 `authenticated` 角色授权，并把表加入 Realtime 订阅。

### 3. 配置认证回调地址

在 Supabase 控制台 **Authentication → URL Configuration** 中：

- **Site URL**：填写线上访问地址，例如 `https://yuellx.top`
- **Redirect URLs**：添加 `https://yuellx.top/**`

默认开启邮箱验证（Confirm email）时，注册后需前往邮箱点击验证链接再登录；也可以在 **Authentication → Providers → Email** 中关闭。

## 部署到 Cloudflare Workers

项目已包含 [wrangler.jsonc](wrangler.jsonc)，将 `dist` 作为静态资源目录并开启单页应用路由回退。

1. 把仓库推送到 GitHub。
2. 在 Cloudflare 的 Worker 项目中连接 Git 仓库 `FRE-entropy/music-theory-practice`，生产分支选 `main`。
3. 构建配置：
   - 构建命令：`npm run build`
   - 部署命令：`npx wrangler deploy`
   - 确保「禁用构建」开关处于关闭状态
4. 推送到 `main` 后会自动重新构建部署；也可以在构建页面手动触发。

## 目录结构

```text
src/
  audio/       钢琴采样播放
  components/  通用 UI 组件与底部导航
  core/        乐理核心逻辑（音符、音程、和弦、音阶与调式、组卷、判分、听音）
  data/        状态类型、仓库、进度统计、本地与云端合并逻辑
  pages/       首页、练习页、错题本、统计、设置、账号页
  state/       AuthProvider 与 PracticeProvider
  sync/        Supabase 客户端、云端读写与实时订阅
  styles/      全局样式与设计变量
public/
  audio/piano/ 钢琴采样与署名说明
  sponsor.jpg  赞助收款码
supabase/
  schema.sql   云端表结构、RLS 策略与授权
```

## 赞助

如果这个项目对你有帮助，欢迎扫码请作者喝杯咖啡，或者推荐给身边正在学乐理的朋友。

<img src="public/sponsor.jpg" alt="赞助收款码" width="260" />

- 反馈 / 交流 QQ：**2655998023**
- 也欢迎在 GitHub 提 Issue 或 PR：<https://github.com/FRE-entropy/music-theory-practice>

## 致谢

- 钢琴音色来自 [Salamander Grand Piano](https://github.com/sfzinstruments/SalamanderGrandPiano)（Alexander Holm，CC BY 3.0），采样经 [Tone.js](https://tonejs.github.io/audio/salamander/) 分发，详见 [public/audio/piano/ATTRIBUTION.txt](public/audio/piano/ATTRIBUTION.txt)。
- 感谢所有使用、反馈与支持这个项目的朋友。

## License

[MIT](LICENSE)
