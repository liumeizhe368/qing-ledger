// 轻账本 - 纯内联 SVG 图标集（零外部依赖，离线秒开）

const ICON_PATHS = {
  utensils: '<path d="M5 3v7a3 3 0 0 0 6 0V3M8 3v18M19 3v18M19 3c-2.5 2-3.5 5-3.5 8h3.5"/>',
  bus: '<rect x="4" y="4" width="16" height="14" rx="3"/><path d="M4 11h16M7 18v2M17 18v2"/><circle cx="8" cy="14.5" r="1"/><circle cx="16" cy="14.5" r="1"/>',
  bag: '<path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  home: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/>',
  gamepad: '<rect x="3" y="8" width="18" height="10" rx="4"/><path d="M7 13h4M9 11v4"/><circle cx="15.5" cy="12" r="1"/><circle cx="17.5" cy="14" r="1"/>',
  building: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3"/>',
  heart: '<path d="M12 20s-7-4.5-8.5-9A4.8 4.8 0 0 1 12 6.6 4.8 4.8 0 0 1 20.5 11C19 15.5 12 20 12 20z"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5z"/><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8H8.5a2 2 0 1 1 0-4C11 4 12 8 12 8zm0 0h3.5a2 2 0 1 0 0-4C13 4 12 8 12 8z"/>',
  paw: '<circle cx="8" cy="8" r="2"/><circle cx="16" cy="8" r="2"/><circle cx="5.5" cy="12.5" r="1.8"/><circle cx="18.5" cy="12.5" r="1.8"/><path d="M12 11c-2.8 0-4.8 2.4-4.5 4.8.2 1.7 1.8 2.7 4.5 2.7s4.3-1 4.5-2.7C16.8 13.4 14.8 11 12 11z"/>',
  dots: '<circle cx="6" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18" cy="12" r="1.7"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2M3 12h18"/>',
  award: '<circle cx="12" cy="9" r="5"/><path d="M9 13.5L7.5 21l4.5-2.2L16.5 21 15 13.5"/>',
  sparkles: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/>',
  trend: '<path d="M4 17l5.5-5.5 3.5 3.5L20 7"/><path d="M15 7h5v5"/>',
  receipt: '<path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21V3z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  undo: '<path d="M9 7L4 12l5 5"/><path d="M4 12h10a5 5 0 0 1 0 10h-2"/>',
  chat: '<path d="M4 11a7.5 7.5 0 0 1 15 0c0 4-3.4 7-7.5 7a8 8 0 0 1-3.2-.7L4 19l1.2-3.4A6.7 6.7 0 0 1 4 11z"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M15 12.5h6"/><circle cx="16.5" cy="12.5" r="1"/>',
  card: '<rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><path d="M2.5 10h19M6.5 14.5h4"/>',
  cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6.5 9.5h.01M17.5 14.5h.01"/>',
  bubble: '<circle cx="12" cy="11" r="7"/><path d="M9 17.5L6 20l1-3.5"/>',
  credit: '<rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><path d="M2.5 10h19M14.5 14.5h3"/>',
  app: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  transfer: '<path d="M17 4l3 3-3 3M20 7H5M7 20l-3-3 3-3M4 17h15"/>',
  list: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  chart: '<path d="M5 19V11M10 19V5M15 19V9M20 19v-6"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  eye: '<path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 10.6a2.8 2.8 0 0 0 3.8 3.8M6.5 6.8C4 8.4 2 12 2 12s3.8 6.5 10 6.5c2 0 3.8-.6 5.3-1.5M9.8 5.7A10.6 10.6 0 0 1 12 5.5c6.2 0 10 6.5 10 6.5a17 17 0 0 1-3 3.7"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  chevronLeft: '<path d="M15 6l-6 6 6 6"/>',
  chevronRight: '<path d="M9 6l6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  download: '<path d="M12 4v11M7.5 11.5L12 16l4.5-4.5M4 19.5h16"/>',
  upload: '<path d="M12 16V5M7.5 9.5L12 5l4.5 4.5M4 19.5h16"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  edit: '<path d="M4 20h4l10.5-10.5a2.8 2.8 0 0 0-4-4L4 16v4z"/>',
  swap: '<path d="M7 16V4m0 0L3.5 7.5M7 4l3.5 3.5M17 8v12m0 0l3.5-3.5M17 20l-3.5-3.5"/>',
  alert: '<path d="M12 3L2.5 19.5h19L12 3z"/><path d="M12 10v4M12 17h.01"/>'
};

export function renderIcon(name, size = 20, extraClass = '') {
  const path = ICON_PATHS[name] || ICON_PATHS.dots;
  return `<svg class="icon ${extraClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}
