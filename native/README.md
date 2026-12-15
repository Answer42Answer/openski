# OpenSki · Godot 原生试滑版

本工程与网页版共用 public 中的雪场和模型。Godot 4.7.2，Mobile 渲染器，Metal。首个可玩版本用于测试数据移植、雪道滑行和内容更新。

## 试玩

在 Mac 双击项目里的 [试玩.command](../scripts/native/试玩.command) 或运行下列命令。默认选中将军山金光大道。可在界面中选雪场、雪道和单双板，背景音乐默认关闭。A / D 左右转向，W 加速，S 制动，按住空格蓄力、松开起跳，P 暂停。横屏用左手摇杆连续转向，上推收身加速，下拉制动，可斜推。右手按住蓄力跳，松开起跳。地面按平花，腾空后可按抓板、前翻或后翻。

```sh
scripts/native/试玩.command
scripts/native/试玩.command -- --site=jl_songhuahu --board
```

0.2.0 默认按世界坐标滑行。左手方向改变朝向和速度，路线仅用于导航与终点判断。全国选场使用网页版底图，雪场地图使用统一米制比例，红线表示选中雪道，虚线表示索道。点击路线可空降到相应位置，滑行中点「地图」可查看当前位置。移动端地表与建筑轮廓由原版引擎导出，雪道细分网格替换粗网格的对应三角面。人物、地标机位、树、护网和索道共用同一采样函数。滑行中点「视角」或按 C 切换跟拍、侧面与正面。将军山、北大湖、松花湖的大厅右上角可进入「雪场地标」，切换共 14 个地标机位。北大湖 G 索山顶咖啡仍为示意。

原版主角和装备通过 Web 角色系统在本机离线采样，每种板型使用中立、左右压刃、收身、制动、腾空六种姿态，在 Godot 中混合。抓板和翻转使用简化动画。实时 IK、公园专项物理、雪道间自动切换、搭乘缆车、全国三维地图尚未移植。三处精细雪场采用原版建筑、招牌和近景高程。其他城市建筑采用简化体块与程序化立面。地形使用冬季覆盖、雪面扫描纹理、岩石纹理及自适应远山。Godot 中的材质、阴影和天空使用移动端近似。


## 从项目根目录构建与验证

```sh
export GODOT=/Applications/Godot.app/Contents/MacOS/Godot
# 初次构建或原版人物、建筑、地标地形变动时重新转换。需要已安装项目依赖、Chrome 和 puppeteer-core。
# 本机可复用 HyperFrames 的 puppeteer-core。其他机器可设置 CHROME 与 PUPPETEER_CORE 为绝对路径。
node scripts/native/bake.mjs
# 首次构建、地形、雪道整形或设施变动时导出地表与碰撞轮廓，可追加雪场 ID。
node scripts/native/bake.mjs --terrain
python3 scripts/native/content.py embed
python3 scripts/native/hot_test.py
python3 scripts/native/test_publish.py
"$GODOT" --headless --path native --script res://game/smoke.gd
"$GODOT" --headless --path native --script res://game/test_ride.gd
BUILD_KIND=release scripts/native/export.sh
xcodebuild -project native-build/ios/OpenSki.xcodeproj -scheme OpenSki -configuration Release -destination generic/platform=iOS -derivedDataPath "$PWD/native-build/DerivedData" CODE_SIGNING_ALLOWED=NO build
```

导出需要 Xcode 和与编辑器版号一致的官方 iOS 模板。此机使用 native-build/templates/ios.zip 和 Godot 默认模板目录中的同一份文件。模板取自 [Godot 官方 4.7.2 发行页面](https://github.com/godotengine/godot-builds/releases/tag/4.7.2-stable)，标准版 tpz 的 SHA-256 为 f298490b8d44d934be425a5a65a51bf15f422428b229a06a6e11d9ffea248011。生成目录和本机签名材料已忽略。切勿发布 native-build 整个目录。

默认使用临时 bundle ID org.openski.alpine 和占位 Team。开发者在真机安装前应指定 OPENSKI_TEAM 和 OPENSKI_BUNDLE 或在生成的 Xcode 工程里选择实际签名团队。重新导出会覆盖生成目录。未经签名的 .app 仅供验证构建。4.7.2 官方模板的模拟器静态库经 lipo 实测为 x86_64。模拟器构建需要 ARCHS=x86_64 ONLY_ACTIVE_ARCH=NO EXCLUDED_ARCHS=arm64，并且运行环境必须支持这一架构。真机库为 arm64。

## 真机验收

发布构建内嵌 Noto Sans SC 与 [OFL](fonts/OFL.txt)，无需调用手机的系统字体。开发者用 Xcode 启动时可设置环境变量 OPENSKI_VERIFY=ui-v2。游戏会在自己的 Documents/OpenSkiQA 文件夹内存放五张帧缓冲截图，测试只在本次启动执行，不会读取系统屏幕或自动上传。正常启动不产生截图。程序模拟按下摇杆和跳跃两个触点，检查松开后的跳跃。仍需真人检查触感、慢帧、碰撞和各雪场局部遮挡。

## 画面对照

Mac 使用 Metal 运行下列命令。生成的截图和单页对照位于 native-build。对照页依赖预先保留的首版截图 before/{雪场ID}-carve.jpg。原版参考图从本机 raw_data/精细化验收/shots 读取。

```sh
scripts/native/试玩.command -- --visual-test --site=jiangjunshan
scripts/native/试玩.command -- --visual-test --site=jl_beidahu
scripts/native/试玩.command -- --visual-test --site=jl_songhuahu --board
python3 scripts/native/gallery.py
```

## 内容版本与信任边界

原生渲染器、着色器与资源白名单更新需要新版客户端。重建内容包后，使用同一组 native-build/bakes 产物构建地图增量包。不要每次发布地图时重新采样角色，否则细微的动画状态差异也会改变文件哈希。

- content.py 把 21 家雪场、共用模型和音乐打成以 SHA-256 命名的对象。用 RSA-SHA256 签名目录。包内 trust.ski 为公钥。客户端只读取事先声明的资源类型，禁止远程脚本和游戏代码包。发布前只使用可信美术资产。GLB 不允许外部 URI。
- 首次 embed 生成本机开发密钥 native-build/secrets/development.pem。正式发布必须在首个生产构建之前设置 OPENSKI_SIGNING_KEY 指向单独保管的签名私钥。保留可恢复备份。公钥随客户端固定，任意更换会使已安装客户端拒收更新。私钥和 OSS 凭据禁止进入 App、资源包或版本库。
- 默认离线模式，origin.ski 为空。联云前须提供可从手机访问的 HTTPS 静态入口，映射到私有 OSS 的 openski/v1/test/ 或 live/ 前缀。可用具备私有回源权限的 CDN 或只读代理。禁止在手机中存放 OSS AccessKey。对外只暴露内容目录及哈希对象。客户端不跟随重定向。
- 内置 R1。更新时比较目录版本、签名及最低兼容版本，下载缺失的单个文件到临时区，逐个验哈希后原子提交目录。滑行过程中不切换，返回选场或重启时启用。大于 128 MiB 的单次增量暂缓。已完成的文件可复用，单文件的字节级断点续传、缓存清理与流量偏好待做。离线能使用最近通过校验的版本。要主动回滚已发布的内容，需将上一版源数据以更高序号重签发布。
- 本地联调 hot_test.py 通过回环地址发放仅改一项的将军山 R2，模拟篡改文件、重启、缓存损坏，使用独立临时目录。test_publish.py 用内存存储验证发布顺序。每条通道只使用一个发布进程。线上前先用测试渠道做回读和断网测试。
- 临时测试数据位于 native-build/demo，正式资源构建位于 native-build/releases。下列命令默认仅进行离线验证。确认私有桶、地域和 HTTPS 地址后，先设定 EMBED_ORIGIN 再导出联云客户端。只在确认发布时才加 --publish --bucket 和 --region。发布程序不会创建桶或更改桶权限。

```sh
python3 scripts/native/content.py embed --origin "$EMBED_ORIGIN" --revision 1
python3 scripts/native/content.py release --revision 2
python3 scripts/native/publish.py 2 --channel test
```

## 数据和音频

地图 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，ODbL 1.0。参考 [东北数据说明](../docs/northeast.md)、[模型来源](../public/models/CREDITS.md) 和 [音乐署名](../public/audio/bgm/CREDITS.md)。游戏中的地形和雪道不用于现场导航。
