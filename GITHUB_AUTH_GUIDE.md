# GitHub 登录凭据获取与上传指南

本项目需要 GitHub 账号 `wodty` 的登录凭据才能发布。
出于安全原因，不要把密码、Token、验证码发到任何聊天窗口。

## 推荐方式 A：GitHub CLI 浏览器登录

在本地电脑安装 GitHub CLI 后执行：

```bash
cd navidrome-lyric-stage
gh auth login
```

选择：

1. GitHub.com
2. HTTPS
3. Login with a web browser
4. 按网页提示完成登录

然后创建公开仓库并上传：

```bash
gh repo create wodty/navidrome-lyric-stage --public --source=. --remote=origin --push
```

这是最安全、最简单的方式。

## 备用方式 B：Personal Access Token

如果不用 GitHub CLI，可以创建 Token。

1. 打开 GitHub：
   https://github.com/settings/tokens

2. 创建 Personal access token：
   - Note：`navidrome-lyric-stage publish`
   - Expiration：建议 7 天或 30 天
   - 如果是 Classic token，勾选：
     - `public_repo`
   - 如果创建公开仓库时失败，再重新创建并勾选 `repo`

3. 配置 Git 凭据管理器：

Windows：

```bash
git config --global credential.helper manager
```

macOS：

```bash
git config --global credential.helper osxkeychain
```

Linux：

```bash
git config --global credential.helper 'cache --timeout=3600'
```

4. 上传：

```bash
cd navidrome-lyric-stage
git init -b main
git add .
git commit -m "Initial release: Navidrome Lyric Stage 1.0.0"
git remote add origin https://github.com/wodty/navidrome-lyric-stage.git
git push -u origin main
```

出现登录提示时：

- Username：`wodty`
- Password：粘贴刚才生成的 Token

不要把 Token 发到聊天里。

## 发布后安装地址

```
https://raw.githubusercontent.com/wodty/navidrome-lyric-stage/main/navidrome-lyric-stage.user.js
```
