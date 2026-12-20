/* v4.0 统一图标：一套 24×24 描边图标，颜色跟随 currentColor。
   全站入口不再混用 emoji，emoji 只保留在叙事文案里（如「⏳ 挂账」）。
   用法：icon("book") / icon("book", "ic-lg") */
const BODY = {
  menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
  close:'<path d="M6 6l12 12M18 6L6 18"/>',
  book:'<path d="M5 4.5h11.5A2.5 2.5 0 0 1 19 7v13H7.5A2.5 2.5 0 0 1 5 17.5z"/><path d="M5 17.5A2.5 2.5 0 0 0 7.5 20H19"/><path d="M9 8h6"/>',
  trophy:'<path d="M8.5 4h7v4.5a3.5 3.5 0 0 1-7 0z"/><path d="M8.5 5H5.5v1.8A2.7 2.7 0 0 0 8.2 9.5M15.5 5h3v1.8A2.7 2.7 0 0 1 15.8 9.5"/><path d="M12 12v3.5"/><path d="M8.8 20h6.4M10 15.5h4l.6 4.5H9.4z"/>',
  petri:'<circle cx="12" cy="12" r="7.5"/><path d="M4.5 12h15"/><circle cx="9.5" cy="9" r="1" fill="currentColor" stroke="none"/><circle cx="14" cy="8.6" r=".8" fill="currentColor" stroke="none"/><circle cx="13.4" cy="15" r="1" fill="currentColor" stroke="none"/>',
  gallery:'<rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/>',
  receipt:'<path d="M6 3.5h12V20l-3-1.8-3 1.8-3-1.8L6 20z"/><path d="M9 8h6M9 11.5h6M9 15h4"/>',
  sources:'<path d="M4 6.5h6.5A1.5 1.5 0 0 1 12 8v11a1.5 1.5 0 0 0-1.5-1.5H4z"/><path d="M20 6.5h-6.5A1.5 1.5 0 0 0 12 8v11a1.5 1.5 0 0 1 1.5-1.5H20z"/><path d="M4 6.5v11M20 6.5v11"/>',
  update:'<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4.5V10h-5.4"/>',
  mute:'<path d="M5 10v4h3l4 3.5v-11L8 10z"/><path d="M16 9.5l4 5M20 9.5l-4 5"/>',
  sound:'<path d="M5 10v4h3l4 3.5v-11L8 10z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  install:'<rect x="6" y="3" width="12" height="18" rx="2.4"/><path d="M12 7v7M9.2 11.4L12 14l2.8-2.6"/><path d="M10.5 18h3"/>',
  restart:'<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4 4v5h5"/>',
  pause:'<path d="M9 5v14M15 5v14"/>',
  flask:'<path d="M9 3h6M10 3v6L5.5 18a2 2 0 0 0 1.8 3h9.4a2 2 0 0 0 1.8-3L14 9V3"/><path d="M7.4 14h9.2"/>',
  phone:'<path d="M6 4h3l1.5 4-2 1.5a10 10 0 0 0 6 6L16 13.5 20 15v3a2 2 0 0 1-2.2 2A15 15 0 0 1 4 6.2A2 2 0 0 1 6 4z"/>',
  chart:'<path d="M4 19h16"/><path d="M6 15l4-5 3 3 4-6"/><circle cx="6" cy="15" r="1" fill="currentColor" stroke="none"/><circle cx="10" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="13" cy="13" r="1" fill="currentColor" stroke="none"/><circle cx="17" cy="7" r="1" fill="currentColor" stroke="none"/>',
  news:'<rect x="4" y="5" width="16" height="14" rx="1.8"/><path d="M7 9h6M7 12h4"/><path d="M15 9h2v5h-2z"/><path d="M7 16h10"/>',
  truck:'<path d="M3 7h9v9H3z"/><path d="M12 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="16" cy="18" r="1.6"/>',
  archive:'<rect x="4" y="4" width="16" height="4.5" rx="1.2"/><path d="M5.5 8.5V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V8.5"/><path d="M10 12.5h4"/>',
  target:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
  compass:'<circle cx="12" cy="12" r="8.2"/><path d="M15.2 8.8l-2 4.4-4.4 2 2-4.4z"/>',
  file:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 15.5h6"/>',
  calendar:'<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  share:'<path d="M12 15V4"/><path d="M8.5 7.5L12 4l3.5 3.5"/><path d="M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/>',
  copy:'<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4H6a2 2 0 0 0-2 2v9.5A1.5 1.5 0 0 0 5.5 17H8"/>',
  pin:'<path d="M12 21s6-5.7 6-10a6 6 0 1 0-12 0c0 4.3 6 10 6 10z"/><circle cx="12" cy="11" r="2.2"/>',
  leaf:'<path d="M5 19c0-8 6-14 14-14 0 8-6 14-14 14z"/><path d="M5 19c3-5 6-8 10-10"/>',
  scale:'<path d="M12 4v16M7 20h10"/><path d="M4 8h16"/><path d="M4 8l-2.2 5a3 3 0 0 0 4.4 0zM20 8l-2.2 5a3 3 0 0 0 4.4 0z"/>',
  clock:'<circle cx="12" cy="12" r="8.2"/><path d="M12 7.5V12l3 2"/>',
  camera:'<path d="M4 8.5h3l1.4-2.2h7.2L17 8.5h3V19H4z"/><circle cx="12" cy="13.4" r="3.1"/>',
  search:'<circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.6 15.6L20 20"/>',
  spark:'<path d="M12 3.2l1.7 5.1 5.1 1.7-5.1 1.7L12 16.8l-1.7-5.1L5.2 10l5.1-1.7z"/>',
  check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>'
};

function icon(name, cls){
  const body = BODY[name] || BODY.book;
  return `<svg class="ic-svg${cls ? " " + cls : ""}" viewBox="0 0 24 24" width="20" height="20" fill="none"
    stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"
    aria-hidden="true" focusable="false">${body}</svg>`;
}

export { icon, BODY };
