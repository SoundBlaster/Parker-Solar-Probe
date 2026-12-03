import { brandMark, icon } from './icons.js';
import { sections, instruments, sources } from './content.js';
import { photos } from './photos.js';
import { shieldSection, fluxExperiment, updateFlux } from './physics.js';

const $ = (selector) => document.querySelector(selector);
const stage = $('#stage');
const surface = $('#model-surface');
const tabs = $('#mode-tabs');
const info = $('#info-panel');
const tag = $('#model-tag');
const dialog = $('#dialog');
const dialogBody = $('#dialog-body');
const modes = [
  { id: 'overview', label: 'Общий вид', icon: 'cube', cta: 'Подробнее о миссии' },
  { id: 'shield', label: 'Теплозащита', icon: 'shield', cta: 'Как устроен щит' },
  { id: 'instruments', label: 'Приборы', icon: 'instruments', cta: 'Как работают приборы' },
  { id: 'radiation', label: 'Излучение', icon: 'radiation', cta: 'Почему зонд не сгорает' },
];
const solarSource = {
  label: 'Солнечный диск · SDO / AIA',
  url: 'https://svs.gsfc.nasa.gov/3980/',
  description: 'Архивный снимок в экстремальном ультрафиолете на длине волны 17,1 нм. Тёплый цвет передаёт интенсивность излучения.',
};
const requestedView = new URL(location.href).searchParams.get('view');
let current = modes.find(mode => mode.id === requestedView)?.id || 'overview';
stage.dataset.mode = current;
let activeInstrument = null;
let viewer;
let ready = false;
let failed = false;
let rotating = false;
let lastAnchors;
let opener;

document.querySelectorAll('[data-brand]').forEach((element) => element.innerHTML = brandMark);
document.querySelectorAll('[data-icon]').forEach((element) => element.innerHTML = icon(element.dataset.icon));
surface.removeAttribute('tabindex'); // The interactive canvas owns keyboard focus.

function stars() {
  const canvas = $('#stars');
  const context = canvas.getContext('2d');
  if (!context) return;
  const {width, height} = stage.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.ceil(width * dpr);
  canvas.height = Math.ceil(height * dpr);
  context.scale(dpr, dpr);
  let seed = 5138;
  const random = () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < Math.round(width * height / 1350); i++) {
    const x = random() * width, y = random() * height;
    const bright = random(), radius = bright > .97 ? .85 : .28 + random() * .4;
    context.beginPath();
    context.fillStyle = 'rgba(209,217,233,' + (.16 + bright * .59) + ')';
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
}
new ResizeObserver(stars).observe(stage);

tabs.innerHTML = modes.map(mode => `<button type="button" role="tab" id="tab-${mode.id}" aria-controls="info-panel" data-mode="${mode.id}">${icon(mode.icon)}<span>${mode.label}</span></button>`).join('');
$('#photos').innerHTML = photos.map((photo, index) => `<button type="button" class="photo-card" data-photo="${index}" aria-label="Открыть фото: ${photo.title}"><img src="${photo.image}" alt="${photo.alt}" loading="lazy" width="640" height="330"><span class="photo-caption"><span>${photo.title}</span>${icon('expand')}</span></button>`).join('');

function renderInfo() {
  const section = sections[current];
  const mode = modes.find(item => item.id === current);
  const instrument = instruments.find(item => item.id === activeInstrument);
  const choices = current === 'instruments' ? `<div class="instruments-list" aria-label="Научные комплексы">${instruments.map(item => `<button class="instrument-button ${item === instrument ? 'active' : ''}" aria-pressed="${item === instrument}" data-instrument="${item.id}">${item.name}${icon('chevron')}</button>`).join('')}</div>` : '';
  const facts = current === 'instruments' ? '' : `<dl class="facts">${section.facts.map(([label,value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
  info.setAttribute('aria-labelledby', 'tab-' + current);
  info.innerHTML = `<div class="panel-identity"><span class="panel-symbol">${icon(mode.icon)}</span><span class="kicker">${section.category}</span></div>
    <h2>${instrument?.name || section.title}</h2>
    <p class="panel-desc">${instrument?.detail || section.description}</p>${choices}${facts}${current === 'radiation' ? '<p class="configuration-note">Схема без масштаба. Лучи параллельны оси щита. При сближении панели частично убираются в тень.</p>' : ''}
    <button class="panel-button" data-open="detail">${instrument ? 'О комплексе ' + instrument.name : mode.cta}${icon('chevron')}</button>`;
  for (const tab of tabs.children) {
    const selected = tab.dataset.mode === current;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
}

function renderAnchor(anchors = lastAnchors) {
  lastAnchors = anchors;
  if (!ready || !anchors || current === 'radiation' || rotating || stage.classList.contains('free-orbit')) { tag.hidden = true; return; }
  const instrument = instruments.find(entry => entry.id === activeInstrument);
  const point = current === 'instruments' ? (instrument && anchors.instrument) : anchors.shield;
  if (!point?.visible) { tag.hidden = true; return; }
  const text = instrument?.name || 'Тепловой щит';
  tag.lastElementChild.textContent = text;
  tag.setAttribute('aria-label', instrument ? 'Подробнее о ' + text : 'Устройство теплового щита');
  tag.hidden = false;
  const width = tag.offsetWidth, height = tag.offsetHeight;
  const dx = stage.clientWidth < 460 ? 16 : 28, dy = Math.tan(27 * Math.PI / 180) * dx;
  const x = point.x - dx - width, y = point.y - dy - height;
  if (x < 9 || y < 48 || x + width > stage.clientWidth - 8 || y > stage.clientHeight - 60) { tag.hidden = true; return; }
  tag.style.setProperty('--leader', Math.hypot(dx,dy) + 'px');
  tag.style.setProperty('--dx', dx + 'px'); tag.style.setProperty('--dy', dy + 'px');
  tag.style.transform = `translate(${x}px,${y}px)`;
}
function setRotating(enabled) {
  rotating = enabled;
  $('#auto').setAttribute('aria-pressed', String(enabled));
  viewer?.setAutoRotate(enabled);
  if (enabled) stage.classList.add('free-orbit');
  renderAnchor();
}
function selectMode(id) {
  if (!sections[id]) return;
  current = id;
  const url = new URL(location.href);
  if (id === 'overview') url.searchParams.delete('view');
  else url.searchParams.set('view', id);
  history.replaceState(history.state, '', url);
  activeInstrument = null;
  stage.dataset.mode = id;
  stage.classList.remove('free-orbit');
  setRotating(false);
  renderInfo();
  viewer?.setMode(id);
  renderAnchor();
}
tabs.addEventListener('click', event => {
  const button = event.target.closest('[data-mode]');
  if (button) selectMode(button.dataset.mode);
});
tabs.addEventListener('keydown', event => {
  const index = modes.findIndex(item => item.id === current);
  const next = { ArrowRight: (index + 1) % modes.length, ArrowLeft: (index + modes.length - 1) % modes.length, Home: 0, End: modes.length - 1 }[event.key];
  if (next === undefined) return;
  event.preventDefault(); selectMode(modes[next].id); tabs.children[next].focus();
});
info.addEventListener('click', event => {
  const button = event.target.closest('[data-instrument]');
  if (!button) return;
  activeInstrument = button.dataset.instrument;
  stage.classList.remove('free-orbit');
  setRotating(false);
  renderInfo();
  viewer?.selectInstrument(activeInstrument);
  info.querySelector('[data-instrument="' + activeInstrument + '"]').focus({preventScroll:true});
});
tag.addEventListener('click', () => {
  if (current === 'instruments' && activeInstrument) openDialog('detail', tag);
  else if (current === 'shield') openDialog('detail', tag);
  else selectMode('shield');
});
$('#auto').addEventListener('click', () => setRotating(!rotating));
$('#zoom-in').addEventListener('click', () => viewer?.zoom(1.25));
$('#zoom-out').addEventListener('click', () => viewer?.zoom(1 / 1.25));
$('#reset').addEventListener('click', () => {
  stage.classList.remove('free-orbit');
  setRotating(false); viewer?.reset();
});
function fullscreenState() {
  const expanded = !!document.fullscreenElement || stage.classList.contains('expanded');
  const label = expanded ? 'Выйти из полного экрана' : 'На весь экран';
  const button = $('#expand');
  button.setAttribute('aria-label',label); button.title = label;
  button.innerHTML = icon(expanded ? 'collapse' : 'expand');
}
$('#expand').addEventListener('click', async () => {
  if (document.fullscreenElement) { await document.exitFullscreen(); return; }
  if (stage.classList.contains('expanded')) { stage.classList.remove('expanded'); fullscreenState(); return; }
  try { await stage.requestFullscreen(); } catch { stage.classList.add('expanded'); }
  fullscreenState();
});
document.addEventListener('fullscreenchange', fullscreenState);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && stage.classList.contains('expanded')) { stage.classList.remove('expanded'); fullscreenState(); }
});

function sourceList(items, descriptions = false) {
  return `<ul class="source-list">${items.map(item => `<li><a href="${item.url}" target="_blank" rel="noopener noreferrer"><span>${item.label}</span>${icon('external')}${descriptions && item.description ? '<small>' + item.description + '</small>' : ''}</a></li>`).join('')}</ul>`;
}
const instrumentMap = `<figure class="instrument-map">
  <a href="${import.meta.env.BASE_URL}assets/instrument-map.webp" target="_blank" rel="noopener" aria-label="Открыть схему приборов в полном разрешении"><img src="${import.meta.env.BASE_URL}assets/instrument-map.webp" alt="Расположение узлов зонда с двух сторон по схеме NASA. Чаша SWEAP выступает за край щита, WISPR смотрит вбок из тени, магнитометры FIELDS вынесены на штангу."></a>
  <figcaption>Схема NASA в двух ракурсах. Нажмите для увеличения.<br>NASA / Johns Hopkins APL / Margaret Brown</figcaption>
</figure>`;
function openDialog(type, trigger, photoIndex) {
  const section = sections[current];
  const instrument = instruments.find(item => item.id === activeInstrument);
  let category, title, body;
  if (type === 'sources') {
    category = 'Библиотека миссии'; title = 'Источники и авторы';
    body = `<figure class="solar-reference"><img src="${import.meta.env.BASE_URL}assets/sun-disk.webp" alt="Полный диск Солнца в экстремальном ультрафиолете"><figcaption><strong>Корона на длине волны 17,1 нм</strong><span>Диск Солнца в поле зрения обсерватории SDO. Этот снимок использован для диска Солнца в 3D-сцене.</span></figcaption></figure>` + sourceList([...sources, solarSource], true) + '<p class="caption-note">Солнечный фон — наблюдение SDO в условных цветах. Авторство снимка: NASA/Goddard Space Flight Center Scientific Visualization Studio, the SDO Science Team, and the Virtual Solar Observatory. Модель и фон совмещены в иллюстративном масштабе.</p>';
  } else if (type === 'photo') {
    const photo = photos[photoIndex];
    category = 'Фототека миссии'; title = photo.title;
    body = `<img class="dialog-image" src="${photo.image}" alt="${photo.alt}"><p>${photo.description}</p><p class="caption-note">${photo.credit}</p>${sourceList([{label:'Оригинал и описание NASA',url:photo.url}])}`;
  } else if (type === 'orbit') {
    category = 'Механика полёта'; title = 'Как Parker приближается к Солнцу';
    body = '<div class="dialog-orbit">' + $('.orbit-figure > svg').outerHTML.replaceAll('id="trace"', 'id="detail-trace"').replaceAll('url(#trace)', 'url(#detail-trace)') + '</div><p>На схеме оранжевая линия показывает вытянутую орбиту зонда. Солнце находится в одном из её фокусов. В ближайшей к Солнцу точке орбиты — перигелии — скорость аппарата максимальна.</p><p>' + sections.overview.paragraphs[1] + '</p><p class="caption-note">Схема орбиты дана без масштаба. Маркер обозначает пример положения зонда.</p>' + sourceList(sections.overview.sources.slice(0,2));
  } else if (type === 'detail' && instrument) {
    category = 'Научная аппаратура'; title = instrument.name;
    body = `<p>${instrument.description}.</p><p>${instrument.detail}</p>${instrumentMap}${sourceList([{ label:'Страница научной группы ' + instrument.name, url:instrument.url }, ...sections.instruments.sources])}`;
  } else {
    const article = type === 'mission' ? sections.overview : section;
    category = article.category; title = article.detailTitle;
    body = (article === sections.shield ? shieldSection : '') + article.paragraphs.map(p => '<p>' + p + '</p>').join('') +
      (article === sections.radiation ? fluxExperiment : '') +
      (article === sections.instruments ? instrumentMap : '') +
      (article === sections.shield ? '<p class="caption-note">У модели NASA панели раскрыты. При сближении с Солнцем их угол меняется.</p>' : '') +
      sourceList(article.sources);
  }
  $('.dialog-category').textContent = category;
  dialogBody.innerHTML = '<h2 id="dialog-title">' + title + '</h2>' + body;
  opener = trigger;
  dialog.showModal();
  dialog.scrollTop = 0;
  const slider = dialog.querySelector('#solar-distance');
  if (slider) { updateFlux(slider); slider.addEventListener('input', () => updateFlux(slider)); }
}
document.addEventListener('click', event => {
  const button = event.target.closest('[data-open],[data-photo]');
  if (button) openDialog(button.dataset.open || 'photo', button, Number(button.dataset.photo));
});
$('.dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
});
dialog.addEventListener('close', () => opener?.focus({preventScroll:true}));
const galleryNav = document.querySelector('[data-nav="gallery"]');
const explorerNav = document.querySelector('[data-nav="explorer"]');
new IntersectionObserver(([entry]) => {
  galleryNav.classList.toggle('nav-current', entry.isIntersecting);
  explorerNav.classList.toggle('nav-current', !entry.isIntersecting);
}, {threshold:.45}).observe($('#gallery'));

function fallback(error) {
  if (failed) return;
  failed = true; ready = false; tag.hidden = true;
  stage.classList.add('failed');
  surface.replaceChildren();
  const poster = $('#initial-poster');
  poster.hidden = false;
  poster.alt = 'Статичный общий вид Parker Solar Probe';
  const message = $('#load-message'); message.hidden = false;
  message.textContent = /webgl|context/i.test(error?.message || '')
    ? 'Статичный вид · для вращения нужен WebGL 2'
    : 'Не удалось загрузить 3D-модель · показан общий вид';
}
renderInfo();
try {
  const { createProbeViewer } = await import('./scene.js');
  viewer = createProbeViewer(surface, {
    onReady() { ready = true; $('#initial-poster').hidden = true; $('#load-message').hidden = true; renderAnchor(); },
    onAnchor: renderAnchor,
    onError: fallback,
    onInteract() {
      stage.classList.add('free-orbit'); setRotating(false);
    },
  });
  viewer.setMode(current);
  if (activeInstrument) viewer.selectInstrument(activeInstrument);
} catch (error) { fallback(error); }
