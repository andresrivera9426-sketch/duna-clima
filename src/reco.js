// Motor de recomendaciones de DUNA Clima (reglas transparentes; funciona sin conexión y sin IA).
// La IA DUNA (opcional) recibe este mismo análisis y lo convierte en un plan del día personalizado.
import { wmo, isRain, uvLevel, aqiLevel, hour, beaufort } from './wx.js';

const fmtH = h => hour(h.t);
export function nowIndex(fc) { const t = fc.current.time.slice(0, 13); const i = fc.hourly.time.findIndex(x => x.slice(0, 13) === t); return i < 0 ? 0 : i; }
export function todayIndex(fc) { const d = fc.current.time.slice(0, 10); const i = fc.daily.time.indexOf(d); return i < 0 ? 0 : i; }
export function hours(fc, from, n) {
  const H = fc.hourly, out = [];
  for (let i = from; i < Math.min(from + n, H.time.length); i++) out.push({ i, t: H.time[i], temp: H.temperature_2m[i], feel: H.apparent_temperature[i], hum: H.relative_humidity_2m[i], pp: H.precipitation_probability[i] ?? 0, mm: H.precipitation[i] ?? 0, code: H.weather_code[i], cloud: H.cloud_cover[i], uv: H.uv_index[i] ?? 0, wind: H.wind_speed_10m[i], gust: H.wind_gusts_10m[i], vis: H.visibility[i], day: H.is_day[i], cape: H.cape?.[i] ?? 0 });
  return out;
}
// Puntaje de comodidad para estar afuera (0–100)
function comfort(h, kind) {
  let s = 100;
  s -= h.pp * 0.7 + Math.min(h.mm, 5) * 12;
  const ideal = kind === 'ejercicio' ? [12, 22] : [15, 26];
  if (h.feel < ideal[0]) s -= (ideal[0] - h.feel) * 4; if (h.feel > ideal[1]) s -= (h.feel - ideal[1]) * 5;
  if (h.uv >= 6) s -= (h.uv - 5) * (kind === 'ejercicio' ? 7 : 4);
  if (h.gust > 40) s -= (h.gust - 40) * 1.2;
  if (h.code >= 95) s -= 60; if (h.vis < 1000) s -= 15;
  if (!h.day && kind !== 'desplazamiento') s -= 25;
  return Math.max(0, Math.min(100, Math.round(s)));
}
function bestWindow(hs, kind, len) {
  let best = null;
  for (let k = 0; k + len <= hs.length; k++) {
    const w = hs.slice(k, k + len), hr = +w[0].t.slice(11, 13);
    if (kind === 'ejercicio' && (hr < 5 || hr > 19)) continue;
    if (kind !== 'ejercicio' && (hr < 6 || hr > 20)) continue;
    const sc = Math.round(w.reduce((a, h) => a + comfort(h, kind), 0) / len);
    if (!best || sc > best.score) best = { from: w[0], to: hs[k + len] || w[len - 1], score: sc, pp: Math.max(...w.map(h => h.pp)), feel: Math.round(w.reduce((a, h) => a + h.feel, 0) / len) };
  }
  return best;
}
// Tramos con lluvia probable (≥ 50 %) en las próximas horas
function rainSpans(hs) {
  const out = []; let cur = null;
  for (const h of hs) { const wet = (h.pp >= 50 && h.mm >= 0.1) || h.pp >= 70 || h.mm >= 0.5; if (wet) { if (!cur) cur = { from: h, to: h, max: h.pp, mm: 0 }; cur.to = h; cur.max = Math.max(cur.max, h.pp); cur.mm += h.mm; } else if (cur) { out.push(cur); cur = null; } }
  if (cur) out.push(cur); return out;
}
const endHour = h => { const n = (+h.t.slice(11, 13) + 1) % 24; return (n % 12 || 12) + (n < 12 ? ' a. m.' : ' p. m.'); };

export function analyze(data) {
  const { fc, aq } = data, ni = nowIndex(fc), di = todayIndex(fc), D = fc.daily, cur = fc.current;
  const next = hours(fc, ni, 18), day = hours(fc, ni, Math.max(1, 24 - +cur.time.slice(11, 13)));
  const tmax = D.temperature_2m_max[di], tmin = D.temperature_2m_min[di], fmax = D.apparent_temperature_max[di], uvMax = D.uv_index_max[di] ?? 0;
  const spans = rainSpans(next), aqi = aq?.current?.us_aqi ?? null;
  const alerts = [], tips = [], wear = [], health = [], plan = [], checks = [], reminders = [], shop = new Set();
  // ---- Avisos calculados del pronóstico (no reemplazan los avisos oficiales del IDEAM/UNGRD) ----
  const storm = next.find(h => h.code >= 95 || (h.cape > 1500 && h.pp >= 60));
  if (storm) alerts.push({ lvl: 'alto', ic: '⛈️', title: 'Posible tormenta eléctrica', text: `Desde las ${fmtH(storm)}. Evita espacios abiertos, árboles aislados y piscinas; desconecta equipos sensibles.` });
  const heavy = next.find(h => h.mm >= 7.5) || (D.precipitation_sum[di] >= 30 ? next.find(h => h.pp >= 60) : null);
  if (heavy) alerts.push({ lvl: 'alto', ic: '🌧️', title: 'Lluvia fuerte', text: `Hacia las ${fmtH(heavy)} (${Math.round(D.precipitation_sum[di])} mm en el día). Atento a quebradas, deslizamientos y vías anegadas.` });
  const gust = next.reduce((a, h) => h.gust > (a?.gust || 0) ? h : a, null);
  if (gust && gust.gust >= 60) alerts.push({ lvl: 'medio', ic: '💨', title: 'Ráfagas fuertes', text: `Hasta ${Math.round(gust.gust)} km/h hacia las ${fmtH(gust)}. Asegura objetos sueltos; precaución en moto o bicicleta.` });
  if (uvMax >= 11) alerts.push({ lvl: 'alto', ic: '☀️', title: 'Radiación UV extrema', text: `Índice ${Math.round(uvMax)}. Evita el sol directo entre 10 a. m. y 3 p. m.` });
  if (fmax >= 38) alerts.push({ lvl: 'alto', ic: '🥵', title: 'Calor intenso', text: `Sensación de hasta ${Math.round(fmax)}°. Hidrátate y evita esfuerzos al mediodía.` });
  if (aqi != null && aqi > 100) alerts.push({ lvl: 'medio', ic: '😷', title: 'Calidad del aire ' + aqiLevel(aqi)[0].toLowerCase(), text: aqiLevel(aqi)[2] });
  const fog = next.slice(0, 8).find(h => h.vis < 1000);
  if (fog) alerts.push({ lvl: 'medio', ic: '🌫️', title: 'Visibilidad reducida', text: `Menos de 1 km hacia las ${fmtH(fog)}. Conduce con luces y mayor distancia.` });

  // ---- Resumen ----
  const rainTxt = spans.length ? `Lluvia probable ${spans.map(s => `de ${fmtH(s.from)} a ${endHour(s.to)} (${s.max} %)`).slice(0, 2).join(' y ')}.` : 'Sin lluvia significativa en las próximas horas.';
  const summary = `${wmo(cur.weather_code)[0]} y ${Math.round(cur.temperature_2m)}°. Hoy entre ${Math.round(tmin)}° y ${Math.round(tmax)}°. ${rainTxt}`;

  // ---- Ventanas de productividad ----
  const ex = bestWindow(next, 'ejercicio', 1), go = bestWindow(next, 'desplazamiento', 2), out = bestWindow(next, 'diligencias', 2);
  if (ex && ex.score >= 45) plan.push({ ic: '🏃', title: 'Ejercicio al aire libre', when: `${fmtH(ex.from)}`, text: `Sensación ${ex.feel}°, lluvia ${ex.pp} %. Comodidad ${ex.score}/100.`, at: ex.from.t, score: ex.score });
  else plan.push({ ic: '🏠', title: 'Ejercicio bajo techo', when: 'Hoy', text: 'Las próximas horas no son buenas para entrenar afuera (lluvia, calor o UV alto).', score: ex?.score ?? 0 });
  if (out) plan.push({ ic: '🛍️', title: 'Diligencias y salidas', when: `${fmtH(out.from)} – ${fmtH(out.to)}`, text: `La mejor franja de las próximas horas (lluvia máx. ${out.pp} %).`, at: out.from.t, score: out.score });
  const workSpan = spans.find(s => { const hf = +s.from.t.slice(11, 13); return hf >= 6 && hf <= 19; });
  if (workSpan) { const s = workSpan; plan.push({ ic: '🎧', title: 'Trabajo enfocado bajo techo', when: `${fmtH(s.from)} – ${endHour(s.to)}`, text: 'Aprovecha la lluvia para tareas que exigen concentración, llamadas y pendientes de escritorio; evita agendar desplazamientos.', at: s.from.t, score: 80 }); }
  const dryHrs = day.filter(h => h.day && h.pp < 20 && h.hum < 80).length;
  if (dryHrs >= 4) plan.push({ ic: '👕', title: 'Buen día para secar ropa', when: `${dryHrs} h secas`, text: 'Tiende temprano para aprovechar las horas sin lluvia.', score: 60 });
  if (go && spans.length) plan.push({ ic: '🚗', title: 'Desplazamientos', when: `${fmtH(go.from)} – ${fmtH(go.to)}`, text: 'Franja con menos lluvia para moverte por la ciudad.', at: go.from.t, score: go.score });

  // ---- Qué ponerse ----
  if (tmax >= 27) wear.push('Ropa ligera y de colores claros'); else if (tmax >= 20) wear.push('Ropa fresca y una capa ligera para la noche'); else if (tmax >= 14) wear.push('Chaqueta o saco'); else wear.push('Abrigo, bufanda y ropa en capas');
  if (spans.length || D.precipitation_probability_max[di] >= 50) { wear.push('Paraguas o impermeable'); shop.add('lluvia'); checks.push({ id: 'paraguas', text: 'Llevar paraguas o impermeable' }); }
  if (uvMax >= 6) { wear.push('Gafas de sol y gorra'); checks.push({ id: 'protector', text: 'Aplicar protector solar FPS 50 y renovarlo cada 2 h' }); }
  if (next.some(h => h.gust >= 45)) wear.push('Prenda cortaviento');
  if (fmax >= 26) { checks.push({ id: 'agua', text: 'Tomar al menos 2 litros de agua' }); shop.add('calor'); }
  if (tmax < 18) shop.add('frio');
  if (ex && ex.score >= 45) { checks.push({ id: 'ejercicio', text: `Moverme al aire libre a las ${fmtH(ex.from)}` }); shop.add('ejercicio'); }

  // ---- Salud ----
  const [uvN] = uvLevel(uvMax); health.push({ ic: '🧴', text: `UV máximo ${Math.round(uvMax)} (${uvN.toLowerCase()})${uvMax >= 3 ? `: protector solar ${uvMax >= 8 ? 'obligatorio' : 'recomendado'} entre 10 a. m. y 3 p. m.` : '.'}` });
  if (aqi != null) health.push({ ic: '🫁', text: `Aire ${aqiLevel(aqi)[0].toLowerCase()} (ICA ${aqi}). ${aqiLevel(aqi)[2]}` });
  if (cur.relative_humidity_2m >= 85 && cur.temperature_2m >= 24) health.push({ ic: '💧', text: 'Bochorno: el cuerpo se refresca peor; descansa a la sombra y bebe agua.' });
  const [bf, bfN] = beaufort(cur.wind_speed_10m); if (bf >= 6) health.push({ ic: '💨', text: `${bfN}: cuidado con objetos sueltos y al conducir motos.` });

  // ---- Consejos de productividad ----
  if (spans.length && spans[0].from.i - ni <= 2) tips.push('La lluvia empieza pronto: si tienes que salir, hazlo ya o espera a que pase.');
  if (plan[0]?.at) tips.push(`Agenda tu pausa activa a las ${plan[0].when}; es la hora más cómoda del día.`);
  if (uvMax >= 8) tips.push('Programa reuniones o trabajo de campo antes de las 10 a. m. o después de las 3 p. m.');
  if (D.precipitation_sum[di + 1] >= 15) tips.push('Mañana lloverá bastante: adelanta hoy las diligencias que puedas.');
  if (!tips.length) tips.push('Día estable: buen momento para planear actividades al aire libre o visitas de campo.');

  // ---- Recordatorios sugeridos para DUNA ----
  const atMinus = (t, m) => new Date(new Date(t + ':00' + offset(fc)).getTime() - m * 60e3);
  if (spans.length) reminders.push({ text: spans[0].from.i === ni ? '☔ Llueve o va a llover: lleva paraguas si sales' : `☔ Lluvia desde las ${fmtH(spans[0].from)}: lleva paraguas`, at: atMinus(spans[0].from.t, 45) });
  const uvH = next.find(h => h.uv >= 6 && h.day); if (uvH) reminders.push({ text: '🧴 UV alto: aplica protector solar', at: atMinus(uvH.t, 15) });
  if (ex && ex.score >= 45) reminders.push({ text: `🏃 Mejor hora para ejercicio al aire libre (${ex.feel}°)`, at: atMinus(ex.from.t, 15) });
  for (const r of reminders) if (r.at < new Date()) r.at = new Date(Date.now() + 5 * 60e3);
  return { summary, alerts, plan: plan.sort((a, b) => (b.score || 0) - (a.score || 0)), wear, health, tips, checks, reminders, shop: ['ejercicio', 'calor', 'lluvia', 'frio'].filter(k => shop.has(k)), spans };
}
export const offset = fc => { const s = fc.utc_offset_seconds || 0, a = Math.abs(s); return (s < 0 ? '-' : '+') + String(Math.floor(a / 3600)).padStart(2, '0') + ':' + String(Math.floor(a % 3600 / 60)).padStart(2, '0'); };

// Texto compacto que se envía a la IA (sin datos personales: solo clima y la ciudad)
export function aiBrief(place, data, a) {
  const { fc, aq, st } = data, ni = nowIndex(fc), di = todayIndex(fc), D = fc.daily, c = fc.current;
  const hs = hours(fc, ni, 15).map(h => `${h.t.slice(11, 16)} ${Math.round(h.temp)}° (sens ${Math.round(h.feel)}°) lluvia ${h.pp}% ${h.mm}mm UV ${Math.round(h.uv)} viento ${Math.round(h.wind)}km/h ${wmo(h.code)[0]}`).join('\n');
  const days = D.time.slice(di, di + 5).map((d, k) => `${d}: ${Math.round(D.temperature_2m_min[di + k])}–${Math.round(D.temperature_2m_max[di + k])}°, lluvia ${D.precipitation_probability_max[di + k]}% ${D.precipitation_sum[di + k]}mm, UV ${Math.round(D.uv_index_max[di + k])}`).join('\n');
  return `Lugar: ${place}. Ahora (${c.time}): ${wmo(c.weather_code)[0]}, ${c.temperature_2m}°C, sensación ${c.apparent_temperature}°C, humedad ${c.relative_humidity_2m}%, viento ${c.wind_speed_10m} km/h ráfagas ${c.wind_gusts_10m}, UV ${c.uv_index}, ICA ${aq?.current?.us_aqi ?? 's/d'}.${st ? ` Estación IDEAM ${st.name} (${st.km} km): ${st.temp}°C a las ${st.at.slice(11, 16)} del ${st.at.slice(0, 10)}.` : ''}\nPróximas horas:\n${hs}\nPróximos días:\n${days}\nAvisos calculados: ${a.alerts.map(x => x.title).join('; ') || 'ninguno'}.`;
}
export const AI_PROMPT = brief => `Actúa como asesor de productividad y bienestar de DUNA Clima. Con estos datos meteorológicos reales (Open-Meteo e IDEAM), arma mi plan del día en español de Colombia, concreto y breve (máximo 170 palabras), con viñetas •:\n1) Las 2 o 3 mejores franjas horarias para salir, hacer ejercicio o diligencias, y cuándo conviene trabajo enfocado bajo techo.\n2) Qué ponerme y qué llevar.\n3) Salud (UV, hidratación, aire).\n4) Un hábito de seguimiento o mejora para hoy.\nNo inventes datos que no estén aquí; si algo es incierto, dilo.\n\n${brief}`;
