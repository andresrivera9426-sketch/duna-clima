// Mapa (se descarga solo al abrirlo): Leaflet + radar RainViewer + satélite GOES-Este (NASA GIBS).
import L from 'leaflet';
import LCSS from 'leaflet/dist/leaflet.css';
import { radarFrames } from './data.js';
export async function createMap(box, place) {
  if (!document.getElementById('dc-lcss')) { const s = document.createElement('style'); s.id = 'dc-lcss'; s.textContent = LCSS; document.head.append(s); }
  box.innerHTML = '';
  const map = L.map(box, { zoomControl: true, attributionControl: true, maxZoom: 10, minZoom: 3 }).setView([place.lat, place.lon], 7);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 10, attribution: '© OpenStreetMap' }).addTo(map);
  const sat = L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GOES-East_ABI_GeoColor/default/default/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png', { maxNativeZoom: 7, maxZoom: 10, opacity: 0.75, attribution: 'NASA GIBS · GOES-Este' });
  L.circleMarker([place.lat, place.lon], { radius: 7, color: '#fff', weight: 2, fillColor: '#5B6CFF', fillOpacity: 1 }).addTo(map);
  let frames = [], host = '', layers = [], k = 0, anim = null, mode = 'radar';
  const label = L.control({ position: 'bottomleft' }); label.onAdd = () => { const d = L.DomUtil.create('div', 'dc-maplbl'); return d; }; label.addTo(map);
  const setLbl = t => { const d = label.getContainer(); if (d) d.textContent = t; };
  const radarLayer = f => L.tileLayer(`${host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`, { maxNativeZoom: 7, maxZoom: 10, opacity: 0, zIndex: 5, attribution: 'RainViewer' });
  try { const r = await radarFrames(); frames = r.frames; host = r.host; } catch {}
  function showFrame(i) {
    if (!frames.length) return setLbl('Radar no disponible');
    k = (i + frames.length) % frames.length;
    if (!layers[k]) { layers[k] = radarLayer(frames[k]); layers[k].addTo(map); }
    layers.forEach((l, j) => l && l.setOpacity(j === k ? 0.8 : 0));
    const t = new Date(frames[k].time * 1000); setLbl('Radar ' + t.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' }));
  }
  function setMode(m) {
    mode = m; if (m !== 'radar' && m !== 'both') { layers.forEach(l => l && l.setOpacity(0)); setLbl('Satélite GOES-Este · más reciente'); } else showFrame(frames.length - 1);
    if (m === 'sat' || m === 'both') sat.addTo(map); else sat.remove();
  }
  setMode('radar');
  setTimeout(() => map.invalidateSize(), 100);
  return {
    layer(l, btn) {
      if (l === 'play') { if (anim) { clearInterval(anim); anim = null; btn.textContent = '▶ Animar'; return; } if (mode === 'sat') setMode('radar'); btn.textContent = '⏸ Pausa'; anim = setInterval(() => showFrame(k + 1), 700); return; }
      btn.parentElement.querySelectorAll('button').forEach(b => b.dataset.l !== 'play' && b.classList.toggle('on', b === btn)); setMode(l);
    },
    destroy() { clearInterval(anim); map.remove(); },
  };
}
