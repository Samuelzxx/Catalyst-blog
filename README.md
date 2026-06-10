# Catalyst 的个人博客

一个基于 `React + TypeScript + Vite + Express` 的个人博客项目，支持文章展示、后台写作发布、用户注册登录、评论互动，以及站内 Agent 对话。

## 功能概览

- 博客首页、文章列表、文章详情
- 文章搜索与 Markdown 渲染
- 用户注册、登录、邮箱验证
- 站长 / 管理员 / 普通用户角色权限
- 文章点赞、点踩、收藏、评论、回复
- 评论区赞踩、管理员删评、用户禁言
- 站内 Agent 聊天接口
- 支持 `DeepSeek / DashScope / OpenAI` 多 Provider 切换
- Windows Server + IIS + NSSM 部署

## 技术栈

### 前端

- React
- TypeScript
- Vite
- React Router
- Tailwind CSS
- Zustand
- react-markdown

### 后端

- Express
- TypeScript
- JWT
- Nodemailer
- 本地 JSON 文件存储

## 项目结构

```text
.
├─ src/                 # 前端源码
├─ api/                 # 后端源码
├─ public/              # 静态资源
├─ data/                # 运行期 JSON 数据
├─ .trae/documents/     # PRD 与技术架构文档
├─ 博客运维手册.md       # 线上运维手册
├─ README-本地开发说明.md
└─ README-部署说明.md
```

## 本地开发

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

复制 `.env.example` 为 `.env`，并按需填写配置。

至少建议检查这些字段：

- `PORT`
- `JWT_SECRET`
- `PUBLIC_BASE_URL`
- `OWNER_USERNAME`
- `OWNER_EMAIL`
- `SMTP_*`
- `LLM_PROVIDER`
- 对应的 API Key

### 3. 启动项目

```bash
npm run dev
```

默认会同时启动：

- 前端开发服务
- 后端开发服务

## 常用脚本

```bash
npm run dev
npm run build
npm run server:dev
npm run client:dev
npm run lint
npm run check
```

## 文档导航

- 本地开发说明：`README-本地开发说明.md`
- 部署说明：`README-部署说明.md`
- 运维手册：`博客运维手册.md`
- 产品文档：`.trae/documents/个人博客-PRD.md`
- 技术架构：`.trae/documents/个人博客-技术架构.md`

## 部署概览

当前线上部署方案为：

- 前端静态文件由 `IIS` 托管
- `/api` 通过 `IIS + URL Rewrite + ARR` 反向代理到 `Node.js`
- 后端通过 `NSSM` 注册为 Windows 服务 `catalyst-blog-api`
- HTTPS 通过 `win-acme` 申请和续期

详细步骤见：`README-部署说明.md`

## 备注

- 当前项目以本地 JSON 文件作为数据存储，适合个人博客和轻量场景
- 如果后续需要更强的数据能力，可以继续迁移到数据库
- 如果启用第三方 LLM，请妥善保管 `.env` 中的密钥信息
