# 数林服务器部署说明

本项目必须以 `/mathtree/` 作为站点基路径运行。不要部署到域名根路径。

## 运行架构

- `site-builder`：监听 `content/`，内容变化后自动构建并切换发布版本。
- `site`：Nginx，对外提供 `/mathtree/`。
- 静态发布版本位于 `publish/`，Nginx 读取 `publish/current`。
- 不使用数据库、Redis 或额外后端服务。

## 建议目录

```text
/opt/mathtree
```

## 首次部署

```bash
cd /opt
git clone https://github.com/TsaiDuck/MathTree.git mathtree
cd /opt/mathtree

cp .env.example .env
```

编辑 `.env`：

```dotenv
STUDY_PORT=8090
PUBLIC_BASE_PATH=/mathtree
PUBLIC_SITE_URL=https://实际域名
```

检查端口：

```bash
ss -ltnp | grep -E ':8090|:80|:443'
```

启动：

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f site-builder
```

等待日志出现：

```text
[publish] 发布成功
```

验证：

```bash
curl -I http://127.0.0.1:8090/mathtree/
curl -I http://127.0.0.1:8090/mathtree/study/math/high-school/handbook/
curl -I http://127.0.0.1:8090/mathtree/study/math/high-school/exam-papers/
```

根路径 `/` 会返回 `302` 并跳转到 `/mathtree/`。

## 已有 Nginx 时反向代理

如果服务器的 `80/443` 已由现有 Nginx 管理，不要停止或覆盖现有站点，只添加以下配置：

```nginx
location = /mathtree {
    return 301 /mathtree/;
}

location /mathtree/ {
    proxy_pass http://127.0.0.1:8090;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

`proxy_pass` 后不要添加路径或末尾斜杠，否则 `/mathtree` 前缀可能被剥离。

修改 Nginx 配置前先备份，检查后再平滑重载：

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## 更新网站

代码或依赖更新：

```bash
cd /opt/mathtree
git pull --ff-only
docker compose up -d --build
```

只更新 Markdown、图片或试卷文件时，`site-builder` 会自动检测并发布，不需要重建镜像。

手动触发发布：

```bash
docker compose exec site-builder npm run publish
```

## 最终检查

1. `http://127.0.0.1:8090/mathtree/` 返回 `200`。
2. 公网 `/mathtree/` 能打开首页。
3. Logo、favicon、公式字体和正文图片正常。
4. `/mathtree/study/math/high-school/exam-papers/` 能打开，PDF 返回 `application/pdf`。
5. 修改任意 Markdown 后，构建日志会自动出现新的“发布成功”。
