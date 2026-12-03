const drawings = {
  cube: '<path d="m12 2.5 8.5 4.8v9.4L12 21.5l-8.5-4.8V7.3z M3.7 7.4 12 12l8.3-4.6 M12 12v9.2"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 7.5 7.5 9.6 4.4-2.1 7.5-5 7.5-9.6V6z M12 7.3v9.1"/>',
  instruments: '<path d="M4 20h16 M10.5 19.8l1.2-6.1 M6 6.1l11.7 6.8a6.9 6.9 0 0 1-11.7-6.8Z M12.4 9.9l4.5-6.2 M15.3 3.3a4.7 4.7 0 0 1 4.5 3.1"/>',
  radiation: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2 M12 20v2 M2 12h2 M20 12h2 M4.9 4.9l1.5 1.5 M17.6 17.6l1.5 1.5 M4.9 19.1l1.5-1.5 M17.6 6.4l1.5-1.5"/>',
  orbit: '<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="11" ry="5.5" transform="rotate(-35 12 12)"/><path d="m17 3 2 .5"/>',
  speed: '<path d="M3.7 17a9 9 0 1 1 16.6 0 M12 13l4.8-5 M5.5 12.5l1.1.1 M8.1 7.1l.7 1 M12 5.6v1.3 M18.5 12.5h-1.2"/><circle cx="12" cy="13" r="1.2"/>',
  temp: '<path d="M9.2 13.4V5.8a2.8 2.8 0 0 1 5.6 0v7.6a4.8 4.8 0 1 1-5.6 0Z M12 8v8 M17.5 6.5h2.5 M17.5 10h1.6"/><circle cx="12" cy="17" r="1"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>', external: '<path d="m6 18 12-12 M7.5 6H18v10.5"/>',
  book: '<path d="M3.5 4.8c3.5-.8 6.2-.3 8.5 1.6 2.3-1.9 5-2.4 8.5-1.6v13.5c-3.3-.8-6.1-.4-8.5 1.4-2.4-1.8-5.2-2.2-8.5-1.4z M12 6.5v13"/>',
  expand: '<path d="M8.5 4H4v4.5 M15.5 4H20v4.5 M4 15.5V20h4.5 M20 15.5V20h-4.5"/>',
  collapse: '<path d="M4.5 9H9V4.5 M15 4.5V9h4.5 M9 19.5V15H4.5 M19.5 15H15v4.5"/>',
  minus: '<path d="M5 12h14"/>', plus: '<path d="M5 12h14 M12 5v14"/>',
  reset: '<path d="M3.5 10a8.6 8.6 0 1 1 1.4 7 M3.3 4.7v5.5h5.5"/>',
  rotate: '<path d="M5.3 7.1C2.7 8.4 2 10.6 3.8 12.2c2.6 2.7 9.7 3.4 14 1.4 3.1-1.4 3.9-3.4 1.8-5.3 M15 10.5l3.6 3.1-2.5 3.7"/>',
  mouse: '<rect x="6" y="2.7" width="12" height="18.5" rx="6"/><path d="M12 6v4"/>',
  close: '<path d="m6 6 12 12 M18 6 6 18"/>', image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.3"/><path d="m5 18 5-5 3 2.5 3.5-4.1L21 16"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5 M12 7.5v.1"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5"/>',
};
export function icon(name, size = 20) {
  return `<svg aria-hidden="true" focusable="false" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${drawings[name] || ''}</svg>`;
}
export const brandMark = `<svg class="brand-mark" aria-hidden="true" viewBox="0 0 40 40" fill="none"><g transform="rotate(-31 20 20)" stroke="currentColor"><circle cx="20" cy="20" r="11.1" stroke-width="1.65"/><ellipse cx="20" cy="20" rx="19" ry="6.1" stroke-width="1.6"/><path d="M11.8 12.4c5-.5 12.2 1.9 16.2 7.2 M9.4 17c6.6-1.1 15.1 2.6 20.2 8.4" stroke-width="1.2"/></g><circle cx="32.6" cy="7.9" r="1.6" fill="currentColor"/></svg>`;
