// Capa de datos de DUNA Clima. Solo fuentes abiertas y confiables, sin llaves:
//  · Open-Meteo (pronóstico: modelos ECMWF, GFS, ICON, etc.; calidad del aire CAMS de Copernicus; geocodificación)
//  · IDEAM (red de estaciones automáticas, datos abiertos en datos.gov.co)
//  · RainViewer (radar) y NASA GIBS (satélite GOES-Este) para el mapa
const OM = 'https://api.open-meteo.com/v1/forecast';
const AQ = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
const IDEAM_T = 'https://www.datos.gov.co/resource/sbwg-7ju4.json'; // Temperatura del aire a 2 m (IDEAM)
const IDEAM_P = 'https://www.datos.gov.co/resource/s54a-sgyg.json'; // Precipitación (IDEAM)

const CUR = ['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'dew_point_2m', 'is_day', 'precipitation', 'rain', 'showers', 'weather_code', 'cloud_cover', 'pressure_msl', 'surface_pressure', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'visibility', 'uv_index'];
const HOURLY = ['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'dew_point_2m', 'precipitation_probability', 'precipitation', 'weather_code', 'cloud_cover', 'pressure_msl', 'visibility', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'uv_index', 'is_day', 'cape'];
const DAILY = ['weather_code', 'temperature_2m_max', 'temperature_2m_min', 'apparent_temperature_max', 'apparent_temperature_min', 'sunrise', 'sunset', 'daylight_duration', 'sunshine_duration', 'uv_index_max', 'precipitation_sum', 'precipitation_hours', 'precipitation_probability_max', 'wind_speed_10m_max', 'wind_gusts_10m_max', 'wind_direction_10m_dominant', 'et0_fao_evapotranspiration'];

const timed = (url, ms = 12000) => fetch(url, { signal: AbortSignal.timeout(ms) }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
const r4 = n => Math.round(n * 1e4) / 1e4;

export async function forecast(p) {
  const u = `${OM}?latitude=${r4(p.lat)}&longitude=${r4(p.lon)}&current=${CUR}&hourly=${HOURLY}&daily=${DAILY}&minutely_15=precipitation&forecast_minutely_15=8&past_days=1&forecast_days=16&timezone=auto`;
  return timed(u);
}
export async function air(p) {
  const u = `${AQ}?latitude=${r4(p.lat)}&longitude=${r4(p.lon)}&current=us_aqi,european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,dust,uv_index,alder_pollen,birch_pollen,grass_pollen,ragweed_pollen&hourly=us_aqi,pm2_5&forecast_days=2&timezone=auto`;
  return timed(u);
}
// Consenso entre modelos globales (confianza del pronóstico)
export const MODELS = { ecmwf_ifs025: 'ECMWF (Europa)', gfs_seamless: 'GFS (EE. UU.)', icon_seamless: 'ICON (Alemania)' };
export async function models(p) {
  const u = `${OM}?latitude=${r4(p.lat)}&longitude=${r4(p.lon)}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&models=${Object.keys(MODELS)}&forecast_days=7&timezone=auto`;
  return timed(u);
}
export async function geocode(q) {
  const j = await timed(`${GEO}?name=${encodeURIComponent(q)}&count=8&language=es&format=json`, 8000);
  return (j.results || []).map(r => ({ name: r.name, admin: r.admin1 || '', country: r.country || '', cc: r.country_code || '', lat: r.latitude, lon: r.longitude }));
}
// Nombre del lugar para una coordenada (sin servicios de pago): ciudad más cercana del geocodificador vía BigDataCloud (libre, sin llave)
export async function placeName(lat, lon) {
  try { const j = await timed(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=es`, 6000); const c = j.city || j.locality, s = j.principalSubdivision || ''; return (c && s.includes(c) ? c : [c, s].filter(Boolean).join(', ')) || null; } catch { return null; }
}
const km = (a, b, c, d) => { const R = 6371, t = Math.PI / 180, x = (c - a) * t, y = (d - b) * t, s = Math.sin(x / 2) ** 2 + Math.cos(a * t) * Math.cos(c * t) * Math.sin(y / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(s)); };
const soql = (base, params) => base + '?' + Object.entries(params).map(([k, v]) => '$' + k + '=' + encodeURIComponent(v)).join('&');
const isoCo = d => new Date(d.getTime() - 5 * 3600e3).toISOString().slice(0, 19); // hora legal de Colombia (IDEAM publica en hora local)
// Estación IDEAM automática más cercana (≤ 60 km) con su última temperatura y la lluvia de las últimas 24 h registradas
export async function ideam(p) {
  if (p.lat < -4.3 || p.lat > 13.5 || p.lon < -82 || p.lon > -66.8) return null; // fuera de Colombia
  const d = 0.55, since = isoCo(new Date(Date.now() - 4 * 86400e3));
  const near = await timed(soql(IDEAM_T, { select: 'codigoestacion,nombreestacion,municipio,departamento,latitud,longitud,max(fechaobservacion) as f', where: `fechaobservacion>'${since}' AND latitud::number between ${p.lat - d} and ${p.lat + d} AND longitud::number between ${p.lon - d} and ${p.lon + d}`, group: 'codigoestacion,nombreestacion,municipio,departamento,latitud,longitud', limit: 60 }), 15000);
  if (!near.length) return null;
  const st = near.map(s => ({ ...s, km: km(p.lat, p.lon, +s.latitud, +s.longitud) })).sort((a, b) => a.km - b.km)[0];
  if (st.km > 60) return null;
  const [t] = await timed(soql(IDEAM_T, { where: `codigoestacion='${st.codigoestacion}'`, order: 'fechaobservacion DESC', limit: 1 }), 12000);
  let rain = null;
  try {
    const from = new Date(new Date(t.fechaobservacion + '-05:00').getTime() - 86400e3);
    const pr = await timed(soql(IDEAM_P, { select: 'codigoestacion,sum(valorobservado) as mm,count(*) as n', where: `fechaobservacion>'${isoCo(from)}' AND latitud::number between ${+st.latitud - 0.25} and ${+st.latitud + 0.25} AND longitud::number between ${+st.longitud - 0.25} and ${+st.longitud + 0.25}`, group: 'codigoestacion', limit: 20 }), 12000);
    const same = pr.find(x => x.codigoestacion === st.codigoestacion) || pr[0];
    if (same) rain = Math.round(+same.mm * 10) / 10;
  } catch {}
  const tc = s => s.toLowerCase().replace(/(^|[\s(-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  return { name: tc(st.nombreestacion.replace(/\s*\[\d+\]\s*$/, '').replace(/\s+-\s+AUT$/i, '').trim()), code: st.codigoestacion, place: `${st.municipio}, ${st.departamento}`, km: Math.round(st.km), temp: +t.valorobservado, at: t.fechaobservacion, rain24: rain };
}
export async function radarFrames() {
  const j = await timed('https://api.rainviewer.com/public/weather-maps.json', 8000);
  return { host: j.host, frames: [...(j.radar?.past || []), ...(j.radar?.nowcast || [])] };
}

// Caché local (para abrir al instante y funcionar sin conexión)
const CK = 'duna-clima-cache:';
export function cached(p) { try { return JSON.parse(localStorage.getItem(CK + p.lat.toFixed(2) + ',' + p.lon.toFixed(2))); } catch { return null; } }
export function store(p, data) { try { localStorage.setItem(CK + p.lat.toFixed(2) + ',' + p.lon.toFixed(2), JSON.stringify({ t: Date.now(), ...data })); } catch {} }

export async function loadAll(p) {
  const [fc, aq, md, st] = await Promise.allSettled([forecast(p), air(p), models(p), ideam(p)]);
  if (fc.status !== 'fulfilled') throw fc.reason;
  const data = { fc: fc.value, aq: aq.value || null, md: md.value || null, st: st.value || null };
  store(p, data);
  return { t: Date.now(), ...data };
}
