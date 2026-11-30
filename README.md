# DUNA Clima

Extensión de clima de **DUNA**. El clima donde estás, con fuentes oficiales y abiertas, recomendaciones de productividad y la IA DUNA.

- Web: https://andresrivera9426-sketch.github.io/duna-clima/
- Módulo para DUNA: https://andresrivera9426-sketch.github.io/duna-clima/clima-app.js. Exporta `mount(contenedor, host)`.
- Autor: Miguel Andres Losada Rivera

## Fuentes de datos (sin llaves ni pagos)
| Dato | Fuente |
|---|---|
| Actual, por horas (48 h), 14 días, lluvia cada 15 min, sensación, humedad, rocío, viento y ráfagas, presión, visibilidad, UV, nubosidad, CAPE, sol, evapotranspiración | Open-Meteo (modelos ECMWF IFS, GFS, ICON y servicios nacionales; CC BY 4.0) |
| Confianza del pronóstico | ECMWF vs GFS vs ICON (Open-Meteo) |
| Calidad del aire (ICA EE. UU. y Europa, PM2.5, PM10, O₃, NO₂, SO₂, CO, polvo) y polen | CAMS – Copernicus (vía Open-Meteo). El polen solo existe para Europa. |
| Observación real | Red de estaciones automáticas IDEAM (datos.gov.co: `sbwg-7ju4` temperatura, `s54a-sgyg` precipitación) |
| Radar / satélite | RainViewer (radar) y NASA GIBS GOES-Este GeoColor (satélite); mapa base © OpenStreetMap |
| Fase lunar | Cálculo astronómico local |
| Avisos | Calculados del pronóstico (tormenta, lluvia fuerte, ráfagas, UV extremo, calor, aire, niebla) + enlace a avisos oficiales del IDEAM |

## Integración con DUNA
- **Mismo dominio** (`andresrivera9426-sketch.github.io`). La web usa la sesión de DUNA (`duna-auth`) para la **IA DUNA**: la función `ia` de Supabase, modo `chat`. La llave de Gemini sigue solo en el servidor y aplica el mismo límite por persona.
- **Recordatorios**: «+ DUNA» crea la nota en *Mini apps › Notas y recordatorios* de DUNA. En la web lo hace por el mismo `localStorage` (`duna-notas`); dentro de la app, con el `host` de DUNA y notificaciones locales. También se puede exportar a `.ics`.
- **Compartir en un chat de DUNA** y abrir DUNA.
- **Dentro de DUNA**: la mini app «Clima» importa `clima-app.js` y le pasa su `host`: `{ inDuna, toast, ia, addReminder, share, open }`.

## Integración con DistriPostobon (app de compras)
Lee `portafolio.json` público de DistriPostobon y sugiere bebidas según el clima del día: calor, ejercicio, lluvia o frío. Cada sugerencia abre la app para pedir.

## Productividad, seguimiento y mejora
Motor de reglas `src/reco.js`. Calcula las mejores franjas para ejercicio, diligencias y desplazamientos, y las horas de trabajo enfocado bajo techo cuando llueve. Agrega qué ponerse, salud (UV, aire, bochorno), una lista diaria con racha y % de cumplimiento a 7 días, y el acierto del pronóstico de ayer. Todo se guarda solo en el dispositivo; nada personal va a servidores.

## Desarrollo
```bash
npm i
node tools/build.mjs        # compila docs/
node tests/smoke.mjs        # prueba real con Chrome: iPhone/Android, GPS concedido y negado, mapa, búsqueda, IA sin sesión
```
