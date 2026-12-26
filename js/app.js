// 轻账本 - 主应用控制器
import {
  store,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  ACCOUNT_PRESET_STYLES,
  formatDateISO,
  formatMonthISO,
  roundMoney
} from './store.js';
import { renderIcon } from './icons.js';
import { renderDonutChart, renderBarTrendChart } from './charts.js';
import { exportTransactionsCSV, exportBackupJSON, parseBackupFile } from './export.js';

const uiState = {
  tab: 'bills', // 'bills' | 'accounts' | 'stats' | 'settings'
  selectedMonth: formatMonthISO(new Date()),
  searchQuery: '',
  filterAccountId: 'all',
  statsPeriod: 'month', // 'month' | 'year'
  statsType: 'expense', // 'expense' | 'income'
  statsYear: String(new Date().getFullYear()),
  deferredInstallPrompt: null
};

const appMain = document.getElementById('appMain');
const bottomNav = document.getElementById('bottomNav');
const fabAddBtn = document.getElementById('fabAddBtn');
const sheetBackdrop = document.getElementById('sheetBackdrop');
const sheetPanel = document.getElementById('sheetPanel');
const toastEl = document.getElementById('toast');
const backupFileInput = document.getElementById('backupFileInput');

let toastTimer = null;

function showToast(msg, duration = 2400) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, duration);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoney(val, { signed = false, hideRespect = true } = {}) {
  if (hideRespect && store.state.settings.hideAmounts) {
    return '****';
  }
  const num = Number(val || 0);
  const absStr = Math.abs(num).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  if (signed) {
    if (num > 0) return `+¥${absStr}`;
    if (num < 0) return `-¥${absStr}`;
    return `¥0.00`;
  }
  return num < 0 ? `-¥${absStr}` : `¥${absStr}`;
}

function formatMonthTitle(monthStr) {
  const [y, m] = monthStr.split('-');
  return `${y}年${Number(m)}月`;
}

function shiftMonth(monthStr, delta) {
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return formatMonthISO(d);
}

function formatDayHeader(dateStr) {
  const today = formatDateISO(new Date());
  const yestDate = new Date();
  yestDate.setDate(yestDate.getDate() - 1);
  const yesterday = formatDateISO(yestDate);

  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  const prefix = dateStr === today ? '今天 · ' : dateStr === yesterday ? '昨天 · ' : '';
  return `${prefix}${m}月${d}日 ${weekdays[dt.getDay()]}`;
}

function applyTheme() {
  const pref = store.state.settings.theme;
  let theme = pref;
  if (pref === 'system') {
    theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', theme);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'dark' ? '#231e18' : '#e2cfaf');
  }
}

function openSheet(html) {
  sheetPanel.innerHTML = html;
  sheetBackdrop.classList.remove('hidden');
  const closeBtn = sheetPanel.querySelector('[data-close-sheet]');
  if (closeBtn) closeBtn.addEventListener('click', closeSheet);
}

function closeSheet() {
  sheetBackdrop.classList.add('hidden');
  sheetPanel.innerHTML = '';
}

sheetBackdrop.addEventListener('click', (e) => {
  if (e.target === sheetBackdrop) closeSheet();
});

// 安全解析简单的加减金额表达式，如 "18.5+12-3"
function evaluateAmountExpr(expr) {
  const cleaned = String(expr || '').replace(/\s+/g, '');
  if (!cleaned) return 0;
  const tokens = cleaned.match(/[+-]?[^+-]+/g);
  if (!tokens) return 0;
  let sum = 0;
  for (const tok of tokens) {
    const val = parseFloat(tok);
    if (!Number.isNaN(val)) sum += val;
  }
  return roundMoney(sum);
}

function checkBudgetAlertAfterExpense(txDate) {
  const txMonth = txDate.slice(0, 7);
  const { monthlyLimit, alertThreshold } = store.state.budget;
  if (!monthlyLimit || monthlyLimit <= 0) return;
  const monthTxs = store.getMonthTransactions(txMonth);
  const { expense } = store.getPeriodTotals(monthTxs);
  const pct = Math.round((expense / monthlyLimit) * 100);
  if (expense > monthlyLimit) {
    showToast(`提醒：${formatMonthTitle(txMonth)}支出已超预算 ¥${(expense - monthlyLimit).toFixed(2)}`, 3600);
  } else if (pct >= alertThreshold) {
    showToast(`预算提醒：本月已花 ${pct}%（剩余 ¥${(monthlyLimit - expense).toFixed(2)}）`, 3200);
  }
}

// ============================================================
// 渲染入口
// ============================================================
function render() {
  applyTheme();
  bottomNav.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === uiState.tab);
  });

  if (uiState.tab === 'bills') renderBillsTab();
  else if (uiState.tab === 'accounts') renderAccountsTab();
  else if (uiState.tab === 'stats') renderStatsTab();
  else renderSettingsTab();
}

// ============================================================
// Tab 1: 明细（每日收支 + 月预算进度）
// ============================================================
function renderBillsTab() {
  const monthTxs = store.getMonthTransactions(uiState.selectedMonth);
  const totals = store.getPeriodTotals(monthTxs);
  const { monthlyLimit, alertThreshold } = store.state.budget;
  const budgetPct = monthlyLimit > 0 ? Math.round((totals.expense / monthlyLimit) * 100) : 0;
  const budgetStatus =
    monthlyLimit <= 0 ? 'none' : totals.expense > monthlyLimit ? 'over' : budgetPct >= alertThreshold ? 'warn' : 'ok';

  // 搜索与账户筛选
  const q = uiState.searchQuery.trim().toLowerCase();
  const filtered = monthTxs.filter((tx) => {
    if (uiState.filterAccountId !== 'all') {
      if (tx.accountId !== uiState.filterAccountId && tx.toAccountId !== uiState.filterAccountId) {
        return false;
      }
    }
    if (q) {
      const cat = tx.type === 'transfer' ? '转账 账户互转' : store.getCategory(tx.type, tx.categoryId).name;
      const acc = store.getAccount(tx.accountId)?.name || '';
      const toAcc = tx.toAccountId ? store.getAccount(tx.toAccountId)?.name || '' : '';
      const haystack = `${cat} ${acc} ${toAcc} ${tx.note} ${tx.amount}`.toLowerCase();
      return haystack.includes(q);
    }
    return true;
  });

  // 按天分组
  const groupsMap = new Map();
  for (const tx of filtered) {
    if (!groupsMap.has(tx.date)) groupsMap.set(tx.date, []);
    groupsMap.get(tx.date).push(tx);
  }

  const accOptionsHtml = store.state.accounts
    .map(
      (a) =>
        `<option value="${escapeHtml(a.id)}" ${uiState.filterAccountId === a.id ? 'selected' : ''}>${escapeHtml(a.name)}</option>`
    )
    .join('');

  const budgetHtml =
    monthlyLimit > 0
      ? `
      <div class="budget-bar-card" id="openBudgetQuickBtn" role="button" tabindex="0">
        <div class="budget-bar-top">
          <span>本月预算 ${formatMoney(monthlyLimit)} · 剩余 <strong class="num">${formatMoney(monthlyLimit - totals.expense)}</strong></span>
          <span class="budget-pill ${budgetStatus === 'over' ? 'over' : budgetStatus === 'warn' ? 'warn' : ''}">
            ${budgetStatus === 'over' ? `已超支 ${budgetPct}%` : `已用 ${budgetPct}%`}
          </span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${budgetStatus === 'over' ? 'over' : budgetStatus === 'warn' ? 'warn' : ''}" style="width:${Math.min(100, budgetPct)}%"></div>
        </div>
      </div>`
      : `
      <div class="budget-bar-card" id="openBudgetQuickBtn" role="button" tabindex="0">
        <div class="budget-bar-top" style="margin-bottom:0">
          <span>未设置本月支出预算</span>
          <span class="budget-pill">点击设置</span>
        </div>
      </div>`;

  const hasAnyTxAtAll = store.state.transactions.length > 0;
  const welcomeHtml = !hasAnyTxAtAll
    ? `
      <div class="welcome-banner">
        <h3>欢迎使用轻账本</h3>
        <p>你可以先在「资产」页填入微信、支付宝、银行卡等软件里的当前余额，或者直接点下方「+」记录今天第一笔花销或收入。</p>
        <div class="welcome-actions">
          <button type="button" class="btn btn-primary btn-sm" id="bannerGoAccounts">去填各软件余额</button>
          <button type="button" class="btn btn-secondary btn-sm" id="bannerLoadDemo">导入示例数据体验</button>
        </div>
      </div>`
    : '';

  let listHtml = '';
  if (groupsMap.size === 0) {
    listHtml = `
      <div class="card">
        <div class="empty-state">
          <div>${renderIcon('receipt', 36)}</div>
          <p>${q || uiState.filterAccountId !== 'all' ? '没有找到符合筛选条件的账单' : `${formatMonthTitle(uiState.selectedMonth)}还没有记账记录`}</p>
          <button type="button" class="btn btn-primary btn-sm" id="emptyAddBtn">记一笔</button>
        </div>
      </div>`;
  } else {
    for (const [dateStr, txs] of groupsMap.entries()) {
      const dayTotals = store.getPeriodTotals(txs);
      const rowsHtml = txs.map((tx) => renderTxRowHtml(tx)).join('');
      listHtml += `
        <section class="day-group">
          <div class="day-header">
            <span class="day-date">${escapeHtml(formatDayHeader(dateStr))}</span>
            <div class="day-totals num">
              ${dayTotals.expense > 0 ? `<span>支 ${formatMoney(dayTotals.expense)}</span>` : ''}
              ${dayTotals.income > 0 ? `<span>收 ${formatMoney(dayTotals.income)}</span>` : ''}
            </div>
          </div>
          ${rowsHtml}
        </section>`;
    }
  }

  appMain.innerHTML = `
    <header class="hero-header">
      <div class="hero-top-row">
        <div class="brand-title">轻账本</div>
        <div class="month-switcher">
          <button type="button" id="prevMonthBtn" aria-label="上个月">${renderIcon('chevronLeft', 18)}</button>
          <span class="month-label num">${formatMonthTitle(uiState.selectedMonth)}</span>
          <button type="button" id="nextMonthBtn" aria-label="下个月">${renderIcon('chevronRight', 18)}</button>
        </div>
        <button type="button" class="icon-btn-light" id="toggleHideBtn" aria-label="隐藏或显示金额" title="隐藏/显示金额">
          ${renderIcon(store.state.settings.hideAmounts ? 'eyeOff' : 'eye', 18)}
        </button>
      </div>
      <div class="hero-metrics">
        <div class="hero-metric">
          <div class="hero-metric-label">本月支出</div>
          <div class="hero-metric-value num">${formatMoney(totals.expense)}</div>
        </div>
        <div class="hero-metric">
          <div class="hero-metric-label">本月收入</div>
          <div class="hero-metric-value num">${formatMoney(totals.income)}</div>
        </div>
        <div class="hero-metric">
          <div class="hero-metric-label">本月结余</div>
          <div class="hero-metric-value num">${formatMoney(totals.balance)}</div>
        </div>
      </div>
      ${budgetHtml}
    </header>

    <div class="page-body">
      ${welcomeHtml}
      <div class="filter-bar">
        <label class="search-box">
          ${renderIcon('search', 16)}
          <input type="search" id="billSearchInput" placeholder="搜索备注、分类、金额..." value="${escapeHtml(uiState.searchQuery)}" />
        </label>
        <select class="filter-select" id="billAccountFilter" aria-label="按软件筛选">
          <option value="all" ${uiState.filterAccountId === 'all' ? 'selected' : ''}>全部软件</option>
          ${accOptionsHtml}
        </select>
      </div>
      ${listHtml}
    </div>
  `;

  document.getElementById('prevMonthBtn')?.addEventListener('click', () => {
    uiState.selectedMonth = shiftMonth(uiState.selectedMonth, -1);
    render();
  });
  document.getElementById('nextMonthBtn')?.addEventListener('click', () => {
    uiState.selectedMonth = shiftMonth(uiState.selectedMonth, 1);
    render();
  });
  document.getElementById('toggleHideBtn')?.addEventListener('click', () => {
    store.updateSettings({ hideAmounts: !store.state.settings.hideAmounts });
  });
  document.getElementById('openBudgetQuickBtn')?.addEventListener('click', openBudgetSheet);

  const searchInput = document.getElementById('billSearchInput');
  searchInput?.addEventListener('input', (e) => {
    uiState.searchQuery = e.target.value;
    const pos = e.target.selectionStart;
    renderBillsTab();
    const restored = document.getElementById('billSearchInput');
    if (restored) {
      restored.focus();
      restored.setSelectionRange(pos, pos);
    }
  });

  document.getElementById('billAccountFilter')?.addEventListener('change', (e) => {
    uiState.filterAccountId = e.target.value;
    renderBillsTab();
  });

  document.getElementById('emptyAddBtn')?.addEventListener('click', () => openTransactionSheet());
  document.getElementById('bannerGoAccounts')?.addEventListener('click', () => {
    uiState.tab = 'accounts';
    render();
  });
  document.getElementById('bannerLoadDemo')?.addEventListener('click', () => {
    store.loadDemoData();
    uiState.selectedMonth = formatMonthISO(new Date());
    showToast('已导入示例账单，可随时在「我的」中清空');
  });

  appMain.querySelectorAll('[data-tx-id]').forEach((row) => {
    row.addEventListener('click', () => {
      const tx = store.state.transactions.find((t) => t.id === row.dataset.txId);
      if (tx) openTransactionSheet({ editingTx: tx });
    });
  });
}

function renderTxRowHtml(tx) {
  const acc = store.getAccount(tx.accountId);
  const toAcc = tx.toAccountId ? store.getAccount(tx.toAccountId) : null;

  let badgeColor = '#3b82f6';
  let badgeIcon = 'transfer';
  let title = '账户互转';
  let amountPrefix = '';
  let subChip = '';

  if (tx.type === 'transfer') {
    title = tx.note || `${acc?.name || '账户'} → ${toAcc?.name || '账户'}`;
    subChip = `<span class="acc-chip">${escapeHtml(acc?.name || '未知')} → ${escapeHtml(toAcc?.name || '未知')}</span>${tx.fee > 0 ? `<span>手续费 ¥${tx.fee.toFixed(2)}</span>` : ''}`;
  } else {
    const cat = store.getCategory(tx.type, tx.categoryId);
    badgeColor = cat.color;
    badgeIcon = cat.icon;
    title = tx.note ? `${cat.name} · ${tx.note}` : cat.name;
    amountPrefix = tx.type === 'expense' ? '-' : '+';
    subChip = `<span class="acc-chip"><span class="acc-dot" style="background:${acc?.color || '#64748b'}"></span>${escapeHtml(acc?.name || '未知账户')}</span>`;
  }

  return `
    <button type="button" class="tx-row" data-tx-id="${escapeHtml(tx.id)}">
      <div class="cat-badge" style="background:${badgeColor}">
        ${renderIcon(badgeIcon, 19)}
      </div>
      <div class="tx-info">
        <div class="tx-title-row">
          <span class="tx-title">${escapeHtml(title)}</span>
        </div>
        <div class="tx-sub">${subChip}</div>
      </div>
      <div class="tx-amount ${tx.type} num">
        ${store.state.settings.hideAmounts ? '****' : `${amountPrefix}¥${tx.amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
      </div>
    </button>
  `;
}

// ============================================================
// Tab 2: 资产（不同软件里的钱 + 账户互转 + 余额校准）
// ============================================================
function renderAccountsTab() {
  const { balances, totalAssets, totalLiabilities, netWorth } = store.getAssetsSummary();
  const positiveSum = Math.max(totalAssets, 0.01);

  const accountRowsHtml = store.state.accounts
    .map((acc) => {
      const bal = balances[acc.id] ?? 0;
      const pct = bal > 0 && totalAssets > 0 ? `${Math.round((bal / positiveSum) * 100)}%` : '';
      return `
        <button type="button" class="account-card" data-acc-id="${escapeHtml(acc.id)}">
          <div class="account-icon" style="background:${acc.color}">
            ${renderIcon(acc.icon, 21)}
          </div>
          <div class="account-meta">
            <div class="account-name">${escapeHtml(acc.name)} ${acc.isLiability ? '<span class="badge-tag">信用/负债</span>' : ''}</div>
            <div class="account-note">${escapeHtml(acc.note || '点击查看明细或校准余额')}</div>
          </div>
          <div class="account-balance">
            <div class="account-balance-val num ${bal < 0 ? 'negative' : ''}">${formatMoney(bal)}</div>
            <div class="account-balance-pct">${pct ? `占资产 ${pct}` : '点击校准'}</div>
          </div>
        </button>`;
    })
    .join('');

  appMain.innerHTML = `
    <header class="hero-header">
      <div class="hero-top-row">
        <div class="brand-title">我的钱袋子</div>
        <button type="button" class="icon-btn-light" id="toggleHideAccBtn" aria-label="隐藏或显示金额">
          ${renderIcon(store.state.settings.hideAmounts ? 'eyeOff' : 'eye', 18)}
        </button>
      </div>
      <div style="font-size:12px;opacity:.82">净资产总额（所有软件合计）</div>
      <div class="net-worth-big num">${formatMoney(netWorth)}</div>
      <div class="hero-sub-row num">
        <span>总资产 ${formatMoney(totalAssets)}</span>
        <span>总负债 ${formatMoney(totalLiabilities)}</span>
        <span>共 ${store.state.accounts.length} 个账户</span>
      </div>
    </header>

    <div class="page-body">
      <div class="quick-actions-row">
        <button type="button" class="action-card-btn" id="quickTransferBtn">
          <span class="action-icon-circle" style="background:var(--transfer-soft);color:var(--transfer)">
            ${renderIcon('transfer', 18)}
          </span>
          <span>账户互转</span>
        </button>
        <button type="button" class="action-card-btn" id="addAccountBtn">
          <span class="action-icon-circle" style="background:var(--primary-soft);color:var(--primary)">
            ${renderIcon('plus', 18)}
          </span>
          <span>添加软件/账户</span>
        </button>
      </div>

      <div class="section-header">
        <span class="section-title">不同软件里的钱（点击可对账/看明细）</span>
      </div>

      <div class="card">
        ${accountRowsHtml}
      </div>
    </div>
  `;

  document.getElementById('toggleHideAccBtn')?.addEventListener('click', () => {
    store.updateSettings({ hideAmounts: !store.state.settings.hideAmounts });
  });
  document.getElementById('quickTransferBtn')?.addEventListener('click', () => {
    openTransactionSheet({ initialType: 'transfer' });
  });
  document.getElementById('addAccountBtn')?.addEventListener('click', () => {
    openAccountFormSheet();
  });
  appMain.querySelectorAll('[data-acc-id]').forEach((btn) => {
    btn.addEventListener('click', () => openAccountDetailSheet(btn.dataset.accId));
  });
}

// ============================================================
// Tab 3: 统计（每日/每月趋势 + 分类环形图 + 软件资金分布）
// ============================================================
function renderStatsTab() {
  const isMonth = uiState.statsPeriod === 'month';
  const periodTxs = isMonth
    ? store.getMonthTransactions(uiState.selectedMonth)
    : store.getYearTransactions(uiState.statsYear);
  const totals = store.getPeriodTotals(periodTxs);
  const targetType = uiState.statsType; // 'expense' | 'income'
  const filteredTxs = periodTxs.filter((t) => t.type === targetType);
  const targetSum = filteredTxs.reduce((s, t) => roundMoney(s + t.amount), 0);

  // 计算日均
  let daysCount = 1;
  if (isMonth) {
    const [y, m] = uiState.selectedMonth.split('-').map(Number);
    const now = new Date();
    const isCurrentMonth = now.getFullYear() === y && now.getMonth() + 1 === m;
    daysCount = isCurrentMonth ? now.getDate() : new Date(y, m, 0).getDate();
  } else {
    daysCount = 12;
  }
  const avgVal = roundMoney(targetSum / Math.max(1, daysCount));

  // 分类聚合
  const catMap = new Map();
  for (const tx of filteredTxs) {
    const cat = store.getCategory(targetType, tx.categoryId);
    const prev = catMap.get(cat.id) || { ...cat, value: 0, count: 0 };
    prev.value = roundMoney(prev.value + tx.amount);
    prev.count += 1;
    catMap.set(cat.id, prev);
  }
  const catItems = [...catMap.values()].sort((a, b) => b.value - a.value);

  // 软件使用排行（当前周期在该软件花了/收了多少）
  const accUsageMap = new Map();
  for (const tx of filteredTxs) {
    const acc = store.getAccount(tx.accountId);
    if (!acc) continue;
    const prev = accUsageMap.get(acc.id) || { acc, value: 0, count: 0 };
    prev.value = roundMoney(prev.value + tx.amount);
    prev.count += 1;
    accUsageMap.set(acc.id, prev);
  }
  const accUsageList = [...accUsageMap.values()].sort((a, b) => b.value - a.value);

  // 趋势点
  const trendPoints = [];
  if (isMonth) {
    const [y, m] = uiState.selectedMonth.split('-').map(Number);
    const totalDays = new Date(y, m, 0).getDate();
    const daySums = new Array(totalDays + 1).fill(0);
    for (const tx of filteredTxs) {
      const d = Number(tx.date.slice(8, 10));
      if (d >= 1 && d <= totalDays) daySums[d] = roundMoney(daySums[d] + tx.amount);
    }
    for (let d = 1; d <= totalDays; d++) {
      trendPoints.push({
        label: String(d),
        fullLabel: `${m}月${d}日`,
        value: daySums[d]
      });
    }
  } else {
    const monthSums = new Array(13).fill(0);
    for (const tx of filteredTxs) {
      const m = Number(tx.date.slice(5, 7));
      if (m >= 1 && m <= 12) monthSums[m] = roundMoney(monthSums[m] + tx.amount);
    }
    for (let m = 1; m <= 12; m++) {
      trendPoints.push({
        label: `${m}月`,
        fullLabel: `${uiState.statsYear}年${m}月`,
        value: monthSums[m]
      });
    }
  }

  const periodTitle = isMonth ? formatMonthTitle(uiState.selectedMonth) : `${uiState.statsYear}年`;

  const catRankHtml =
    catItems.length === 0
      ? ''
      : `<div class="rank-list">${catItems
          .map((item) => {
            const pct = targetSum > 0 ? ((item.value / targetSum) * 100).toFixed(1) : '0.0';
            return `
              <div class="rank-item">
                <div class="cat-badge" style="width:34px;height:34px;border-radius:10px;background:${item.color}">
                  ${renderIcon(item.icon, 16)}
                </div>
                <div class="rank-body">
                  <div class="rank-top">
                    <span class="rank-name">${escapeHtml(item.name)} <span style="color:var(--text-muted);font-weight:400">(${item.count}笔 · ${pct}%)</span></span>
                    <strong class="num">${formatMoney(item.value)}</strong>
                  </div>
                  <div class="rank-bar-bg">
                    <div class="rank-bar-fill" style="width:${pct}%;background:${item.color}"></div>
                  </div>
                </div>
              </div>`;
          })
          .join('')}</div>`;

  const accUsageHtml =
    accUsageList.length === 0
      ? `<div class="chart-empty">暂无分软件统计数据</div>`
      : `<div class="rank-list">${accUsageList
          .map(({ acc, value, count }) => {
            const pct = targetSum > 0 ? ((value / targetSum) * 100).toFixed(1) : '0.0';
            return `
              <div class="rank-item">
                <div class="cat-badge" style="width:34px;height:34px;border-radius:10px;background:${acc.color}">
                  ${renderIcon(acc.icon, 16)}
                </div>
                <div class="rank-body">
                  <div class="rank-top">
                    <span class="rank-name">${escapeHtml(acc.name)} <span style="color:var(--text-muted);font-weight:400">(${count}笔 · ${pct}%)</span></span>
                    <strong class="num">${formatMoney(value)}</strong>
                  </div>
                  <div class="rank-bar-bg">
                    <div class="rank-bar-fill" style="width:${pct}%;background:${acc.color}"></div>
                  </div>
                </div>
              </div>`;
          })
          .join('')}</div>`;

  appMain.innerHTML = `
    <header class="hero-header">
      <div class="hero-top-row">
        <div class="segment-control">
          <button type="button" class="segment-btn ${isMonth ? 'active' : ''}" data-period="month">按月</button>
          <button type="button" class="segment-btn ${!isMonth ? 'active' : ''}" data-period="year">按年</button>
        </div>
        <div class="month-switcher">
          <button type="button" id="statsPrevBtn" aria-label="上一周期">${renderIcon('chevronLeft', 18)}</button>
          <span class="month-label num">${periodTitle}</span>
          <button type="button" id="statsNextBtn" aria-label="下一周期">${renderIcon('chevronRight', 18)}</button>
        </div>
      </div>

      <div class="hero-metrics">
        <div class="hero-metric">
          <div class="hero-metric-label">${isMonth ? '本月支出' : '本年支出'}</div>
          <div class="hero-metric-value num">${formatMoney(totals.expense)}</div>
        </div>
        <div class="hero-metric">
          <div class="hero-metric-label">${isMonth ? '本月收入' : '本年收入'}</div>
          <div class="hero-metric-value num">${formatMoney(totals.income)}</div>
        </div>
        <div class="hero-metric">
          <div class="hero-metric-label">${isMonth ? '日均' : '月均'}${targetType === 'expense' ? '支出' : '收入'}</div>
          <div class="hero-metric-value num">${formatMoney(avgVal)}</div>
        </div>
      </div>
    </header>

    <div class="page-body">
      <div class="segment-control surface">
        <button type="button" class="segment-btn ${targetType === 'expense' ? 'active' : ''}" data-stype="expense">支出分析</button>
        <button type="button" class="segment-btn ${targetType === 'income' ? 'active' : ''}" data-stype="income">收入分析</button>
      </div>

      <div class="card card-pad">
        <h3 class="chart-card-title">
          <span>${isMonth ? '每日' : '每月'}${targetType === 'expense' ? '支出' : '收入'}趋势</span>
          <span style="font-size:12px;color:var(--text-muted);font-weight:500">共 ${filteredTxs.length} 笔</span>
        </h3>
        <div id="trendChartContainer"></div>
      </div>

      <div class="card card-pad">
        <h3 class="chart-card-title">
          <span>${targetType === 'expense' ? '支出' : '收入'}分类占比</span>
        </h3>
        <div id="donutChartContainer"></div>
        ${catRankHtml}
      </div>

      <div class="card card-pad">
        <h3 class="chart-card-title">
          <span>各软件${targetType === 'expense' ? '消费' : '入账'}分布</span>
        </h3>
        ${accUsageHtml}
      </div>
    </div>
  `;

  const trendContainer = document.getElementById('trendChartContainer');
  const donutContainer = document.getElementById('donutChartContainer');
  renderBarTrendChart(
    trendContainer,
    trendPoints,
    targetType === 'expense' ? '#ef4444' : '#10b981',
    (v) => formatMoney(v)
  );
  renderDonutChart(
    donutContainer,
    catItems,
    targetType === 'expense' ? '总支出' : '总收入',
    formatMoney(targetSum)
  );

  appMain.querySelectorAll('[data-period]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.statsPeriod = btn.dataset.period;
      renderStatsTab();
    });
  });
  appMain.querySelectorAll('[data-stype]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.statsType = btn.dataset.stype;
      renderStatsTab();
    });
  });
  document.getElementById('statsPrevBtn')?.addEventListener('click', () => {
    if (isMonth) uiState.selectedMonth = shiftMonth(uiState.selectedMonth, -1);
    else uiState.statsYear = String(Number(uiState.statsYear) - 1);
    renderStatsTab();
  });
  document.getElementById('statsNextBtn')?.addEventListener('click', () => {
    if (isMonth) uiState.selectedMonth = shiftMonth(uiState.selectedMonth, 1);
    else uiState.statsYear = String(Number(uiState.statsYear) + 1);
    renderStatsTab();
  });
}

// ============================================================
// Tab 4: 我的（预算设置、CSV导出、JSON备份恢复、手机安装引导）
// ============================================================
function renderSettingsTab() {
  const { monthlyLimit, alertThreshold } = store.state.budget;
  const themeNames = { system: '跟随系统', light: '浅色模式', dark: '深色模式' };
  const txCount = store.state.transactions.length;
  const accCount = store.state.accounts.length;

  appMain.innerHTML = `
    <header class="hero-header">
      <div class="hero-top-row" style="margin-bottom:6px">
        <div class="brand-title">我的账本</div>
      </div>
      <div style="font-size:13px;opacity:.88">
        数据全部保存在本机离线存储 · 已记录 ${txCount} 笔账单 · 管理 ${accCount} 个软件账户
      </div>
    </header>

    <div class="page-body">
      ${
        uiState.deferredInstallPrompt
          ? `<button type="button" class="btn btn-primary btn-block" id="pwaInstallBtn">
              ${renderIcon('download', 18)} 一键安装「轻账本」到手机桌面
            </button>`
          : ''
      }

      <div class="section-header"><span class="section-title">预算与外观</span></div>
      <div class="card">
        <button type="button" class="setting-row" id="setBudgetRow">
          <div class="setting-left">
            <span class="action-icon-circle" style="background:var(--warning-soft);color:var(--warning)">${renderIcon('alert', 18)}</span>
            <div>
              <div class="setting-title">每月支出预算与提醒</div>
              <div class="setting-desc">${monthlyLimit > 0 ? `每月限额 ${formatMoney(monthlyLimit, { hideRespect: false })} · 达 ${alertThreshold}% 时提醒` : '当前未开启预算提醒'}</div>
            </div>
          </div>
          <span class="setting-right">设置 ${renderIcon('chevronRight', 16)}</span>
        </button>

        <button type="button" class="setting-row" id="cycleThemeRow">
          <div class="setting-left">
            <span class="action-icon-circle" style="background:var(--primary-soft);color:var(--primary)">${renderIcon('sparkles', 18)}</span>
            <div>
              <div class="setting-title">外观主题</div>
              <div class="setting-desc">支持浅色、深色或自动跟随手机系统</div>
            </div>
          </div>
          <span class="setting-right">${themeNames[store.state.settings.theme]} ${renderIcon('chevronRight', 16)}</span>
        </button>
      </div>

      <div class="section-header"><span class="section-title">导出账单与备份</span></div>
      <div class="card">
        <button type="button" class="setting-row" id="exportMonthCsvBtn">
          <div class="setting-left">
            <span class="action-icon-circle" style="background:var(--income-soft);color:var(--income)">${renderIcon('download', 18)}</span>
            <div>
              <div class="setting-title">导出本月账单 (Excel / CSV)</div>
              <div class="setting-desc">导出 ${formatMonthTitle(uiState.selectedMonth)}，可用 Excel / WPS 直接打开</div>
            </div>
          </div>
          <span class="setting-right">导出</span>
        </button>

        <button type="button" class="setting-row" id="exportAllCsvBtn">
          <div class="setting-left">
            <span class="action-icon-circle" style="background:var(--transfer-soft);color:var(--transfer)">${renderIcon('receipt', 18)}</span>
            <div>
              <div class="setting-title">导出全部账单 (Excel / CSV)</div>
              <div class="setting-desc">导出所有历史收支与转账明细（共 ${txCount} 笔）</div>
            </div>
          </div>
          <span class="setting-right">导出</span>
        </button>

        <button type="button" class="setting-row" id="exportBackupBtn">
          <div class="setting-left">
            <span class="action-icon-circle" style="background:var(--primary-soft);color:var(--primary)">${renderIcon('download', 18)}</span>
            <div>
              <div class="setting-title">导出完整备份 (.json)</div>
              <div class="setting-desc">换手机或重装前导出，包含所有账户余额与账单</div>
            </div>
          </div>
          <span class="setting-right">备份</span>
        </button>

        <button type="button" class="setting-row" id="importBackupBtn">
          <div class="setting-left">
            <span class="action-icon-circle" style="background:var(--surface-muted);color:var(--text-secondary)">${renderIcon('upload', 18)}</span>
            <div>
              <div class="setting-title">从备份文件恢复 (.json)</div>
              <div class="setting-desc">选择之前保存的轻账本 JSON 备份文件</div>
            </div>
          </div>
          <span class="setting-right">恢复</span>
        </button>
      </div>

      <div class="section-header"><span class="section-title">添加到手机桌面（像原生 App 一样用）</span></div>
      <div class="card card-pad guide-box">
        <p><strong>苹果 iPhone (Safari 浏览器)：</strong>打开本页面后，点击底部中间的「分享」图标（带向上箭头的方框）→ 向下滑找到并点击「添加到主屏幕」→ 点「添加」即可。</p>
        <p><strong>安卓手机 (Chrome / Edge / 手机自带浏览器)：</strong>点击浏览器右上角「⋮」菜单 → 选择「添加到主屏幕」或「安装应用」，桌面上就会出现「轻账本」图标，断网也能正常记账！</p>
      </div>

      <div class="section-header"><span class="section-title">数据管理</span></div>
      <div class="card">
        <button type="button" class="setting-row" id="loadDemoSettingsBtn">
          <div class="setting-left">
            <span class="action-icon-circle" style="background:var(--primary-soft);color:var(--primary)">${renderIcon('sparkles', 18)}</span>
            <div>
              <div class="setting-title">载入示例演示数据</div>
              <div class="setting-desc">快速体验多软件资产与统计图表效果</div>
            </div>
          </div>
          <span class="setting-right">载入</span>
        </button>

        <button type="button" class="setting-row" id="clearAllDataBtn">
          <div class="setting-left">
            <span class="action-icon-circle" style="background:var(--expense-soft);color:var(--danger)">${renderIcon('trash', 18)}</span>
            <div>
              <div class="setting-title" style="color:var(--danger)">清空所有账本数据</div>
              <div class="setting-desc">恢复初始空账本（建议先导出 JSON 备份）</div>
            </div>
          </div>
          <span class="setting-right">清空</span>
        </button>
      </div>
    </div>
  `;

  document.getElementById('pwaInstallBtn')?.addEventListener('click', async () => {
    if (!uiState.deferredInstallPrompt) return;
    uiState.deferredInstallPrompt.prompt();
    const { outcome } = await uiState.deferredInstallPrompt.userChoice;
    uiState.deferredInstallPrompt = null;
    if (outcome === 'accepted') showToast('正在安装轻账本到手机桌面');
    renderSettingsTab();
  });

  document.getElementById('setBudgetRow')?.addEventListener('click', openBudgetSheet);

  document.getElementById('cycleThemeRow')?.addEventListener('click', () => {
    const order = ['system', 'light', 'dark'];
    const next = order[(order.indexOf(store.state.settings.theme) + 1) % order.length];
    store.updateSettings({ theme: next });
    showToast(`已切换为：${themeNames[next]}`);
  });

  document.getElementById('exportMonthCsvBtn')?.addEventListener('click', () => {
    const txs = store.getMonthTransactions(uiState.selectedMonth);
    if (txs.length === 0) {
      showToast('本月暂无账单可导出');
      return;
    }
    const n = exportTransactionsCSV(txs, uiState.selectedMonth);
    showToast(`已导出本月 ${n} 笔账单 (CSV)`);
  });

  document.getElementById('exportAllCsvBtn')?.addEventListener('click', () => {
    if (store.state.transactions.length === 0) {
      showToast('当前暂无账单可导出');
      return;
    }
    const n = exportTransactionsCSV(store.state.transactions, '全部');
    showToast(`已导出全部 ${n} 笔账单 (CSV)`);
  });

  document.getElementById('exportBackupBtn')?.addEventListener('click', () => {
    exportBackupJSON();
    showToast('完整备份文件已开始下载');
  });

  document.getElementById('importBackupBtn')?.addEventListener('click', () => {
    backupFileInput.value = '';
    backupFileInput.click();
  });

  document.getElementById('loadDemoSettingsBtn')?.addEventListener('click', () => {
    if (store.state.transactions.length > 0 && !confirm('载入示例数据会覆盖当前的账本数据，确定继续吗？')) {
      return;
    }
    store.loadDemoData();
    uiState.selectedMonth = formatMonthISO(new Date());
    showToast('示例数据已载入');
  });

  document.getElementById('clearAllDataBtn')?.addEventListener('click', () => {
    if (!confirm('确定要清空所有账单并重置账户余额吗？此操作无法撤销。')) return;
    store.clearAllData();
    showToast('已清空所有数据');
  });
}

backupFileInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const raw = await parseBackupFile(file);
    const msg = `检测到备份文件：${raw.accounts.length} 个账户，${raw.transactions.length} 笔账单。\n确定用该备份覆盖当前数据吗？`;
    if (!confirm(msg)) return;
    store.importBackup(raw);
    showToast('数据已成功从备份恢复');
  } catch (err) {
    showToast(err.message || '导入失败，请检查文件');
  }
});

// ============================================================
// 弹窗 1：记一笔 / 编辑账单（含内置计算器键盘）
// ============================================================
function openTransactionSheet({ editingTx = null, initialType = 'expense', presetAccountId = null } = {}) {
  const accounts = store.state.accounts;
  const balances = store.getAccountBalances();

  const draft = editingTx
    ? {
        id: editingTx.id,
        type: editingTx.type,
        expr: String(editingTx.amount),
        categoryId: editingTx.categoryId,
        accountId: editingTx.accountId,
        toAccountId: editingTx.toAccountId || (accounts.find((a) => a.id !== editingTx.accountId)?.id || accounts[0].id),
        fee: editingTx.fee ? String(editingTx.fee) : '',
        date: editingTx.date,
        note: editingTx.note || ''
      }
    : {
        id: null,
        type: initialType,
        expr: '',
        categoryId: initialType === 'income' ? DEFAULT_INCOME_CATEGORIES[0].id : DEFAULT_EXPENSE_CATEGORIES[0].id,
        accountId: presetAccountId || store.state.settings.defaultAccountId || accounts[0].id,
        toAccountId: accounts.find((a) => a.id !== (presetAccountId || store.state.settings.defaultAccountId))?.id || accounts[0].id,
        fee: '',
        date: formatDateISO(new Date()),
        note: ''
      };

  function renderSheetContent() {
    const categories = draft.type === 'income' ? DEFAULT_INCOME_CATEGORIES : DEFAULT_EXPENSE_CATEGORIES;
    if (draft.type !== 'transfer' && !categories.some((c) => c.id === draft.categoryId)) {
      draft.categoryId = categories[0].id;
    }

    const bodyMiddle =
      draft.type === 'transfer'
        ? `
          <div class="transfer-box">
            <div class="transfer-side">
              <label for="txFromAcc">转出软件/账户</label>
              <select id="txFromAcc">
                ${accounts.map((a) => `<option value="${a.id}" ${draft.accountId === a.id ? 'selected' : ''}>${escapeHtml(a.name)} (¥${(balances[a.id] ?? 0).toFixed(2)})</option>`).join('')}
              </select>
            </div>
            <button type="button" class="swap-btn" id="swapTransferBtn" title="交换转出转入">${renderIcon('swap', 18)}</button>
            <div class="transfer-side">
              <label for="txToAcc">转入软件/账户</label>
              <select id="txToAcc">
                ${accounts.map((a) => `<option value="${a.id}" ${draft.toAccountId === a.id ? 'selected' : ''}>${escapeHtml(a.name)} (¥${(balances[a.id] ?? 0).toFixed(2)})</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="txFeeInput">提现/转账手续费（选填，元）</label>
            <input type="number" step="0.01" min="0" class="field-input" id="txFeeInput" placeholder="0.00（例如微信提现手续费）" value="${escapeHtml(draft.fee)}" />
          </div>
        `
        : `
          <div class="cat-grid">
            ${categories
              .map(
                (cat) => `
              <button type="button" class="cat-cell ${draft.categoryId === cat.id ? 'active' : ''}" data-cat="${cat.id}">
                <span class="cat-cell-icon" style="background:${cat.color}">${renderIcon(cat.icon, 17)}</span>
                <span class="cat-cell-name">${escapeHtml(cat.name)}</span>
              </button>`
              )
              .join('')}
          </div>

          <div>
            <div class="form-label" style="margin-bottom:6px">${draft.type === 'expense' ? '付款软件 / 账户' : '收款软件 / 账户'}</div>
            <div class="acc-scroll">
              ${accounts
                .map(
                  (acc) => `
                <button type="button" class="acc-pill ${draft.accountId === acc.id ? 'active' : ''}" data-acc="${acc.id}">
                  <span class="acc-dot" style="width:9px;height:9px;background:${acc.color}"></span>
                  <div>
                    <div class="acc-pill-name">${escapeHtml(acc.name)}</div>
                    <div class="acc-pill-bal num">¥${(balances[acc.id] ?? 0).toFixed(2)}</div>
                  </div>
                </button>`
                )
                .join('')}
            </div>
          </div>
        `;

    const calcPreview = /[+-]/.test(draft.expr.slice(1)) ? `= ${evaluateAmountExpr(draft.expr).toFixed(2)}` : '';

    openSheet(`
      <div class="sheet-header">
        <span class="sheet-title">${draft.id ? '编辑账单' : '记一笔'}</span>
        <div style="display:flex;gap:8px;align-items:center">
          ${draft.id ? `<button type="button" class="btn btn-danger btn-sm" id="deleteTxBtn">删除</button>` : ''}
          <button type="button" class="sheet-close" data-close-sheet aria-label="关闭">${renderIcon('close', 18)}</button>
        </div>
      </div>

      <div class="sheet-body" style="padding-bottom:12px">
        <div class="type-tabs">
          <button type="button" class="type-tab ${draft.type === 'expense' ? 'active expense' : ''}" data-type="expense">支出</button>
          <button type="button" class="type-tab ${draft.type === 'income' ? 'active income' : ''}" data-type="income">收入</button>
          <button type="button" class="type-tab ${draft.type === 'transfer' ? 'active transfer' : ''}" data-type="transfer">转账</button>
        </div>

        <div class="amount-display-box">
          <span class="amount-currency">¥</span>
          <div class="amount-expr num" id="amountExprView">${escapeHtml(draft.expr || '0.00')}</div>
          <span id="calcPreviewView" style="font-size:12px;color:var(--primary);font-weight:700">${calcPreview}</span>
        </div>

        ${bodyMiddle}

        <div class="meta-inputs">
          <input type="date" class="field-input" id="txDateInput" value="${escapeHtml(draft.date)}" />
          <input type="text" class="field-input" id="txNoteInput" placeholder="写点备注（如：午饭、地铁）" maxlength="40" value="${escapeHtml(draft.note)}" />
        </div>
      </div>

      <div class="keypad" id="calcKeypad">
        <button type="button" class="key-btn" data-key="7">7</button>
        <button type="button" class="key-btn" data-key="8">8</button>
        <button type="button" class="key-btn" data-key="9">9</button>
        <button type="button" class="key-btn op" data-key="BACK">⌫</button>

        <button type="button" class="key-btn" data-key="4">4</button>
        <button type="button" class="key-btn" data-key="5">5</button>
        <button type="button" class="key-btn" data-key="6">6</button>
        <button type="button" class="key-btn op" data-key="+">+</button>

        <button type="button" class="key-btn" data-key="1">1</button>
        <button type="button" class="key-btn" data-key="2">2</button>
        <button type="button" class="key-btn" data-key="3">3</button>
        <button type="button" class="key-btn op" data-key="-">-</button>

        <button type="button" class="key-btn" data-key=".">.</button>
        <button type="button" class="key-btn" data-key="0">0</button>
        ${draft.id ? `<button type="button" class="key-btn op" data-key="CLEAR">清零</button>` : `<button type="button" class="key-btn save-more" data-key="SAVE_MORE">再记一笔</button>`}
        <button type="button" class="key-btn save" data-key="SAVE">完成</button>
      </div>
    `);

    bindSheetEvents();
  }

  function submitTx(keepOpen = false) {
    const amount = evaluateAmountExpr(draft.expr);
    if (!amount || amount <= 0) {
      showToast('请输入大于 0 的金额');
      return;
    }
    if (draft.type === 'transfer') {
      if (accounts.length < 2) {
        showToast('请先添加至少两个软件账户再使用转账');
        return;
      }
      if (draft.accountId === draft.toAccountId) {
        showToast('转出账户和转入账户不能相同');
        return;
      }
    }

    const payload = {
      type: draft.type,
      amount,
      categoryId: draft.categoryId,
      accountId: draft.accountId,
      toAccountId: draft.type === 'transfer' ? draft.toAccountId : null,
      fee: draft.type === 'transfer' ? Number(draft.fee || 0) : 0,
      date: draft.date || formatDateISO(new Date()),
      note: draft.note
    };

    if (draft.id) {
      store.updateTransaction(draft.id, payload);
      showToast('账单已更新');
      closeSheet();
    } else {
      store.addTransaction(payload);
      uiState.selectedMonth = payload.date.slice(0, 7);
      if (payload.type === 'expense') {
        checkBudgetAlertAfterExpense(payload.date);
      } else {
        showToast(payload.type === 'income' ? `已记入收入 ¥${amount.toFixed(2)}` : `已记录转账 ¥${amount.toFixed(2)}`);
      }
      if (keepOpen) {
        draft.expr = '';
        draft.note = '';
        draft.fee = '';
        renderSheetContent();
      } else {
        closeSheet();
      }
    }
  }

  function handleKey(key) {
    if (key === 'SAVE') return submitTx(false);
    if (key === 'SAVE_MORE') return submitTx(true);
    if (key === 'CLEAR') {
      draft.expr = '';
    } else if (key === 'BACK') {
      draft.expr = draft.expr.slice(0, -1);
    } else if (key === '+' || key === '-') {
      if (!draft.expr) return;
      if (/[+-]$/.test(draft.expr)) {
        draft.expr = draft.expr.slice(0, -1) + key;
      } else {
        draft.expr += key;
      }
    } else if (key === '.') {
      const parts = draft.expr.split(/[+-]/);
      const lastPart = parts[parts.length - 1];
      if (lastPart.includes('.')) return;
      draft.expr += lastPart === '' ? '0.' : '.';
    } else {
      // 数字键，限制小数位最多 2 位
      const parts = draft.expr.split(/[+-]/);
      const lastPart = parts[parts.length - 1];
      if (lastPart.includes('.') && lastPart.split('.')[1].length >= 2) return;
      if (lastPart === '0') draft.expr = draft.expr.slice(0, -1) + key;
      else draft.expr += key;
    }
    const exprView = document.getElementById('amountExprView');
    if (exprView) exprView.textContent = draft.expr || '0.00';
    const previewView = document.getElementById('calcPreviewView');
    if (previewView) {
      previewView.textContent = /[+-]/.test(draft.expr.slice(1))
        ? `= ${evaluateAmountExpr(draft.expr).toFixed(2)}`
        : '';
    }
  }

  function bindSheetEvents() {
    sheetPanel.querySelectorAll('[data-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.type = btn.dataset.type;
        renderSheetContent();
      });
    });

    sheetPanel.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.categoryId = btn.dataset.cat;
        sheetPanel.querySelectorAll('[data-cat]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    sheetPanel.querySelectorAll('[data-acc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.accountId = btn.dataset.acc;
        sheetPanel.querySelectorAll('[data-acc]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    sheetPanel.querySelector('#txFromAcc')?.addEventListener('change', (e) => {
      draft.accountId = e.target.value;
    });
    sheetPanel.querySelector('#txToAcc')?.addEventListener('change', (e) => {
      draft.toAccountId = e.target.value;
    });
    sheetPanel.querySelector('#swapTransferBtn')?.addEventListener('click', () => {
      const tmp = draft.accountId;
      draft.accountId = draft.toAccountId;
      draft.toAccountId = tmp;
      renderSheetContent();
    });
    sheetPanel.querySelector('#txFeeInput')?.addEventListener('input', (e) => {
      draft.fee = e.target.value;
    });

    sheetPanel.querySelector('#txDateInput')?.addEventListener('change', (e) => {
      draft.date = e.target.value;
    });
    sheetPanel.querySelector('#txNoteInput')?.addEventListener('input', (e) => {
      draft.note = e.target.value;
    });

    sheetPanel.querySelectorAll('[data-key]').forEach((btn) => {
      btn.addEventListener('click', () => handleKey(btn.dataset.key));
    });

    sheetPanel.querySelector('#deleteTxBtn')?.addEventListener('click', () => {
      if (!confirm('确定要删除这笔账单吗？对应账户余额会自动恢复。')) return;
      store.deleteTransaction(draft.id);
      showToast('账单已删除');
      closeSheet();
    });
  }

  renderSheetContent();
}

// ============================================================
// 弹窗 2：添加 / 编辑软件账户
// ============================================================
function openAccountFormSheet(editingAcc = null) {
  let selectedIcon = editingAcc?.icon || 'app';
  let selectedColor = editingAcc?.color || '#0f766e';
  const currentBalances = store.getAccountBalances();
  const initialBalValue = editingAcc ? (currentBalances[editingAcc.id] ?? 0) : '';

  openSheet(`
    <div class="sheet-header">
      <span class="sheet-title">${editingAcc ? '编辑软件账户' : '添加新软件/账户'}</span>
      <button type="button" class="sheet-close" data-close-sheet aria-label="关闭">${renderIcon('close', 18)}</button>
    </div>
    <form class="sheet-body" id="accountForm">
      <div class="form-group">
        <label class="form-label">选择软件类型图标</label>
        <div class="style-grid">
          ${ACCOUNT_PRESET_STYLES.map(
            (st) => `
            <button type="button" class="style-option ${st.icon === selectedIcon && st.color === selectedColor ? 'active' : ''}" data-st-icon="${st.icon}" data-st-color="${st.color}" data-st-label="${st.label}">
              <span class="acc-dot" style="width:10px;height:10px;background:${st.color}"></span>
              <span>${st.label}</span>
            </button>`
          ).join('')}
        </div>
      </div>

      <div class="form-group">
        <label class="form-label" for="accNameInput">账户/软件名称</label>
        <input type="text" class="field-input" id="accNameInput" required maxlength="18" placeholder="如：微信零钱、支付宝、工商银行、美团钱包" value="${escapeHtml(editingAcc?.name || '')}" />
      </div>

      <div class="form-group">
        <label class="form-label" for="accNoteInput">备注说明（选填）</label>
        <input type="text" class="field-input" id="accNoteInput" maxlength="26" placeholder="如：工资卡尾号 6688、余额宝" value="${escapeHtml(editingAcc?.note || '')}" />
      </div>

      <div class="form-group">
        <label class="form-label" for="accBalInput">${editingAcc ? '当前真实余额（修改将自动校准）' : '当前已有余额（元）'}</label>
        <input type="number" step="0.01" class="field-input" id="accBalInput" placeholder="0.00（负债/花呗待还可填负数）" value="${initialBalValue}" />
      </div>

      <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text-secondary)">
        <input type="checkbox" id="accLiabilityCheck" ${editingAcc?.isLiability ? 'checked' : ''} />
        <span>标记为信用/负债账户（如花呗、白条、信用卡）</span>
      </label>

      <div class="btn-row">
        ${editingAcc ? `<button type="button" class="btn btn-danger" id="deleteAccBtn">删除账户</button>` : ''}
        <button type="submit" class="btn btn-primary">保存账户</button>
      </div>
    </form>
  `);

  sheetPanel.querySelectorAll('.style-option').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedIcon = btn.dataset.stIcon;
      selectedColor = btn.dataset.stColor;
      sheetPanel.querySelectorAll('.style-option').forEach((b) => b.classList.toggle('active', b === btn));
      const nameInput = document.getElementById('accNameInput');
      if (nameInput && !editingAcc && !nameInput.value.trim()) {
        nameInput.value = btn.dataset.stLabel;
      }
    });
  });

  document.getElementById('deleteAccBtn')?.addEventListener('click', () => {
    try {
      if (!confirm(`确定删除账户「${editingAcc.name}」吗？`)) return;
      store.deleteAccount(editingAcc.id);
      showToast('账户已删除');
      closeSheet();
    } catch (err) {
      showToast(err.message, 3000);
    }
  });

  document.getElementById('accountForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('accNameInput').value.trim();
    if (!name) {
      showToast('请输入账户名称');
      return;
    }
    const note = document.getElementById('accNoteInput').value.trim();
    const balVal = Number(document.getElementById('accBalInput').value || 0);
    const isLiability = document.getElementById('accLiabilityCheck').checked;

    if (editingAcc) {
      store.updateAccount(editingAcc.id, { name, note, icon: selectedIcon, color: selectedColor, isLiability });
      store.reconcileAccountBalance(editingAcc.id, balVal);
      showToast('账户与余额已更新');
    } else {
      store.addAccount({ name, note, icon: selectedIcon, color: selectedColor, initialBalance: balVal, isLiability });
      showToast(`已添加账户：${name}`);
    }
    closeSheet();
  });
}

// ============================================================
// 弹窗 3：单个软件账户详情（校准余额 + 专属明细）
// ============================================================
function openAccountDetailSheet(accountId) {
  const acc = store.getAccount(accountId);
  if (!acc) return;
  const balances = store.getAccountBalances();
  const bal = balances[acc.id] ?? 0;
  const accTxs = store.state.transactions
    .filter((t) => t.accountId === acc.id || t.toAccountId === acc.id)
    .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt - a.createdAt))
    .slice(0, 30);

  openSheet(`
    <div class="sheet-header">
      <div style="display:flex;align-items:center;gap:10px">
        <span class="cat-badge" style="width:34px;height:34px;border-radius:10px;background:${acc.color}">${renderIcon(acc.icon, 17)}</span>
        <div>
          <div class="sheet-title">${escapeHtml(acc.name)}</div>
          <div style="font-size:12px;color:var(--text-muted)">${escapeHtml(acc.note || '软件资金账户')}</div>
        </div>
      </div>
      <button type="button" class="sheet-close" data-close-sheet aria-label="关闭">${renderIcon('close', 18)}</button>
    </div>

    <div class="sheet-body">
      <div class="card card-pad" style="background:var(--surface-muted)">
        <div style="font-size:12px;color:var(--text-muted)">当前余额</div>
        <div class="row-between" style="margin-top:4px">
          <div class="num" style="font-size:26px;font-weight:800">${formatMoney(bal)}</div>
          <button type="button" class="btn btn-secondary btn-sm" id="reconcileBtn">校准余额</button>
        </div>
      </div>

      <div class="btn-row">
        <button type="button" class="btn btn-primary btn-sm" id="accAddExpBtn">记支出</button>
        <button type="button" class="btn btn-secondary btn-sm" id="accAddIncBtn">记收入</button>
        <button type="button" class="btn btn-secondary btn-sm" id="accTransferBtn">转账</button>
        <button type="button" class="btn btn-secondary btn-sm" id="accEditBtn">编辑</button>
      </div>

      <div class="section-header" style="padding:0">
        <span class="section-title">最近账单（最多显示 30 笔）</span>
      </div>

      <div class="card">
        ${
          accTxs.length === 0
            ? `<div class="chart-empty">这个软件里还没有记账记录</div>`
            : accTxs.map((tx) => renderTxRowHtml(tx)).join('')
        }
      </div>
    </div>
  `);

  document.getElementById('reconcileBtn')?.addEventListener('click', () => {
    const input = prompt(`请输入「${acc.name}」目前真实的余额（元）：`, bal.toFixed(2));
    if (input === null) return;
    const target = Number(input);
    if (Number.isNaN(target)) {
      showToast('请输入有效数字');
      return;
    }
    store.reconcileAccountBalance(acc.id, target);
    showToast(`已将 ${acc.name} 余额校准为 ¥${target.toFixed(2)}`);
    openAccountDetailSheet(acc.id);
  });

  document.getElementById('accAddExpBtn')?.addEventListener('click', () => {
    openTransactionSheet({ initialType: 'expense', presetAccountId: acc.id });
  });
  document.getElementById('accAddIncBtn')?.addEventListener('click', () => {
    openTransactionSheet({ initialType: 'income', presetAccountId: acc.id });
  });
  document.getElementById('accTransferBtn')?.addEventListener('click', () => {
    openTransactionSheet({ initialType: 'transfer', presetAccountId: acc.id });
  });
  document.getElementById('accEditBtn')?.addEventListener('click', () => {
    openAccountFormSheet(acc);
  });

  sheetPanel.querySelectorAll('[data-tx-id]').forEach((row) => {
    row.addEventListener('click', () => {
      const tx = store.state.transactions.find((t) => t.id === row.dataset.txId);
      if (tx) openTransactionSheet({ editingTx: tx });
    });
  });
}

// ============================================================
// 弹窗 4：每月支出预算设置
// ============================================================
function openBudgetSheet() {
  const { monthlyLimit, alertThreshold } = store.state.budget;
  openSheet(`
    <div class="sheet-header">
      <span class="sheet-title">每月预算设置</span>
      <button type="button" class="sheet-close" data-close-sheet aria-label="关闭">${renderIcon('close', 18)}</button>
    </div>
    <form class="sheet-body" id="budgetForm">
      <div class="form-group">
        <label class="form-label" for="budgetLimitInput">每月支出预算（元，填 0 表示关闭预算）</label>
        <input type="number" step="1" min="0" class="field-input" id="budgetLimitInput" value="${monthlyLimit}" />
      </div>
      <div class="form-group">
        <label class="form-label" for="budgetThresholdInput">预警阈值：<strong id="thresholdLabel">${alertThreshold}%</strong>（达到后变色提醒）</label>
        <input type="range" min="50" max="100" step="5" id="budgetThresholdInput" value="${alertThreshold}" />
      </div>
      <button type="submit" class="btn btn-primary btn-block">保存预算设置</button>
    </form>
  `);

  const rangeEl = document.getElementById('budgetThresholdInput');
  const labelEl = document.getElementById('thresholdLabel');
  rangeEl?.addEventListener('input', () => {
    labelEl.textContent = `${rangeEl.value}%`;
  });

  document.getElementById('budgetForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const limit = Number(document.getElementById('budgetLimitInput').value || 0);
    const threshold = Number(rangeEl.value || 80);
    store.updateBudget(limit, threshold);
    showToast(limit > 0 ? `本月预算已设为 ¥${limit.toFixed(0)}` : '已关闭月度预算提醒');
    closeSheet();
  });
}

// ============================================================
// 初始化与事件绑定
// ============================================================
function init() {
  // 渲染底部导航图标
  bottomNav.querySelectorAll('.nav-icon').forEach((el) => {
    el.innerHTML = renderIcon(el.dataset.icon, 21);
  });

  bottomNav.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.tab = btn.dataset.tab;
      render();
      appMain.scrollTop = 0;
    });
  });

  fabAddBtn.addEventListener('click', () => openTransactionSheet());

  // 监听系统深色模式变化
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (store.state.settings.theme === 'system') applyTheme();
  });

  // 监听 PWA 原生安装提示
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    uiState.deferredInstallPrompt = e;
    if (uiState.tab === 'settings') renderSettingsTab();
  });

  // 注册离线缓存 Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  store.subscribe(() => render());
  render();

  // 如果从桌面快捷方式 ?action=add 进入，直接打开记一笔
  const params = new URLSearchParams(window.location.search);
  if (params.get('action') === 'add') {
    openTransactionSheet();
  }
}

init();
