import puppeteer from 'puppeteer-core'; import { readFileSync } from 'node:fs';
const svg = readFileSync('web/icons/icon.svg', 'utf8');
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const p = await b.newPage();
for (const [n, s] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) { await p.setViewport({ width: s, height: s }); await p.setContent(`<style>body{margin:0}svg{width:${s}px;height:${s}px;display:block}</style>${n.startsWith('apple') ? svg.replace('rx="112"', 'rx="0"') : svg}`); await p.screenshot({ path: 'web/icons/' + n, omitBackground: true }); }
await b.close();
