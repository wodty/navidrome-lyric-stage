# Navidrome Lyric Stage

一个给 Navidrome Web UI 使用的 Tampermonkey 油猴脚本。

它从当前播放歌曲的内嵌标签中读取歌词，显示多行歌词舞台效果：

- 当前行居中高亮；
- 邻近行半透明；
- 远处行进一步淡化；
- 支持歌曲封面作为背景；
- 支持非全屏固定歌词框；
- 支持铺满页面模式；
- 支持控制面板实时调整字号、行数、透明度、颜色、留白等。

## 安装

1. 浏览器安装 Tampermonkey。
2. 打开 Raw 文件：
   https://raw.githubusercontent.com/wodty/navidrome-lyric-stage/main/navidrome-lyric-stage.user.js
3. 点击“安装”。
4. 脚本默认没有设置 `@match`。请在脚本头部按你的 Navidrome 地址添加一行，例如：

   ```js
   // @match        https://你的域名:端口/*
   ```

5. 打开你的 Navidrome 页面并播放歌曲。

## 匹配地址

脚本默认不写死任何 `@match`，避免绑定某个具体域名。

安装后请按你的实际 Navidrome 地址自行添加 `@match`。

## 功能

- 读取 MP3 ID3 USLT/SYLT/TXXX；
- 读取 FLAC Vorbis LYRICS；
- 读取 M4A ©lyr；
- 读取 Ogg/普通文本 LYRICS；
- 当前行自动跟随播放时间；
- 鼠标可穿透歌词区域，不影响原页面操作；
- 设置自动保存在浏览器 localStorage。

## 控制面板

页面右下角有“词”按钮，点击后打开设置面板。

可调整：

- 字号；
- 当前行大小；
- 显示行数；
- 行间距；
- 整体透明；
- 邻近透明；
- 远处透明；
- 边缘淡化；
- 当前行偏移；
- 封面模糊/暗度/缩放/透明；
- 歌词开关。

## 说明

本项目名称与代码均为独立实现，不依赖其他项目名称或项目代码。
