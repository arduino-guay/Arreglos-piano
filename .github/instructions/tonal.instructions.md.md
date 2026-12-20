---
applyTo: "src/core/**/*.ts"
description: "Convenciones , APIs de tonal para armonía, escalas y transposición y acceso a documentación de tonal mediante MCP"
---

# Uso de tonal en este proyecto
- Importa siempre submódulos específicos (`Chord`, `Note`, `Interval`, `Key`, `Transpose`) en lugar de reimplementar teoría musical.
- Valida siempre que `Chord.get(symbol).notes` no esté vacío antes de generar voicings.
- Mantén la ortografía enarmónica coherente con `keySignature` al transponer.
- No inspecciones `node_modules/tonal` salvo que haya un desajuste de tipos en TypeScript.
- Antes de usar una API poco habitual de `tonal`, o si hay dudas sobre firmas/opciones, consulta el servidor MCP `tonal-docs` (`https://gitmcp.io/tonaljs/tonal`) en lugar de inspeccionar `node_modules/tonal`.
- Reutiliza siempre los wrappers existentes en `src/core/music/tonalAdapters.ts`.