# 解压实验室 · 手势互动 MVP

纯前端的 60 秒双玩法小游戏。食指快划切水果，拇指和食指捏合戳泡泡。游戏区会实时显示一只或两只手的镜像骨架，双手都能操作。每次命中得 10 分，短时间连续命中会增强粒子和命中提示。时间到会显示总分、切中数、戳破数和最高连击。

## 本地运行

1. 解压工程包，用 VS Code 打开 `relax-lab` 文件夹。
2. 在 `index.html` 上右键，选择 **Open with Live Server**。也可以在工程目录运行 `python -m http.server 8765 --bind 127.0.0.1`，然后访问 `http://127.0.0.1:8765/`。
3. 使用桌面版 Chrome 或 Edge。点击 **开启摄像头** 并允许访问。校准画面会放大，把手张开放在引导框里即可。可以一只手先校准，也可以双手一起入镜。等到「位置合适，可以开始」后点击 **开始一局**，游戏会铺满屏幕。
4. 点击 **鼠标测试** 可以直接进入对局。点击水果模拟切开，点击泡泡模拟戳破。

工程包含 MediaPipe 模型与 WASM。解压后无需 npm 安装或从 CDN 拉取运行资源。本机使用 localhost，分享给其他设备时使用 HTTPS。

## 验收玩法

- **切水果**。慢慢移动食指穿过水果时应只移动准星，快划穿过时才切开。切中后会出现分片、爆粒、音效和轻微缩放。
- **戳泡泡**。把食指和拇指靠近泡泡，边缘亮起时捏合。指尖碰到泡泡边缘也能命中。保持捏住只触发一次，张开再捏可以重新触发。命中会有碎片、涟漪与“啵”声。
- **双手与追踪恢复**。两只手同时进入镜头，游戏区应出现不同颜色的镜像骨架。交替挥切或捏合时两手分别判定。把一只手移出镜头，另一只手仍可正常操作。移出的手从当前位置恢复追踪，捏着入镜时须先张开手指。
- **对局**。用鼠标依次命中水果和泡泡可验收得分及连击。点空处不加分，目标不重复计分。60 秒计时结束进入结算，选择 **再玩一局** 会清空之前的记录。
- **摄像头**。拒绝权限时可重试或切换鼠标。结束或返回首页会关闭摄像头。如果设备在对局中断开，可以继续用鼠标完成当前一局。
- **全屏**。点击开启摄像头时会请求全屏，浏览器限制全屏时游戏区会铺满当前窗口。按 Esc 或点 **退出全屏** 可回到原布局并继续本局，点 **返回** 则结束本局并回首页。鼠标模式也可以手动进入全屏。

## 调整手感

阈值集中在 `src/settings.js`，修改数值后刷新浏览器。

| 参数 | 默认值与用途 |
| --- | --- |
| `pinch.triggerDistance` | `0.035`，拇指尖与食指尖的距离降至此值时闭合。 |
| `pinch.releaseDistance` | `0.055`，距离升至此值才重置为张开。两个阈值之间保持原来的状态。 |
| `pinch.cooldownMs` | `200` 毫秒，每只手两次有效闭合的最小间隔。 |
| `pinch.distanceFilter` | 指尖距离的 One Euro 设置，调节快速捏合的响应。 |
| `bubbleAim` | 泡泡瞄准提示和泡泡边缘的命中容差。 |
| `swipe.speedThreshold` | 每秒 `0.85` 个画面宽度。达到该速度且轨迹碰到水果才切中。 |
| `swipe.maxFrameGapMs`、`swipe.maxFrameJump` | 帧间隔过久或位置突然跳变时，重新建立轨迹。 |
| `oneEuro.minCutoff`、`oneEuro.beta`、`oneEuro.derivativeCutoff` | 对每只手 21 个关键点的 x、y、z 独立做 One Euro 平滑。 |
| `calibration` | 配置校准框、保持时长与手掌距离范围。 |
| `game` | 配置单局时长、连击间隔和单次得分。 |

捏合距离按镜头画面的二维坐标计算，水平和竖直位移都换算为画面宽度单位。

## Cloudflare Pages 部署

本包解压后，`index.html`、`styles.css`、`src/` 和 `vendor/` 位于同一级。请保留完整目录。

- **Git 集成项目**。当前 GitHub 仓库的 `index.html` 位于根目录。把本包解压后的内容放在仓库根目录，同级提交 `src/` 和 `vendor/` 到 `main`。Pages 的 **Framework preset** 选 **None**，**Build command** 和 **Root directory** 留空，**Build output directory** 填 `.`。
- **直接上传项目**。在原 Pages 项目中创建一次新的生产部署，上传整个 ZIP。若上传工具使用文件夹，则选中解压后直接包含 `index.html` 的那一层。
- 部署成功后，从项目的 **Production** 区域打开当前生产链接，先点 **鼠标测试**，再用配有摄像头的浏览器验收 **开启摄像头**。以部署列表显示的最新地址为准。
- 如果只显示首页且按钮无响应，检查该部署的 `/src/app.js` 是否返回 JavaScript，以及 `/vendor/mediapipe/` 下的模型和 WASM 是否上传完整。

## Figma 矢量素材

将 `design-assets/svg/` 中需要的 SVG 文件拖入 Figma 画布。水果、泡泡和特效由游戏原有的绘制路径转换为矢量路径和渐变，可缩放，可编辑。

| 目录 | 内容 |
| --- | --- |
| `svg/fruit/` | 桃子、柑橘、李子、苹果、梨 |
| `svg/bubble/` | 薄荷绿、淡蓝、淡粉泡泡 |
| `svg/field/` | 首页与对局的透明装饰图层 |
| `svg/effects/` | 切水果与戳泡泡各一张示例序列图，每张从左到右六帧，每帧 256 × 256 |
| `wav/` | 切中水果和戳破泡泡的原版音效 |

浏览器运行时仍使用 Canvas 和 Web Audio。SVG 和 WAV 是设计交付素材。

## 第三方资源

水果、泡泡、粒子由 Canvas 实时绘制，音效由 Web Audio 生成。相机画面只在浏览器处理，页面的内容安全策略限制站外请求。运行库为 [MediaPipe Tasks Vision 1.3.0](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/1.3.0)，模型为 Google [Hand Landmarker float16/1](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task)。第三方许可和通知位于 `vendor/mediapipe`。
