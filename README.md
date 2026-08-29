# wangEditor 富文本编辑器

基于 [wangEditor](https://github.com/wangeditor-team/wangEditor) 的富文本编辑器，支持增删改查功能，数据存储为 CSV 格式。

## 功能特性

- ✅ 文章列表展示
- ✅ 新建文章
- ✅ 编辑文章
- ✅ 删除文章（带确认弹窗）
- ✅ 只读预览模式（查看时不可编辑）
- ✅ 图片上传
- ✅ CSV 数据持久化

## 技术栈

| 技术 | 说明 |
|------|------|
| wangEditor v5 | 富文本编辑器（CDN 引入） |
| Node.js + Express | 后端服务 |
| 原生 JS/HTML/CSS | 前端页面 |
| CSV | 数据存储 |

## 快速开始

### 安装依赖

```bash
npm install
```

### 启动服务

```bash
npm start
```

浏览器访问 http://localhost:3000

## 项目结构

```
├── server.js              # Express 后端服务
├── package.json           # 项目配置
├── public/                # 前端静态文件
│   ├── index.html         # 主页面
│   ├── css/style.css      # 样式文件
│   └── js/app.js          # 前端逻辑
├── data/                  # 数据存储
│   └── articles.csv       # 文章数据
└── uploads/               # 图片上传目录
```

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/articles` | 获取文章列表 |
| GET | `/api/articles/:id` | 获取单篇文章 |
| POST | `/api/articles` | 创建文章 |
| PUT | `/api/articles/:id` | 更新文章 |
| DELETE | `/api/articles/:id` | 删除文章 |
| POST | `/api/upload` | 上传图片 |

## 使用说明

1. **查看文章**：点击文章标题进入只读模式
2. **编辑文章**：点击「编辑」按钮进入编辑模式
3. **新建文章**：点击「新建文章」按钮
4. **删除文章**：点击「删除」按钮并确认

## License

MIT
