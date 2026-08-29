// ============================================
// 全局变量 & 工具函数
// ============================================
const API_BASE = '/api';
let editorInstance = null; // wangEditor 实例

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const app = $('#app');

// AJAX 请求封装
function request(url, options = {}) {
  const config = {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  };
  if (config.body && typeof config.body === 'object') {
    config.body = JSON.stringify(config.body);
  }
  return fetch(API_BASE + url, config)
    .then((res) => res.json())
    .then((data) => {
      if (data.code !== 0) throw new Error(data.message || '请求失败');
      return data;
    });
}

// Toast 提示
function showToast(message, type = 'success') {
  const container = $('#toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${message}</span>`;
  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('show'));
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

// 格式化日期
function formatDate(dateStr) {
  const d = new Date(dateStr);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 弹窗确认
let modalCallback = null;
function showModal(title, body, onConfirm) {
  $('#modalTitle').textContent = title;
  $('#modalBody').textContent = body;
  $('#modalOverlay').classList.add('active');
  modalCallback = onConfirm;
  $('#modalConfirmBtn').onclick = () => {
    closeModal();
    if (modalCallback) modalCallback();
  };
}
function closeModal() {
  $('#modalOverlay').classList.remove('active');
  modalCallback = null;
}

// 销毁编辑器
function destroyEditor() {
  if (editorInstance) {
    editorInstance.destroy();
    editorInstance = null;
  }
}

// ============================================
// 路由系统
// ============================================
function navigate(hash) {
  window.location.hash = hash;
}

function getRoute() {
  const hash = window.location.hash || '#/';
  const [path, query] = hash.slice(1).split('?');
  const params = {};
  if (query) {
    query.split('&').forEach((p) => {
      const [k, v] = p.split('=');
      params[k] = decodeURIComponent(v);
    });
  }
  return { path, params };
}

// ============================================
// 页面渲染
// ============================================

// --- 文章列表页 ---
function renderList() {
  destroyEditor();
  app.innerHTML = `
    <div class="page-header">
      <h1 class="page-title">📝 文章列表</h1>
      <a class="btn btn-primary" href="#/editor">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
        </svg>
        新建文章
      </a>
    </div>
    <div class="article-list" id="articleList">
      <div class="loading"><div class="spinner"></div><p>加载中...</p></div>
    </div>
  `;
  loadArticles();
}

function loadArticles() {
  request('/articles').then(({ data }) => {
    const list = $('#articleList');
    if (data.length === 0) {
      list.innerHTML = `
        <div class="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
            <line x1="12" y1="18" x2="12" y2="12"/>
            <line x1="9" y1="15" x2="15" y2="15"/>
          </svg>
          <p>暂无文章，点击上方按钮创建第一篇</p>
        </div>`;
      return;
    }
    list.innerHTML = data
      .map(
        (a) => `
      <div class="article-card" data-id="${a.id}">
        <div class="article-card-header">
          <a class="article-card-title" href="#/editor?id=${a.id}">${escapeHtml(a.title)}</a>
          <div class="article-card-actions">
            <button class="btn btn-sm btn-outline" onclick="navigate('#/editor?id=${a.id}&mode=edit')">✏️ 编辑</button>
            <button class="btn btn-sm btn-danger" onclick="deleteArticle('${a.id}', '${escapeHtml(a.title)}')">🗑️ 删除</button>
          </div>
        </div>
        <div class="article-card-summary">${escapeHtml(a.summary || '')}</div>
        <div class="article-card-meta">
          <span>📅 创建: ${formatDate(a.createdAt)}</span>
          <span>🔄 更新: ${formatDate(a.updatedAt)}</span>
        </div>
      </div>`
      )
      .join('');
  }).catch((err) => {
    showToast('加载失败: ' + err.message, 'error');
  });
}

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// 删除文章
function deleteArticle(id, title) {
  showModal('确认删除', `确定要删除文章「${title}」吗？此操作不可撤销。`, () => {
    request(`/articles/${id}`, { method: 'DELETE' })
      .then(() => {
        showToast('删除成功');
        loadArticles();
      })
      .catch((err) => showToast('删除失败: ' + err.message, 'error'));
  });
}

// --- 编辑器页（创建/编辑/查看） ---
function renderEditor(params) {
  destroyEditor();
  const isEdit = !!params.id;
  // viewMode: 有 id 且 mode 不是 edit 时，为查看模式
  const viewMode = isEdit && params.mode !== 'edit';
  const pageTitle = viewMode ? '📖 查看文章' : (isEdit ? '✏️ 编辑文章' : '✍️ 新建文章');

  app.innerHTML = `
    <div class="page-header">
      <h1 class="page-title">${pageTitle}</h1>
      ${viewMode ? `
        <button class="btn btn-primary" onclick="navigate('#/editor?id=${params.id}&mode=edit')">✏️ 编辑</button>
      ` : ''}
    </div>
    <div class="editor-wrapper ${viewMode ? 'view-mode' : ''}">
      <div class="form-group">
        <input type="text" class="title-input" id="articleTitle" placeholder="请输入文章标题..." ${viewMode ? 'readonly' : ''} />
      </div>
      <div class="form-group">
        <label>摘要（可选）</label>
        <textarea id="articleSummary" rows="2" placeholder="简短描述文章内容..." ${viewMode ? 'readonly' : ''}></textarea>
      </div>
      ${viewMode ? '' : '<div class="editor-toolbar-wrapper"><div id="toolbarContainer"></div></div>'}
      <div class="editor-content-wrapper">
        <div id="editorContainer" style="height: 400px;"></div>
      </div>
      <div class="editor-footer">
        <button class="btn btn-outline" onclick="navigate('#/')">← 返回列表</button>
        ${viewMode ? '' : `
          <button class="btn btn-primary" id="saveBtn" onclick="saveArticle('${params.id || ''}')">
            💾 ${isEdit ? '更新' : '发布'}
          </button>
        `}
      </div>
    </div>
  `;

  // 初始化 wangEditor
  initEditor(viewMode);
  if (isEdit) {
    loadArticleForEdit(params.id);
  }
}

function initEditor(viewMode) {
  const { createEditor, createToolbar } = window.wangEditor;

  // 配置上传图片
  const editorConfig = {
    placeholder: viewMode ? '' : '请输入内容...',
    MENU_CONF: {
      uploadImage: {
        server: '/api/upload',
        fieldName: 'file',
        maxFileSize: 10 * 1024 * 1024,
        allowedFileTypes: ['image/*'],
        // wangEditor v5 会自动解析 { errno: 0, data: [{ url }] } 格式
        onSuccess(file, res) {
          showToast('图片上传成功');
        },
        onError(file, err, res) {
          showToast('图片上传失败', 'error');
        },
      },
    },
  };

  // 创建编辑器
  editorInstance = createEditor({
    selector: '#editorContainer',
    config: editorConfig,
    html: '',
    mode: 'default',
  });

  // 查看模式：禁用编辑器
  if (viewMode) {
    editorInstance.disable();
  }

  // 只在编辑模式下创建工具栏
  if (!viewMode) {
    createToolbar({
      editor: editorInstance,
      selector: '#toolbarContainer',
      config: {},
      mode: 'default',
    });

    // 初始化图片点击监听（延迟等待编辑器渲染完成）
    setTimeout(() => initImageClickListener(), 500);
  }
}

function loadArticleForEdit(id) {
  request(`/articles/${id}`).then(({ data }) => {
    $('#articleTitle').value = data.title || '';
    $('#articleSummary').value = data.summary || '';
    // 设置编辑器内容
    if (editorInstance && data.content) {
      editorInstance.setHtml(data.content);
    }
  }).catch((err) => {
    showToast('加载文章失败: ' + err.message, 'error');
    navigate('#/');
  });
}

// 保存文章
function saveArticle(id) {
  const title = $('#articleTitle').value.trim();
  const summary = $('#articleSummary').value.trim();
  const content = editorInstance ? editorInstance.getHtml() : '';

  if (!title) {
    showToast('请输入文章标题', 'warning');
    $('#articleTitle').focus();
    return;
  }

  if (!content || content === '<p><br></p>') {
    showToast('请输入文章内容', 'warning');
    return;
  }

  const saveBtn = $('#saveBtn');
  saveBtn.disabled = true;
  saveBtn.textContent = '⏳ 保存中...';

  const body = { title, content, summary };
  const request$ = id
    ? request(`/articles/${id}`, { method: 'PUT', body })
    : request('/articles', { method: 'POST', body });

  request$
    .then(() => {
      showToast(id ? '更新成功' : '创建成功');
      navigate('#/');
    })
    .catch((err) => {
      showToast('保存失败: ' + err.message, 'error');
    })
    .finally(() => {
      saveBtn.disabled = false;
      saveBtn.textContent = `💾 ${id ? '更新' : '发布'}`;
    });
}

// --- 查看页（只读模式） ---
function renderViewer(params) {
  destroyEditor();
  app.innerHTML = `
    <div class="page-header">
      <h1 class="page-title">📖 文章详情</h1>
    </div>
    <div class="readonly-wrapper">
      <div class="readonly-header">
        <h1 class="readonly-title" id="viewTitle">加载中...</h1>
        <div class="readonly-meta" id="viewMeta"></div>
      </div>
      <div class="readonly-content" id="viewContent">
        <div class="loading"><div class="spinner"></div><p>加载中...</p></div>
      </div>
      <div class="readonly-footer">
        <button class="btn btn-outline" onclick="navigate('#/')">← 返回列表</button>
        <div>
          <button class="btn btn-outline" onclick="navigate('#/editor?id=${params.id}')">✏️ 编辑</button>
          <button class="btn btn-danger" onclick="deleteArticle('${params.id}', document.getElementById('viewTitle').textContent)">🗑️ 删除</button>
        </div>
      </div>
    </div>
  `;

  request(`/articles/${params.id}`).then(({ data }) => {
    document.title = data.title + ' - wangEditor';
    $('#viewTitle').textContent = data.title;
    $('#viewMeta').innerHTML = `
      <span>📅 创建: ${formatDate(data.createdAt)}</span>
      <span>🔄 更新: ${formatDate(data.updatedAt)}</span>
    `;
    $('#viewContent').innerHTML = data.content || '<p>暂无内容</p>';
  }).catch((err) => {
    showToast('加载文章失败: ' + err.message, 'error');
    navigate('#/');
  });
}

// ============================================
// 图片布局选择器
// ============================================
let imagePickerVisible = false;
let currentTargetImg = null;

// 图片布局选项
const IMAGE_LAYOUTS = [
  { key: 'inline', label: '嵌入型', style: { display: 'inline', float: 'none', margin: '4px 0' } },
  { key: 'left', label: '左环绕', style: { display: 'block', float: 'left', margin: '4px 16px 4px 0' } },
  { key: 'center', label: '居中', style: { display: 'block', float: 'none', margin: '4px auto' } },
  { key: 'right', label: '右环绕', style: { display: 'block', float: 'right', margin: '4px 0 4px 16px' } },
];

function createImagePicker() {
  const picker = document.createElement('div');
  picker.id = 'imageLayoutPicker';
  picker.className = 'image-layout-picker';
  picker.innerHTML = `
    <div class="image-picker-header">
      <span>布局选项</span>
      <button class="image-picker-close" onclick="hideImagePicker()">✕</button>
    </div>
    <div class="image-picker-body">
      <div class="image-picker-label">嵌入型</div>
      <div class="image-picker-row">
        <button class="image-picker-btn" data-layout="inline" title="嵌入型">
          <div class="layout-icon layout-inline"></div>
        </button>
      </div>
      <div class="image-picker-label">文字环绕</div>
      <div class="image-picker-row">
        <button class="image-picker-btn" data-layout="left" title="左环绕">
          <div class="layout-icon layout-left"></div>
        </button>
        <button class="image-picker-btn" data-layout="center" title="居中">
          <div class="layout-icon layout-center"></div>
        </button>
        <button class="image-picker-btn" data-layout="right" title="右环绕">
          <div class="layout-icon layout-right"></div>
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(picker);

  // 绑定点击事件
  picker.querySelectorAll('.image-picker-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const layout = btn.dataset.layout;
      applyImageLayout(layout);
      hideImagePicker();
    });
  });
}

function showImagePicker(imgEl) {
  let picker = document.getElementById('imageLayoutPicker');
  if (!picker) {
    createImagePicker();
    picker = document.getElementById('imageLayoutPicker');
  }

  currentTargetImg = imgEl;
  imagePickerVisible = true;

  // 计算位置
  const rect = imgEl.getBoundingClientRect();
  const scrollTop = window.scrollY || document.documentElement.scrollTop;
  const scrollLeft = window.scrollX || document.documentElement.scrollLeft;

  picker.style.top = (rect.bottom + scrollTop + 8) + 'px';
  picker.style.left = (rect.left + scrollLeft + rect.width / 2 - 140) + 'px';
  picker.style.display = 'block';

  // 高亮当前布局
  const currentLayout = getCurrentLayout(imgEl);
  picker.querySelectorAll('.image-picker-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.layout === currentLayout);
  });
}

function hideImagePicker() {
  const picker = document.getElementById('imageLayoutPicker');
  if (picker) picker.style.display = 'none';
  imagePickerVisible = false;
  currentTargetImg = null;
}

function getCurrentLayout(imgEl) {
  const style = imgEl.style;
  if (style.float === 'left') return 'left';
  if (style.float === 'right') return 'right';
  if (style.display === 'block' && style.margin && style.margin.includes('auto')) return 'center';
  return 'inline';
}

function applyImageLayout(layout) {
  if (!currentTargetImg) return;
  const config = IMAGE_LAYOUTS.find(l => l.key === layout);
  if (!config) return;

  // 重置样式
  currentTargetImg.style.cssText = '';
  currentTargetImg.style.maxWidth = '100%';

  // 应用布局样式
  Object.assign(currentTargetImg.style, config.style);

  // 更新编辑器内容
  if (editorInstance) {
    editorInstance.updateHtml();
  }

  showToast('已切换为' + config.label);
}

// 初始化图片点击监听
function initImageClickListener() {
  const editorEl = document.getElementById('editorContainer');
  if (!editorEl) return;

  editorEl.addEventListener('click', (e) => {
    if (e.target.tagName === 'IMG') {
      e.preventDefault();
      e.stopPropagation();
      showImagePicker(e.target);
    }
  });

  // 点击其他地方关闭选择器
  document.addEventListener('click', (e) => {
    if (imagePickerVisible && !e.target.closest('#imageLayoutPicker') && e.target.tagName !== 'IMG') {
      hideImagePicker();
    }
  });
}

// ============================================
// 路由分发
// ============================================
function router() {
  const { path, params } = getRoute();

  switch (path) {
    case '/':
      renderList();
      break;
    case '/editor':
      renderEditor(params);
      break;
    case '/view':
      if (!params.id) {
        navigate('#/');
        return;
      }
      renderViewer(params);
      break;
    default:
      navigate('#/');
  }
}

// 监听路由变化
window.addEventListener('hashchange', router);

// 初始路由
document.addEventListener('DOMContentLoaded', () => {
  router();
});
