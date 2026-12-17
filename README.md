<p align="center"><img src="dist/apple-touch-icon.png" width="76" alt=""></p>
<h1 align="center">GiftForU · 礼物集市</h1>
<p align="center">为一个人准备一座 3D 集市，让对方掷骰子、玩小游戏，抽到你亲手挑选的礼物。</p>
<p align="center">
  <a href="#quick-start">本地运行</a> ·
  <a href="#setup">创建第一组账号</a> ·
  <a href="#gallery">地图预览</a> ·
  <a href="#games">小游戏</a> ·
  <a href="#deployment">部署与备份</a>
</p>

![星轨集市全景，棋盘沿着星环、礼物箱和钟塔展开](docs/screenshots/astral.jpg)

假如你想送朋友一顿火锅，可以在「热锅集市」里放入一张自制的双人火锅券，上传照片，把库存设为 1。朋友登录后掷骰子，角色沿棋盘前进，在落点对应的奖品等级中抽取礼物。抽到的券会进入背包，你可以在后台查看领取情况，和朋友约好哪天兑现。

**GiftForU** is a self-hosted 3D gift board with five themed markets and seven mini-games. Each organizer–player pair has its own prize pool, game settings and progress.

<a id="quick-start"></a>
## 本地运行

准备 Python 3 和支持 WebGL 2 的浏览器。Keyboard Skies 的分数校验还需要 Node.js 22 或以上版本。后端会使用项目内的 `runtime/bin/node` 或系统路径中的 `node`，无需安装 npm 依赖。

```bash
git clone https://github.com/manglingling/giftforu.git
cd giftforu
python gifts_server.py --serve-web --port 8092
```

打开 [本地集市](http://127.0.0.1:8092/)，选择「游客」即可查看地图和奖池。拖动场景可以旋转视角，右侧相机按钮可以切换全景、近景和细节视角。按 `Ctrl+C` 停止服务。

- Windows 用户也可以双击 [启动预览.cmd](启动预览.cmd)。脚本会自动选择空闲端口并打开浏览器，后续操作请沿用该端口。
- 如果系统使用 `python3` 或 `py -3`，请用它替换示例中的 `python`。

### 可选 · 导入 Keyboard Skies 资源

仓库包含适配源码和[许可说明](dist/keyboard/credits.txt)。模型、贴图、音频等 33 个原版资源单独导入。其他小游戏和集市无需这一步。

如需启用该游戏，请先确认相应素材的使用权限。将 [Keyboard Skies 981a2278 版本 ZIP](https://github.com/kevintngo/keyboard-skies/archive/981a2278f44415071e70e7864f734fa4f415fbf2.zip) 保存为 `keyboard-skies-981a2278.zip`，在项目根目录运行

```bash
python scripts/import_keyboard_assets.py keyboard-skies-981a2278.zip
```

脚本核对所有文件的 SHA-256 后写入 `dist/keyboard/`，跳过相同文件，遇到本地修改会停止。部署时请一起复制导入后的资源。

<a id="setup"></a>
## 创建第一组账号

### 1. 初始化超级管理员

首次运行会创建 `.gifts/`。停止服务，在这个目录下新建 UTF-8 编码的 `super.json`，将示例中的账号和密码换成自己的。超级管理员密码需要 12 至 128 个字符。

```json
{
  "username": "你的管理账号",
  "password": "请在这里填写自己生成的长密码"
}
```

在项目根目录执行下面的命令。第一条命令写入账号后退出，成功后请删除临时文件 `.gifts/super.json`，再执行第二条命令启动服务。

```bash
python gifts_server.py --set-super-file .gifts/super.json
python gifts_server.py --serve-web --port 8092
```

### 2. 配对送礼人和收礼人

登录 [集市管理中心](http://127.0.0.1:8092/super)，在「新增配对」中填写集市名称、管理员账号和主角账号。展开「可选的访问链接」，在第一个 JS 栏填入 `birthday`，点击「创建配对」。

| 身份 | 本地示例入口 | 可以做什么 |
| --- | --- | --- |
| 游客 | [浏览集市](http://127.0.0.1:8092/?js=birthday) | 查看地图、奖池、保底规则和主角位置 |
| 主角 | [选择主角并登录](http://127.0.0.1:8092/?js=birthday) | 抽取礼物、玩小游戏、申请新奖品、管理背包 |
| 普通管理员 | [本组后台](http://127.0.0.1:8092/admin?js=birthday) | 配置礼物、游戏、文案和余额，处理发货，查看主角活动 |
| 超级管理员 | [管理中心](http://127.0.0.1:8092/super) | 创建或暂停配对、管理访问链接、重置账号、设置主角数量上限 |

每组有一位普通管理员和一位主角。每组可设置 1 至 4 个 `js` 别名，同组的别名共用存档。留空时系统自动生成链接，可直接从管理中心复制。「原有集市」使用根路径 `/` 和 `/admin`，新增配对请使用带 `?js=` 的链接。

### 3. 放入第一份礼物

1. 在普通后台的「奖品管理」中选择地图，按名称、等级或库存筛选。可以拖入或粘贴图片后裁切，使用「复制新增」或「保存并下一件」连续编辑。全选只作用于当前筛选结果。草稿只在本页暂存，刷新或退出前请保存。
2. 在「集市规则」中设置单掷消耗、C / B / A / S 四档概率和保底规则。在「账号与余额」中给主角准备足够的星砂。
3. 用主角账号登录，选择同一张地图试掷。打开「记录」查看背包、兑换、已回收和已发货。回收所得与兑换所需可以分别设置。
4. 在「主角奖品记录」查看奖品去向，在「发货管理」处理待发货礼物。实物寄送或线下兑现由送礼人安排。

<a id="gallery"></a>
## 地图预览

除首页的星轨集市外，还有四张独立布局的棋盘。以下画面来自本地运行的默认场景。

| 热锅集市 | 翡翠天空岛 |
| :---: | :---: |
| ![热锅集市的灶台、食材和厨房棋盘](docs/screenshots/kitchen.jpg) | ![翡翠天空岛的树木、河流和瀑布](docs/screenshots/grove.jpg) |
| **棉糖集市** | **爱心回收场** |
| ![棉糖集市的棒棒糖与甜点棋盘](docs/screenshots/candy.jpg) | ![爱心回收场的起重机和捐款箱](docs/screenshots/scrap.jpg) |

<a id="games"></a>
## 小游戏

小游戏入口默认关闭。在普通后台打开「小游戏管理」，将入口设为「开启」，勾选要开放的游戏并保存。每款游戏可单独设置通关星砂、每日次数、难度和显示顺序。管理员可以先试玩，保存后的难度从主角下一局生效。

![小游戏选择界面，展示各自的玩法、奖励与今日进度](docs/screenshots/games.jpg)

| 游戏 | 玩法 |
| --- | --- |
| 星砂迷宫 | 在四个相连的区域之间探索，找到金色出口 |
| 星轨接驳 | 旋转轨道，连通两端车站并点亮沿途信标 |
| 热锅接单 | 在火候指针进入目标区间时起锅 |
| 云岛回声 | 记住风铃声，按播放顺序敲响风铃 |
| 棉糖装盒 | 旋转并摆放不同形状的棉糖块，填满盒子 |
| 爱心分拣 | 移动桶顶的同类物品，让每个桶只保留一种物品 |
| Keyboard Skies | 操控兔子穿过 15 座悬浮键盘，收集光翼、躲避障碍、跑过金色拱门 |

[Keyboard Skies](https://github.com/kevintngo/keyboard-skies) 基于原版 981a2278 适配。使用方向键或 WASD 移动，空格跳跃，Shift 减速。手机使用左侧摇杆和右侧跳跃键。只有向前突破本局最远位置才计分，复活后重跑旧路、左右移动、原地跳跃都不得分。15 关共用复活次数，默认每局 3 次，管理员可设置为 0 至 10 次，下一局生效。复活时保留分数并回到当前关起点。没有复活机会时再失误、通过第 15 关或点「结算」时，领取 `max(0, 本局分数 − 个人历史最高分)` 星砂。历史纪录跨天保留，管理员试玩独立计分。

每日次数按北京时间的开局日期计算。跨零点完成的游戏计入前一天，次数上限填 `0` 表示不限。后台「主角活动」可按日期查看开局、通关、奖励和其他操作记录。

<a id="deployment"></a>
## 部署与备份

本地预览用 `--serve-web` 同时提供网页与 API。独立部署时，用以下命令在回环地址启动 API 服务，由同域名的 HTTPS 反向代理提供网页和接口。

```bash
python gifts_server.py --port 8092 --db /srv/giftforu/data/bazaar.sqlite3
```

| 路径 | 部署方式 |
| --- | --- |
| `/` 和静态资源 | 把 [dist/](dist/) 设为网站根目录，首页为 `index.html` |
| `/admin`、`/super` | 分别映射到 `admin.html`、`super.html`，保留查询参数 |
| `/api/` | 将完整路径和查询参数转发到 `http://127.0.0.1:8092`，保留 Cookie 和请求头 |

使用自定义 `--db` 时，初始化超级管理员和启动服务要传入同一路径。运行账号需有数据目录的读写权限。只部署静态页面将无法使用登录、抽奖和存档功能。

默认数据保存在 `.gifts/`，包括 `bazaar.sqlite3`、`bazaar-management.sqlite3` 和 `bazaar-workspaces/`。备份时先停止服务，再复制整个数据目录。恢复时按原有目录结构放回。请把数据库、上传的礼物和账号文件保存在网站根目录之外。

## 开发与测试

| 位置 | 用途 |
| --- | --- |
| [gifts_server.py](gifts_server.py) | HTTP API、账号、配对、奖池、库存和 SQLite 存储 |
| [maze_game.py](maze_game.py) · [market_games.py](market_games.py) | 关卡生成与通关校验 |
| [dist/app.js](dist/app.js) · [dist/scene.js](dist/scene.js) | 玩家交互、棋盘和 Three.js 场景 |
| [dist/markets.json](dist/markets.json) · [dist/copy.json](dist/copy.json) | 棋盘路线、默认保底规则和界面文案 |
| [dist/admin.js](dist/admin.js) · [dist/super.js](dist/super.js) | 普通后台和超级管理员界面 |
| [scripts/](scripts/) | 重新生成食物、礼物和 Emoji 图标目录 |
| [tests/](tests/) | 抽奖事务、登录、配对隔离、游戏规则与活动记录测试 |

在项目根目录运行测试。测试使用临时数据目录。

```bash
python -m unittest discover -s tests
```

遇到问题可在 [Issues](https://github.com/manglingling/giftforu/issues) 提交浏览器版本、复现步骤和预期结果。截图请遮住账号、访问别名和收件信息。

## 第三方资源

Keyboard Skies 源码、着色器和构建脚本采用 MIT 许可。美术、模型、字体和音频另有授权范围，详见[原项目来源和许可说明](dist/keyboard/credits.txt)。

- Three.js · [MIT 许可](dist/LICENSE)
- IconPark 图标 · [Apache 2.0 许可](dist/gift-icons/LICENSE.txt) · [来源及修改说明](dist/gift-icons/NOTICE.txt)
- Unicode Emoji 与 CLDR 标注 · [Unicode License v3](dist/emoji-catalog-LICENSE.txt)
