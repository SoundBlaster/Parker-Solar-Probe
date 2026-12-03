// Distance is heliocentric, expressed in astronomical units. Flux is relative to Earth.
export function relativeFlux(distanceAU) {
  return 1 / (distanceAU * distanceAU);
}

export const shieldSection = `
<figure class="shield-section">
  <figcaption>Поперечный срез щита <small>Слои показаны без масштаба</small></figcaption>
  <div class="shield-strip" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <div class="shield-temperatures"><span>☀ К Солнцу</span><span>К корпусу</span></div>
  <ol class="shield-layers"><li>Белое керамическое покрытие отражает свет.</li><li>Передняя углеродная панель держит форму щита.</li><li>Пористая углеродная сердцевина замедляет нагрев.</li><li>Задняя углеродная панель замыкает конструкцию.</li></ol>
</figure>`;

export const fluxExperiment = `
<div class="flux-experiment">
  <div class="flux-title"><label for="solar-distance">Расстояние от центра Солнца</label><output for="solar-distance" id="distance-value">0,0459 а. е.</output></div>
  <input id="solar-distance" type="range" min="0.0459" max="1" step="0.0001" value="0.0459">
  <div class="range-labels"><span>Перигелий Parker</span><span>Орбита Земли</span></div>
  <p>Поток солнечного света <output for="solar-distance" id="flux-value">≈ 475 ×</output> от земного</p>
</div>`;

export function updateFlux(slider) {
  const au = Number(slider.value);
  const value = au.toLocaleString('ru-RU', {maximumFractionDigits:4});
  const flux = relativeFlux(au);
  const factor = flux.toLocaleString('ru-RU', {maximumFractionDigits:flux < 10 ? 2 : 0});
  const approximate = Math.abs(flux - Number(factor.replace(',', '.'))) > 0.000001;
  document.querySelector('#distance-value').textContent = value + ' а. е.';
  document.querySelector('#flux-value').textContent = (approximate ? '≈ ' : '') + factor + ' ×';
  slider.setAttribute('aria-valuetext', value + ' астрономических единиц, поток света ' + factor + ' от земного');
}
