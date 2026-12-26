// 轻账本 - 零依赖高分屏 SVG/Canvas 统计图表

export function renderDonutChart(container, items, totalLabel, totalText) {
  if (!items || items.length === 0) {
    container.innerHTML = `<div class="chart-empty">当前周期暂无数据</div>`;
    return;
  }
  const total = items.reduce((sum, i) => sum + i.value, 0);
  if (total <= 0) {
    container.innerHTML = `<div class="chart-empty">当前周期暂无数据</div>`;
    return;
  }

  const size = 200;
  const cx = size / 2;
  const cy = size / 2;
  const r = 74;
  const stroke = 26;
  const circumference = 2 * Math.PI * r;

  let offset = 0;
  const slices = items
    .map((item) => {
      const ratio = item.value / total;
      const dash = Math.max(1.5, ratio * circumference);
      const gap = Math.max(0, circumference - dash);
      const el = `<circle
        cx="${cx}" cy="${cy}" r="${r}"
        fill="none"
        stroke="${item.color}"
        stroke-width="${stroke}"
        stroke-dasharray="${dash.toFixed(2)} ${gap.toFixed(2)}"
        stroke-dashoffset="${(-offset).toFixed(2)}"
        transform="rotate(-90 ${cx} ${cy})"
      />`;
      offset += ratio * circumference;
      return el;
    })
    .join('');

  container.innerHTML = `
    <div class="donut-wrap">
      <svg viewBox="0 0 ${size} ${size}" class="donut-svg" aria-label="分类占比环形图">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--border-soft)" stroke-width="${stroke}" />
        ${slices}
      </svg>
      <div class="donut-center">
        <span class="donut-label">${totalLabel}</span>
        <strong class="donut-total">${totalText}</strong>
      </div>
    </div>
  `;
}

export function renderBarTrendChart(container, points, color, formatAmountFn) {
  if (!points || points.length === 0) {
    container.innerHTML = `<div class="chart-empty">暂无趋势数据</div>`;
    return;
  }

  const maxVal = Math.max(...points.map((p) => p.value), 1);
  const hasAny = points.some((p) => p.value > 0);
  if (!hasAny) {
    container.innerHTML = `<div class="chart-empty">该周期暂无收支记录</div>`;
    return;
  }

  const step = points.length > 16 ? 5 : 1;
  const barsHtml = points
    .map((p, idx) => {
      const pct = Math.max(p.value > 0 ? 6 : 0, Math.round((p.value / maxVal) * 100));
      const showLabel =
        idx === 0 ||
        idx === points.length - 1 ||
        ((idx + 1) % step === 0 && idx < points.length - 2);
      return `
        <button type="button" class="trend-bar-col" data-tip="${p.fullLabel}：${formatAmountFn(p.value)}" aria-label="${p.fullLabel} ${formatAmountFn(p.value)}">
          <div class="trend-bar-track">
            <div class="trend-bar-fill" style="height:${pct}%;background:${color}"></div>
          </div>
          <span class="trend-bar-label">${showLabel ? p.label : ''}</span>
        </button>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="trend-tooltip" id="trendTooltip">点击柱状条查看具体金额</div>
    <div class="trend-bars">${barsHtml}</div>
  `;

  const tipEl = container.querySelector('#trendTooltip');
  container.querySelectorAll('.trend-bar-col').forEach((btn) => {
    btn.addEventListener('click', () => {
      container.querySelectorAll('.trend-bar-col.active').forEach((el) => el.classList.remove('active'));
      btn.classList.add('active');
      if (tipEl) tipEl.textContent = btn.dataset.tip;
    });
  });
}
