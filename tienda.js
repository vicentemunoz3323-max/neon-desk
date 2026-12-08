'use strict';
/* =========================================================
   ORT TIENDA · ventana
   Catálogo con carrusel y categorías, carrito con cobro y cambio,
   calculadora, y alta / edición / baja de productos y categorías.
   Los datos se guardan en la PC (tienda.json) con la app instalada,
   o en el navegador (localStorage) si se abre el index.html suelto.
   ========================================================= */
(() => {
  const $ = (id) => document.getElementById(id);
  const api = window.tiendaApp || null;
  const IVA = 0.16;
  const dinero = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
  const fmt = (n) => dinero.format(Math.round((Number(n) || 0) * 100) / 100);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const iniciales = (t) => String(t || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

  /* ---------- Datos ---------- */
  const EJEMPLO = () => {
    const cats = [
      { id: 'c-beb', nombre: 'Bebidas', color: '#1d5ccf' },
      { id: 'c-sna', nombre: 'Snacks', color: '#e06a00' },
      { id: 'c-pap', nombre: 'Papelería', color: '#12894a' },
      { id: 'c-ele', nombre: 'Electrónica', color: '#7b4bd6' }
    ];
    const p = (nombre, precio, categoria, stock, descripcion, destacado) => ({ id: nuevoId(), nombre, precio, categoria, stock, descripcion, destacado: !!destacado, imagen: '' });
    return {
      version: 1,
      categorias: cats,
      productos: [
        p('Café americano', 35, 'c-beb', 40, 'Recién hecho, 355 ml.', true),
        p('Agua natural 1 L', 18, 'c-beb', 60, 'Botella de un litro.'),
        p('Refresco de cola', 22, 'c-beb', 48, 'Lata de 355 ml.'),
        p('Papas sal y limón', 19, 'c-sna', 35, 'Bolsa de 45 g.'),
        p('Barra de granola', 16, 'c-sna', 3, 'Avena con miel.', true),
        p('Cuaderno profesional', 45, 'c-pap', 25, '100 hojas, cuadro chico.'),
        p('Pluma gel negra', 12, 'c-pap', 80, 'Punto mediano.'),
        p('Cable USB-C 1 m', 129, 'c-ele', 12, 'Carga rápida, trenzado.', true),
        p('Audífonos in-ear', 249, 'c-ele', 0, 'Con micrófono, conector 3.5 mm.')
      ],
      carrito: [],
      ventas: []
    };
  };
  let D = null;
  let guardarTimer = null;
  function guardar() {
    clearTimeout(guardarTimer);
    guardarTimer = setTimeout(async () => {
      try {
        if (api) { const r = await api.guardar(D); if (r && !r.ok) aviso('No se pudo guardar: ' + r.error); }
        else localStorage.setItem('ort-tienda', JSON.stringify(D));
      } catch (e) { aviso('No se pudo guardar'); }
    }, 150);
  }
  async function cargar() {
    let d = null;
    try { d = api ? await api.leer() : JSON.parse(localStorage.getItem('ort-tienda') || 'null'); } catch (e) {}
    if (!d || !Array.isArray(d.productos) || !Array.isArray(d.categorias)) { d = EJEMPLO(); D = d; guardar(); }
    D = { version: 1, categorias: [], productos: [], carrito: [], ventas: [], ...d };
    D.carrito = D.carrito.filter((c) => D.productos.some((p) => p.id === c.id) && c.cant > 0);
  }
  const prodDe = (id) => D.productos.find((p) => p.id === id);
  const catDe = (id) => D.categorias.find((c) => c.id === id) || { id: '', nombre: 'Sin categoría', color: '#8a94a3' };

  function foto(p, clase = 'foto') {
    if (p.imagen) return `<img class="${clase}" src="${esc(p.imagen)}" alt="">`;
    return `<div class="foto-vacia" style="--c:${esc(catDe(p.categoria).color)}">${esc(iniciales(p.nombre))}</div>`;
  }

  /* ---------- Aviso ---------- */
  let toastT = null;
  function aviso(t) {
    const el = $('toast');
    el.textContent = t;
    el.classList.add('visible');
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove('visible'), 2200);
  }

  /* ---------- Confirmar (sin confirm() nativo) ---------- */
  function confirmar(titulo, texto, si = 'Sí, eliminar') {
    return new Promise((res) => {
      $('conf-titulo').textContent = titulo;
      $('conf-texto').textContent = texto;
      $('conf-si').textContent = si;
      $('modal-conf').hidden = false;
      $('conf-no').focus();
      const fin = (v) => { $('modal-conf').hidden = true; $('conf-si').onclick = $('conf-no').onclick = null; document.removeEventListener('keydown', tecla, true); res(v); };
      const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fin(false); } };
      document.addEventListener('keydown', tecla, true);
      $('conf-si').onclick = () => fin(true);
      $('conf-no').onclick = () => fin(false);
    });
  }

  /* ---------- Navegación ---------- */
  function ir(sec) {
    if (!$('sec-' + sec)) sec = 'catalogo';
    document.querySelectorAll('.section').forEach((s) => s.classList.toggle('active', s.id === 'sec-' + sec));
    document.querySelectorAll('.nav-link').forEach((a) => a.classList.toggle('active', a.dataset.sec === sec));
    if (location.hash !== '#' + sec) history.replaceState(null, '', '#' + sec);
    document.querySelector('main').scrollTop = 0;
    if (sec === 'carrito') pintarCarrito();
    if (sec === 'productos') pintarAdmin();
    if (sec === 'catalogo') pintarCatalogo();
  }
  document.querySelectorAll('.nav-link').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); ir(a.dataset.sec); }));
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-ir]'); if (b) ir(b.dataset.ir); });

  /* =========================================================
     CATÁLOGO
     ========================================================= */
  let catActual = '';
  function pintarChips() {
    const cuenta = (id) => D.productos.filter((p) => !id || p.categoria === id).length;
    const chips = [{ id: '', nombre: 'Todas', color: 'var(--text)' }, ...D.categorias];
    $('chips').innerHTML = chips.map((c) =>
      `<button type="button" class="chip${c.id === catActual ? ' on' : ''}" role="tab" aria-selected="${c.id === catActual}" data-cat="${esc(c.id)}">${c.id ? `<i style="--c:${esc(c.color)}"></i>` : ''}${esc(c.nombre)} <small>${cuenta(c.id)}</small></button>`).join('');
  }
  $('chips').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return; catActual = b.dataset.cat; pintarCatalogo(); });

  function tarjetaProd(p) {
    const c = catDe(p.categoria);
    const agotado = p.stock <= 0;
    const enCarrito = (D.carrito.find((x) => x.id === p.id) || {}).cant || 0;
    const stockTxt = agotado ? 'Agotado' : p.stock <= 5 ? `Quedan ${p.stock}` : `${p.stock} en stock`;
    return `<article class="prod">
      <div class="prod-img">${foto(p)}</div>
      <div class="prod-cuerpo">
        <span class="prod-cat" style="--c:${esc(c.color)}"><i></i>${esc(c.nombre)}</span>
        <h3 class="prod-nombre">${esc(p.nombre)}</h3>
        ${p.descripcion ? `<p class="prod-desc">${esc(p.descripcion)}</p>` : ''}
        <div class="prod-pie">
          <div><div class="precio">${fmt(p.precio)}</div><div class="stock${agotado ? ' agotado' : p.stock <= 5 ? ' bajo' : ''}">${stockTxt}${enCarrito ? ' · ' + enCarrito + ' en carrito' : ''}</div></div>
          <button type="button" class="btn" data-agregar="${esc(p.id)}"${agotado ? ' disabled' : ''}>${agotado ? 'Agotado' : '+ Carrito'}</button>
        </div>
      </div>
    </article>`;
  }
  function pintarCatalogo() {
    pintarChips();
    const q = $('buscar').value.trim().toLowerCase();
    const lista = D.productos.filter((p) => (!catActual || p.categoria === catActual) &&
      (!q || (p.nombre + ' ' + (p.descripcion || '') + ' ' + catDe(p.categoria).nombre).toLowerCase().includes(q)));
    $('grid').innerHTML = lista.map(tarjetaProd).join('');
    $('vacio-catalogo').hidden = lista.length > 0;
    $('carrusel').hidden = !!q || !D.productos.length;
    pintarCarrusel();
  }
  $('buscar').addEventListener('input', pintarCatalogo);
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-agregar]'); if (b) agregarAlCarrito(b.dataset.agregar); });

  /* ---------- Carrusel ---------- */
  let carIdx = 0, carTimer = null, carLista = [];
  function pintarCarrusel() {
    const base = D.productos.filter((p) => (!catActual || p.categoria === catActual));
    let dest = base.filter((p) => p.destacado);
    if (!dest.length) dest = base.slice(0, 5);
    carLista = dest;
    $('carrusel').hidden = $('carrusel').hidden || !dest.length;
    $('carrusel-pista').innerHTML = dest.map((p) => {
      const c = catDe(p.categoria);
      return `<div class="slide" style="--c:${esc(c.color)}" role="group" aria-roledescription="diapositiva">
        <div>
          <span class="slide-eyebrow">${p.destacado ? 'Destacado' : esc(c.nombre)}</span>
          <h3>${esc(p.nombre)}</h3>
          ${p.descripcion ? `<p>${esc(p.descripcion)}</p>` : ''}
          <div class="slide-precio">${fmt(p.precio)}</div>
          <button type="button" class="btn" data-agregar="${esc(p.id)}"${p.stock <= 0 ? ' disabled' : ''}>${p.stock <= 0 ? 'Agotado' : 'Agregar al carrito'}</button>
        </div>
        <div class="slide-img">${foto(p)}</div>
      </div>`;
    }).join('');
    $('car-puntos').innerHTML = dest.map((_, i) => `<button type="button" aria-label="Ir a ${i + 1}" data-i="${i}"></button>`).join('');
    const varios = dest.length > 1;
    $('car-ant').hidden = $('car-sig').hidden = $('car-puntos').hidden = !varios;
    moverCarrusel(Math.min(carIdx, dest.length - 1));
  }
  function moverCarrusel(i) {
    const n = carLista.length;
    if (!n) return;
    carIdx = (i + n) % n;
    $('carrusel-pista').style.transform = `translateX(-${carIdx * 100}%)`;
    [...$('car-puntos').children].forEach((b, k) => b.classList.toggle('on', k === carIdx));
    clearInterval(carTimer);
    if (n > 1) carTimer = setInterval(() => { if (!document.hidden && $('sec-catalogo').classList.contains('active')) moverCarrusel(carIdx + 1); }, 5000);
  }
  $('car-ant').addEventListener('click', () => moverCarrusel(carIdx - 1));
  $('car-sig').addEventListener('click', () => moverCarrusel(carIdx + 1));
  $('car-puntos').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) moverCarrusel(+b.dataset.i); });
  $('carrusel').addEventListener('mouseenter', () => clearInterval(carTimer));
  $('carrusel').addEventListener('mouseleave', () => moverCarrusel(carIdx));
  // Deslizar con el dedo
  let x0 = null;
  $('carrusel').addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  $('carrusel').addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) moverCarrusel(carIdx + (dx < 0 ? 1 : -1)); x0 = null; });

  /* =========================================================
     CARRITO
     ========================================================= */
  function agregarAlCarrito(id, cant = 1) {
    const p = prodDe(id);
    if (!p) return;
    const it = D.carrito.find((x) => x.id === id);
    const ya = it ? it.cant : 0;
    if (ya + cant > p.stock) { aviso(p.stock <= 0 ? 'Producto agotado' : `Solo hay ${p.stock} de ${p.nombre}`); return; }
    if (it) it.cant += cant; else D.carrito.push({ id, cant });
    guardar();
    pintarBadge(true);
    aviso('Agregado: ' + p.nombre);
    if ($('sec-catalogo').classList.contains('active')) { const y = document.querySelector('main').scrollTop; pintarCatalogo(); document.querySelector('main').scrollTop = y; }
  }
  function ponerCantidad(id, cant) {
    const p = prodDe(id), it = D.carrito.find((x) => x.id === id);
    if (!p || !it) return;
    cant = Math.floor(Number(cant) || 0);
    if (cant > p.stock) { cant = p.stock; aviso(`Solo hay ${p.stock} de ${p.nombre}`); }
    if (cant <= 0) D.carrito = D.carrito.filter((x) => x.id !== id); else it.cant = cant;
    guardar();
    pintarCarrito();
    pintarBadge();
  }
  function pintarBadge(salto) {
    const n = D.carrito.reduce((s, x) => s + x.cant, 0);
    const b = $('badge-carrito');
    b.textContent = n > 99 ? '99+' : n;
    b.hidden = !n;
    if (salto) { b.classList.remove('salto'); void b.offsetWidth; b.classList.add('salto'); }
  }
  function totales() {
    const art = D.carrito.reduce((s, x) => s + x.cant, 0);
    const sub = D.carrito.reduce((s, x) => s + (prodDe(x.id) ? prodDe(x.id).precio * x.cant : 0), 0);
    const pct = Math.min(100, Math.max(0, Number($('descuento').value) || 0));
    const desc = sub * pct / 100;
    const base = sub - desc;
    const iva = $('con-iva').checked ? base * IVA : 0;
    return { art, sub, desc, iva, total: Math.round((base + iva) * 100) / 100 };
  }
  function pintarCarrito() {
    const lista = D.carrito.map((x) => ({ ...x, p: prodDe(x.id) })).filter((x) => x.p);
    $('lista-carrito').innerHTML = lista.map(({ p, cant }) => `
      <div class="item">
        <div class="item-img">${foto(p)}</div>
        <div><div class="item-nombre">${esc(p.nombre)}</div><div class="item-unit">${fmt(p.precio)} c/u · ${esc(catDe(p.categoria).nombre)}</div></div>
        <div class="cantidad">
          <button type="button" data-menos="${esc(p.id)}" aria-label="Uno menos">−</button>
          <input type="number" min="0" max="${p.stock}" value="${cant}" data-cant="${esc(p.id)}" aria-label="Cantidad de ${esc(p.nombre)}">
          <button type="button" data-mas="${esc(p.id)}" aria-label="Uno más">+</button>
        </div>
        <div class="item-total">${fmt(p.precio * cant)}</div>
        <button type="button" class="btn-icono peligro" data-quitar="${esc(p.id)}" title="Quitar del carrito" aria-label="Quitar ${esc(p.nombre)}">✕</button>
      </div>`).join('');
    $('vacio-carrito').hidden = lista.length > 0;
    $('lista-carrito').hidden = !lista.length;
    pintarTotales();
  }
  function pintarTotales() {
    const t = totales();
    $('r-art').textContent = t.art;
    $('r-sub').textContent = fmt(t.sub);
    $('r-desc').textContent = '−' + fmt(t.desc);
    $('r-iva').textContent = fmt(t.iva);
    $('r-total').textContent = fmt(t.total);
    // Botones rápidos de billetes según el total
    const opciones = new Set([t.total]);
    for (const b of [20, 50, 100, 200, 500, 1000]) if (b >= t.total) opciones.add(Math.ceil(t.total / b) * b);
    $('billetes').innerHTML = t.total > 0 ? [...opciones].sort((a, b) => a - b).slice(0, 5).map((v) => `<button type="button" data-billete="${v}">${v === t.total ? 'Exacto' : fmt(v)}</button>`).join('') : '';
    pintarCambio();
    $('btn-cobrar').disabled = !t.art;
    $('btn-vaciar').disabled = !t.art;
  }
  function pintarCambio() {
    const t = totales();
    const pago = Number($('pago').value);
    const el = $('cambio');
    if (!$('pago').value || !t.total) { el.className = 'cambio'; el.innerHTML = 'Cambio: <b>' + fmt(0) + '</b>'; return; }
    const dif = Math.round((pago - t.total) * 100) / 100;
    el.className = 'cambio' + (dif < 0 ? ' falta' : '');
    el.innerHTML = (dif < 0 ? 'Faltan: <b>' : 'Cambio: <b>') + fmt(Math.abs(dif)) + '</b>';
  }
  $('lista-carrito').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const it = (id) => (D.carrito.find((x) => x.id === id) || {}).cant || 0;
    if (b.dataset.menos) ponerCantidad(b.dataset.menos, it(b.dataset.menos) - 1);
    if (b.dataset.mas) ponerCantidad(b.dataset.mas, it(b.dataset.mas) + 1);
    if (b.dataset.quitar) ponerCantidad(b.dataset.quitar, 0);
  });
  $('lista-carrito').addEventListener('change', (e) => { if (e.target.dataset.cant) ponerCantidad(e.target.dataset.cant, e.target.value); });
  $('descuento').addEventListener('input', pintarTotales);
  $('con-iva').addEventListener('change', pintarTotales);
  $('pago').addEventListener('input', pintarCambio);
  $('billetes').addEventListener('click', (e) => { const b = e.target.closest('[data-billete]'); if (b) { $('pago').value = b.dataset.billete; pintarCambio(); } });
  $('btn-vaciar').addEventListener('click', async () => {
    if (!(await confirmar('¿Vaciar el carrito?', 'Se quitan todos los productos del carrito.', 'Sí, vaciar'))) return;
    D.carrito = []; guardar(); pintarCarrito(); pintarBadge();
  });
  $('btn-cobrar').addEventListener('click', async () => {
    const t = totales();
    const pago = $('pago').value ? Number($('pago').value) : t.total;
    if (pago < t.total) { aviso('El pago no alcanza: faltan ' + fmt(t.total - pago)); $('pago').focus(); return; }
    if (!(await confirmar('Cobrar ' + fmt(t.total), `Paga con ${fmt(pago)} · cambio ${fmt(pago - t.total)}. Se descuenta el stock.`, 'Cobrar'))) return;
    for (const x of D.carrito) { const p = prodDe(x.id); if (p) p.stock = Math.max(0, p.stock - x.cant); }
    D.ventas.unshift({ id: nuevoId(), fecha: new Date().toISOString(), items: D.carrito.map((x) => ({ id: x.id, nombre: (prodDe(x.id) || {}).nombre, precio: (prodDe(x.id) || {}).precio, cant: x.cant })), ...t, pago, cambio: pago - t.total });
    D.ventas = D.ventas.slice(0, 500);
    D.carrito = [];
    $('pago').value = ''; $('descuento').value = 0;
    guardar(); pintarCarrito(); pintarBadge();
    aviso('Venta registrada ✔ Cambio: ' + fmt(pago - t.total));
  });

  /* =========================================================
     CALCULADORA (sin eval: se interpreta la expresión aquí)
     ========================================================= */
  let expr = '', ultimoRes = null;
  const hist = [];
  function evaluar(txt) {
    const tokens = txt.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').match(/\d+\.?\d*|\.\d+|[-+*/%()]/g);
    if (!tokens || tokens.join('') !== txt.replace(/\s/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')) throw new Error('Expresión no válida');
    let i = 0;
    const ver = () => tokens[i], tomar = () => tokens[i++];
    function primario() {
      const t = tomar();
      if (t === '-') return -primario();
      if (t === '+') return primario();
      if (t === '(') { const v = suma(); if (tomar() !== ')') throw new Error('Falta )'); return posfijo(v); }
      if (t != null && /^[\d.]/.test(t)) return posfijo(parseFloat(t));
      throw new Error('Expresión incompleta');
    }
    function posfijo(v) { while (ver() === '%') { tomar(); v = v / 100; } return v; }
    function producto() {
      let v = primario();
      while (ver() === '*' || ver() === '/') { const op = tomar(), d = primario(); if (op === '/' && d === 0) throw new Error('No se puede dividir entre 0'); v = op === '*' ? v * d : v / d; }
      return v;
    }
    function suma() {
      let v = producto();
      while (ver() === '+' || ver() === '-') {
        const op = tomar();
        // 100 + 10%  → 110 (porcentaje del número anterior, como en las calculadoras)
        const ini = i;
        let d = producto();
        if (tokens[i - 1] === '%' && !tokens.slice(ini, i - 1).some((t) => /[*/(]/.test(t))) d = v * d;
        v = op === '+' ? v + d : v - d;
      }
      return v;
    }
    const r = suma();
    if (i < tokens.length) throw new Error('Expresión no válida');
    if (!isFinite(r)) throw new Error('Resultado no válido');
    return Math.round(r * 1e10) / 1e10;
  }
  const bonito = (t) => t.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−');
  function pintarCalc(valor, error) {
    $('calc-expr').textContent = expr ? bonito(expr) : ' ';
    const v = $('calc-valor');
    v.classList.toggle('error', !!error);
    if (error) { v.textContent = error; return; }
    if (valor != null) { v.textContent = Number(valor).toLocaleString('es-MX', { maximumFractionDigits: 10 }); return; }
    let vista = '0';
    try { if (expr && !/[-+*/(.]$/.test(expr)) vista = evaluar(expr).toLocaleString('es-MX', { maximumFractionDigits: 10 }); else if (expr) vista = bonito(expr.match(/[\d.]*$/)[0] || '') || '0'; } catch (e) { vista = bonito(expr.match(/[\d.]*$/)[0] || '0'); }
    v.textContent = vista;
  }
  function tecla(k) {
    if (k === 'C') { expr = ''; ultimoRes = null; return pintarCalc(); }
    if (k === '⌫') { expr = expr.slice(0, -1); return pintarCalc(); }
    if (k === '=') {
      if (!expr) return;
      try {
        const r = evaluar(expr);
        hist.unshift({ e: bonito(expr), r });
        hist.length = Math.min(hist.length, 50);
        pintarHist();
        const ecuacion = bonito(expr) + ' =';
        expr = String(r); ultimoRes = r;
        pintarCalc(r);
        $('calc-expr').textContent = ecuacion;
        return;
      } catch (e) { return pintarCalc(null, e.message); }
    }
    if (/[\d.(]/.test(k)) {
      if (ultimoRes != null && expr === String(ultimoRes)) expr = '';   // empezar número nuevo después de "="
      if (k === '(' && /[\d.)%]$/.test(expr)) expr += '*';              // 2(3) = 2×(3)
    }
    if (/[\d.]/.test(k)) {
      const num = expr.match(/[\d.]*$/)[0];
      if (k === '.' && num.includes('.')) return;
      if (k === '.' && !num) k = '0.';
    } else if (/[-+*/]/.test(k)) {
      if (!expr && k !== '-') { if (ultimoRes == null) return; expr = String(ultimoRes); }
      if (/[-+*/]$/.test(expr)) expr = expr.slice(0, -1);
    } else if (k === '%') {
      if (!expr || /[-+*/(%]$/.test(expr)) return;
    }
    ultimoRes = null;
    expr += k;
    if (expr.length > 120) expr = expr.slice(0, 120);
    pintarCalc();
  }
  function pintarHist() {
    $('calc-hist').innerHTML = hist.map((h, i) => `<li data-h="${i}" title="Usar ${esc(h.r)}"><span>${esc(h.e)} =</span><b>${esc(Number(h.r).toLocaleString('es-MX', { maximumFractionDigits: 10 }))}</b></li>`).join('');
    $('calc-hist-vacio').hidden = hist.length > 0;
  }
  document.querySelectorAll('#sec-calculadora [data-k]').forEach((b) => b.addEventListener('click', () => tecla(b.dataset.k)));
  $('calc-hist').addEventListener('click', (e) => { const li = e.target.closest('li'); if (!li) return; const r = hist[+li.dataset.h].r; expr = String(r); ultimoRes = r; pintarCalc(r); });
  $('calc-limpiar-hist').addEventListener('click', () => { hist.length = 0; pintarHist(); });
  $('calc-usar-total').addEventListener('click', () => { const t = totales().total; expr = String(t); ultimoRes = t; pintarCalc(t); aviso('Total del carrito: ' + fmt(t)); });
  document.addEventListener('keydown', (e) => {
    if (!$('sec-calculadora').classList.contains('active') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.matches('input, textarea, select') || !$('modal-prod').hidden || !$('modal-conf').hidden) return;
    const mapa = { Enter: '=', '=': '=', Escape: 'C', Backspace: '⌫', Delete: 'C', ',': '.', x: '*', X: '*' };
    const k = mapa[e.key] || (/^[\d.+\-*/%()]$/.test(e.key) ? e.key : null);
    if (!k) return;
    e.preventDefault();
    tecla(k);
    const b = document.querySelector(`#sec-calculadora [data-k="${CSS.escape(k)}"]`);
    if (b) { b.classList.add('pulsada'); setTimeout(() => b.classList.remove('pulsada'), 110); }
  });

  /* =========================================================
     PRODUCTOS (alta, edición, baja) y CATEGORÍAS
     ========================================================= */
  function opcionesCat(sel, conTodas) {
    sel.innerHTML = (conTodas ? '<option value="*">Todas las categorías</option>' : '') +
      D.categorias.map((c) => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('') + '<option value="">Sin categoría</option>';
  }
  function pintarAdmin() {
    const f = $('filtro-cat').value || '*';
    opcionesCat($('filtro-cat'), true);
    $('filtro-cat').value = [...$('filtro-cat').options].some((o) => o.value === f) ? f : '*';
    const q = $('buscar-admin').value.trim().toLowerCase();
    const cat = $('filtro-cat').value;
    const lista = D.productos.filter((p) => (cat === '*' || p.categoria === cat || (cat === '' && !D.categorias.some((c) => c.id === p.categoria))) && (!q || p.nombre.toLowerCase().includes(q)));
    $('tabla-prod').innerHTML = lista.map((p) => {
      const c = catDe(p.categoria);
      return `<tr>
        <td><div class="mini">${foto(p)}</div></td>
        <td><b>${esc(p.nombre)}</b>${p.descripcion ? `<div class="hint">${esc(p.descripcion)}</div>` : ''}</td>
        <td><span class="tag-cat" style="--c:${esc(c.color)}"><i></i>${esc(c.nombre)}</span></td>
        <td class="num">${fmt(p.precio)}</td>
        <td class="num"><span class="stock${p.stock <= 0 ? ' agotado' : p.stock <= 5 ? ' bajo' : ''}">${p.stock}</span></td>
        <td><button type="button" class="estrella${p.destacado ? ' on' : ''}" data-dest="${esc(p.id)}" title="${p.destacado ? 'Quitar del carrusel' : 'Poner en el carrusel'}" aria-pressed="${!!p.destacado}">★</button></td>
        <td class="acc">
          <button type="button" class="btn-icono" data-editar="${esc(p.id)}" title="Editar" aria-label="Editar ${esc(p.nombre)}">✎</button>
          <button type="button" class="btn-icono peligro" data-borrar="${esc(p.id)}" title="Eliminar" aria-label="Eliminar ${esc(p.nombre)}">🗑</button>
        </td></tr>`;
    }).join('');
    $('vacio-admin').hidden = lista.length > 0;
    pintarCategorias();
  }
  $('buscar-admin').addEventListener('input', pintarAdmin);
  $('filtro-cat').addEventListener('change', pintarAdmin);
  $('tabla-prod').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.editar) abrirForm(b.dataset.editar);
    if (b.dataset.dest) { const p = prodDe(b.dataset.dest); p.destacado = !p.destacado; guardar(); pintarAdmin(); }
    if (b.dataset.borrar) {
      const p = prodDe(b.dataset.borrar);
      if (!(await confirmar('¿Eliminar producto?', `Se elimina “${p.nombre}” del catálogo${D.carrito.some((x) => x.id === p.id) ? ' y del carrito' : ''}.`))) return;
      D.productos = D.productos.filter((x) => x.id !== p.id);
      D.carrito = D.carrito.filter((x) => x.id !== p.id);
      guardar(); pintarAdmin(); pintarBadge();
      aviso('Producto eliminado');
    }
  });

  /* ---------- Ventana de producto ---------- */
  let editando = null, imagenForm = '';
  function previaImagen() {
    $('p-img-prev').innerHTML = foto({ nombre: $('p-nombre').value || '?', categoria: $('p-cat').value, imagen: imagenForm });
    $('p-img-quitar').hidden = !imagenForm;
  }
  function abrirForm(id) {
    editando = id ? prodDe(id) : null;
    opcionesCat($('p-cat'));
    $('modal-titulo').textContent = editando ? 'Editar producto' : 'Agregar producto';
    $('p-guardar').textContent = editando ? 'Guardar cambios' : 'Agregar';
    $('p-nombre').value = editando ? editando.nombre : '';
    $('p-precio').value = editando ? editando.precio : '';
    $('p-stock').value = editando ? editando.stock : 10;
    $('p-cat').value = editando ? (D.categorias.some((c) => c.id === editando.categoria) ? editando.categoria : '') : (D.categorias[0] ? D.categorias[0].id : '');
    $('p-dest').checked = editando ? !!editando.destacado : false;
    $('p-desc').value = editando ? editando.descripcion || '' : '';
    imagenForm = editando ? editando.imagen || '' : '';
    $('p-img').value = '';
    $('p-error').hidden = true;
    previaImagen();
    $('modal-prod').hidden = false;
    setTimeout(() => $('p-nombre').focus(), 30);
  }
  function cerrarForm() { $('modal-prod').hidden = true; editando = null; if (api) api.reenfocar(); }
  $('btn-nuevo').addEventListener('click', () => abrirForm());
  $('p-cancelar').addEventListener('click', cerrarForm);
  $('modal-prod').addEventListener('mousedown', (e) => { if (e.target === $('modal-prod')) cerrarForm(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('modal-prod').hidden && $('modal-conf').hidden) cerrarForm(); });
  $('p-nombre').addEventListener('input', previaImagen);
  $('p-cat').addEventListener('change', previaImagen);
  $('p-img-quitar').addEventListener('click', () => { imagenForm = ''; $('p-img').value = ''; previaImagen(); });
  // La imagen se reduce a 480 px y se guarda dentro de los datos (no depende de la ruta del archivo)
  $('p-img').addEventListener('change', () => {
    const f = $('p-img').files[0];
    if (!f) return;
    if (!/^image\//.test(f.type)) { aviso('Ese archivo no es una imagen'); return; }
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const max = 480, k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      imagenForm = c.toDataURL('image/jpeg', 0.85);
      URL.revokeObjectURL(url);
      previaImagen();
    };
    img.onerror = () => { URL.revokeObjectURL(url); aviso('No se pudo abrir la imagen'); };
    img.src = url;
  });
  $('form-prod').addEventListener('submit', (e) => {
    e.preventDefault();
    const nombre = $('p-nombre').value.trim();
    const precio = Math.round(Number($('p-precio').value) * 100) / 100;
    const stock = Math.floor(Number($('p-stock').value));
    const err = !nombre ? 'Escribe el nombre.' : !(precio >= 0) || $('p-precio').value === '' ? 'Escribe un precio válido.' : !(stock >= 0) ? 'El stock debe ser 0 o más.' :
      D.productos.some((p) => p.nombre.toLowerCase() === nombre.toLowerCase() && p !== editando) ? 'Ya hay un producto con ese nombre.' : '';
    if (err) { $('p-error').textContent = err; $('p-error').hidden = false; return; }
    const datos = { nombre, precio, stock, categoria: $('p-cat').value, destacado: $('p-dest').checked, descripcion: $('p-desc').value.trim(), imagen: imagenForm };
    if (editando) {
      Object.assign(editando, datos);
      const it = D.carrito.find((x) => x.id === editando.id);
      if (it && it.cant > stock) { if (stock) it.cant = stock; else D.carrito = D.carrito.filter((x) => x !== it); }
      aviso('Producto actualizado');
    } else {
      D.productos.unshift({ id: nuevoId(), ...datos });
      aviso('Producto agregado');
    }
    guardar(); cerrarForm(); pintarAdmin(); pintarBadge();
  });

  /* ---------- Categorías ---------- */
  function pintarCategorias() {
    $('cat-lista').innerHTML = D.categorias.map((c) => `<li>
      <input type="color" value="${esc(c.color)}" data-color="${esc(c.id)}" aria-label="Color de ${esc(c.nombre)}">
      <input type="text" value="${esc(c.nombre)}" maxlength="30" data-nombre="${esc(c.id)}" aria-label="Nombre de la categoría">
      <small>${D.productos.filter((p) => p.categoria === c.id).length}</small>
      <button type="button" class="btn-icono peligro" data-borrar-cat="${esc(c.id)}" title="Eliminar categoría" aria-label="Eliminar ${esc(c.nombre)}">✕</button>
    </li>`).join('') || '<li class="hint">Sin categorías.</li>';
  }
  $('cat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const nombre = $('cat-nombre').value.trim();
    if (!nombre) return;
    if (D.categorias.some((c) => c.nombre.toLowerCase() === nombre.toLowerCase())) { aviso('Esa categoría ya existe'); return; }
    D.categorias.push({ id: 'c-' + nuevoId(), nombre, color: $('cat-color').value });
    $('cat-nombre').value = '';
    guardar(); pintarAdmin();
    aviso('Categoría agregada');
  });
  $('cat-lista').addEventListener('change', (e) => {
    const t = e.target;
    const c = D.categorias.find((x) => x.id === (t.dataset.color || t.dataset.nombre));
    if (!c) return;
    if (t.dataset.color) c.color = t.value;
    if (t.dataset.nombre) {
      const n = t.value.trim();
      if (!n || D.categorias.some((x) => x !== c && x.nombre.toLowerCase() === n.toLowerCase())) { t.value = c.nombre; aviso(n ? 'Esa categoría ya existe' : 'El nombre no puede quedar vacío'); return; }
      c.nombre = n;
    }
    guardar(); pintarAdmin();
  });
  $('cat-lista').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-borrar-cat]');
    if (!b) return;
    const c = D.categorias.find((x) => x.id === b.dataset.borrarCat);
    const n = D.productos.filter((p) => p.categoria === c.id).length;
    if (!(await confirmar('¿Eliminar categoría?', `Se elimina “${c.nombre}”.` + (n ? ` Sus ${n} producto(s) quedan como “Sin categoría”.` : '')))) return;
    D.categorias = D.categorias.filter((x) => x !== c);
    D.productos.forEach((p) => { if (p.categoria === c.id) p.categoria = ''; });
    if (catActual === c.id) catActual = '';
    guardar(); pintarAdmin();
  });

  /* =========================================================
     ACTUALIZACIONES Y VERSIÓN
     ========================================================= */
  const btnUpd = $('btn-update');
  if (!api) btnUpd.hidden = true;
  else {
    api.version().then((v) => { $('version-app').textContent = 'Versión ' + v; });
    btnUpd.addEventListener('click', () => {
      if (btnUpd.classList.contains('lista')) return api.instalarActualizacion();
      btnUpd.classList.add('girando');
      api.buscarActualizacion();
    });
    api.alActualizar((d) => {
      btnUpd.classList.toggle('girando', d.estado === 'buscando' || d.estado === 'descargando');
      if (d.estado === 'actual') aviso('Ya tienes la última versión (' + d.version + ')');
      if (d.estado === 'dev') aviso('Modo desarrollo: no hay actualizaciones');
      if (d.estado === 'disponible') { btnUpd.classList.add('hay-nueva'); aviso('Descargando versión ' + d.version + '…'); }
      if (d.estado === 'lista') { btnUpd.classList.add('hay-nueva', 'lista'); btnUpd.title = 'Instalar versión ' + d.version + ' (reinicia la app)'; aviso('Versión ' + d.version + ' lista: toca ⟳ para instalar'); }
      if (d.estado === 'error') aviso('Actualización: ' + d.mensaje);
    });
  }

  /* ---------- Arranque ---------- */
  cargar().then(() => {
    pintarBadge();
    pintarHist();
    ir((location.hash || '#catalogo').slice(1));
  });
})();
