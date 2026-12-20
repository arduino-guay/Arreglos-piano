---
applyTo: "src/core/**/*.ts"
description: "Convenciones y APIs de tonal para armonía, escalas y transposición 
---

# Uso de tonal en este proyecto
- Importa siempre submódulos específicos (`Chord`, `Note`, `Interval`, `Key`, `Transpose`) en lugar de reimplementar teoría musical.
- Valida siempre que `Chord.get(symbol).notes` no esté vacío antes de generar voicings.
- Mantén la ortografía enarmónica coherente con `keySignature` al transponer.
- No inspecciones `node_modules/tonal` salvo que haya un desajuste de tipos en TypeScript.
