// Utilidades meteorológicas: códigos WMO, fase lunar, escalas (UV, ICA) y viento.
export const WMO = {
  0: ['Despejado', 'sun'], 1: ['Mayormente despejado', 'sun-cloud'], 2: ['Parcialmente nublado', 'sun-cloud'], 3: ['Nublado', 'cloud'],
  45: ['Niebla', 'fog'], 48: ['Niebla con escarcha', 'fog'], 51: ['Llovizna débil', 'drizzle'], 53: ['Llovizna', 'drizzle'], 55: ['Llovizna intensa', 'drizzle'],
  56: ['Llovizna helada', 'drizzle'], 57: ['Llovizna helada', 'drizzle'], 61: ['Lluvia débil', 'rain'], 63: ['Lluvia', 'rain'], 65: ['Lluvia fuerte', 'rain-heavy'],
  66: ['Lluvia helada', 'rain'], 67: ['Lluvia helada fuerte', 'rain-heavy'], 71: ['Nevada débil', 'snow'], 73: ['Nevada', 'snow'], 75: ['Nevada fuerte', 'snow'], 77: ['Granizo fino', 'snow'],
  80: ['Chubascos', 'showers'], 81: ['Chubascos fuertes', 'rain-heavy'], 82: ['Chubascos torrenciales', 'rain-heavy'], 85: ['Chubascos de nieve', 'snow'], 86: ['Chubascos de nieve', 'snow'],
  95: ['Tormenta eléctrica', 'storm'], 96: ['Tormenta con granizo', 'storm'], 99: ['Tormenta fuerte con granizo', 'storm'],
};
export const wmo = c => WMO[c] || ['—', 'cloud'];
export const isRain = c => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;

// Iconos SVG propios (sin dependencias)
const S = (b, n) => `<svg viewBox="0 0 64 64" class="wi wi-${n}" aria-hidden="true">${b}</svg>`;
const sun = '<g class="s"><circle cx="32" cy="32" r="11"/><g stroke-width="4" stroke-linecap="round"><path d="M32 8v6M32 50v6M8 32h6M50 32h6M15 15l4 4M45 45l4 4M15 49l4-4M45 19l4-4"/></g></g>';
const moon = '<path class="m" d="M40 12a20 20 0 1 0 12 32A16 16 0 0 1 40 12z"/>';
const cloud = (x = 0, y = 0, c = 'c') => `<path class="${c}" transform="translate(${x} ${y})" d="M20 50h26a11 11 0 0 0 0-22 15 15 0 0 0-29 3A9.5 9.5 0 0 0 20 50z"/>`;
const drops = (n = 3) => `<g class="d" stroke-width="3.5" stroke-linecap="round">${[0, 1, 2, 3].slice(0, n).map(i => `<path d="M${22 + i * 8} 54l-3 7"/>`).join('')}</g>`;
export function icon(code, day = 1) {
  const k = wmo(code)[1], lum = day ? sun : moon;
  switch (k) {
    case 'sun': return S(day ? sun : moon, k);
    case 'sun-cloud': return S(`<g transform="translate(-6 -8) scale(.85)">${lum}</g>${cloud(4, 4)}`, k);
    case 'cloud': return S(cloud(-2, 0, 'c2') + cloud(4, 4), k);
    case 'fog': return S(cloud(2, -6) + '<g class="f" stroke-width="4" stroke-linecap="round"><path d="M12 52h40M18 59h30"/></g>', k);
    case 'drizzle': return S(cloud(2, -6) + drops(2), k);
    case 'showers': return S(`<g transform="translate(-6 -10) scale(.8)">${lum}</g>${cloud(4, -4)}${drops(3)}`, k);
    case 'rain': return S(cloud(2, -6) + drops(3), k);
    case 'rain-heavy': return S(cloud(-2, -8, 'c2') + cloud(2, -6) + drops(4), k);
    case 'storm': return S(cloud(2, -8, 'c2') + '<path class="b" d="M34 40l-8 12h7l-4 10 12-14h-7l4-8z"/>', k);
    case 'snow': return S(cloud(2, -6) + '<g class="d"><circle cx="24" cy="56" r="2.5"/><circle cx="34" cy="60" r="2.5"/><circle cx="44" cy="56" r="2.5"/></g>', k);
  }
  return S(cloud(), 'cloud');
}

// Fase lunar (algoritmo astronómico simple, error < 1 día)
export function moonPhase(d = new Date()) {
  const syn = 29.530588853, ref = Date.UTC(2000, 0, 6, 18, 14) ; // luna nueva de referencia
  const age = (((d.getTime() - ref) / 86400e3) % syn + syn) % syn, f = age / syn;
  const illum = Math.round((1 - Math.cos(2 * Math.PI * f)) / 2 * 100);
  const names = ['Luna nueva', 'Creciente', 'Cuarto creciente', 'Gibosa creciente', 'Luna llena', 'Gibosa menguante', 'Cuarto menguante', 'Menguante'];
  const i = Math.floor((f * 8) + 0.5) % 8;
  const next = (t) => { const left = ((t - f + 1) % 1) * syn; return new Date(d.getTime() + left * 86400e3); };
  return { age: Math.round(age * 10) / 10, illum, name: names[i], emoji: ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'][i], f, nextFull: next(0.5), nextNew: next(0) };
}
export function uvLevel(u) { u = u ?? 0; return u < 3 ? ['Bajo', '#3BA55D'] : u < 6 ? ['Moderado', '#E2B93B'] : u < 8 ? ['Alto', '#F08A24'] : u < 11 ? ['Muy alto', '#E5484D'] : ['Extremo', '#8E4EC6']; }
export function aqiLevel(a) { a = a ?? 0; return a <= 50 ? ['Buena', '#3BA55D', 'Aire limpio: ideal para actividades al aire libre.'] : a <= 100 ? ['Aceptable', '#E2B93B', 'Personas muy sensibles: moderar el ejercicio intenso afuera.'] : a <= 150 ? ['Dañina para grupos sensibles', '#F08A24', 'Niños, mayores y personas con asma: reducir el esfuerzo afuera.'] : a <= 200 ? ['Dañina', '#E5484D', 'Evita el ejercicio intenso al aire libre.'] : a <= 300 ? ['Muy dañina', '#8E4EC6', 'Permanece en interiores con ventanas cerradas.'] : ['Peligrosa', '#7E0023', 'Emergencia sanitaria: no salgas si no es necesario.']; }
export const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
export const dir = deg => DIRS[Math.round(((deg ?? 0) % 360) / 22.5) % 16];
export function beaufort(k) { const t = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118]; const n = t.findIndex(x => k < x); const i = n < 0 ? 12 : n; return [i, ['Calma', 'Ventolina', 'Brisa muy débil', 'Brisa débil', 'Brisa moderada', 'Brisa fresca', 'Brisa fuerte', 'Viento fuerte', 'Temporal', 'Temporal fuerte', 'Temporal muy fuerte', 'Tempestad', 'Huracán'][i]]; }
// Open-Meteo entrega horas locales del lugar (timezone=auto) sin desfase: se leen como texto para no depender de la zona del teléfono
export const hhmm = s => { const H = +s.slice(11, 13), M = s.slice(14, 16); return `${H % 12 || 12}:${M} ${H < 12 ? 'a. m.' : 'p. m.'}`; };
export const hour = s => { const h = +s.slice(11, 13); return (h % 12 || 12) + (h < 12 ? ' a. m.' : ' p. m.'); };
export const dayName = (s, i) => i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : new Date(s + 'T12:00').toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric' }).replace('.', '');
export const durH = s => { const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return `${h} h ${m} min`; };
