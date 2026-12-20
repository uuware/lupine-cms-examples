# lupine.cms 示例

**八个真正能用的应用，没有一行页面代码。** 每一个都是一个网站，同样的页面也是 iOS、Android、macOS 和 Windows 上的应用。

[English](README.md) · 中文

![在 lupine.cms 设计器里做的八个应用](docs/zh/apps-grid.png)

一个取餐号会自己更新的咖啡店，一个有投票和声望的问答社区，一个同一时间绝不会被约两次的预约系统；还有带图表的记账本、能拖动卡片的团队任务、卡片画廊、自己算合计的发票和读书网站。

它们都是用 [lupine.cms](https://github.com/uuware/lupine.js/tree/main/packages/lupine.cms) 做的：页面在可视化设计器里搭，数据放在带权限规则的集合里，业务逻辑是服务器上运行的流程。八个应用的外壳是同一个小程序，其他的全是内容：应用运行时在 `/admin` 里改页面、改价格、改流程，点发布，网站和所有已经装好的应用马上就变，不用重新上架。

## 两分钟跑起来

需要 [Node.js](https://nodejs.org) 20 或更新的版本。

```bash
git clone https://github.com/uuware/lupine-cms-examples.git
cd lupine-cms-examples
npm install
npm run setup      # 生成 .env 和新的密钥，并打印两个密码
npm run dev        # 一个服务器跑全部八个应用
```

然后随便打开一个：

| 应用 | 地址 | 试试这个 |
| --- | --- | --- |
| ☕ 点餐 | http://cms-shop.app.localhost:12080 | 点一杯燕麦拿铁，在购物车里填 `WELCOME5`，看着取餐号自己变 |
| 💬 问答社区 | http://cms-forum.app.localhost:12080 | 注册，用 Markdown 提个问题，给回答投一票 |
| ✂️ 预约 | http://cms-booking.app.localhost:12080 | 选服务、发型师和日期：只显示还空着的时间 |
| 💰 记账 | http://cms-money.app.localhost:12080 | 注册后点「填入示例」，六个月的图表马上就有了 |
| ✅ 团队任务 | http://cms-tasks.app.localhost:12080 | 建一个团队，加几个任务，把卡片拖到另一列 |
| 🃏 卡片画廊 | http://cms-cards.app.localhost:12080 | 在顶部换一个配色，整个网站跟着变色 |
| 🧾 发票 | http://cms-invoice.app.localhost:12080 | 加一个客户、开一张带明细的发票，合计由服务器算 |
| 📚 读书 | http://cms-book.app.localhost:12080 | 读会员专享的伊索寓言，再把阅读器切到夜间模式 |

每个应用 `/` 是中文、`/en` 是英文，也都有自己的 `/admin`（比如 http://cms-shop.app.localhost:12080/admin），用 `npm run setup` 打印的编辑密码登录。**网站 › 页面** 就是设计器：改一个页面，点发布，刷新应用就能看到。http://localhost:12080（或这台电脑的其他地址）打开的是读书。

> `*.app.localhost` 在 Chrome、Edge、Firefox 和 Safari 里都指向你自己的电脑，不用改 hosts 文件。

## 里面有什么

### 点餐

![点一杯咖啡：菜单、选规格、购物车和优惠码、取餐号、小票、叫号屏](docs/zh/shop-journey.png)

八个里最大的一个（网站模板 1200 行）。顾客从菜单点单，选规格（杯型、温度、奶、糖），用优惠码，在线付款或到店付款，在一个**实时更新**的页面上看订单进度，不登录也行。在店里扫桌上的二维码，订单就送到那张桌子。店员有后厨看板、今日订单、售罄开关、各桌的二维码和柜台的叫号屏。会员攒积分，一键再来一单。

### 问答社区

![问答社区：问题列表、带回答和投票的问题、提问](docs/zh/app-forum.png)

用 Markdown 写问题和回答，带标签；顶和踩（每人一票，由数据库保证）、评论、采纳最佳回答、声望。会员可以举报，三个待处理的举报会把帖子先隐藏，等版主处理；每人 10 分钟内最多发 6 条。给搜索引擎准备了 sitemap、RSS 和 meta 标签。

### 预约

![预约：服务、空闲时间、预约详情](docs/zh/app-booking.png)

一家理发店。空闲时间 = 发型师的上班时间，按服务时长切开，再去掉已经约出去的。**同一个时间绝不会被约两次**：两个人同时点也一样，重叠的预约会被服务器拒绝。发型师有按人分列的日程表，每个会员在前一天晚上收到提醒。

### 记账

![记账：按月看图表、定期账目、预算](docs/zh/app-money.png)

本月合计、近六个月的柱状图、本月按分类的环形图，全部来自一个能分组求和的数据源。每个分类可以定预算；房租这种定期账目每月由服务器自动记上。**离线**时记的账先存在手机上，联网后自动提交。一条规则 `{ created_by: '$USER' }` 让每个会员只看得到自己的数据：页面、图表和 CSV 下载都一样。

### 团队任务

![团队任务：看板、日历、带评论的任务](docs/zh/app-tasks.png)

用邀请码加入团队；看板按状态分列（拖卡片就改状态），日历上拖动就改截止日；评论可以回复和 @ 人，还有通知铃铛。看板和评论都是实时的：队友做了什么，不用刷新就能看到。

### 卡片画廊

![卡片画廊：不同布局和配色的卡片分组](docs/zh/app-cards.png)

像应用商店那样由分组拼成的首页：网格、横向滚动、排行、便当格、图标、标签。每个分组是一条记录，写着它用哪种布局、26 种内置卡片里的哪一种、什么背景。编辑在表单里就能把整个首页重新排一遍，不碰代码。

### 发票

![发票：应收、带明细的发票、按状态查找](docs/zh/app-invoice.png)

发票带明细，小计、税和合计由服务器算。状态只能按规定的方向走（草稿 → 已发送 → 已付款，或作废），只有草稿能改。每次修改都记在历史里，发票页打印出来就是发票本身。

### 读书

![读书：书架、一本书、夜间阅读](docs/zh/app-book.png)

按章节读书，阅读器可以调字号、行距和底色；书架记得你读到哪里；有会员专享的书；书架上的书有新章节时会通知你。编辑上传一整本书的文本，CMS 自动切成章节。

## 一个应用是怎么做出来的

![lupine.cms 怎么工作：设计器、服务器、网站和应用](docs/zh/how.png)

这里每个应用都是同样的四个文件夹：

| 文件夹 | 是什么 |
| --- | --- |
| `apps/<应用>/api/src/site/site.ts` | **整个应用**：页面、集合、规则、流程和初始数据，打成一个网站包（460 到 1200 行）。新数据库从它开始，之后一切都在 `/admin` 里改。 |
| `apps/<应用>/app/` | 原生外壳：每个应用都是同样几行（服务器地址、名字和图标）。 |
| `apps/<应用>/web/` | 网页外壳，服务器先渲染，搜索引擎能看到文字。 |
| `apps/<应用>/tests/` | 服务器测试：在内存里的网站上跑真正的流程。 |

业务逻辑也不是代码。比如检查优惠码，就是流程里的几个步骤：按码找到优惠券，检查日期和次数，算出优惠，保存订单，次数加一。流程可以在提交表单时、定时或者记录变化后运行。记录一变，所有显示它的页面都会自己更新：

![实时页面：后厨把订单标成做好，顾客的页面和柜台叫号屏跟着变](docs/zh/live.png)

这些应用每遇到一件 CMS 做不到的事，我们都没有把它写进应用里，而是加进 lupine.cms，成为一个设置，所有网站都能用：实时数据、汇总和计算字段、空闲时间段、离线表单、支付、二维码、看板、日历、图表等等。

## 在手机和电脑上运行

```bash
npm run shop:run-mac        # 点餐的 macOS 应用
npm run shop:run-ios        # iOS 模拟器
npm run shop:run-android    # Android 模拟器或手机
npm run shop:run-exe        # Windows
```

每个应用都有同样的脚本（`book:`、`booking:`、`cards:`、`forum:`、`invoice:`、`money:`、`tasks:`）。`npx lupine-native doctor` 会告诉你还缺什么工具（Xcode、Android Studio）。应用从 `.env.development` 里 `<应用>.WEB.API_BASE_URL` 的服务器取页面；打包上架时，把 `.env.mobile` 指向你真正的服务器。

点餐和读书两个应用把页面放在了应用里（`apps/cms-shop/app/src/pages.lcp`）：页面马上显示，只有数据从服务器取。发布页面之后，构建应用之前，再打一次包（先运行 `npm run dev`；`.env` 里有网站的密钥 `RELEASE_TOKEN`，还有包的密钥 `CMS_PACK_KEY`：只有它能读这些包，应用构建时通过 package.json 里的 `"lupineNative": { "env": ["CMS_PACK_KEY"] }` 拿到它；为空时包不加密；包发布以后不要再换，因为应用只读它构建时的密钥做的包）：

```bash
npm run shop:pack           # 把点餐网站上已发布的页面放进应用
npm run book:pack
```

已经装好的应用不用重新构建也能拿到新页面：把包发布到网站，每个应用会在后台下载，然后问用户现在加载还是下次启动时用（`/admin` 的 网站 › 应用页面包 能看到谁在用哪个版本）：

```bash
npm run shop:release        # 在 shop:pack 之后
npm run book:release
```

## 测试

```bash
npm test                    # 八个应用的服务器测试
npm run shop:test           # 只测一个
npm run native -- test ios --app=apps/cms-shop --env=.env.development   # 在模拟器里测应用（npm run dev 要开着）
```

服务器测试在内存里的网站上跑每个应用真正的流程和规则；应用测试在设备上一屏一屏点过去。八个应用在 iOS 模拟器、真机 iPhone 和 Android 手机上全部通过。

## 做你自己的

```bash
npx create-lupine@latest my-site    # 选 cms-starter
```

它就是 [CMS Starter](https://github.com/uuware/lupine-template-cms-starter)：博客、文档、新闻、可以报名的活动和联系表单（[在线看看](https://uuware.github.io/lupine-template-cms-starter/)）。

也可以从这里最接近你需求的那个应用开始，读它的 `site.ts`：你要的东西多半已经在某一个里面了。

## 了解更多

- [lupine.cms：在浏览器里做页面，网站和 App 一起有了](https://uuware.github.io/lupine.js/zh/articles/lupine-cms)
- [八个应用，没有一行页面代码](https://uuware.github.io/lupine.js/zh/articles/lupine-cms-apps)：这些示例是怎么做出来的
- [不写后端的业务逻辑](https://uuware.github.io/lupine.js/zh/articles/lupine-cms-logic)：流程、权限、实时页面和支付
- [lupine.cms 文档](https://uuware.github.io/lupine.js/zh/cms/overview)
- [Lupine.js](https://github.com/uuware/lupine.js)：底层框架，一套 TypeScript 代码，跑在网页、iOS、Android、鸿蒙、macOS、Windows 和小程序上

## 许可证

MIT。如果这些示例对你有用，欢迎给 [Lupine.js](https://github.com/uuware/lupine.js) 点个 Star ⭐️
