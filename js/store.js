// 轻账本 - 本地数据存储与核心账务计算模块
const STORAGE_KEY = 'qing_ledger_data_v1';

export const DEFAULT_EXPENSE_CATEGORIES = [
  { id: 'food', name: '餐饮', icon: 'utensils', color: '#f97316' },
  { id: 'transport', name: '交通', icon: 'bus', color: '#3b82f6' },
  { id: 'shopping', name: '购物', icon: 'bag', color: '#ec4899' },
  { id: 'daily', name: '日用', icon: 'home', color: '#14b8a6' },
  { id: 'entertainment', name: '娱乐', icon: 'gamepad', color: '#8b5cf6' },
  { id: 'housing', name: '住房', icon: 'building', color: '#6366f1' },
  { id: 'medical', name: '医疗', icon: 'heart', color: '#ef4444' },
  { id: 'telecom', name: '通讯', icon: 'phone', color: '#06b6d4' },
  { id: 'study', name: '学习', icon: 'book', color: '#0ea5e9' },
  { id: 'social', name: '社交红包', icon: 'gift', color: '#f43f5e' },
  { id: 'pet', name: '宠物', icon: 'paw', color: '#eab308' },
  { id: 'other_exp', name: '其他', icon: 'dots', color: '#64748b' }
];

export const DEFAULT_INCOME_CATEGORIES = [
  { id: 'salary', name: '工资', icon: 'briefcase', color: '#10b981' },
  { id: 'bonus', name: '奖金', icon: 'award', color: '#f59e0b' },
  { id: 'side', name: '兼职副业', icon: 'sparkles', color: '#06b6d4' },
  { id: 'redpacket', name: '红包', icon: 'gift', color: '#ef4444' },
  { id: 'invest', name: '理财收益', icon: 'trend', color: '#8b5cf6' },
  { id: 'reimburse', name: '报销', icon: 'receipt', color: '#3b82f6' },
  { id: 'refund', name: '退款', icon: 'undo', color: '#14b8a6' },
  { id: 'other_inc', name: '其他收入', icon: 'dots', color: '#64748b' }
];

export const ACCOUNT_PRESET_STYLES = [
  { key: 'wechat', label: '微信', icon: 'chat', color: '#07c160' },
  { key: 'alipay', label: '支付宝', icon: 'wallet', color: '#1677ff' },
  { key: 'bank', label: '银行卡', icon: 'card', color: '#ea580c' },
  { key: 'cash', label: '现金', icon: 'cash', color: '#d97706' },
  { key: 'qq', label: 'QQ钱包', icon: 'bubble', color: '#0ea5e9' },
  { key: 'douyin', label: '抖音/美团', icon: 'bag', color: '#111827' },
  { key: 'fund', label: '理财/基金', icon: 'trend', color: '#7c3aed' },
  { key: 'credit', label: '信用/花呗', icon: 'credit', color: '#e11d48' },
  { key: 'custom', label: '其他软件', icon: 'app', color: '#9c7a4c' }
];

export const DEFAULT_ACCOUNTS = [
  {
    id: 'acc_wechat',
    name: '微信零钱',
    note: '微信支付 / 零钱通',
    icon: 'chat',
    color: '#07c160',
    initialBalance: 0,
    isLiability: false
  },
  {
    id: 'acc_alipay',
    name: '支付宝',
    note: '余额 / 余额宝',
    icon: 'wallet',
    color: '#1677ff',
    initialBalance: 0,
    isLiability: false
  },
  {
    id: 'acc_bank',
    name: '银行卡',
    note: '常用储蓄卡',
    icon: 'card',
    color: '#ea580c',
    initialBalance: 0,
    isLiability: false
  },
  {
    id: 'acc_cash',
    name: '现金',
    note: '随身零钱',
    icon: 'cash',
    color: '#d97706',
    initialBalance: 0,
    isLiability: false
  },
  {
    id: 'acc_qq',
    name: 'QQ钱包',
    note: 'QQ 余额',
    icon: 'bubble',
    color: '#0ea5e9',
    initialBalance: 0,
    isLiability: false
  }
];

function createDefaultState() {
  return {
    version: 1,
    accounts: structuredClone(DEFAULT_ACCOUNTS),
    transactions: [],
    budget: {
      monthlyLimit: 3000,
      alertThreshold: 80
    },
    settings: {
      theme: 'light', // 'light' | 'dark' | 'system'
      hideAmounts: false,
      defaultAccountId: 'acc_wechat'
    }
  };
}

export function generateId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function formatDateISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatMonthISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function roundMoney(val) {
  return Math.round((Number(val) + Number.EPSILON) * 100) / 100;
}

class LedgerStore {
  constructor() {
    this.state = this.load();
    this.listeners = new Set();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      return this.normalizeState(parsed);
    } catch {
      return createDefaultState();
    }
  }

  normalizeState(data) {
    const base = createDefaultState();
    if (!data || typeof data !== 'object') return base;
    const accounts = Array.isArray(data.accounts) && data.accounts.length > 0
      ? data.accounts.map((a) => ({
          id: String(a.id || generateId('acc')),
          name: String(a.name || '未命名账户'),
          note: String(a.note || ''),
          icon: String(a.icon || 'app'),
          color: String(a.color || '#0f766e'),
          initialBalance: roundMoney(a.initialBalance || 0),
          isLiability: Boolean(a.isLiability)
        }))
      : base.accounts;

    const transactions = Array.isArray(data.transactions)
      ? data.transactions
          .filter((t) => t && typeof t === 'object' && Number(t.amount) > 0)
          .map((t) => ({
            id: String(t.id || generateId('tx')),
            type: ['expense', 'income', 'transfer'].includes(t.type) ? t.type : 'expense',
            amount: roundMoney(Math.abs(Number(t.amount))),
            categoryId: String(t.categoryId || 'other_exp'),
            accountId: String(t.accountId || accounts[0].id),
            toAccountId: t.toAccountId ? String(t.toAccountId) : null,
            fee: roundMoney(Math.max(0, Number(t.fee || 0))),
            date: /^\d{4}-\d{2}-\d{2}$/.test(String(t.date || '')) ? String(t.date) : formatDateISO(),
            note: String(t.note || ''),
            createdAt: Number(t.createdAt || Date.now())
          }))
      : [];

    const budget = {
      monthlyLimit: Math.max(0, roundMoney(data.budget?.monthlyLimit ?? base.budget.monthlyLimit)),
      alertThreshold: Math.min(100, Math.max(10, Number(data.budget?.alertThreshold ?? base.budget.alertThreshold)))
    };

    const settings = {
      theme: ['light', 'dark', 'system'].includes(data.settings?.theme) ? data.settings.theme : 'system',
      hideAmounts: Boolean(data.settings?.hideAmounts),
      defaultAccountId: accounts.some((a) => a.id === data.settings?.defaultAccountId)
        ? data.settings.defaultAccountId
        : accounts[0].id
    };

    return { version: 1, accounts, transactions, budget, settings };
  }

  save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    this.listeners.forEach((fn) => fn(this.state));
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getCategory(type, categoryId) {
    const list = type === 'income' ? DEFAULT_INCOME_CATEGORIES : DEFAULT_EXPENSE_CATEGORIES;
    return list.find((c) => c.id === categoryId) || list[list.length - 1];
  }

  getAccount(accountId) {
    return this.state.accounts.find((a) => a.id === accountId) || null;
  }

  // Deterministic live balance per account: immune to edit/delete drift
  getAccountBalances() {
    const map = {};
    for (const acc of this.state.accounts) {
      map[acc.id] = roundMoney(acc.initialBalance);
    }
    for (const tx of this.state.transactions) {
      if (tx.type === 'expense') {
        if (map[tx.accountId] !== undefined) {
          map[tx.accountId] = roundMoney(map[tx.accountId] - tx.amount);
        }
      } else if (tx.type === 'income') {
        if (map[tx.accountId] !== undefined) {
          map[tx.accountId] = roundMoney(map[tx.accountId] + tx.amount);
        }
      } else if (tx.type === 'transfer') {
        if (map[tx.accountId] !== undefined) {
          map[tx.accountId] = roundMoney(map[tx.accountId] - tx.amount - (tx.fee || 0));
        }
        if (tx.toAccountId && map[tx.toAccountId] !== undefined) {
          map[tx.toAccountId] = roundMoney(map[tx.toAccountId] + tx.amount);
        }
      }
    }
    return map;
  }

  getAssetsSummary() {
    const balances = this.getAccountBalances();
    let totalAssets = 0;
    let totalLiabilities = 0;
    for (const acc of this.state.accounts) {
      const bal = balances[acc.id] ?? 0;
      if (acc.isLiability || bal < 0) {
        if (bal < 0) totalLiabilities = roundMoney(totalLiabilities + Math.abs(bal));
        else totalAssets = roundMoney(totalAssets + bal);
      } else {
        totalAssets = roundMoney(totalAssets + bal);
      }
    }
    const netWorth = roundMoney(totalAssets - totalLiabilities);
    return { balances, totalAssets, totalLiabilities, netWorth };
  }

  addTransaction(txInput) {
    const tx = {
      id: generateId('tx'),
      type: txInput.type,
      amount: roundMoney(Math.abs(Number(txInput.amount))),
      categoryId: txInput.type === 'transfer' ? 'transfer' : txInput.categoryId,
      accountId: txInput.accountId,
      toAccountId: txInput.type === 'transfer' ? txInput.toAccountId : null,
      fee: txInput.type === 'transfer' ? roundMoney(Math.max(0, Number(txInput.fee || 0))) : 0,
      date: txInput.date || formatDateISO(),
      note: (txInput.note || '').trim(),
      createdAt: Date.now()
    };
    this.state.transactions.unshift(tx);
    this.state.settings.defaultAccountId = tx.accountId;
    this.save();
    return tx;
  }

  updateTransaction(id, patch) {
    const idx = this.state.transactions.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    const prev = this.state.transactions[idx];
    const updated = {
      ...prev,
      ...patch,
      amount: roundMoney(Math.abs(Number(patch.amount ?? prev.amount))),
      fee: (patch.type ?? prev.type) === 'transfer'
        ? roundMoney(Math.max(0, Number(patch.fee ?? prev.fee ?? 0)))
        : 0,
      toAccountId: (patch.type ?? prev.type) === 'transfer'
        ? (patch.toAccountId ?? prev.toAccountId)
        : null,
      note: String(patch.note ?? prev.note).trim()
    };
    this.state.transactions[idx] = updated;
    this.save();
    return updated;
  }

  deleteTransaction(id) {
    this.state.transactions = this.state.transactions.filter((t) => t.id !== id);
    this.save();
  }

  addAccount(accInput) {
    const acc = {
      id: generateId('acc'),
      name: accInput.name.trim(),
      note: (accInput.note || '').trim(),
      icon: accInput.icon || 'app',
      color: accInput.color || '#0f766e',
      initialBalance: roundMoney(Number(accInput.initialBalance || 0)),
      isLiability: Boolean(accInput.isLiability)
    };
    this.state.accounts.push(acc);
    this.save();
    return acc;
  }

  updateAccount(id, patch) {
    const idx = this.state.accounts.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    this.state.accounts[idx] = {
      ...this.state.accounts[idx],
      name: (patch.name ?? this.state.accounts[idx].name).trim(),
      note: (patch.note ?? this.state.accounts[idx].note).trim(),
      icon: patch.icon ?? this.state.accounts[idx].icon,
      color: patch.color ?? this.state.accounts[idx].color,
      isLiability: patch.isLiability ?? this.state.accounts[idx].isLiability
    };
    this.save();
    return this.state.accounts[idx];
  }

  reconcileAccountBalance(id, targetBalance) {
    const acc = this.getAccount(id);
    if (!acc) return;
    const balances = this.getAccountBalances();
    const current = balances[id] ?? 0;
    const diff = roundMoney(Number(targetBalance) - current);
    acc.initialBalance = roundMoney(acc.initialBalance + diff);
    this.save();
  }

  deleteAccount(id) {
    if (this.state.accounts.length <= 1) {
      throw new Error('至少需要保留一个资金账户');
    }
    const used = this.state.transactions.some(
      (t) => t.accountId === id || t.toAccountId === id
    );
    if (used) {
      throw new Error('该账户已有账单记录，请先删除或修改相关账单后再删除账户');
    }
    this.state.accounts = this.state.accounts.filter((a) => a.id !== id);
    if (this.state.settings.defaultAccountId === id) {
      this.state.settings.defaultAccountId = this.state.accounts[0].id;
    }
    this.save();
  }

  updateBudget(monthlyLimit, alertThreshold) {
    this.state.budget = {
      monthlyLimit: Math.max(0, roundMoney(monthlyLimit)),
      alertThreshold: Math.min(100, Math.max(10, Number(alertThreshold || 80)))
    };
    this.save();
  }

  updateSettings(patch) {
    this.state.settings = { ...this.state.settings, ...patch };
    this.save();
  }

  getMonthTransactions(monthStr) {
    return this.state.transactions
      .filter((t) => t.date.startsWith(monthStr))
      .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt - a.createdAt));
  }

  getYearTransactions(yearStr) {
    return this.state.transactions
      .filter((t) => t.date.startsWith(yearStr))
      .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt - a.createdAt));
  }

  getPeriodTotals(txList) {
    let expense = 0;
    let income = 0;
    for (const t of txList) {
      if (t.type === 'expense') expense = roundMoney(expense + t.amount);
      else if (t.type === 'income') income = roundMoney(income + t.amount);
      else if (t.type === 'transfer' && t.fee > 0) expense = roundMoney(expense + t.fee);
    }
    return { expense, income, balance: roundMoney(income - expense) };
  }

  loadDemoData() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const dayStr = (offset) => {
      const d = new Date(y, m, Math.max(1, now.getDate() - offset));
      return formatDateISO(d);
    };

    this.state.accounts = [
      { id: 'acc_wechat', name: '微信零钱', note: '日常扫码支付', icon: 'chat', color: '#07c160', initialBalance: 860, isLiability: false },
      { id: 'acc_alipay', name: '支付宝', note: '余额宝', icon: 'wallet', color: '#1677ff', initialBalance: 3250, isLiability: false },
      { id: 'acc_bank', name: '招商银行卡', note: '工资卡 尾号8821', icon: 'card', color: '#ea580c', initialBalance: 12400, isLiability: false },
      { id: 'acc_cash', name: '现金', note: '钱包备用', icon: 'cash', color: '#d97706', initialBalance: 350, isLiability: false },
      { id: 'acc_qq', name: 'QQ钱包', note: '零花钱', icon: 'bubble', color: '#0ea5e9', initialBalance: 180, isLiability: false },
      { id: 'acc_douyin', name: '抖音零钱', note: '团购/直播', icon: 'bag', color: '#111827', initialBalance: 120, isLiability: false }
    ];

    const baseTime = Date.now() - 100000;
    this.state.transactions = [
      { id: generateId('tx'), type: 'expense', amount: 26.5, categoryId: 'food', accountId: 'acc_wechat', toAccountId: null, fee: 0, date: dayStr(0), note: '午饭黄焖鸡米饭', createdAt: baseTime + 10 },
      { id: generateId('tx'), type: 'expense', amount: 6, categoryId: 'transport', accountId: 'acc_alipay', toAccountId: null, fee: 0, date: dayStr(0), note: '地铁通勤', createdAt: baseTime + 9 },
      { id: generateId('tx'), type: 'income', amount: 188, categoryId: 'redpacket', accountId: 'acc_wechat', toAccountId: null, fee: 0, date: dayStr(0), note: '群红包和朋友转账', createdAt: baseTime + 8 },
      { id: generateId('tx'), type: 'expense', amount: 129, categoryId: 'shopping', accountId: 'acc_alipay', toAccountId: null, fee: 0, date: dayStr(1), note: '日用品和耳机壳', createdAt: baseTime + 7 },
      { id: generateId('tx'), type: 'transfer', amount: 500, categoryId: 'transfer', accountId: 'acc_bank', toAccountId: 'acc_wechat', fee: 0, date: dayStr(1), note: '银行卡转入微信零钱', createdAt: baseTime + 6 },
      { id: generateId('tx'), type: 'expense', amount: 68, categoryId: 'entertainment', accountId: 'acc_douyin', toAccountId: null, fee: 0, date: dayStr(2), note: '电影票团购', createdAt: baseTime + 5 },
      { id: generateId('tx'), type: 'expense', amount: 42.8, categoryId: 'food', accountId: 'acc_wechat', toAccountId: null, fee: 0, date: dayStr(2), note: '晚饭火锅', createdAt: baseTime + 4 },
      { id: generateId('tx'), type: 'expense', amount: 1500, categoryId: 'housing', accountId: 'acc_bank', toAccountId: null, fee: 0, date: dayStr(3), note: '本月房租水电', createdAt: baseTime + 3 },
      { id: generateId('tx'), type: 'income', amount: 8500, categoryId: 'salary', accountId: 'acc_bank', toAccountId: null, fee: 0, date: dayStr(4), note: '月度工资到账', createdAt: baseTime + 2 },
      { id: generateId('tx'), type: 'income', amount: 420, categoryId: 'side', accountId: 'acc_alipay', toAccountId: null, fee: 0, date: dayStr(5), note: '周末兼职结算', createdAt: baseTime + 1 }
    ];
    this.state.budget = { monthlyLimit: 3000, alertThreshold: 80 };
    this.save();
  }

  importBackup(rawData) {
    const normalized = this.normalizeState(rawData);
    this.state = normalized;
    this.save();
  }

  clearAllData() {
    this.state = createDefaultState();
    this.save();
  }
}

export const store = new LedgerStore();
