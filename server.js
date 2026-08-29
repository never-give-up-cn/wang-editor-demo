const express = require('express');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;

// 中间件
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 静态文件服务
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// 上传配置
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const name = Date.now() + '-' + Math.round(Math.random() * 1E9) + ext;
    cb(null, name);
  }
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

// ============================================
// 数据存储（使用 CSV 文件持久化）
// ============================================
const DATA_DIR = path.join(__dirname, 'data');
const CSV_FILE = path.join(DATA_DIR, 'articles.csv');
const CSV_HEADER = 'id,title,summary,content,createdAt,updatedAt';

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

// CSV 字段转义：包含逗号、换行、双引号时，用双引号包裹
function csvEscape(field) {
  if (field === null || field === undefined) field = '';
  const str = String(field);
  if (str.includes(',') || str.includes('\n') || str.includes('\r') || str.includes('"')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

// CSV 行解析：正确处理双引号包裹的字段
function csvParseLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++; // 跳过下一个引号
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        fields.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
  }
  fields.push(current);
  return fields;
}

function loadArticles() {
  ensureDataDir();
  if (!fs.existsSync(CSV_FILE)) {
    return [];
  }
  const content = fs.readFileSync(CSV_FILE, 'utf-8');
  const lines = content.split(/\r?\n/).filter(line => line.trim() !== '');

  // 跳过表头
  if (lines.length <= 1) return [];

  const articles = [];
  for (let i = 1; i < lines.length; i++) {
    const fields = csvParseLine(lines[i]);
    if (fields.length >= 6) {
      articles.push({
        id: fields[0],
        title: fields[1],
        summary: fields[2],
        content: fields[3],
        createdAt: fields[4],
        updatedAt: fields[5]
      });
    }
  }
  return articles;
}

function saveArticles(articles) {
  ensureDataDir();
  const rows = [CSV_HEADER];
  for (const a of articles) {
    const row = [
      csvEscape(a.id),
      csvEscape(a.title),
      csvEscape(a.summary),
      csvEscape(a.content),
      csvEscape(a.createdAt),
      csvEscape(a.updatedAt)
    ].join(',');
    rows.push(row);
  }
  fs.writeFileSync(CSV_FILE, rows.join('\n'), 'utf-8');
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

// 初始化一些示例数据
function initData() {
  const articles = loadArticles();
  if (articles.length === 0) {
    const sampleArticles = [
      {
        id: generateId(),
        title: '欢迎使用 wangEditor 富文本编辑器',
        content: '<h2>欢迎！</h2><p>这是一个基于 <strong>wangEditor</strong> 的富文本编辑器示例。</p><p>支持以下功能：</p><ul><li>增删改查</li><li>图片上传</li><li>只读预览模式</li></ul>',
        summary: 'wangEditor 富文本编辑器功能介绍',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      {
        id: generateId(),
        title: 'wangEditor 特性介绍',
        content: '<h2>wangEditor 特性</h2><p>wangEditor 是一款基于 javascript 的所见即所得富文本编辑器。</p><h3>主要特点</h3><ul><li>轻量级，压缩后体积小</li><li>支持现代浏览器</li><li>支持多种内容格式</li><li>易于集成和定制</li></ul>',
        summary: '介绍 wangEditor 的主要特性',
        createdAt: new Date(Date.now() - 86400000).toISOString(),
        updatedAt: new Date(Date.now() - 86400000).toISOString()
      },
      {
        id: generateId(),
        title: '快速开始指南',
        content: '<h2>快速开始</h2><p>三步即可开始使用 wangEditor：</p><ol><li>安装依赖：<code>npm install @wangeditor/editor</code></li><li>在 HTML 中引入编辑器</li><li>初始化编辑器实例</li></ol><p>详细文档请参考官方文档。</p>',
        summary: '快速上手 wangEditor 的三步指南',
        createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
        updatedAt: new Date(Date.now() - 2 * 86400000).toISOString()
      }
    ];
    saveArticles(sampleArticles);
    console.log('✅ 已初始化示例数据');
  }
}

// ============================================
// API 路由 - 增删改查
// ============================================

// 获取所有文章
app.get('/api/articles', (req, res) => {
  const articles = loadArticles();
  // 返回列表（不含完整内容，节省带宽）
  const list = articles.map(({ id, title, summary, createdAt, updatedAt }) => ({
    id, title, summary, createdAt, updatedAt
  }));
  list.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  res.json({ code: 0, data: list });
});

// 获取单篇文章
app.get('/api/articles/:id', (req, res) => {
  const articles = loadArticles();
  const article = articles.find(a => a.id === req.params.id);
  if (!article) {
    return res.status(404).json({ code: 1, message: '文章不存在' });
  }
  res.json({ code: 0, data: article });
});

// 创建文章
app.post('/api/articles', (req, res) => {
  const { title, content, summary } = req.body;
  if (!title || !content) {
    return res.status(400).json({ code: 1, message: '标题和内容不能为空' });
  }
  const articles = loadArticles();
  const newArticle = {
    id: generateId(),
    title,
    content,
    summary: summary || title,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  articles.push(newArticle);
  saveArticles(articles);
  res.json({ code: 0, data: newArticle, message: '创建成功' });
});

// 更新文章
app.put('/api/articles/:id', (req, res) => {
  const articles = loadArticles();
  const index = articles.findIndex(a => a.id === req.params.id);
  if (index === -1) {
    return res.status(404).json({ code: 1, message: '文章不存在' });
  }
  const { title, content, summary } = req.body;
  if (title !== undefined) articles[index].title = title;
  if (content !== undefined) articles[index].content = content;
  if (summary !== undefined) articles[index].summary = summary;
  articles[index].updatedAt = new Date().toISOString();
  saveArticles(articles);
  res.json({ code: 0, data: articles[index], message: '更新成功' });
});

// 删除文章
app.delete('/api/articles/:id', (req, res) => {
  let articles = loadArticles();
  const index = articles.findIndex(a => a.id === req.params.id);
  if (index === -1) {
    return res.status(404).json({ code: 1, message: '文章不存在' });
  }
  articles.splice(index, 1);
  saveArticles(articles);
  res.json({ code: 0, message: '删除成功' });
});

// 图片上传（兼容 wangEditor v5 响应格式）
app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.json({ errno: 1, message: '请选择文件' });
  }
  const url = `/uploads/${req.file.filename}`;
  // wangEditor v5 要求的格式: { errno: 0, data: [{ url, alt, href }] }
  res.json({
    errno: 0,
    data: [
      { url, alt: req.file.originalname, href: url }
    ]
  });
});

// ============================================
// 页面路由
// ============================================
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// 启动服务器
initData();
app.listen(PORT, () => {
  console.log(`
  ╔══════════════════════════════════════════╗
  ║   wangEditor 富文本编辑器 CRUD 示例      ║
  ║   服务已启动: http://localhost:${PORT}       ║
  ╚══════════════════════════════════════════╝
  `);
});
