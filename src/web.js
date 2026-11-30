// Entrada de la web independiente (https://andresrivera9426-sketch.github.io/duna-clima/).
// Comparte dominio con DUNA web: usa la misma sesión de DUNA (clave «duna-auth») para la IA DUNA y las mismas Notas.
import { mount } from './app.js';
import { SB_URL, SB_KEY } from './config.js';
let sb = null;
async function client() {
  if (sb) return sb;
  const { createClient } = await import('@supabase/supabase-js');
  return (sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'duna-auth' } }));
}
const host = {
  async ia(text) {
    const c = await client(); const { data: { session } } = await c.auth.getSession(); if (!session) return null;
    if (!localStorage.getItem('duna-clima-iaok')) { if (!confirm('IA DUNA procesa en un servicio externo de IA los datos del clima de este lugar (no tus datos personales) para armar tu plan del día. ¿Continuar?')) throw new Error('Plan con IA cancelado.'); localStorage.setItem('duna-clima-iaok', '1'); }
    const { data, error } = await c.functions.invoke('ia', { body: { mode: 'chat', text } });
    if (error) { let m = ''; try { m = (await error.context?.json())?.error; } catch {} throw new Error(m || 'La IA DUNA no respondió. Intenta de nuevo.'); }
    return data?.text || '';
  },
};
mount(document.getElementById('app'), host);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
