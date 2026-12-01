# Extracción de universo de competencia

Scripts de Playwright que recorren los directorios públicos de portales inmobiliarios
uruguayos y producen los JSON embebidos en `src/data-*.json` que consume la pestaña
**Universo** de Competencia del CRM.

## Correr

```bash
# instalación una vez
npm install
npx playwright install chromium

# correr cada portal
node scripts/extraer-portales/infocasas.mjs
node scripts/extraer-portales/gallito.mjs
```

Cada script guarda el resultado en `src/data-<portal>.json`. Luego hay que hacer
build y deploy del CRM para que los datos nuevos lleguen al equipo.

## Frecuencia sugerida

- **Mensual**: InfoCasas, Gallito. Son los directorios más completos y cambian poco.
- **Trimestral**: revisión de los selectores por si los portales cambian su UI.

## Agregar portales nuevos

1. Copiar `infocasas.mjs` como plantilla.
2. Ajustar el selector de enlaces/texto para el portal nuevo.
3. Guardar resultado en `src/data-<portal>.json`.
4. Registrar el portal en `src/universo-competencia.js` (objeto `UNIVERSO`).
