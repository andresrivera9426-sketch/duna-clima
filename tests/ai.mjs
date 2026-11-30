// Prueba real del plan con IA DUNA: inicia sesión con una cuenta de PRUEBA de DUNA (credenciales por variables de entorno, nunca en el repo),
// pone la sesión en la clave «duna-auth» (la misma de DUNA web) y pide el plan.
import puppeteer from 'puppeteer-core'; import { createClient } from '@supabase/supabase-js';
import { SB_URL, SB_KEY } from '../src/config.js';
const URL = process.env.DC_URL || 'http://localhost:8765/duna-clima/';
const c = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const { data, error } = await c.auth.signInWithPassword({ email: process.env.DC_USER, password: process.env.DC_PASS }); if (error) throw error;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true });
await p.evaluateOnNewDocument(s => { localStorage.setItem('duna-auth', s); localStorage.setItem('duna-clima-iaok', '1'); localStorage.setItem('duna-clima-place', JSON.stringify({ name: 'Mocoa, Putumayo', lat: 1.1522, lon: -76.6526 })); }, JSON.stringify(data.session));
await p.goto(URL, { waitUntil: 'networkidle2' }); await p.waitForSelector('[data-a=ai]', { timeout: 40000 });
const t = Date.now(); await p.click('[data-a=ai]');
await p.waitForFunction(() => { const o = document.querySelector('.dc-ai-out'); return o && !o.querySelector('.dc-dots') && o.textContent.length > 30; }, { timeout: 90000 });
const txt = await p.$eval('.dc-ai-out', e => e.innerText); console.log('IA en', Date.now() - t, 'ms\n' + txt);
await (await p.$('.dc-plan')).screenshot({ path: (process.env.DC_OUT || '/workspace/duna-clima-capturas') + '/iphone-plan-ia.png' });
await b.close(); await c.auth.signOut();
if (!/•|franja|a\. m\.|p\. m\./i.test(txt)) process.exit(1);
