# Macros

PWA para contar calorías y macros por fases. Sin dependencias, sin cuentas y sin servidor: los datos se guardan en el navegador.

- Cuestionario inicial: calcula un plan para perder, mantener o ganar peso entre dos fechas, según tu movimiento y tus horas de ejercicio. Compara varios déficits y dice cómo de realista es cada uno. Cada persona tiene su mínimo de kcal y cada móvil guarda lo suyo.
- Escáner de códigos con `BarcodeDetector` (Chrome en Android) y datos de Open Food Facts.
- Alimentos básicos incluidos, comidas guardadas y repetir el día anterior.
- Menú semanal: se carga pegando el JSON que da un chat (sin API) y calcula las cantidades de cada persona, lo que hay que cocinar y la compra.
- Media semanal de peso, gasto real estimado y ajuste de 100 o 150 kcal según tu evolución.
- Funciona sin conexión, menos la búsqueda de productos nuevos.

## Subirla a GitHub Pages

1. Crea un repositorio público en GitHub, por ejemplo `macros`.
2. **Add file > Upload files**: arrastra el contenido de esta carpeta (no la carpeta) y pulsa **Commit changes**.
3. **Settings > Pages > Deploy from a branch**, rama `main`, carpeta `/ (root)`, **Save**.
4. En un par de minutos estará en `https://TU-USUARIO.github.io/macros/`.
5. Ábrela en Chrome en el móvil: menú ⋮ > **Añadir a pantalla de inicio** > **Instalar**.

El repositorio solo contiene código. Las comidas y los pesos no salen del móvil; Open Food Facts recibe lo que buscas o escaneas.

## Desarrollo

`npm start` la sirve en `http://localhost:8000` y `npm test` pasa las pruebas (Node 20 o superior).

| Archivo | Qué hay |
|---|---|
| `logic.js` | Perfil, mínimos, fases, macros, ritmo de pérdida, consejos, menú y validación de copias |
| `foods.js` | Alimentos básicos (valores aproximados) |
| `app.js` | Pantallas, escáner y guardado |
| `sw.js` | Uso sin conexión |

Datos de productos: [Open Food Facts](https://world.openfoodfacts.org), licencia ODbL.
