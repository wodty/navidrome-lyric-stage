以下是在自己电脑上发布到 GitHub 的步骤：

1. 进入项目目录：

```bash
cd navidrome-lyric-stage
```

2. 初始化仓库：

```bash
git init -b main
git add .
git commit -m "Initial release: Navidrome Lyric Stage 1.0.0"
```

3. 在 GitHub 网页新建公开仓库：

仓库名：

```
navidrome-lyric-stage
```

可见性：

```
Public
```

不要勾选 README / LICENSE / .gitignore，因为本地已经创建。

4. 添加远程并上传，把 wodty 换成你的 GitHub 用户名：

```bash
git remote add origin https://github.com/wodty/navidrome-lyric-stage.git
git push -u origin main
```

如果网页要求登录，GitHub 会弹出浏览器或要求 Personal Access Token。
不要把 Token 发到聊天里。
