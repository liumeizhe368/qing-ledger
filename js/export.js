// 轻账本 - 账单 CSV (Excel 兼容) 导出与 JSON 完整备份/恢复
import { store, formatDateISO } from './store.js';

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerTextDownload(textContent, mimeType, filename) {
  if (window.AndroidBridge && typeof window.AndroidBridge.saveFile === 'function') {
    window.AndroidBridge.saveFile(filename, textContent, mimeType);
    return;
  }
  const blob = new Blob([textContent], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 200);
}

export function exportTransactionsCSV(transactions, scopeLabel = '全部') {
  const headers = ['日期', '类型', '分类', '金额(元)', '付款/主账户', '转入账户', '手续费(元)', '备注'];
  const typeLabel = { expense: '支出', income: '收入', transfer: '转账' };

  const sorted = [...transactions].sort((a, b) =>
    b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt - a.createdAt
  );

  const rows = [headers.map(escapeCsvCell).join(',')];
  for (const tx of sorted) {
    const acc = store.getAccount(tx.accountId);
    const toAcc = tx.toAccountId ? store.getAccount(tx.toAccountId) : null;
    const catName = tx.type === 'transfer' ? '账户互转' : store.getCategory(tx.type, tx.categoryId).name;
    const signedAmount = tx.type === 'expense' ? -tx.amount : tx.amount;

    rows.push(
      [
        tx.date,
        typeLabel[tx.type] || tx.type,
        catName,
        signedAmount.toFixed(2),
        acc ? acc.name : '未知账户',
        toAcc ? toAcc.name : '',
        tx.fee ? tx.fee.toFixed(2) : '',
        tx.note || ''
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  // Add UTF-8 BOM so Microsoft Excel / WPS opens Chinese text cleanly
  const csvContent = '\uFEFF' + rows.join('\r\n');
  triggerTextDownload(csvContent, 'text/csv;charset=utf-8;', `轻账本账单_${scopeLabel}_${formatDateISO()}.csv`);
  return sorted.length;
}

export function exportBackupJSON() {
  const payload = {
    app: 'QingLedger',
    exportedAt: new Date().toISOString(),
    data: store.state
  };
  const jsonText = JSON.stringify(payload, null, 2);
  triggerTextDownload(jsonText, 'application/json;charset=utf-8;', `轻账本备份_${formatDateISO()}.json`);
}

export async function parseBackupFile(file) {
  const text = await file.text();
  const parsed = JSON.parse(text);
  const raw = parsed && parsed.data ? parsed.data : parsed;
  if (!raw || !Array.isArray(raw.accounts) || !Array.isArray(raw.transactions)) {
    throw new Error('备份文件格式不正确，请选择从轻账本导出的 JSON 备份文件');
  }
  return raw;
}
