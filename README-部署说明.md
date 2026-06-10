# 部署说明

## 1. 部署目标

将博客部署到公网服务器，并满足以下要求：

- 浏览器可通过域名访问网站
- 前端页面可正常打开
- 后端接口可稳定响应
- HTTPS 证书可正常工作
- 后端服务可开机自启并常驻运行

当前项目采用的线上部署方案为：

- 服务器系统：`Windows Server 2022`
- Web 服务：`IIS`
- 反向代理：`URL Rewrite + ARR`
- 后端运行：`Node.js`
- 服务托管：`NSSM`
- HTTPS：`win-acme`

---

## 2. 服务器准备

### 2.1 安装基础软件

建议安装：

- `Node.js 20 LTS`
- `Git for Windows`
- `IIS`
- `URL Rewrite`
- `Application Request Routing (ARR)`
- `NSSM`
- `win-acme`

### 2.2 验证基础环境

```powershell
node -v
npm -v
git --version
```

---

## 3. 获取项目代码

### 3.1 首次部署

```powershell
cd C:\
mkdir apps
cd C:\apps
git clone 你的仓库地址 catalyst-blog
cd C:\apps\catalyst-blog
npm install
```

### 3.2 后续更新

```powershell
cd C:\apps\catalyst-blog
git pull
npm install
```

---

## 4. 配置环境变量

在服务器项目根目录创建 `.env`。

至少建议填写：

```env
PORT=3003
JWT_SECRET=your-secret
PUBLIC_BASE_URL=https://catalyst-blog.top
OWNER_USERNAME=Catalyst
OWNER_EMAIL=your-email@example.com
LLM_PROVIDER=dashscope
```

并根据你的实际使用情况填写：

- `DASHSCOPE_API_KEY`
- `DEEPSEEK_API_KEY`
- `OPENAI_API_KEY`
- `SMTP_*`

说明：

- 如果修改了 `.env`，需要重启后端服务
- 不要把 `.env` 提交到仓库

---

## 5. 构建前端

在服务器上执行：

```powershell
cd C:\apps\catalyst-blog
npm run build
```

构建完成后，前端静态文件会输出到：

- `C:\apps\catalyst-blog\dist`

---

## 6. 配置 IIS 托管前端

### 6.1 创建站点

在 `IIS 管理器` 中：

1. 新建站点 `catalyst-blog`
2. 物理路径指向 `C:\apps\catalyst-blog\dist`
3. 绑定域名 `catalyst-blog.top`
4. 端口设置为 `80`

### 6.2 站点绑定

建议至少包含：

- `http` + `80` + `catalyst-blog.top`
- `https` + `443` + `catalyst-blog.top`

---

## 7. 配置反向代理

需要在前端目录中存在 `web.config`，用于：

- 将 `/api/*` 转发到 `http://127.0.0.1:3003`
- 将前端路由统一回退到 `index.html`

参考配置：

```xml
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <system.webServer>
    <rewrite>
      <rules>
        <rule name="ReverseProxyApi" stopProcessing="true">
          <match url="^api/(.*)$" />
          <action type="Rewrite" url="http://127.0.0.1:3003/api/{R:1}" appendQueryString="true" />
        </rule>

        <rule name="SpaFallback" stopProcessing="true">
          <match url=".*" />
          <conditions logicalGrouping="MatchAll">
            <add input="{REQUEST_FILENAME}" matchType="IsFile" negate="true" />
            <add input="{REQUEST_FILENAME}" matchType="IsDirectory" negate="true" />
            <add input="{REQUEST_URI}" pattern="^/api/" negate="true" />
          </conditions>
          <action type="Rewrite" url="/index.html" />
        </rule>
      </rules>
    </rewrite>
  </system.webServer>
</configuration>
```

---

## 8. 注册后端为 Windows 服务

### 8.1 服务目标

将后端注册为 Windows 服务，避免每次开机后都手动运行：

- 服务名：`catalyst-blog-api`

### 8.2 建议的 NSSM 配置

`Application` 页：

- `Path`：`C:\Program Files\nodejs\node.exe`
- `Startup directory`：`C:\apps\catalyst-blog`
- `Arguments`：`.\node_modules\tsx\dist\cli.mjs api\server.ts`

### 8.3 服务控制命令

```powershell
sc.exe start catalyst-blog-api
sc.exe stop catalyst-blog-api
sc.exe query catalyst-blog-api
```

### 8.4 验证服务是否启动成功

```powershell
sc.exe query catalyst-blog-api
netstat -ano | findstr :3003
curl.exe http://127.0.0.1:3003/api/v1/posts
```

如果显示：

- 服务为 `RUNNING`
- `3003` 端口正在监听
- 本机接口能返回 JSON

则说明后端服务正常。

---

## 9. 配置 HTTPS

使用 `win-acme` 为 IIS 站点签发证书。

常见步骤：

1. 进入 `C:\tools\win-acme`
2. 执行 `.\wacs.exe`
3. 选择对应 IIS 站点
4. 按提示完成证书申请和绑定

成功后应确认：

- IIS 存在 `443` 绑定
- 浏览器访问域名时有安全锁
- 证书可自动续期

---

## 10. 阿里云与网络设置

需要确保以下内容正常：

- 域名已解析到公网 IP
- 阿里云安全组已放行 `80` 和 `443`
- Windows 防火墙已放行 `80` 和 `443`

检查 DNS：

```powershell
Resolve-DnsName catalyst-blog.top
```

---

## 11. 首次上线后的验证

建议依次执行：

```powershell
sc.exe query catalyst-blog-api
curl.exe http://127.0.0.1:3003/api/v1/posts
curl.exe https://catalyst-blog.top/api/v1/posts
curl.exe -I https://catalyst-blog.top
```

判断方式：

- 第一条正常：服务已运行
- 第二条正常：本机后端正常
- 第三条正常：IIS 反向代理正常
- 第四条正常：前端和 HTTPS 正常

---

## 12. 后续更新流程

### 12.1 本机提交代码

```powershell
git add .
git commit -m "你的更新说明"
git push
```

### 12.2 服务器拉取并重启

```powershell
cd C:\apps\catalyst-blog
git pull
npm install
npm run build
sc.exe stop catalyst-blog-api
sc.exe start catalyst-blog-api
sc.exe query catalyst-blog-api
```

---

## 13. 回滚建议

如果更新后网站异常，建议按以下方式处理：

1. 先恢复上一版代码
2. 重新执行 `npm install`
3. 重新执行 `npm run build`
4. 重启 `catalyst-blog-api`
5. 如有数据修改，再恢复 `data` 目录备份

---

## 14. 常见故障

### 14.1 站点能打开但接口报错

优先检查：

- 后端服务是否 `RUNNING`
- `http://127.0.0.1:3003/api/v1/posts` 是否可访问
- IIS 反向代理规则是否正常

### 14.2 域名打不开

优先检查：

- DNS 是否正确解析
- IIS 站点是否启动
- 80 / 443 是否放行

### 14.3 HTTPS 异常

优先检查：

- IIS 的 `443` 绑定
- `win-acme` 证书和续期任务

### 14.4 服务启动失败

优先检查：

- `sc.exe query catalyst-blog-api`
- `3003` 是否被占用
- `.env` 是否有误
- Node 路径与 NSSM 参数是否正确

---

## 15. 相关文档

- `README.md`
- `README-本地开发说明.md`
- `博客运维手册.md`
