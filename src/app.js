// DUNA Clima — extensión de DUNA. Módulo autocontenido: export mount(contenedor, host).
// · En la web (index.html) se monta solo, con su propio "host".
// · Dentro de DUNA (mini app «Clima») DUNA importa este mismo módulo y le pasa su host (IA DUNA, recordatorios, compartir en chat).
import CSS from './styles.css';
import * as D from './data.js';
import { wmo, icon, moonPhase, uvLevel, aqiLevel, dir, beaufort, hhmm, hour, dayName, durH } from './wx.js';
import { analyze, nowIndex, todayIndex, hours, aiBrief, AI_PROMPT } from './reco.js';
import { suggestions, SHOP_URL } from './shop.js';

export const VERSION = __DC_V__;
const DEF = { name: 'Mocoa, Putumayo', lat: 1.1522, lon: -76.6526 };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = n => n == null || Number.isNaN(+n) ? '–' : Math.round(n);
const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('duna-clima-' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('duna-clima-' + k, JSON.stringify(v)); } catch {} } };
const todayKey = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);

function injectCss() { if (document.getElementById('dc-css')) return; const s = document.createElement('style'); s.id = 'dc-css'; s.textContent = CSS; document.head.append(s); }

// Host por defecto (web independiente). DUNA reemplaza estas funciones por las suyas.
export const defaultHost = {
  inDuna: false,
  toast(msg) { const t = document.createElement('div'); t.className = 'dc-toast'; t.textContent = msg; document.body.append(t); setTimeout(() => t.remove(), 3200); },
  async ia() { return null; },
  async addReminder(r) { // mismo dominio que DUNA web → aparece en Mini apps › Notas y recordatorios de DUNA
    const k = 'duna-notas'; let l = []; try { l = JSON.parse(localStorage.getItem(k)) || []; } catch {}
    l.unshift({ id: crypto.randomUUID(), nid: Math.floor(Math.random() * 2e9), text: r.text, at: r.at.toISOString(), created: Date.now(), done: false });
    localStorage.setItem(k, JSON.stringify(l)); return true;
  },
  async share(text) { if (navigator.share) { try { await navigator.share({ text }); return; } catch { return; } } await navigator.clipboard?.writeText(text); this.toast('Copiado: pégalo en un chat de DUNA'); },
  open(url) { window.open(url, '_blank', 'noopener'); },
};

export async function mount(root, hostIn = {}) {
  injectCss();
  const host = { ...defaultHost, ...hostIn };
  const el = document.createElement('div'); el.className = 'dc' + (host.embedded ? ' dc-embed' : ''); root.append(el);
  let place = LS.get('place', null), data = null, A = null, timer = null, mapApi = null;
  const saved = () => LS.get('places', []);

  el.innerHTML = `<header class="dc-top"><button class="dc-place" data-a="places" aria-label="Cambiar lugar"><span class="dc-pin">📍</span><b>…</b><i>▾</i></button><div class="dc-acts"><button class="dc-ib" data-a="locate" title="Mi ubicación" aria-label="Usar mi ubicación">◎</button><button class="dc-ib" data-a="refresh" title="Actualizar" aria-label="Actualizar">↻</button></div></header><main class="dc-main"><div class="dc-skel"><i></i><i></i><i></i></div></main>`;
  const main = el.querySelector('.dc-main');
  el.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) act(b.dataset.a, b); });

  async function act(a, b) {
    if (a === 'places') return placesSheet();
    if (a === 'locate') return locate(true);
    if (a === 'refresh') return load(place, true);
    if (a === 'ai') return runAI(b);
    if (a === 'remind') { const r = A.reminders[+b.dataset.i]; if (await host.addReminder(r)) { host.toast(host.inDuna ? 'Recordatorio creado en DUNA' : 'Guardado en Notas de DUNA (este navegador)'); b.disabled = true; b.textContent = '✓ Agregado'; } return; }
    if (a === 'ics') return ics();
    if (a === 'share') return host.share(shareText());
    if (a === 'shop') return host.open(SHOP_URL);
    if (a === 'duna') return host.open('https://andresrivera9426-sketch.github.io/duna/');
    if (a === 'map') return openMap(b);
    if (a === 'layer') return mapApi?.layer(b.dataset.l, b);
  }

  // ---------- Ubicación ----------
  function locate(user) {
    return new Promise(res => {
      if (!navigator.geolocation) { if (user) host.toast('Este dispositivo no comparte ubicación'); return res(false); }
      navigator.geolocation.getCurrentPosition(async p => {
        const c = { lat: p.coords.latitude, lon: p.coords.longitude, gps: true, name: 'Mi ubicación' };
        load(c).then(async () => { const n = await D.placeName(c.lat, c.lon); if (n && place === c) { c.name = n; LS.set('place', c); el.querySelector('.dc-place b').textContent = n; } });
        res(true);
      }, () => { if (user) host.toast('Sin permiso de ubicación: activa la ubicación o busca un lugar'); res(false); }, { timeout: 9000, maximumAge: 10 * 60e3, enableHighAccuracy: false });
    });
  }

  // ---------- Carga ----------
  async function load(p, force) {
    place = p; LS.set('place', p);
    el.querySelector('.dc-place b').textContent = p.name;
    const c = D.cached(p);
    if (c && !force) { data = c; paint(true); if (Date.now() - c.t < 10 * 60e3) return schedule(); }
    else if (!data || force) main.classList.add('dc-loading');
    try { data = await D.loadAll(p); paint(false); }
    catch (e) { if (!data) main.innerHTML = `<div class="dc-card dc-err"><b>No se pudo cargar el clima</b><p>Revisa tu conexión e intenta de nuevo.</p><button class="dc-btn" data-a="refresh">Reintentar</button></div>`; else host.toast('Sin conexión: mostrando los últimos datos guardados'); }
    finally { main.classList.remove('dc-loading'); schedule(); }
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(() => { if (document.visibilityState === 'visible' && el.isConnected) load(place); }, 15 * 60e3); }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && data && Date.now() - data.t > 15 * 60e3 && el.isConnected) load(place); });

  // ---------- Pintar ----------
  function paint(stale) {
    const { fc, aq, md, st } = data, c = fc.current, ni = nowIndex(fc), di = todayIndex(fc), Dd = fc.daily;
    A = analyze(data);
    const [cond] = wmo(c.weather_code), mood = moodOf(c.weather_code, c.is_day);
    el.dataset.mood = mood;
    const upd = new Date(data.t).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
    main.innerHTML = [
      hero(c, Dd, di, cond, upd, stale),
      alerts(),
      nowcast(fc),
      dayPlan(),
      hourly(fc, ni),
      daily(fc, di),
      details(fc, ni, di),
      airCard(aq),
      mapCard(),
      stationCard(st, c),
      modelsCard(md, di, fc),
      adviceCard(),
      trackCard(),
      integrations(),
      footer(),
    ].join('');
    bindTrack(); shopFill(); trackAccuracy(fc, di);
  }
  const moodOf = (code, day) => !day ? 'night' : code >= 95 ? 'storm' : (code >= 51 ? 'rain' : code >= 45 ? 'fog' : code >= 2 ? 'cloud' : 'clear');

  function hero(c, Dd, di, cond, upd, stale) {
    return `<section class="dc-hero"><div class="dc-hero-ic">${icon(c.weather_code, c.is_day)}</div><div class="dc-hero-t"><span class="dc-temp">${R(c.temperature_2m)}°</span><span class="dc-cond">${esc(cond)}</span><span class="dc-hl">Máx ${R(Dd.temperature_2m_max[di])}° · Mín ${R(Dd.temperature_2m_min[di])}° · Sensación ${R(c.apparent_temperature)}°</span></div>
      <p class="dc-sum">${esc(A.summary)}</p><small class="dc-upd">${stale ? 'Datos guardados · actualizando…' : 'Actualizado ' + upd} · Open-Meteo (ECMWF, GFS, ICON) </small></section>`;
  }
  function alerts() {
    const off = `<a class="dc-link" href="http://www.pronosticosyalertas.gov.co/" target="_blank" rel="noopener">Avisos oficiales IDEAM ↗</a>`;
    if (!A.alerts.length) return `<section class="dc-card dc-ok"><b>✅ Sin avisos para las próximas 18 horas</b><small>Avisos calculados del pronóstico. ${off}</small></section>`;
    return `<section class="dc-card dc-alerts"><h3>Avisos</h3>${A.alerts.map(a => `<div class="dc-al dc-al-${a.lvl}"><span>${a.ic}</span><div><b>${esc(a.title)}</b><p>${esc(a.text)}</p></div></div>`).join('')}<small>Calculados a partir del pronóstico; no reemplazan los avisos oficiales. ${off}</small></section>`;
  }
  function nowcast(fc) {
    const m = fc.minutely_15; if (!m) return '';
    const now = fc.current.time; let i = m.time.findIndex(t => t >= now); if (i < 0) return ''; i = Math.max(0, i - 1);
    const pts = m.time.slice(i, i + 8).map((t, k) => ({ t, v: m.precipitation[i + k] || 0 }));
    const tot = pts.reduce((a, p) => a + p.v, 0), mx = Math.max(0.5, ...pts.map(p => p.v));
    const first = pts.find(p => p.v >= 0.1);
    const txt = !first ? 'Sin lluvia en las próximas 2 horas' : first === pts[0] ? `Lloviendo o por llover: ${tot.toFixed(1)} mm en 2 h` : `Lluvia hacia las ${hhmm(first.t)}`;
    return `<section class="dc-card dc-nc"><div class="dc-row"><h3>Próximas 2 horas</h3><small>cada 15 min</small></div><p class="dc-nc-t">${first ? '🌧️' : '🌤️'} ${esc(txt)}</p><div class="dc-bars">${pts.map(p => `<i style="--v:${Math.max(4, p.v / mx * 100)}%" class="${p.v >= 0.1 ? 'wet' : ''}" title="${hhmm(p.t)} · ${p.v} mm"></i>`).join('')}</div><div class="dc-row dc-ax"><small>${hhmm(pts[0].t)}</small><small>${hhmm(pts[pts.length - 1].t)}</small></div></section>`;
  }
  function dayPlan() {
    return `<section class="dc-card dc-plan"><div class="dc-row"><h3>Tu día, optimizado</h3><span class="dc-tag">Productividad</span></div>
      <div class="dc-pl">${A.plan.map(p => `<div class="dc-pi"><span class="dc-pe">${p.ic}</span><div><b>${esc(p.title)}</b><em>${esc(p.when)}</em><p>${esc(p.text)}</p></div></div>`).join('')}</div>
      <ul class="dc-tips">${A.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      <div class="dc-ai"><button class="dc-btn dc-btn-ai" data-a="ai">✦ Plan personalizado con IA DUNA</button><div class="dc-ai-out" hidden></div></div></section>`;
  }
  function hourly(fc, ni) {
    const hs = hours(fc, ni, 48), tmin = Math.min(...hs.map(h => h.temp)), tmax = Math.max(...hs.map(h => h.temp)), W = 64, H = 46;
    const y = t => H - 6 - (t - tmin) / Math.max(1, tmax - tmin) * (H - 14);
    const path = hs.map((h, k) => `${k ? 'L' : 'M'}${k * W + W / 2},${y(h.temp).toFixed(1)}`).join('');
    const sun = fc.daily.sunrise.concat(fc.daily.sunset);
    return `<section class="dc-card"><div class="dc-row"><h3>Próximas 48 horas</h3><small>desliza →</small></div><div class="dc-hs"><div class="dc-hw" style="width:${hs.length * W}px">
      <svg class="dc-curve" width="${hs.length * W}" height="${H}" viewBox="0 0 ${hs.length * W} ${H}"><path d="${path}"/></svg>
      ${hs.map((h, k) => `<div class="dc-h${h.t.slice(11, 13) === '00' ? ' dc-mid' : ''}"><small>${k ? hour(h.t) : 'Ahora'}</small>${icon(h.code, h.day)}<b>${R(h.temp)}°</b><span class="dc-pp${h.pp >= 50 ? ' hi' : ''}">${h.pp >= 10 ? '💧' + h.pp + '%' : '&nbsp;'}</span><span class="dc-rb" style="--v:${Math.min(100, h.mm * 20)}%"></span><small class="dc-wd">${R(h.wind)}<i style="transform:rotate(${fc.hourly.wind_direction_10m[h.i] + 180}deg)">↑</i></small></div>`).join('')}</div></div></section>`;
  }
  function daily(fc, di) {
    const Dd = fc.daily, n = Math.min(14, Dd.time.length - di), lo = Math.min(...Dd.temperature_2m_min.slice(di, di + n)), hi = Math.max(...Dd.temperature_2m_max.slice(di, di + n)), sp = Math.max(1, hi - lo);
    return `<section class="dc-card"><div class="dc-row"><h3>Pronóstico de ${n} días</h3></div><div class="dc-days">${Array.from({ length: n }, (_, k) => { const i = di + k;
      return `<details class="dc-d"><summary><span class="dc-dn">${dayName(Dd.time[i], k)}</span>${icon(Dd.weather_code[i], 1)}<span class="dc-dp">${Dd.precipitation_probability_max[i] >= 10 ? '💧' + Dd.precipitation_probability_max[i] + '%' : ''}</span><span class="dc-lo">${R(Dd.temperature_2m_min[i])}°</span><span class="dc-rg"><i style="left:${(Dd.temperature_2m_min[i] - lo) / sp * 100}%;right:${(hi - Dd.temperature_2m_max[i]) / sp * 100}%"></i></span><span class="dc-hi">${R(Dd.temperature_2m_max[i])}°</span></summary>
      <div class="dc-dx"><span>${esc(wmo(Dd.weather_code[i])[0])}</span><span>Lluvia ${Dd.precipitation_sum[i]} mm · ${Dd.precipitation_hours[i]} h</span><span>Sensación ${R(Dd.apparent_temperature_min[i])}° a ${R(Dd.apparent_temperature_max[i])}°</span><span>UV máx ${R(Dd.uv_index_max[i])}</span><span>Viento ${R(Dd.wind_speed_10m_max[i])} km/h ${dir(Dd.wind_direction_10m_dominant[i])} · ráfagas ${R(Dd.wind_gusts_10m_max[i])}</span><span>☀️ ${hhmm(Dd.sunrise[i])} – ${hhmm(Dd.sunset[i])} · sol ${durH(Dd.sunshine_duration[i] || 0)}</span></div></details>`; }).join('')}</div>${k14note(n)}</section>`;
  }
  const k14note = n => n > 10 ? '<small class="dc-fine">Después del día 7 el pronóstico es una tendencia: úsalo como orientación.</small>' : '';
  function details(fc, ni, di) {
    const c = fc.current, Dd = fc.daily, H = fc.hourly, [bf, bfN] = beaufort(c.wind_speed_10m), [uvN, uvC] = uvLevel(c.uv_index), mp = moonPhase();
    const p3 = H.pressure_msl[Math.max(0, ni - 3)], dp = c.pressure_msl - p3, trend = dp > 1 ? '↗ subiendo' : dp < -1 ? '↘ bajando' : '→ estable';
    const vis = c.visibility >= 1000 ? (c.visibility / 1000).toFixed(c.visibility >= 10000 ? 0 : 1) + ' km' : R(c.visibility) + ' m';
    const sr = Dd.sunrise[di], ss = Dd.sunset[di], t = c.time, f = Math.min(1, Math.max(0, (Date.parse(t) - Date.parse(sr)) / (Date.parse(ss) - Date.parse(sr))));
    const ang = Math.PI * (1 - f), sx = 50 + 40 * Math.cos(ang), sy = 50 - 40 * Math.sin(ang);
    const tile = (h, v, s, extra = '') => `<div class="dc-t"><small>${h}</small><b>${v}</b>${extra}<p>${s}</p></div>`;
    return `<section class="dc-grid">
      ${tile('🌡️ Sensación', R(c.apparent_temperature) + '°', c.apparent_temperature > c.temperature_2m + 1 ? 'La humedad hace sentir más calor.' : c.apparent_temperature < c.temperature_2m - 1 ? 'El viento hace sentir más frío.' : 'Similar a la temperatura real.')}
      ${tile('💧 Humedad', R(c.relative_humidity_2m) + '%', `Punto de rocío ${R(c.dew_point_2m)}°.`, `<span class="dc-meter"><i style="width:${c.relative_humidity_2m}%"></i></span>`)}
      ${tile('💨 Viento', R(c.wind_speed_10m) + ' <small>km/h</small>', `${dir(c.wind_direction_10m)} · ráfagas ${R(c.wind_gusts_10m)} km/h · ${bfN} (Beaufort ${bf})`, `<svg class="dc-comp" viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/><text x="20" y="8">N</text><path transform="rotate(${c.wind_direction_10m + 180} 20 20)" d="M20 6l5 16h-10z"/></svg>`)}
      ${tile('🧭 Presión', R(c.pressure_msl) + ' <small>hPa</small>', `${trend} en 3 h · superficie ${R(c.surface_pressure)} hPa`)}
      ${tile('👁️ Visibilidad', vis, c.visibility < 1000 ? 'Niebla o lluvia densa.' : c.visibility < 5000 ? 'Moderada.' : 'Buena.')}
      ${tile('☀️ Índice UV', `<span style="color:${uvC}">${R(c.uv_index)}</span>`, `${uvN} ahora · máx. hoy ${R(Dd.uv_index_max[di])}`, `<span class="dc-uv"><i style="left:${Math.min(100, (c.uv_index || 0) / 11 * 100)}%"></i></span>`)}
      ${tile('🌧️ Lluvia hoy', Dd.precipitation_sum[di] + ' <small>mm</small>', `Probabilidad máx. ${Dd.precipitation_probability_max[di]}% · ${Dd.precipitation_hours[di]} h con lluvia · última hora ${c.precipitation} mm`)}
      ${tile('☁️ Nubosidad', R(c.cloud_cover) + '%', c.cloud_cover < 20 ? 'Cielo despejado.' : c.cloud_cover < 60 ? 'Nubes dispersas.' : 'Cielo cubierto.')}
      <div class="dc-t dc-sun"><small>🌅 Sol</small><svg viewBox="0 0 100 56"><path d="M10 50A40 40 0 0 1 90 50" class="arc"/><line x1="4" y1="50" x2="96" y2="50"/>${c.is_day ? `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="5" class="sn"/>` : ''}</svg><div class="dc-row"><span>↑ ${hhmm(sr)}</span><span>↓ ${hhmm(ss)}</span></div><p>Luz ${durH(Dd.daylight_duration[di])} · sol ${durH(Dd.sunshine_duration[di] || 0)}</p></div>
      ${tile('🌙 Luna', mp.emoji + ' ' + mp.illum + '%', `${mp.name} · llena ${mp.nextFull.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })} · nueva ${mp.nextNew.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}`)}
      ${tile('🌱 Evapotranspiración', (Dd.et0_fao_evapotranspiration[di] ?? 0).toFixed(1) + ' <small>mm</small>', 'Agua que pierden suelo y plantas hoy (FAO-56): útil para riego y cultivos.')}
      ${tile('⚡ Energía de tormenta', R(H.cape[ni]) + ' <small>J/kg</small>', H.cape[ni] > 1500 ? 'Atmósfera inestable: tormentas posibles.' : H.cape[ni] > 500 ? 'Inestabilidad moderada.' : 'Atmósfera estable.')}
    </section>`;
  }
  function airCard(aq) {
    if (!aq?.current) return `<section class="dc-card"><h3>Calidad del aire</h3><p class="dc-fine">No disponible ahora.</p></section>`;
    const a = aq.current, [n, col, txt] = aqiLevel(a.us_aqi);
    const pol = ['alder_pollen', 'birch_pollen', 'grass_pollen', 'ragweed_pollen'].filter(k => a[k] != null);
    const pm = (k, l, u = 'µg/m³') => `<div><small>${l}</small><b>${a[k] == null ? '–' : (+a[k]).toFixed(k === 'carbon_monoxide' ? 0 : 1)}</b><em>${u}</em></div>`;
    return `<section class="dc-card"><div class="dc-row"><h3>Calidad del aire</h3><small>CAMS · Copernicus</small></div>
      <div class="dc-aqi"><b style="background:${col}">${R(a.us_aqi)}</b><div><strong>${esc(n)}</strong><p>${esc(txt)}</p></div></div>
      <div class="dc-aqb"><i style="left:${Math.min(100, (a.us_aqi || 0) / 300 * 100)}%"></i></div>
      <div class="dc-pm">${pm('pm2_5', 'PM2.5')}${pm('pm10', 'PM10')}${pm('ozone', 'O₃')}${pm('nitrogen_dioxide', 'NO₂')}${pm('sulphur_dioxide', 'SO₂')}${pm('carbon_monoxide', 'CO')}${pm('dust', 'Polvo')}<div><small>ICA Europa</small><b>${R(a.european_aqi)}</b><em>EAQI</em></div></div>
      <p class="dc-fine">🌼 Polen: ${pol.length ? pol.map(k => ({ alder_pollen: 'aliso', birch_pollen: 'abedul', grass_pollen: 'gramíneas', ragweed_pollen: 'ambrosía' }[k] + ' ' + R(a[k]))).join(' · ') + ' granos/m³' : 'el servicio europeo CAMS solo lo mide en Europa; no hay dato oficial para esta zona.'}</p></section>`;
  }
  function mapCard() {
    return `<section class="dc-card dc-mapc"><div class="dc-row"><h3>Radar y satélite</h3><small>RainViewer · NASA GIBS</small></div><div class="dc-map" id="dc-map"><button class="dc-btn" data-a="map">🗺️ Abrir mapa</button></div>
      <div class="dc-seg" hidden><button data-a="layer" data-l="radar" class="on">Radar</button><button data-a="layer" data-l="sat">Satélite</button><button data-a="layer" data-l="both">Ambos</button><button data-a="layer" data-l="play">▶ Animar</button></div><small class="dc-fine">El radar tiene cobertura limitada en Colombia; el satélite GOES-Este muestra las nubes en todo el país.</small></section>`;
  }
  function stationCard(st, c) {
    if (!st) return `<section class="dc-card"><div class="dc-row"><h3>Estación IDEAM</h3></div><p class="dc-fine">No hay una estación automática del IDEAM con datos recientes a menos de 60 km (o el lugar está fuera de Colombia).</p></section>`;
    const at = new Date(st.at + '-05:00'), age = Math.round((Date.now() - at) / 3600e3);
    return `<section class="dc-card"><div class="dc-row"><h3>Estación IDEAM</h3><small>datos.gov.co</small></div><div class="dc-st"><b>${R(st.temp * 10) / 10}°</b><div><strong>${esc(st.name)}</strong><p>${esc(st.place)} · a ${st.km} km</p><p>Medido ${at.toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' })}${age > 3 ? ` (hace ${age} h)` : ''}${st.rain24 != null ? ` · lluvia 24 h: ${st.rain24} mm` : ''}</p></div></div><p class="dc-fine">Observación real de la red oficial del IDEAM. El portal publica con retraso de varias horas; el pronóstico de arriba marca ${R(c.temperature_2m)}° ahora.</p></section>`;
  }
  function modelsCard(md, di, fc) {
    if (!md?.daily) return '';
    const d = md.daily, ks = Object.keys(D.MODELS), rows = [];
    let spread = 0;
    for (let k = 0; k < Math.min(5, d.time.length); k++) {
      const mx = ks.map(m => d['temperature_2m_max_' + m]?.[k]).filter(v => v != null), pr = ks.map(m => d['precipitation_sum_' + m]?.[k]).filter(v => v != null);
      if (!mx.length) continue; spread += Math.max(...mx) - Math.min(...mx);
      rows.push(`<tr><td>${dayName(d.time[k], k)}</td>${ks.map(m => `<td>${R(d['temperature_2m_max_' + m]?.[k])}° <small>${d['precipitation_sum_' + m]?.[k] ?? '–'} mm</small></td>`).join('')}</tr>`);
    }
    const avg = spread / Math.max(1, rows.length), conf = avg < 1.5 ? ['Alta', 'dc-good'] : avg < 3 ? ['Media', 'dc-mid'] : ['Baja', 'dc-low'];
    return `<section class="dc-card"><div class="dc-row"><h3>Confianza del pronóstico</h3><span class="dc-tag ${conf[1]}">${conf[0]}</span></div><p class="dc-fine">Comparamos tres modelos globales oficiales. Si coinciden, el pronóstico es más confiable (diferencia media ${avg.toFixed(1)}° en la máxima).</p><div class="dc-tbl"><table><thead><tr><th></th>${ks.map(m => `<th>${D.MODELS[m]}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div></section>`;
  }
  function adviceCard() {
    return `<section class="dc-card"><h3>Qué ponerte y llevar</h3><div class="dc-chips">${A.wear.map(w => `<span>${esc(w)}</span>`).join('')}</div><h3>Salud</h3><ul class="dc-hl2">${A.health.map(x => `<li><span>${x.ic}</span>${esc(x.text)}</li>`).join('')}</ul></section>`;
  }
  // ---------- Seguimiento y mejora (solo en este dispositivo) ----------
  function trackCard() {
    const day = todayKey(), log = LS.get('track', {}), done = log[day] || {};
    const days = Object.keys(log).sort().slice(-7), pct = days.length ? Math.round(days.reduce((a, d) => { const v = log[d], n = Object.keys(v).filter(k => k !== '_n').length; return a + (v._n ? n / v._n : 0); }, 0) / days.length * 100) : 0;
    let streak = 0; for (let i = 0; ; i++) { const d = new Date(Date.now() - 5 * 3600e3 - i * 86400e3).toISOString().slice(0, 10), v = log[d]; if (v && Object.keys(v).filter(k => k !== '_n').length >= Math.max(1, v._n)) streak++; else if (i) break; else continue; if (i > 365) break; }
    const acc = LS.get('acc-last', null);
    return `<section class="dc-card dc-track"><div class="dc-row"><h3>Seguimiento de hoy</h3><span class="dc-tag">🔥 ${streak} día${streak === 1 ? '' : 's'}</span></div>
      ${A.checks.length ? `<div class="dc-cl">${A.checks.map(c => `<label><input type="checkbox" data-ck="${c.id}" ${done[c.id] ? 'checked' : ''}><span>${esc(c.text)}</span></label>`).join('')}</div>` : '<p class="dc-fine">Hoy no hay acciones especiales por el clima.</p>'}
      <div class="dc-kpi"><div><b>${pct}%</b><small>cumplimiento 7 días</small></div><div><b>${streak}</b><small>racha completa</small></div><div><b>${acc ? '±' + acc.err + '°' : '–'}</b><small>${acc ? 'acierto de ayer' : 'acierto (desde mañana)'}</small></div></div>
      <p class="dc-fine">Se guarda solo en este dispositivo. Mejora: completa la lista cada día; la racha y el porcentaje muestran tu constancia.</p></section>`;
  }
  function bindTrack() {
    el.querySelectorAll('[data-ck]').forEach(i => i.onchange = () => { const day = todayKey(), log = LS.get('track', {}), v = log[day] || {}; v._n = A.checks.length; if (i.checked) v[i.dataset.ck] = 1; else delete v[i.dataset.ck]; log[day] = v; const ks = Object.keys(log).sort(); while (ks.length > 60) delete log[ks.shift()]; LS.set('track', log); if (i.checked && Object.keys(v).length - 1 >= v._n) host.toast('🎉 ¡Lista del día completa!'); });
    const day = todayKey(), log = LS.get('track', {}); if (A.checks.length && !log[day]) { log[day] = { _n: A.checks.length }; LS.set('track', log); }
  }
  // Acierto: guarda el pronóstico de mañana y, al día siguiente, lo compara con el análisis del modelo (past_days=1)
  function trackAccuracy(fc, di) {
    const key = `${place.lat.toFixed(1)},${place.lon.toFixed(1)}`, F = LS.get('fcast', {}), Dd = fc.daily;
    const yest = Dd.time[di - 1], prev = F[key]?.[yest];
    if (prev != null && di >= 1) { const err = Math.round(Math.abs(prev - Dd.temperature_2m_max[di - 1]) * 10) / 10; LS.set('acc-last', { day: yest, err }); }
    F[key] = { ...(F[key] || {}), [Dd.time[di + 1]]: Dd.temperature_2m_max[di + 1] }; const ks = Object.keys(F[key]).sort(); while (ks.length > 10) delete F[key][ks.shift()]; LS.set('fcast', F);
  }
  // ---------- Integraciones ----------
  function integrations() {
    return `<section class="dc-card dc-int"><div class="dc-row"><h3>Conectado con DUNA</h3><span class="dc-tag">${host.inDuna ? 'Dentro de DUNA' : 'Web'}</span></div>
      ${A.reminders.length ? `<p class="dc-fine">Recordatorios sugeridos para hoy:</p><div class="dc-rem">${A.reminders.map((r, i) => `<div><span>${esc(r.text)}<small>${r.at.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })}</small></span><button class="dc-btn sm" data-a="remind" data-i="${i}">+ DUNA</button></div>`).join('')}</div>` : '<p class="dc-fine">Hoy no hacen falta recordatorios por el clima.</p>'}
      <div class="dc-row dc-gap"><button class="dc-btn ghost" data-a="share">💬 Compartir en un chat</button>${A.reminders.length ? '<button class="dc-btn ghost" data-a="ics">📅 Al calendario</button>' : ''}${host.inDuna ? '' : '<button class="dc-btn ghost" data-a="duna">Abrir DUNA</button>'}</div>
      <div class="dc-row dc-shop-h"><h3>Para tu día · DistriPostobon</h3><button class="dc-link" data-a="shop">Pedir ↗</button></div><div class="dc-shop"><div class="dc-skel sm"><i></i></div></div></section>`;
  }
  async function shopFill() {
    const box = el.querySelector('.dc-shop'); if (!box) return;
    try { const l = await suggestions(A.shop); box.innerHTML = l.map(p => `<button class="dc-prod" data-a="shop"><img src="${esc(p.img)}" alt="" decoding="async"><b>${esc(p.nombre.replace(/\s*x\s*1\s*und.*$/i, ''))}</b><small>${esc(p.why)}</small></button>`).join('') || '<p class="dc-fine">Sin sugerencias.</p>'; }
    catch { box.innerHTML = '<p class="dc-fine">No se pudo cargar el portafolio ahora.</p>'; }
  }
  function shareText() {
    const c = data.fc.current; return `🌦️ Clima en ${place.name}: ${R(c.temperature_2m)}°, ${wmo(c.weather_code)[0].toLowerCase()}.\n${A.summary}\n${A.plan.slice(0, 2).map(p => `${p.ic} ${p.title}: ${p.when}`).join('\n')}\n— DUNA Clima`;
  }
  function ics() {
    const f = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const ev = A.reminders.map((r, i) => `BEGIN:VEVENT\r\nUID:dc-${Date.now()}-${i}@duna\r\nDTSTAMP:${f(new Date())}\r\nDTSTART:${f(r.at)}\r\nDTEND:${f(new Date(r.at.getTime() + 15 * 60e3))}\r\nSUMMARY:${r.text.replace(/[,;]/g, ' ')}\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:${r.text.replace(/[,;]/g, ' ')}\r\nTRIGGER:PT0M\r\nEND:VALARM\r\nEND:VEVENT`).join('\r\n');
    const blob = new Blob([`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//DUNA//Clima//ES\r\n${ev}\r\nEND:VCALENDAR\r\n`], { type: 'text/calendar' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'duna-clima-recordatorios.ics'; a.click();
  }
  // ---------- IA DUNA ----------
  async function runAI(b) {
    const out = el.querySelector('.dc-ai-out'); out.hidden = false; b.disabled = true; out.innerHTML = '<div class="dc-dots"><i></i><i></i><i></i></div>';
    try {
      const txt = await host.ia(AI_PROMPT(aiBrief(place.name, data, A)));
      if (txt == null) { out.innerHTML = `<p>La IA DUNA usa tu cuenta de DUNA. <a class="dc-link" href="https://andresrivera9426-sketch.github.io/duna/" target="_blank" rel="noopener">Inicia sesión en DUNA</a> en este navegador y vuelve aquí. Mientras tanto, arriba tienes el plan calculado.</p>`; return; }
      out.innerHTML = '<div class="dc-md">' + esc(txt).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/^\s*[•*-]\s+/gm, '• ').replace(/\n/g, '<br>') + '</div><small class="dc-fine">IA DUNA · revisa los datos antes de decidir.</small>';
    } catch (e) { out.innerHTML = `<p class="dc-fine">${esc(e.message || 'La IA DUNA no respondió. Intenta de nuevo.')}</p>`; }
    finally { b.disabled = false; }
  }
  // ---------- Mapa ----------
  async function openMap(b) {
    b.disabled = true; b.textContent = 'Cargando mapa…';
    try { const { createMap } = await import('./map.js'); mapApi = await createMap(el.querySelector('#dc-map'), place); el.querySelector('.dc-seg').hidden = false; }
    catch { b.disabled = false; b.textContent = 'No se pudo abrir el mapa. Reintentar'; }
  }
  // ---------- Lugares ----------
  function placesSheet() {
    const sh = document.createElement('div'); sh.className = 'dc dc-sheet'; sh.dataset.mood = el.dataset.mood || 'clear';
    const list = () => saved().map((p, i) => `<div class="dc-sp"><button data-p="${i}">${esc(p.name)}</button><button class="dc-x" data-del="${i}" aria-label="Quitar">✕</button></div>`).join('') || '<p class="dc-fine">Aún no guardas lugares.</p>';
    sh.innerHTML = `<div class="dc-sheet-in" role="dialog" aria-label="Lugares"><div class="dc-row"><h3>Lugares</h3><button class="dc-ib" data-close aria-label="Cerrar">✕</button></div><input type="search" placeholder="Buscar ciudad o municipio" aria-label="Buscar ciudad"><div class="dc-res"></div><button class="dc-btn" data-here>◎ Usar mi ubicación</button><h4>Guardados</h4><div class="dc-saved">${list()}</div></div>`;
    document.body.append(sh); const inp = sh.querySelector('input'), res = sh.querySelector('.dc-res'); setTimeout(() => inp.focus(), 50);
    let t, found = [];
    inp.oninput = () => { clearTimeout(t); t = setTimeout(async () => { const q = inp.value.trim(); if (q.length < 2) { res.innerHTML = ''; return; } try { found = await D.geocode(q); res.innerHTML = found.map((r, i) => `<button data-r="${i}">${esc(r.name)}<small>${esc([r.admin, r.country].filter(Boolean).join(', '))}</small></button>`).join('') || '<p class="dc-fine">Sin resultados.</p>'; } catch { res.innerHTML = '<p class="dc-fine">Sin conexión.</p>'; } }, 300); };
    sh.onclick = e => {
      const x = e.target.closest('button'); if (e.target === sh || x?.hasAttribute('data-close')) return sh.remove(); if (!x) return;
      if (x.dataset.r != null) { const r = found[+x.dataset.r], p = { name: r.name + (r.admin && r.admin !== r.name ? ', ' + r.admin : ''), lat: r.lat, lon: r.lon }; LS.set('places', [p, ...saved().filter(s => s.name !== p.name)].slice(0, 10)); sh.remove(); load(p); }
      else if (x.dataset.p != null) { sh.remove(); load(saved()[+x.dataset.p]); }
      else if (x.dataset.del != null) { const l = saved(); l.splice(+x.dataset.del, 1); LS.set('places', l); sh.querySelector('.dc-saved').innerHTML = list(); }
      else if (x.hasAttribute('data-here')) { sh.remove(); locate(true); }
    };
  }
  const footer = () => `<footer class="dc-foot"><p>Fuentes: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (modelos ECMWF, GFS, ICON y servicios meteorológicos nacionales, CC BY 4.0) · Calidad del aire <a href="https://atmosphere.copernicus.eu/" target="_blank" rel="noopener">CAMS Copernicus</a> · Estaciones <a href="https://www.datos.gov.co/" target="_blank" rel="noopener">IDEAM en datos.gov.co</a> · Radar <a href="https://www.rainviewer.com/" target="_blank" rel="noopener">RainViewer</a> · Satélite <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noopener">NASA GIBS</a> · Mapa © OpenStreetMap.</p><p>DUNA Clima ${VERSION} · extensión de DUNA</p></footer>`;

  // ---------- Arranque: GPS → último lugar → Mocoa ----------
  const last = place;
  if (last) load(last);
  const ok = await locate(false);
  if (!ok && !last) { load(DEF); host.toast('Sin ubicación: mostrando Mocoa. Toca ◎ o busca tu ciudad.'); }
  return { el, reload: () => load(place, true), destroy() { clearTimeout(timer); mapApi?.destroy?.(); el.remove(); } };
}
