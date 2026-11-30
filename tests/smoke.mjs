// Prueba de humo: carga real (APIs reales), con ubicación concedida y denegada, en viewport de iPhone y Android.
import puppeteer from 'puppeteer-core';
const URL = process.env.DC_URL || 'http://localhost:8765/duna-clima/';
const OUT = process.env.DC_OUT || '/workspace/duna-clima-capturas';
import { mkdirSync } from 'node:fs'; mkdirSync(OUT, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const errs = []; let fail = 0;
async function run(name, { geo, vp, ua }) {
  const ctx = await b.createBrowserContext(); const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(name + ': ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push(name + ' console: ' + m.text()));
  await p.setViewport(vp); if (ua) await p.setUserAgent(ua);
  if (geo) { await ctx.overridePermissions(new globalThis.URL(URL).origin, ['geolocation']); await p.setGeolocation(geo); }
  await p.goto(URL, { waitUntil: 'networkidle2', timeout: 60000 });
  await p.waitForSelector('.dc-hero', { timeout: 40000 });
  await new Promise(r => setTimeout(r, 2500));
  const info = await p.evaluate(() => ({ place: document.querySelector('.dc-place b')?.textContent, temp: document.querySelector('.dc-temp')?.textContent, hours: document.querySelectorAll('.dc-h').length, days: document.querySelectorAll('.dc-d').length, tiles: document.querySelectorAll('.dc-t').length, aqi: document.querySelector('.dc-aqi b')?.textContent, station: document.querySelector('.dc-st strong')?.textContent || null, models: document.querySelectorAll('.dc-tbl tbody tr').length, plan: [...document.querySelectorAll('.dc-pi b')].map(x => x.textContent), prods: document.querySelectorAll('.dc-prod').length, alerts: [...document.querySelectorAll('.dc-al b')].map(x => x.textContent), nc: document.querySelector('.dc-nc-t')?.textContent }));
  console.log(name, JSON.stringify(info));
  if (!info.temp || info.hours < 40 || info.days < 14 || info.tiles < 10) { fail++; console.log('  FALLA datos incompletos'); }
  await p.screenshot({ path: `${OUT}/${name}-arriba.png` });
  await p.screenshot({ path: `${OUT}/${name}-completa.png`, fullPage: true });
  return { p, ctx };
}
const iphone = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const android = { width: 412, height: 915, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const a = await run('iphone-mocoa-gps', { geo: { latitude: 1.1522, longitude: -76.6526 }, vp: iphone, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
// mapa
await a.p.click('[data-a=map]'); await a.p.waitForSelector('.leaflet-container', { timeout: 20000 }); await new Promise(r => setTimeout(r, 4000));
await (await a.p.$('.dc-mapc')).screenshot({ path: `${OUT}/iphone-mapa-radar.png` });
await a.p.click('[data-l=sat]'); await new Promise(r => setTimeout(r, 4000)); await (await a.p.$('.dc-mapc')).screenshot({ path: `${OUT}/iphone-mapa-satelite.png` });
// IA sin sesión → debe invitar a iniciar sesión en DUNA
await a.p.click('[data-a=ai]'); await a.p.waitForFunction(() => document.querySelector('.dc-ai-out')?.textContent.length > 20, { timeout: 20000 });
console.log('IA sin sesión:', await a.p.$eval('.dc-ai-out', e => e.textContent.slice(0, 90)));
// recordatorio a Notas de DUNA
const rb = await a.p.$('[data-a=remind]'); if (rb) { await rb.click(); console.log('Notas DUNA:', await a.p.evaluate(() => (JSON.parse(localStorage.getItem('duna-notas')) || []).length)); }
// lugares: búsqueda
await a.p.click('[data-a=places]'); await a.p.type('.dc-sheet input', 'Pasto'); await a.p.waitForSelector('.dc-res button', { timeout: 15000 }); await a.p.screenshot({ path: `${OUT}/iphone-lugares.png` });
await a.p.click('.dc-res button'); await a.p.waitForFunction(() => document.querySelector('.dc-place b')?.textContent.startsWith('Pasto'), { timeout: 20000 }); await new Promise(r => setTimeout(r, 3000));
console.log('Búsqueda →', await a.p.$eval('.dc-place b', e => e.textContent), await a.p.$eval('.dc-temp', e => e.textContent));
await a.ctx.close();
await run('android-sin-permiso', { vp: android, ua: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' });
await run('iphone-bogota-gps', { geo: { latitude: 4.711, longitude: -74.0721 }, vp: iphone });
await b.close();
console.log('errores JS:', errs.length ? errs : 'ninguno'); if (errs.length || fail) process.exit(1);
