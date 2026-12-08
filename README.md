# ORT Tienda

Tienda de escritorio (Electron) con el estilo de ORT Engine.

- **Catálogo:** carrusel de destacados, categorías, búsqueda y "+ Carrito".
- **Carrito:** cantidades, descuento, IVA 16 %, "Paga con", cambio y **Cobrar** (descuenta el stock).
- **Calculadora:** con teclado, porcentajes, paréntesis, historial y "Usar total del carrito".
- **Productos:** agregar, editar, eliminar, marcar destacados (★) y administrar categorías.

Los datos se guardan en `~/.config/ort-tienda/tienda.json`.

## Correr y publicar

```bash
npm install
npm start          # probar
npm run release    # publicar en GitHub Releases (necesita GH_TOKEN)
```

Letra Inter: copia la carpeta `fonts/` de Connection Validation a esta carpeta.
