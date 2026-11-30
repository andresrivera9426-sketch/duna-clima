// Integración con DistriPostobon (la app de pedidos/compras de Andrés): sugiere bebidas según el clima del día.
// Lee el portafolio público (portafolio.json, mismo dominio de GitHub Pages) y enlaza a la app para pedir.
export const SHOP_URL = 'https://andresrivera9426-sketch.github.io/distripostobon/';
const RULES = {
  calor: { cats: ['Aguas', 'Hidratantes', 'Té'], why: 'Día caluroso: hidratación' },
  ejercicio: { cats: ['Hidratantes', 'Sueros', 'Aguas'], why: 'Para tu actividad física' },
  lluvia: { cats: ['Maltas', 'Bebidas lácteas', 'Té'], why: 'Tarde de lluvia en casa' },
  frio: { cats: ['Bebidas lácteas', 'Maltas'], why: 'Día frío' },
  templado: { cats: ['Jugos y refrescos', 'Aguas'], why: 'Para tu día' },
};
let cache = null;
async function portfolio() {
  if (cache) return cache;
  const j = await fetch(SHOP_URL + 'portafolio.json', { signal: AbortSignal.timeout(8000) }).then(r => r.json());
  return (cache = j.productos || []);
}
export async function suggestions(keys) {
  const list = await portfolio(), ks = keys.length ? keys : ['templado'], out = [], seen = new Set();
  for (const k of ks) {
    const r = RULES[k]; if (!r) continue;
    for (const c of r.cats) {
      const p = list.find(x => x.categoria === c && !seen.has(x.nombre) && !/x\s?\d{2,}/i.test(x.presentacion || '')) || list.find(x => x.categoria === c && !seen.has(x.nombre));
      if (p) { seen.add(p.nombre); out.push({ ...p, why: r.why, img: SHOP_URL + p.imagen }); }
    }
  }
  return out.slice(0, 6);
}
