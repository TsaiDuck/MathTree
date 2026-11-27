# 数林

基于 Astro Starlight、KaTeX、Pagefind 和 Nginx 的静态学习资料站。Markdown 与图片放在 `content/`，构建时自动生成多级目录、正文页、文章内标题目录、搜索索引和优化后的图片。

服务器部署细节见 [`docs/SERVER_DEPLOY.md`](docs/SERVER_DEPLOY.md)。站点正式基路径为 `/mathtree/`。

## 更新资料

资料目录是唯一内容源：

```text
content/
└─ math/
   ├─ junior-high/
   │  ├─ handbook/          # 初中数学知识手册
   │  └─ exam-papers/
   └─ high-school/
      ├─ handbook/          # 高中数学知识手册
      │  ├─ 00-总目录与使用说明.md
      │  ├─ 01-集合与常用逻辑用语.md
      │  ├─ ...
      │  └─ 图/
      │     ├─ fig02-二次函数.png
      │     └─ ...
      └─ exam-papers/       # 高考试卷、答案和索引
         ├─ index.md
         └─ 2021/ ... 2025/
```

新增或修改 Markdown 后，不需要手动创建页面或修改侧栏。以新增第 14 章为例：

1. 在 `content/math/high-school/handbook/` 新建 `14-复数进阶.md`。
2. 如果文档需要图片，可以放在同目录的子文件夹中，并使用相对路径引用，例如 `![说明](图/示例.png)`。
3. 保存文件。
4. 自动构建容器检测到变化后，会重新生成页面、侧栏和搜索索引。
5. 等待日志显示“发布成功”后刷新网站。

构建前会自动检查 Markdown 中引用的本地图片和 `.md` 内部链接。如果引用目标不存在，构建会失败，当前线上版本不会被替换。

试卷 PDF、DOCX 等文件放在 `exam-papers/` 对应目录后，同步脚本会复制到网站的 `/downloads/` 静态目录，并把 Markdown 中的相对文件链接转换为浏览器可访问地址。PDF 可直接在浏览器中查看，DOCX 会作为附件下载。

查看自动构建日志：

```bash
docker compose logs -f site-builder
```

成功时会显示：

```text
[publish] 发布成功：20261127-...，耗时 ... 秒。Nginx 已切换到新版本。
```

如果 Markdown 报错或图片路径错误，构建会失败，Nginx 继续保留上一个成功版本。

## 手动重新构建

容器正在运行时，执行：

```bash
docker compose exec site-builder npm run publish
```

也可以重启构建容器，它会在启动后立即发布一次：

```bash
docker compose restart site-builder
```

只修改了 Markdown、图片或试卷文件时，不需要重新构建 Docker 镜像。

只有修改页面样式、Astro 配置、自动构建脚本或依赖时，才需要更新镜像：

```bash
docker compose up -d --build
```

## 本地预览

首次安装：

```powershell
npm install
```

开发预览：

```powershell
npm run dev
```

生成静态文件：

```powershell
npm run build
```

生成并切换当前发布版本：

```powershell
npm run publish
```

## 启动正式站点

在服务器项目目录执行：

```bash
docker compose up -d --build
```

默认访问地址：

```text
http://服务器IP:8090/mathtree/
```

如需修改端口，在 `.env` 中设置：

```dotenv
STUDY_PORT=8090
PUBLIC_BASE_PATH=/mathtree
PUBLIC_SITE_URL=https://你的域名
```

如果服务器已有负责 HTTPS 的 Nginx，建议把该站点作为独立上游，只对外开放已有的 `80/443`，不直接暴露容器端口。

## 内容规则

- 文件标题优先读取 Markdown frontmatter 中的 `title`，没有时读取第一个 `# 标题`。
- 当前同步脚本会补全 `title`、`description` 和 `sidebar.order`，因此现有资料可以直接维护。
- 以 `00-` 开头的文件会作为所在目录的总目录页。
- 数字前缀决定侧栏顺序，例如 `02-函数.md` 排在 `03-基本初等函数.md` 前。
- 隐藏文件不会同步。
- Markdown 中的图片建议使用相对路径，便于连同文档一起迁移。
- 公式支持 `$...$` 和独占多行的 `$$...$$`，由本地 KaTeX 渲染。

## 发布结构

每次成功发布都会生成一个新版本：

```text
publish/
├─ releases/
│  ├─ 20261127-...
│  └─ ...
└─ current -> releases/20261127-...
```

Nginx 始终读取 `publish/current`。站点保留最近 5 个成功版本，方便排查问题。

## 常用命令

```bash
docker compose up -d --build      # 启动或更新服务
docker compose ps                 # 查看服务状态
docker compose logs -f            # 查看全部日志
docker compose logs -f site-builder
docker compose exec site-builder npm run publish
docker compose restart site-builder
```
