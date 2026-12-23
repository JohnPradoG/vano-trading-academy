# VANO Trading Academy

PWA de práctica ICT/SMC con simulador. Solo simulación: no se conecta a brókers ni envía órdenes.

## Usar
    npm install
    npm run dev        # desarrollo
    npm test           # pruebas del motor, progreso y persistencia
    npm run build      # genera dist/ (sitio estático con PWA)
    npm run preview    # y en otra consola: node tests/e2e/flows.mjs

Para instalar en Android: publica `dist/` en un hosting con HTTPS, ábrelo en Chrome y elige "Instalar aplicación".

## Estructura
`src/engine` lógica pura · `src/chart` gráfico canvas propio · `src/features` pantallas · `src/data` IndexedDB · `src/content` módulos.

## Reglas de evaluación
Umbrales en `src/engine/detectors.ts` (RULES) y horarios en `src/engine/market.ts` (KILL_ZONES).

## Datos
Sin datos reales incluidos. Importa un CSV de MT5 desde "Datos y respaldo", eligiendo la hora del servidor del bróker.
Los ejercicios siempre usan escenarios sintéticos; los datos importados sirven en el laboratorio y el simulador.

## Limitaciones conocidas
- Los escenarios sintéticos son más limpios que el mercado real.
- En modo Evaluación los límites diarios se aplican por día real; en Práctica no hay límites.
- Los ejemplos de las lecciones son simulados, construidos para enseñar.
- La anti-anticipación evita el sesgo, pero no impide que alguien inspeccione el código.
- Especificaciones de USTEC CFD de ejemplo: copia las de tu bróker en "Calculadora de riesgo".
