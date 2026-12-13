const PATHS = {
  candles: '<path d="M9 4v3"/><path d="M9 17v3"/><rect x="7" y="7" width="4" height="10" rx=".6"/><path d="M15 3v4"/><path d="M15 15v6"/><rect x="13" y="7" width="4" height="8" rx=".6"/>',
  scan: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/><path d="M11 8v3l2 1.5"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.2 1.6"/><path d="M9 3h6"/><path d="M12 3v2"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  shield: '<path d="M12 3 5 6v6c0 4.2 2.8 7.2 7 8.8 4.2-1.6 7-4.6 7-8.8V6z"/><path d="m9 12 2 2 4-4"/>',
  bell: '<path d="M6 9a6 6 0 1 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9"/><path d="M10 21a2 2 0 0 0 4 0"/>',
  news: '<path d="M5 5h12a2 2 0 0 1 2 2v12H7a2 2 0 0 0-2 2z"/><path d="M8 9h8"/><path d="M8 13h6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 8h.01"/>',
  more: '<circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  x: '<path d="M6 6l12 12"/><path d="M18 6 6 18"/>',
};

export function icon(name, size = 22) {
  const body = PATHS[name] || PATHS.info;
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
