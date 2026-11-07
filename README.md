# 理想主义者的自留地 · Smartisan Blog

一个向 Smartisan OS、锤子科技与工业设计黄金时代致敬的个人博客。深色拟物界面、细红线分隔、机械开关、滚花旋钮、便签长图、火漆落款、九宫格文集，以及对 1px 对齐的偏执——所有交互都在浏览器里真实可点、可听。

> “圆滑当道时代的锐利异类。”

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fsjdjayjj%2Fsmartisan-blog&project-name=smartisan-blog&repository-name=smartisan-blog&env=GITHUB_OAUTH_CLIENT_ID,GITHUB_OAUTH_CLIENT_SECRET,AUTH_SECRET,ADMIN_GITHUB_LOGINS,SITE_URL,BLOG_REPO,BLOG_GITHUB_TOKEN,BLOG_BRANCH,BLOG_POSTS_DIR,BLOG_NOTES_DIR,R2_ACCOUNT_ID,R2_ACCESS_KEY_ID,R2_SECRET_ACCESS_KEY,R2_BUCKET,R2_PUBLIC_BASE_URL,CF_KV_NAMESPACE_ID,CF_API_TOKEN)

一键部署会自动 Fork 仓库并逐项询问环境变量。**站点凭据（GitHub OAuth、内容仓、R2）只从环境变量读取；第三方 AI Key 例外——加密存储在 Cloudflare KV，由工坊设置页维护，绝不以明文落盘或进入代码。**

> **内容不在本仓库**：文章与便签存放在独立的私有内容仓，通过 `BLOG_REPO`、`BLOG_GITHUB_TOKEN`、`BLOG_BRANCH` 以及 `BLOG_POSTS_DIR`、`BLOG_NOTES_DIR` 读取；本仓库只保留 `_example.mdoc` 示例文件。Fork 后请自建内容仓并配置上述变量；未配置时站点回退读取 `src/content` 下的示例内容。`src/content/` 下的全部内容仅作为示例文件存在，不受任何使用限制，可自由取用、修改或删除，详见 [CONTENT-LICENSE.md](CONTENT-LICENSE.md)。

---

## 一、设计语言

整套视觉系统围绕“物理质感”构建，而非单纯的暗色主题：

| 元素 | 表现 |
| --- | --- |
| 卡片 `.st-card` | 多层内阴影模拟顶部高光与底部投影，悬停时高光增强、卡片轻微上浮 |
| 凹槽 `.st-well` | 反向内阴影，形成“嵌入面板”的凹陷感 |
| 按钮 `.st-btn` | 双层描边 + 按压位移，模拟机械按键的行程 |
| 细红线 | 头部与弹窗分割线使用红色渐变 + 发光，取自 Smartisan OS 的标志性红线 |
| 便签纸 `.st-note-paper` | 深色纸面 + 横向格线 + 顶部金属夹扣，落款处压一枚火漆正印 |
| 主题拨杆 `.theme-rocker` | 两档物理拨杆，选中档位带渐变与内阴影 |
| 旋钮 `.dial-knurl` | `repeating-conic-gradient` 生成的金属滚花纹理，可随播放状态旋转 |
| 小号朱印 `.st-seal` | 红描边 + 微旋转，用于 11px 级角标与“查无此页”这类状态戳记 |
| 火漆正印 `.wax-seal` | 不规则蜡体、隆起蜡沿、底部蜡泪、凹刻文字，用于正式落款（见下节） |

字体分工：

- `--font-serif`：Noto Serif SC / Playfair Display —— 标题、正文、引语
- `--font-sans`：Roboto / PingFang SC —— 界面文案
- `--font-mono`：Roboto Mono —— 日期、编号、状态、元信息

Noto Serif SC 走自托管子集（见 [fonts.css](src/app/fonts.css)）：`core`（首屏用字，首页只命中这一片）、`mid`（站点其余用字，现有文章最多命中 core + mid）、`tail-l1` / `tail-l2`（GB2312 一级 3755 字 / 二级 3008 字中尚未覆盖的生僻字），每片独立 `unicode-range`，浏览器只拉取命中的文件。

子集由 `npm run fonts:subset` 一次生成：字符来源 = 线上站点用字（首页 + sitemap 里的全部文章 + `src` 源码文案）+ GB2312 常用汉字表（`TextDecoder('gb18030')` 解码码位生成，可复现），脚本末尾会断言所有站点用字都被某个分片覆盖。产物随仓库提交，**日常开发与构建不需要重跑**；只有新增文章、想追最新用字时才重跑（需要能访问线上站点）。

所有色值、字体、阴影都定义在 [globals.css](src/app/globals.css) 的 `@theme` 块中（Tailwind CSS v4 语法），改一处即可全站生效。

### 火漆正印

便签落款与长图右下角压的是同一枚火漆印，不是一张贴图：

| 形制 | 尺寸 | 使用场景 |
| --- | --- | --- |
| L 正印 | 84px | 首页置顶便签落款、导出长图（96px） |
| M 小印 | 56px | 便签弹窗落款 |
| S 朱印 | ≤24px | 导航角标、登录页、404、编辑器空态 —— 仍用 `.st-seal` |

压印文字低于 14px（约等于印章缩到 24px 以下）时不启用火漆：蜡质纹理与凹凸光影会把字糊掉，这时退回扁平朱印反而更清楚。

实现上有三条硬约定：

1. **几何是常量**。轮廓由 24 个极坐标点 + 二次贝塞尔平滑成的不规则毛边构成，写在 [waxSeal.ts](src/lib/waxSeal.ts)，**不做随机扰动**——同一枚印章在任何界面、任何位置形态完全一致，随机会让它退化成装饰花纹。
2. **一份几何两处渲染**。[WaxSeal.tsx](src/components/WaxSeal.tsx) 画 SVG，[waxSealCanvas.ts](src/lib/waxSealCanvas.ts) 把它画进长图 Canvas，两者共用点集与压印文字排版，所以页面与导出的 PNG 不会长得不一样。
3. **只有既有色阶**。蜡体只用 `#d4232a` / `#ea353c` / `#7f1d1d`，厚度与受光靠黑、白透明度叠加，不引入新色值；光源统一左上 45°，与 `.st-card` 的顶部内高光同向。

印章本体不承担交互，永不 hover 高亮；入场只有一次 `sealPress`（1.06 → 1，0.26s），并在 `prefers-reduced-motion` 下关闭。纯装饰时 `aria-hidden`，需要被读屏时传 `label`。

---

## 二、交互功能

- **点击音效**：全局常开，没有静音入口；用 Web Audio API 实时合成机械“咔哒”声。
- **全局点击音**：`SoundEffects` 通过事件委托监听 `.st-btn` 与 `.category-btn`，每次点击播放不同频率的短促机械声。
- **分类筛选**：全部 / 产品美学 / 系统折腾 / 思考与架构，即时过滤九宫格，按钮带按压反馈。
- **文章阅读**：服务端 Markdoc 渲染独立页（`/post/[slug]`），首页弹窗按需加载同一份 AST 并在客户端渲染（支持图片与 `<video>` / `<audio>` 原生媒体标签）；支持 `Esc`、点击遮罩、右上角按钮三种关闭方式，打开时锁定页面滚动。
- **阅读辅助**：弹窗内提供目录（TOC，锚点偏移随字体加载重算）、阅读位置记忆、游标卡尺式的字号 / 行距调节、上下篇跳转，以及 `navigator.share` 分享；`?post=slug` 可直接深链到某篇文章。
- **便签长图**：置顶便签可展开为“锤子便签”风格弹窗，一键复制纯文本到剪贴板并弹出 Toast；“导出便签长图 PNG”用 Canvas 直绘 750px 长图（不依赖 DOM 截图库，避免字体加载与跨域图片的不确定性）。
- **阅读进度与回顶**：顶部细红线随滚动伸长；右下角水平仪浮标可一键回顶。
- **灵感胶囊**：仅作者可见的悬浮入口（`canEdit` 包裹），可把闪念转成便签草稿；胶囊按登录账号写入 Cloudflare KV（`ideas:v1:<login>`），桌面端与手机端同账号共享，首次加载会把本机旧 `localStorage` 数据按 ID 幂等合并迁移。
- **桌面模块**：与九宫格共用同一套列宽与间距，一行三张等高卡片——时钟（SSR 输出 `--:--`，挂载后校时，秒针角度累加不回甩）、天气（浏览器定位后按坐标向 `/api/weather` 取数、缓存 15 分钟；拒绝授权或超时回落深圳；城市名由 BigDataCloud 反查；仍失败则降级为「天气暂不可用」）、音乐（R2 自托管、原生 `<audio>`、曲目由工坊 `/account/music` 写入 KV，为空时显示空态）。
- **Toast 通知**：右下角滑入，带金色描边，自动消失。
- **动效克制**：只用 `fadeIn` / `scaleUp` / `riseIn` / `sealPress` 与旋转，且完整支持 `prefers-reduced-motion`。

> 浏览器自动播放策略要求音频必须由用户手势触发，因此所有声音都在点击后初始化 `AudioContext`。

---

## 三、技术栈

- **框架**：Next.js 16.4（App Router + Turbopack + Cache Components）
- **UI**：React 19.3、Tailwind CSS v4（`@theme` 设计令牌）
- **内容**：GitHub 仓库 Contents API 读写（回退本地 `.mdoc` 文件），Markdoc 解析
- **认证**：GitHub OAuth + HMAC 签名 HttpOnly Cookie（无第三方鉴权依赖）
- **媒体**：Cloudflare R2（S3 兼容 API + 手写 AWS SigV4 签名）
- **图标**：lucide-react
- **字体**：自托管 woff2（Noto Serif SC 站点用字 + GB2312 子集 / Playfair Display / Roboto / Roboto Mono）
- **类型**：TypeScript 5

---

## 四、快速开始

要求 Node.js 20.9 以上（`.nvmrc` 默认 24）。

```bash
npm install
npm run dev
```

打开 <http://localhost:3000>。

生产构建与本地预览：

```bash
npm run build
npm run start
```

其他脚本：

```bash
npm run lint
npx tsc --noEmit      # 克隆后请先 npm run build：next-env.d.ts 由构建生成，且未入库
```

CI（GitHub Actions）在每次 push / PR 时依次执行 `npm run build` → `npx tsc --noEmit` → `npm run lint`。CI 不配置内容仓凭据，构建走本地 `src/content` 回退路径。

---

## 五、目录结构

```
.
├── .env.example                 # 全部环境变量示例（复制为 .env.local）
├── .nvmrc                       # Node 版本（CI 与本地一致）
├── LICENSE                      # MIT
├── keystatic.config.ts          # Keystatic 内容模型（可选后台）
├── next.config.ts               # Cache Components / Turbopack / 文件追踪配置
├── src
│   ├── proxy.ts                 # 请求代理（内容加载与鉴权入口）
│   ├── app
│   │   ├── globals.css          # 设计令牌 + 拟物组件样式 + 动效
│   │   ├── layout.tsx           # 字体、metadata、全局壳层
│   │   ├── page.tsx             # 首页（RSC）：loadPosts() → 组装各区块
│   │   ├── not-found.tsx        # 404 页
│   │   ├── login/page.tsx       # 作者入口 / GitHub 登录
│   │   ├── account
│   │   │   ├── page.tsx         # 用户中心：状态凹槽 + 文章管理
│   │   │   ├── editor/page.tsx  # 文章编辑器（新增 / 编辑）
│   │   │   ├── settings/page.tsx # AI 供应商设置（Key 加密写入 KV）
│   │   │   ├── music/page.tsx   # 歌单管理（KV 存取 + R2 音频上传）
│   │   │   └── notes/editor/page.tsx  # 便签编辑器（新增 / 编辑 / 删除）
│   │   ├── api
│   │   │   ├── auth/github/...  # OAuth 授权跳转与回调
│   │   │   ├── auth/signout     # 退出登录
│   │   │   ├── avatar           # 头像代理兜底
│   │   │   ├── posts            # 文章保存 / 删除（写回仓库）
│   │   │   ├── notes            # 便签保存 / 删除（写回仓库）
│   │   │   ├── upload           # 媒体上传到 R2
│   │   │   ├── ideas            # 灵感胶囊读写 / 合并迁移（KV，按账号隔离）
│   │   │   ├── music            # 歌单读取 / 整份保存（KV）
│   │   │   ├── weather          # 天气取数（lat/lon → Open-Meteo，15 分钟缓存）
│   │   │   ├── settings/ai      # AI 供应商配置（GET/PUT/DELETE + 连通性测试）
│   │   │   ├── ai/chat          # 摘要生成的流式转发（OpenAI-compatible）
│   │   │   └── keystatic/...    # Keystatic API 路由（可选）
│   │   ├── keystatic/...        # Keystatic 管理后台（可选）
│   │   ├── robots.ts            # robots.txt
│   │   ├── sitemap.ts           # sitemap.xml
│   │   ├── feed.xml/route.ts    # RSS 订阅（含 content:encoded 全文）
│   │   ├── post/[slug]/page.tsx # 文章独立页（SSR、JSON-LD、metadata）
│   │   ├── post/[slug]/opengraph-image.tsx  # 逐篇分享图（缺字时回退根图）
│   │   └── opengraph-image.tsx  # 默认社交分享图
│   ├── components
│   │   ├── Navbar.tsx           # 细红线头部、导航、触感开关、工坊入口
│   │   ├── Hero.tsx             # 个人卡片、统计凹槽
│   │   ├── FeaturedNote.tsx     # 置顶便签卡片（含火漆正印落款）
│   │   ├── ArticleGrid.tsx      # 九宫格、分类筛选、文章阅读弹窗
│   │   ├── ArticleBody.tsx      # 正文壳层（标题 / 元信息 / TOC / 正文）
│   │   ├── PostReader.tsx       # 独立页阅读器（字号、阅读灯、回顶）
│   │   ├── MarkdocContent.tsx   # Markdoc AST → React 的轻量渲染器
│   │   ├── gadgets
│   │   │   ├── GadgetDeck.tsx     # 桌面模块容器（与九宫格同一 grid）
│   │   │   ├── GadgetPanel.tsx    # 三张卡共用的外壳
│   │   │   ├── ClockPanel.tsx     # 时钟（SSR 占位 + 挂载后校时）
│   │   │   ├── WeatherPanel.tsx   # 天气（浏览器定位 + 兜底城市 + 失败降级）
│   │   │   └── MusicPanel.tsx     # 音乐（R2 自托管 + 服务端传入歌单 + 空态）
│   │   ├── NoteModal.tsx        # 便签弹窗、复制正文、导出长图
│   │   ├── WaxSeal.tsx          # 火漆正印（SVG，L/M 两档）
│   │   ├── IdeaPills.tsx        # 灵感胶囊（仅作者，可转草稿）
│   │   ├── ReadingProgress.tsx  # 顶部细红线阅读进度
│   │   ├── LevelBubble.tsx      # 水平仪回顶浮标
│   │   ├── FlipCounter.tsx      # 古典翻页钟数字
│   │   ├── UserAvatar.tsx       # 头像（加载失败回退首字）
│   │   ├── Toast.tsx            # 全局 Toast
│   │   ├── SoundEffects.tsx     # 全局点击音（事件委托）
│   │   └── account
│   │       ├── AccountHeader.tsx  # 后台头部（账号 / 退出）
│   │       ├── EditorToolbar.tsx  # Markdown 工具栏
│   │       ├── SmartisanFields.tsx # 文章 / 便签共用的元信息字段
│   │       ├── PostEditor.tsx     # 分屏编辑器 + 实时预览 + 媒体弹窗
│   │       ├── AiSettings.tsx     # AI 供应商表单（多 provider / 掩码 / 测试）
│   │       ├── MusicManager.tsx   # 歌单编辑器（排序 / 上传 / 试听 / 整份保存）
│   │       └── NoteEditor.tsx     # 便签编辑器（单屏）
│   ├── lib
│   │   ├── auth.ts              # OAuth、白名单、HMAC 会话 Cookie
│   │   ├── ai-config-store.ts   # AI Key 加解密存取（AES-256-GCM，KV 读写走 kv.ts）
│   │   ├── kv.ts                # Cloudflare KV REST 通用读写（AI 配置、歌单与胶囊共用）
│   │   ├── ideas.ts             # 灵感胶囊模型、校验、按账号 KV 存取与本地开发兜底
│   │   ├── github.ts            # 文章读写、frontmatter、Markdoc 转换
│   │   ├── post-source.ts       # 内容源选择（GitHub 仓库 / 本地回退）
│   │   ├── headings.ts          # 正文标题提取与锚点 id
│   │   ├── notes.ts             # 便签读写、分享文本、默认值
│   │   ├── noteImage.ts         # 便签长图的 Canvas 直绘（750px PNG）
│   │   ├── waxSeal.ts           # 火漆印几何与压印文字排版（SVG / Canvas 共用）
│   │   ├── waxSealCanvas.ts     # 火漆印在长图里的绘制
│   │   ├── r2.ts                # R2 SigV4 上传
│   │   ├── audio.ts             # AudioContext 与点击音合成（playMechanicalClick）
│   │   ├── music.ts             # 歌单模型、校验、KV 优先读取与静态默认值兜底
│   │   ├── weather.ts           # 兜底城市、坐标归一化与 Open-Meteo 15 分钟缓存取数
│   │   ├── clipboard.ts         # 复制兜底（Clipboard API → execCommand）
│   │   ├── bus.ts               # 轻量事件总线（打开便签 / 弹出 Toast）
│   │   ├── seo.ts               # 站点绝对地址、日期、JSON-LD 拼装
│   │   ├── og-font-coverage.json # 分享图字体的码点覆盖区间
│   │   ├── avatar.ts            # 头像地址整理
│   │   └── site.ts              # 站点文案、导航项、分类元信息、桌面模块默认城市
│   ├── content/posts/*.mdoc    # 示例文章（Markdoc，可自由修改或删除）
│   └── content/notes/*.mdoc    # 示例便签（与文章同构，可自由修改或删除）
```

---

## 六、内容管理

### 1. 数据源优先级

内容和便签各有一个读写层，规则一致：

1. 配置了 `BLOG_REPO` + `BLOG_GITHUB_TOKEN`：通过 GitHub Contents API 读写内容仓中的文章（[github.ts](src/lib/github.ts)）与便签（[notes.ts](src/lib/notes.ts)），后台保存 / 删除会直接生成 commit；目录默认 `src/content/posts` / `src/content/notes`，可用 `BLOG_POSTS_DIR` / `BLOG_NOTES_DIR` 覆盖；
2. 未配置：回退读取本地 `src/content/`，只有本地开发环境可写。

首页 [page.tsx](src/app/page.tsx) 调用 `loadPosts()` / `loadNotes()`，把纯 JSON 的 Markdoc AST 交给 `ArticleGrid` 与 `FeaturedNote`。因此后台新增的文章与本地文章走完全相同的渲染链路，无需改任何组件。

### 2. 文章格式

文件由 YAML frontmatter + Markdoc 正文组成：

| 字段 | 说明 |
| --- | --- |
| `title` | 文章标题 |
| `date` | 发布日期，首页按此倒序排序 |
| `category` | `thinking` / `system` / `aesthetic`，对应三个分类筛选 |
| `summary` | 卡片摘要，建议 1–2 句 |
| 正文 | Markdoc，支持标题、列表、引用、代码块、图片、表格，以及 `<video>` / `<audio>` 原生媒体标签 |

### 3. 数据流细节

1. 读取文件后解析 frontmatter，正文交给 `Markdoc.parse()`；
2. 用 `JSON.parse(JSON.stringify(...))` 做一次序列化往返，把 Markdoc 的 `Node` 类实例变成纯对象 —— **直接传类实例跨 RSC 边界会触发 “Only plain objects … can be passed to Client Components”**；
3. 统计正文字数估算阅读时长；
4. 独立页由服务端直接渲染 `/post/[slug]`；首页弹窗按需拉取同一份 AST，在客户端交给 `MarkdocContent` 递归渲染。

> Keystatic 的 `DocumentRenderer` 期望文本在 `text` 字段，而 Markdoc AST 把文本放在 `attributes.content`。两者并不兼容，所以项目内实现了轻量渲染器 [MarkdocContent.tsx](src/components/MarkdocContent.tsx)。

### 4. 可选：Keystatic 后台

开发模式下仍可访问 <http://localhost:3000/keystatic>，用图形界面直接改本地 `.mdoc` 文件。线上以「作者工坊」为准，两者共享同一份文件格式。

### 5. 修改站点文案

导航项、引语、分类徽章等站点文案集中在 [site.ts](src/lib/site.ts)，改文案不需要碰 JSX；头像旁的统计由 `page.tsx` 按真实文章 / 便签数量与最早内容日期计算，不写死。

---

## 七、作者工坊：GitHub 登录与后台编辑器

### 1. 登录与权限

- 入口：导航栏右侧「工坊」，或直接访问 `/account`。
- 流程：`/api/auth/github` → GitHub 授权页 → `/api/auth/github/callback` → 校验 `state` → 换取 access token → 读取 GitHub 资料 → 白名单校验 → 写入 HMAC 签名的 HttpOnly Cookie（7 天）。
- 白名单：`ADMIN_GITHUB_LOGINS`，逗号分隔，不区分大小写；非白名单账号会回到 `/login?error=not_allowed`。
- OAuth access token 只用于读取身份，**不落盘、不写入 Cookie**；文章写入使用独立的 `BLOG_GITHUB_TOKEN`。

### 2. 后台功能

| 路由 | 功能 |
| --- | --- |
| `/account` | 用户卡片、文章总数、内容源与 R2 状态、文章列表 |
| `/account/editor` | 新增文章；Markdown 源码 + 实时预览分屏 |
| `/account/editor?slug=xxx` | 编辑既有文章；支持删除（生成删除 commit） |
| `/account/notes/editor` | 新增便签；支持删除（生成删除 commit） |
| `/account/settings` | AI 供应商配置：多 Key、默认项、连通性测试（未配置 KV 时入口隐藏） |
| `/account/music` | 歌单管理：新增 / 上传 / 排序 / 试听 / 整份保存到 KV |

编辑器能力：

- 工具栏：H1 / H2、加粗、行内代码、无序 / 有序列表、引用、分隔线、插入媒体；
- 实时预览：左写右看，Markdoc 即时排版；
- 快捷键：`Ctrl/Cmd + S` 保存；
- 未保存提示：页面顶部 `UNSAVED` 标记 + 关闭页面前的浏览器确认；
- 媒体：上传至 R2，或直接粘贴外部链接，按图片 / 视频 / 文件生成对应 Markdown；
- 摘要：调用已配置的 AI 供应商生成摘要，先进入预览，点「采用」才写入摘要字段，正文不受影响。

### 3. Cloudflare R2 媒体

[r2.ts](src/lib/r2.ts) 手写 AWS SigV4 签名，不依赖 AWS SDK：

- 对象路径：`blog/{yyyy}/{mm}/{随机串}-{文件名}`；
- 上传流程：`POST /api/upload` 只签发 15 分钟有效的预签名 PUT 地址，文件由浏览器**直连 R2** 上传（见 [upload-client.ts](src/lib/upload-client.ts)）；这样绕开 Vercel 函数 4.5MB 的请求体上限，60MB 音频才真正传得上去；
- 上传后返回 `${R2_PUBLIC_BASE_URL}/blog/...`，写入 Markdown / 歌单；
- 单文件上限 60MB，允许 `image/*`、`video/*`、`audio/*`、`application/pdf`；
- 未配置 R2 时上传接口返回 503，但编辑器仍可粘贴外部链接。

**R2 桶必须配置 CORS**（浏览器直传是跨域 PUT）：Cloudflare Dashboard → R2 → 目标桶 → Settings → CORS Policy：

- Allowed Origins：站点域名（本地调试再加 `http://localhost:3000`）；
- Allowed Methods：`PUT`；
- Allowed Headers：`Content-Type`。

没配 CORS 时上传会失败并提示「浏览器直连 R2 失败」，控制台里是 CORS 预检被拒。

#### 桌面模块歌单（工坊界面 + KV + R2）

**1. 在哪里管理**：登录 `${SITE_URL}/account` → 工坊头部的「歌单管理」，进入 `/account/music`。新增、上传、排序、编辑、删除、试听都在界面上完成，点「保存歌单」整份提交，不需要改代码。

- 存储：Cloudflare KV 单键 `music-playlist:v1`，整份歌单存一条记录；账号 ID 复用 `R2_ACCOUNT_ID`，命名空间与令牌复用 `CF_KV_NAMESPACE_ID` / `CF_API_TOKEN`，**不需要新增环境变量**。
- 兜底：[music.ts](src/lib/music.ts) 的 `defaultMusicTracks`（静态空列表）。KV 未配置、无数据或读取失败时首页回落到它并显示空态，绝不报错。
- 缓存：首页 `loadMusicTracks()` 带 `'use cache'` + 缓存标签 `music` + 60 秒过期；保存接口会 `revalidateTag("music")` 与 `revalidatePath("/")`，所以**保存后刷新首页立刻能看到新歌单**，60 秒只是标签失效时的兜底。

**2. 条目字段**（在界面里逐条填写，顺序就是列表顺序，没有单独的 `id`）

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| 标题 | 是 | 卡片上显示的曲名，≤ 80 字符 |
| 艺术家 | 否 | 艺术家；留空显示 `UNKNOWN ARTIST`，≤ 60 字符 |
| 音频地址 | 是 | 完整 http(s) 地址，即 `R2_PUBLIC_BASE_URL` + 对象键，≤ 500 字符 |
| 时长 | 否 | 写成 `mm:ss`（如 `"03:24"`）；上传后会自动读 `metadata` 回填，读不到可手填 |

服务端校验：标题非空、地址必须 http(s) 且不内嵌账号密码、字段长度上限、最多 30 首；非法返回 400 并带 `code`（如 `title_required`、`src_invalid`、`too_many_tracks`）。

**3. 音频放哪、怎么传**

- 界面内上传（推荐）：新增/编辑曲目时点「上传到 R2」，走 [upload 路由](src/app/api/upload/route.ts) 签发预签名地址，再由浏览器直连 R2 上传（需管理员会话、桶已配置 CORS，单文件 ≤ 60MB，允许 `audio/*`），成功后自动回填地址并尝试读取时长。对象落在 `blog/{yyyy}/{mm}/` 下，无需强行搬进 `music/`。
- 也可以手填外部地址；桶内若要统一命名，建议 `music/{曲名-slug}.mp3`，`src` = `R2_PUBLIC_BASE_URL`（不带尾部斜杠）+ `/` + 对象键。音频不是内容仓库的一部分，**不要**塞进 `public/`。
- 控制台或 S3 兼容 CLI（不新增依赖）仍然可用：

```bash
# 变量取自 .env.local 的同名配置
aws s3 cp ./track.mp3 "s3://$R2_BUCKET/music/track.mp3" \
  --endpoint-url "https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com"
```

**4. CORS 与 Range**

- 原生 `<audio>` 播放**不需要 CORS**：公开对象直接给 `src` 即可。
- 只有将来做频谱 / VU（用 `Web Audio` 读取采样）才需要在 bucket 的 CORS 策略里加 `Access-Control-Allow-Origin`。
- 能不能拖动进度条取决于对象是否支持 Range 请求，验一条：

```bash
curl -s -o /dev/null -D - -H "Range: bytes=0-1023" \
  "https://media.example.com/music/track.mp3" | head -n 5
```

返回 `206 Partial Content` 且带 `Content-Range: bytes 0-1023/...` 才能拖；返回 `200` 说明拿不到区间，进度条会跳回开头。

**5. 版权**：只放自有版权或 CC0 / CC-BY 曲目，并在艺术家一栏标注出处与许可；不要放原版锤子科技素材或任何未授权音乐。

**6. 移动端两句**：iOS 忽略 `audio.volume`（面板在 iOS 上隐藏音量滑杆，交给系统音量）；移动端必须用户手势后才能播放，所以面板与管理页的试听都不自动播放。

### 4. AI 供应商配置（加密 KV）

[ai-config-store.ts](src/lib/ai-config-store.ts) 负责加密与存取，前端表单在 [AiSettings.tsx](src/components/account/AiSettings.tsx)：

- 存储：单条 KV 记录 `ai-config:v1`，整值为 AES-256-GCM 密文；KV REST 请求抽在 [kv.ts](src/lib/kv.ts)（歌单共用同一套客户端），账号 ID 复用 `R2_ACCOUNT_ID`，不引入任何 SDK；
- 加密：主密钥由 `AUTH_SECRET` 经 HKDF（固定 salt + 用途标签）派生，不新增密钥变量；**轮换 `AUTH_SECRET` 会让旧密文无法解密，需要重新录入**；
- 脱敏：接口只回传 `sk-****末4位`，明文 Key 不出服务端；编辑时 Key 留空表示沿用已保存值；
- 连通性测试：对已保存的 provider 请求一次 `GET /models`，区分成功 / 401 / 余额不足 / 限流 / 超时；
- 第一个消费者：文章编辑器「生成摘要」。[chat 接口](src/app/api/ai/chat/route.ts) 转发到 provider 的 `/chat/completions`，输入上限 8000 字（超出直接报错而非截断），`max_tokens` 上限 2048，并记录 `provider/model/token/耗时` 日志；
- 未配置 `CF_KV_NAMESPACE_ID` 与 `CF_API_TOKEN` 时：生产环境工坊入口隐藏、接口返回 503；本地开发回退到 `.ai-config.local.json`（已在 `.gitignore` 中忽略）。

### 5. 环境变量

复制 [.env.example](.env.example) 为 `.env.local`：

```bash
# GitHub OAuth App
GITHUB_OAUTH_CLIENT_ID=
GITHUB_OAUTH_CLIENT_SECRET=
AUTH_SECRET=              # openssl rand -hex 32
ADMIN_GITHUB_LOGINS=your-login
SITE_URL=https://your-domain.com

# 文章仓库（PAT 需 contents: write）
BLOG_REPO=owner/repo
BLOG_GITHUB_TOKEN=
BLOG_BRANCH=main

# Cloudflare R2
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=
R2_PUBLIC_BASE_URL=

# Cloudflare KV（AI 配置存储；账号 ID 复用 R2_ACCOUNT_ID）
CF_KV_NAMESPACE_ID=
CF_API_TOKEN=
```

GitHub OAuth App 的 **Authorization callback URL** 填 `${SITE_URL}/api/auth/github/callback`。本地调试把 `SITE_URL` 设为 `http://localhost:3000`。

---

## 八、自定义指南

- **换主色**：修改 `--color-smartisan-red` / `--color-smartisan-gold`，红线、徽章、光晕与 `.st-seal` 朱印会一起变化；火漆正印的蜡体色写在 [WaxSeal.tsx](src/components/WaxSeal.tsx) 与 [waxSealCanvas.ts](src/lib/waxSealCanvas.ts) 的渐变里，**换色时两处都要改**。
- **换标题字体**：修改 `--font-serif`，同步调整 [fonts.css](src/app/fonts.css) 里的 `@font-face`；换 CJK 字体后重跑 `npm run fonts:subset` 生成新子集。
- **改印章文案**：`<WaxSeal lines={["工匠出品", "骄傲制造"]} size={84} />`，字数自动决定排版（4 字压两行、2 字放大做主体）；轮廓与字号规则在 [waxSeal.ts](src/lib/waxSeal.ts)，改点集会同时影响页面与导出长图。
- **加分类**：在 `keystatic.config.ts` 的 `category` 选项、`site.ts` 的 `categoryMeta` 与 `categoryFilters` 三处同步增加同一个 key。
- **调整声效**：`playMechanicalClick(frequency, duration)` 的频率与时长在 [audio.ts](src/lib/audio.ts)。
- **加一首音乐**：登录 `/account` →「歌单管理」，在 `/account/music` 里新增 / 上传 / 排序后整份保存，首页刷新即可生效；完整步骤与字段说明见「七、3 桌面模块歌单」。
- **换兜底城市**：天气默认按浏览器定位取数；拒绝授权或超时后才用兜底城市。兜底城市名与坐标用 `WEATHER_CITY` / `WEATHER_LATITUDE` / `WEATHER_LONGITUDE` 覆盖，留空回落到 [site.ts](src/lib/site.ts) 的默认城市（深圳）。
- **新增全局提示**：任意客户端组件调用 `showToast("...")` 即可，无需自己渲染组件。

---

## 九、部署

### 1. 一键部署到 Vercel

点击顶部按钮，Vercel 会依次完成：Fork 仓库 → 创建项目 → 逐项询问环境变量 → 构建上线。构建命令保持默认的 `npm run build`，无需修改输出目录。

如果没有仓库权限，也可以手动导入：Vercel → Add New Project → 选择本仓库 → 在 **Environment Variables** 中按下方表格逐项添加。

### 2. 环境变量清单

站点凭据（GitHub OAuth、内容仓、R2）均在运行时从环境变量读取，不写死在任何源码里；第三方 AI Key 例外——加密存储在 Cloudflare KV，由工坊设置页维护。

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `SITE_URL` | 是 | 线上域名，如 `https://blog.example.com`，用于拼接 OAuth 回调；首次部署后需更新为最终域名 |
| `GITHUB_OAUTH_CLIENT_ID` | 是 | GitHub OAuth App 的 Client ID |
| `GITHUB_OAUTH_CLIENT_SECRET` | 是 | GitHub OAuth App 的 Client Secret |
| `AUTH_SECRET` | 是 | 会话 Cookie 的 HMAC 密钥，用 `openssl rand -hex 32` 生成 |
| `ADMIN_GITHUB_LOGINS` | 是 | 站长 GitHub 用户名，多个用英文逗号分隔 |
| `BLOG_REPO` | 是 | 文章仓库，格式 `owner/repo`；可指向独立的私有内容库 |
| `BLOG_GITHUB_TOKEN` | 是 | 对该仓库有 `contents: write` 权限的 fine-grained PAT |
| `BLOG_BRANCH` | 否 | 默认 `main` |
| `BLOG_POSTS_DIR` | 否 | 文章在内容仓中的目录，默认 `src/content/posts`；不要包含空格 |
| `BLOG_NOTES_DIR` | 否 | 便签在内容仓中的目录，默认 `src/content/notes`；不要包含空格 |
| `NEXT_PUBLIC_KEYSTATIC_GITHUB_APP_SLUG` | 否 | 仅 Keystatic 切到 `github` 存储模式时需要 |
| `R2_ACCOUNT_ID` | 否 | Cloudflare R2 账号 ID；不填则媒体上传降级为粘贴外链 |
| `R2_ACCESS_KEY_ID` | 否 | R2 Access Key |
| `R2_SECRET_ACCESS_KEY` | 否 | R2 Secret Key |
| `R2_BUCKET` | 否 | Bucket 名称 |
| `R2_PUBLIC_BASE_URL` | 否 | 公开访问域名，如 `https://media.example.com`；音乐模块的 `src` 也基于它拼接 |
| `WEATHER_CITY` | 否 | 定位失败时兜底城市的展示名；留空用 `site.ts` 的默认城市（深圳） |
| `WEATHER_LATITUDE` | 否 | 兜底城市纬度；留空用默认城市坐标 |
| `WEATHER_LONGITUDE` | 否 | 兜底城市经度；留空用默认城市坐标 |
| `CF_KV_NAMESPACE_ID` | 否 | KV 命名空间 ID：AI 配置、歌单与灵感胶囊共用；不填则 AI 设置入口隐藏、歌单只能读静态默认值、胶囊无法跨设备同步 |
| `CF_API_TOKEN` | 否 | 仅有 Workers KV 读写权限的 Cloudflare API Token |

### 3. 部署后必做

1. 把 `SITE_URL` 改成 Vercel 分配的正式域名（或自定义域），保存后重新部署；
2. 在 GitHub → Settings → Developer settings → OAuth Apps 中，把 **Authorization callback URL** 填为 `${SITE_URL}/api/auth/github/callback`；
3. 访问 `${SITE_URL}/login`，用白名单账号登录一次，确认能进入 `/account`；
4. 若使用 R2，确认 bucket 已绑定自定义域或开启 `r2.dev` 公开访问。

### 4. 其他部署方式

- **自托管**：`npm run build && npm run start`，默认端口 3000；同样通过环境变量注入配置。
- **Vercel 的只读文件系统**：未配置 `BLOG_REPO` 时后台会尝试写本地文件，这在 Vercel 上会失败，因此线上必须配置仓库与 PAT。
- **`BLOG_REPO` 指向独立仓库**：适合把内容与代码分离，PAT 只需授权内容仓库。

> `AUTH_SECRET` 一旦泄露即可伪造会话，请使用随机长字符串并定期轮换；GitHub OAuth App 的 Secret 也不要提交进仓库。

---

## 十、已知说明

1. **音频需要用户手势**：首次点击开关或音乐播放按钮后才会播放声音。
2. **字体的覆盖边界**：字体已同源自托管，不依赖 Google Fonts；CJK 子集覆盖站点用字 + GB2312 全部 6763 个汉字，GB2312 之外的更生僻字（如「龘」）仍会回退系统衬线字体，布局不受影响。文章分享图使用单独裁出的 WOFF（GB2312 一级 + 符号，`npm run fonts:og` 可重新生成），标题超出该范围时回退站点根分享图。
3. **Markdoc 序列化**：文章 AST 是 Markdoc 的 `Node` 类实例，传给客户端前必须做 JSON 往返；独立页在服务端渲染，首页弹窗在客户端渲染，两者共用 `MarkdocContent`，新增自定义节点时在它的 `switch` 中补分支即可。
4. **原始 HTML 媒体**：Markdoc 不解析 HTML，`<video>` / `<audio>` 会以文本节点保留，由 `MarkdocContent` 识别 `src` 后渲染为原生播放器。
5. **写入需要令牌**：未配置 `BLOG_GITHUB_TOKEN` 时后台会退回写本地文件，Vercel 等只读环境将无法保存文章。
6. **管理后台类型**：Keystatic 与 Next 16 的配置类型存在版本差异，[keystatic 页面](src/app/keystatic/[[...params]]/page.tsx) 中做了 `ComponentProps` 断言，升级依赖后可复查是否需要保留。
7. **火漆印只有一份几何**：轮廓点集与压印排版在 `waxSeal.ts`，SVG 与 Canvas 同时引用它，任何“只改一边”的调整都会让页面与导出长图对不上；`ctx.letterSpacing` 在不支持的浏览器上会被忽略，仅影响字距，不影响布局。
8. **小尺寸不用火漆**：压印文字低于 14px 时蜡质纹理会把字糊成一团，`≤24px` 的场景一律退回 `.st-seal` 朱印。
9. **天气只定位一次**：卡片挂载时请求一次浏览器定位（8 秒上限），不做后台持续定位；坐标不写日志、不落盘、不入 localStorage，仅以两位小数（约 1km 网格）作为 `/api/weather` 的缓存键；拒绝授权或超时直接落到兜底城市。

---

## 十一、致谢

设计灵感来自 Smartisan OS、锤子便签与那个仍然相信“工匠精神”的年代。代码与文案均为致敬性创作，与锤子科技无隶属关系。

## 十二、许可证

本仓库代码以 [MIT](LICENSE) 协议开源，可自由使用、修改与再分发，保留版权声明即可。`src/content/` 下的全部内容（文章、便签等）仅作为示例文件存在，不受任何使用限制，可自由取用、修改或删除，详见 [CONTENT-LICENSE.md](CONTENT-LICENSE.md)。
