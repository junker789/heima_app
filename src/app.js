// ============================================
// 黑马记账本 — 前端逻辑
// 通过 window.ledgerAPI 与 Electron 主进程通信
// ============================================

// ---------- 分类数据 ----------

const CATEGORIES = {
  '🍜 餐饮': ['早餐', '午餐', '晚餐', '零食饮料', '外卖', '聚餐请客'],
  '🚇 交通': ['公交地铁', '打车', '火车高铁', '机票', '加油充电', '停车费'],
  '🛒 购物': ['日用品', '数码电子', '家居家具', '书籍文具', '其它购物'],
  '🏠 居住': ['房租', '水电燃气', '物业费', '网费', '维修保养'],
  '🎮 娱乐': ['电影演出', '游戏充值', '运动健身', '旅游度假', '其它娱乐'],
  '🏥 医疗': ['门诊挂号', '药品', '体检', '其它医疗'],
  '📚 教育': ['课程培训', '考试报名', '学习资料'],
  '📱 通讯': ['话费', '快递邮寄'],
  '👔 服饰': ['衣服', '鞋帽包', '饰品配饰'],
  '📌 其他': ['其它支出']
};

const ICON_CLASS_MAP = {
  '🍜 餐饮': 'food',
  '🚇 交通': 'transport',
  '🛒 购物': 'shopping',
  '🏠 居住': 'housing',
  '🎮 娱乐': 'entertainment',
  '🏥 医疗': 'medical',
  '📚 教育': 'education',
  '📱 通讯': 'communication',
  '👔 服饰': 'clothing',
  '📌 其他': 'other'
};
#邮件
function getEmoji(mainCat) {
  return mainCat ? mainCat.split(' ')[0] : '📌';
}

// ---------- 工具函数 ----------

function fmtMoney(n) {
  return '¥' + Number(n || 0).toFixed(2);
}

function fmtDateShort(dateStr) {
  const parts = dateStr.split('-');
  return parts[1] + '-' + parts[2];
}

function todayStr() {
  const d = new Date();
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

function thisMonthPrefix() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

function escapeHtml(str) {
  const el = document.createElement('span');
  el.textContent = str || '';
  return el.innerHTML;
}

// ---------- DOM 引用 ----------

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

const form        = $('#expenseForm');
const inputAmount = $('#inputAmount');
const selectMain  = $('#selectMain');
const selectSub   = $('#selectSub');
const inputDate   = $('#inputDate');
const inputNote   = $('#inputNote');

const statMonth   = $('#statMonth');
const statToday   = $('#statToday');
const statCount   = $('#statCount');
const headerDate  = $('#headerDate');

const expenseList   = $('#expenseList');
const emptyList     = $('#emptyList');
const categoryStats = $('#categoryStats');
const emptyStats    = $('#emptyStats');

// ---------- 初始化分类下拉 ----------

function initCategorySelects() {
  selectMain.innerHTML = '<option value="">请选择</option>';
  for (const cat of Object.keys(CATEGORIES)) {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    selectMain.appendChild(opt);
  }
}

function updateSubCategories(mainCat) {
  selectSub.innerHTML = '<option value="">请选择</option>';
  if (!mainCat || !CATEGORIES[mainCat]) {
    selectSub.innerHTML = '<option value="">请先选择一级分类</option>';
    return;
  }
  for (const sub of CATEGORIES[mainCat]) {
    const opt = document.createElement('option');
    opt.value = sub;
    opt.textContent = sub;
    selectSub.appendChild(opt);
  }
}

selectMain.addEventListener('change', () => {
  updateSubCategories(selectMain.value);
});

// ---------- 数据加载 ----------

async function refreshAll() {
  await Promise.all([refreshStats(), refreshList(), refreshCategoryStats()]);
}

async function refreshStats() {
  const stats = await window.ledgerAPI.getStats(thisMonthPrefix(), todayStr());
  statMonth.textContent = fmtMoney(stats.monthTotal);
  statToday.textContent = fmtMoney(stats.todayTotal);
  statCount.textContent  = String(stats.totalCount);
}

async function refreshList() {
  const rows = await window.ledgerAPI.getAllExpenses();

  if (!rows || rows.length === 0) {
    expenseList.innerHTML = '';
    emptyList.style.display = 'block';
    return;
  }

  emptyList.style.display = 'none';

  expenseList.innerHTML = rows.map(r => `
    <li class="expense-item">
      <div class="expense-icon ${ICON_CLASS_MAP[r.category_main] || 'other'}">
        ${getEmoji(r.category_main)}
      </div>
      <div class="expense-info">
        <div class="expense-category">${escapeHtml(r.category_sub)}</div>
        <div class="expense-meta">
          <span>${escapeHtml(r.category_main)}</span>
          <span>·</span>
          <span>${fmtDateShort(r.date)}</span>
          ${r.note ? `<span>·</span><span class="expense-note">${escapeHtml(r.note)}</span>` : ''}
        </div>
      </div>
      <span class="expense-amount">-${fmtMoney(r.amount)}</span>
      <button class="btn-delete" data-id="${r.id}" title="删除">×</button>
    </li>
  `).join('');

  // 绑定删除按钮事件
  expenseList.querySelectorAll('.btn-delete').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = Number(btn.dataset.id);
      await handleDelete(id);
    });
  });
}

async function refreshCategoryStats() {
  const rows = await window.ledgerAPI.getCategoryStats(thisMonthPrefix());

  if (!rows || rows.length === 0) {
    categoryStats.innerHTML = '';
    emptyStats.style.display = 'block';
    return;
  }

  emptyStats.style.display = 'none';

  const total = rows.reduce((sum, r) => sum + r.total, 0);

  categoryStats.innerHTML = rows.map(r => {
    const pct = total > 0 ? ((r.total / total) * 100).toFixed(1) : '0.0';
    return `
      <div class="cat-stat-row">
        <span class="cat-stat-icon">${getEmoji(r.category_main)}</span>
        <div class="cat-stat-body">
          <div class="cat-stat-name">${escapeHtml(r.category_main)}</div>
          <div class="cat-stat-bar-bg">
            <div class="cat-stat-bar" style="width:${pct}%"></div>
          </div>
        </div>
        <div class="cat-stat-right">
          <div class="cat-stat-amount">${fmtMoney(r.total)}</div>
          <div class="cat-stat-percent">${pct}%</div>
        </div>
      </div>
    `;
  }).join('');
}

// ---------- 表单提交 ----------

form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const amount = parseFloat(inputAmount.value);
  const main   = selectMain.value;
  const sub    = selectSub.value;
  const date   = inputDate.value;
  const note   = inputNote.value.trim();

  // 表单验证
  if (!amount || amount <= 0) {
    showToast('⚠️ 请输入正确的金额');
    inputAmount.focus();
    return;
  }
  if (amount > 99999999) {
    showToast('⚠️ 金额太大了，请检查');
    return;
  }
  if (!main) {
    showToast('⚠️ 请选择一级分类');
    return;
  }
  if (!sub) {
    showToast('⚠️ 请选择二级分类');
    return;
  }
  if (!date) {
    showToast('⚠️ 请选择日期');
    return;
  }

  // 调用主进程保存
  await window.ledgerAPI.addExpense({
    amount: Math.round(amount * 100) / 100,
    category_main: main,
    category_sub: sub,
    date: date,
    note: note,
    created_at: new Date().toISOString()
  });

  // 重置表单
  inputAmount.value = '';
  selectMain.value = '';
  updateSubCategories('');
  inputDate.value = todayStr();
  inputNote.value = '';
  inputAmount.focus();

  // 刷新
  await refreshAll();
  showToast('✅ 已记录：' + fmtMoney(amount));
});

// ---------- 删除 ----------

async function handleDelete(id) {
  if (!confirm('确定要删除这条记录吗？此操作不可撤销。')) return;

  await window.ledgerAPI.deleteExpense(id);
  await refreshAll();
  showToast('🗑️ 记录已删除');
}

// ---------- Tab 切换 ----------

$$('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const tabName = btn.dataset.tab;

    $$('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    $$('.tab-content').forEach(c => c.classList.remove('active'));
    $('#tab' + tabName.charAt(0).toUpperCase() + tabName.slice(1)).classList.add('active');

    // 切换到统计 Tab 时刷新
    if (tabName === 'stats') refreshCategoryStats();
  });
});

// ---------- 数据导入导出 ----------

$('#btnExport').addEventListener('click', async () => {
  const data = await window.ledgerAPI.exportAll();
  if (!data || data.length === 0) {
    showToast('⚠️ 没有数据可以导出');
    return;
  }

  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = '黑马记账本_备份_' + todayStr() + '.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showToast('📥 已导出 ' + data.length + ' 条记录');
});

$('#btnImport').addEventListener('click', () => {
  $('#importFile').click();
});

$('#importFile').addEventListener('change', async function () {
  const file = this.files[0];
  if (!file) return;

  const text = await file.text();
  try {
    const records = JSON.parse(text);
    if (!Array.isArray(records)) throw new Error('格式错误');

    if (!confirm('即将导入 ' + records.length + ' 条记录。\n\n确定导入？\n（相同编号的记录会被覆盖）')) {
      this.value = '';
      return;
    }

    const result = await window.ledgerAPI.importData(records);
    await refreshAll();
    showToast('📤 导入成功！共 ' + result.count + ' 条记录');
  } catch {
    showToast('⚠️ 文件格式不正确，请选择之前导出的备份文件');
  }
  this.value = '';
});

$('#btnClear').addEventListener('click', async () => {
  const stats = await window.ledgerAPI.getStats(thisMonthPrefix(), todayStr());
  if (stats.totalCount === 0) {
    showToast('⚠️ 没有数据可以清空');
    return;
  }

  if (!confirm('⚠️ 确定要清空所有 ' + stats.totalCount + ' 条记账记录吗？\n\n此操作不可撤销！\n建议先导出备份。')) return;
  if (!confirm('再次确认：真的要删除全部数据吗？')) return;

  await window.ledgerAPI.clearAll();
  await refreshAll();
  showToast('🗑️ 所有数据已清空');
});

// ---------- Toast ----------

function showToast(msg) {
  const old = document.querySelector('.toast');
  if (old) old.remove();

  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);

  setTimeout(() => t.remove(), 2000);
}

// ---------- 启动 ----------

async function init() {
  const today = todayStr();
  inputDate.value = today;
  headerDate.textContent = today;

  initCategorySelects();
  updateSubCategories('');

  await refreshAll();
}

init();
