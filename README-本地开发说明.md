# 本地开发说明

## 1. 项目简介

本项目是一个个人博客系统，包含前端博客页面、后台管理、用户系统以及站内 Agent 对话功能。

本地开发时，前后端都在同一个项目中维护：

- `src/`：前端 React 项目
- `api/`：后端 Express 项目

---

## 2. 环境要求

建议本地准备以下环境：

- `Node.js 20 LTS` 或更高版本
- `npm 10+`
- `Git`

可用以下命令检查：

```bash
node -v
npm -v
git --version
```

---

## 3. 安装依赖

在项目根目录执行：

```bash
npm install
```

---

## 4. 环境变量配置

### 4.1 创建配置文件

将 `.env.example` 复制为 `.env`：

```bash
copy .env.example .env
```

如果你使用 PowerShell，也可以直接手动复制文件。

### 4.2 关键配置项

至少建议检查这些字段：

```env
PORT=3003
JWT_SECRET=your-secret
PUBLIC_BASE_URL=http://localhost:5173
OWNER_USERNAME=Catalyst
OWNER_EMAIL=your-email@example.com
```

如果要启用 Agent，还需要配置一个模型提供商。

示例：

```env
LLM_PROVIDER=dashscope
DASHSCOPE_API_KEY=
DASHSCOPE_MODEL=qwen-turbo

DEEPSEEK_API_KEY=
DEEPSEEK_MODEL=deepseek-chat

OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
```

说明：

- `LLM_PROVIDER` 可选 `deepseek`、`dashscope`、`openai`
- 如果显式指定了 `LLM_PROVIDER`，则必须同时配置对应 Key
- 如果不指定，后端会按内置顺序选择可用 Provider

### 4.3 邮件功能配置

如果需要邮箱验证，请继续配置 SMTP：

```env
SMTP_HOST=
SMTP_PORT=
SMTP_SECURE=
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
```

---

## 5. 启动方式

### 5.1 同时启动前后端

```bash
npm run dev
```

该命令会同时启动：

- 前端开发服务
- 后端开发服务

### 5.2 单独启动前端

```bash
npm run client:dev
```

默认用于页面开发、样式调整、前端调试。

### 5.3 单独启动后端

```bash
npm run server:dev
```

默认使用 `nodemon` 监听 `api/` 下文件变化。

---

## 6. 常用脚本

```bash
npm run dev
npm run client:dev
npm run server:dev
npm run build
npm run lint
npm run check
npm run preview
```

说明：

- `dev`：同时启动前后端
- `build`：构建前端生产包并做 TypeScript 构建检查
- `lint`：执行 ESLint
- `check`：执行 TypeScript 类型检查
- `preview`：本地预览前端构建结果

---

## 7. 本地访问地址

常见情况下：

- 前端开发地址：`http://localhost:5173`
- 后端接口地址：`http://localhost:3003`

示例接口：

- `http://localhost:3003/api/v1/posts`
- `http://localhost:3003/api/v1/chat`

---

## 8. 目录说明

```text
src/
  components/   前端通用组件
  config/       站点配置
  pages/        页面组件
  stores/       Zustand 状态管理
  lib/          前端工具函数和 API 封装

api/
  routes/       后端路由
  middleware/   中间件
  repositories/ 数据读写层
  lib/          后端工具函数
```

---

## 9. 本地开发建议流程

### 9.1 新功能开发

推荐顺序：

1. 先确认需求
2. 修改前端或后端代码
3. 本地执行 `npm run dev`
4. 手动验证页面或接口
5. 执行 `npm run lint`
6. 执行 `npm run check`
7. 提交 Git

### 9.2 提交代码

```bash
git add .
git commit -m "feat: 功能说明"
git push
```

---

## 10. 常见问题

### 10.1 启动后端时报端口占用

检查 `3003` 是否被其他进程占用：

```powershell
netstat -ano | findstr :3003
```

### 10.2 修改 `.env` 后不生效

原因通常是后端未重启。

处理方式：

- 停掉当前后端进程
- 重新执行 `npm run server:dev`

### 10.3 聊天接口不可用

优先检查：

- `.env` 中是否配置了正确的 LLM Provider
- 对应 API Key 是否有效
- 后端启动日志中是否有上游接口报错

### 10.4 邮箱验证发不出去

优先检查：

- SMTP 配置是否完整
- 发信账号和授权码是否正确
- 邮箱服务商是否限制外部 SMTP

### 10.5 页面能打开但接口报错

优先检查：

- 后端是否启动
- `http://localhost:3003/api/v1/posts` 是否可访问
- 前端请求地址配置是否正确

---

## 11. 调试建议

- 前端问题：优先看浏览器控制台和 Network
- 后端问题：优先看终端输出
- 数据问题：直接检查 `data/` 目录中的 JSON 文件
- 权限问题：重点检查用户角色和 JWT 登录状态

---

## 12. 相关文档

- `README.md`
- `README-部署说明.md`
- `博客运维手册.md`
- `.trae/documents/个人博客-PRD.md`
- `.trae/documents/个人博客-技术架构.md`
