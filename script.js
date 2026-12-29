'use strict';
/* =====================================================================
   AGUA NAYELY - script.js
   Aqui esta todo el funcionamiento de la pagina.
   El enlace de la base de datos NO va aqui: va en config.js.
   ===================================================================== */
let D = null, TOKEN = '', VISTA = '', V = null, REP = null, LISTA = {}, ocupado = 0;
const $ = (s, r) => (r || document).querySelector(s), raiz = $('#raiz'), dlg = $('#dlg');
const e = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const s = (n) => (n < 0 ? '\u2212 ' : '') + 'S/ ' + Math.abs(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nu = (n) => Number(n || 0).toLocaleString('en-US');
const TZ = { timeZone: 'America/Lima' };
const fe = (t) => t ? new Date(t).toLocaleDateString('es-PE', { ...TZ, day: 'numeric', month: 'short' }) : '-';
const ho = (t) => new Date(t).toLocaleTimeString('es-PE', { ...TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const iso = (t) => new Date(t).toLocaleDateString('en-CA', TZ);
const MET = { EFECTIVO: 'Efectivo', YAPE: 'Yape', FIADO: 'Fiado' }, MCH = { EFECTIVO: 'g', YAPE: '', FIADO: 'a' };
const op = () => 'o' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
const guarda = { get() { try { return localStorage.getItem('nayely') || ''; } catch (x) { return ''; } }, set(v) { try { v ? localStorage.setItem('nayely', v) : localStorage.removeItem('nayely'); } catch (x) {} } };

/* ---------- comunicaci\u00f3n con la base de datos ---------- */
const URL_BD = (window.CONFIG && CONFIG.API_URL || '').trim();
let SINRED = false;
async function llamar(f, ...a) {
  ocupado++; $('#carga').hidden = false;
  const c = new AbortController(), t = setTimeout(() => c.abort(), ['venta', 'cobro', 'gasto', 'inicio'].includes(a[1]) ? 20000 : 45000);
  try {
    let r;
    try { const x = await fetch(URL_BD, { method: 'POST', body: JSON.stringify({ f, a }), signal: c.signal }); r = JSON.parse(await x.text()); }
    catch (x) { SINRED = true; const y = new Error('Sin conexi\u00f3n con la base de datos. Revisa tu internet e intenta otra vez.'); y.red = true; throw y; }
    SINRED = false;
    if (!r.ok) throw new Error(r.error);
    return r.v;
  } finally { clearTimeout(t); if (!--ocupado) $('#carga').hidden = true; }
}
async function api(accion, d, id) {
  try { return await llamar('api', TOKEN, accion, JSON.stringify(d || {}), id || ''); }
  catch (x) {
    if (x.message === 'SESION') { salir(); throw new Error('Tu sesi\u00f3n termin\u00f3. Ingresa otra vez.'); }
    if (x.message === 'CAMBIAR_CLAVE') { pantallaClave(); }
    throw x;
  }
}
async function guardar(accion, d, id, msg) {
  let r;
  try { r = await api(accion, d, id); }
  catch (x) { if (!x.red || !(D && D.bd >= 3) || !['cobro', 'gasto'].includes(accion)) throw x; sinRed(accion, d, id); pintar(); avisar('Guardado en este equipo. Se enviar\u00e1 al volver la se\u00f1al.'); return {}; }
  if (r.datos) { D = r.datos; ponerCopia(); } pintar(); if (msg) avisar(msg); return r.r; }
let tAv; const AVISO = $('#aviso'); dlg.addEventListener('close', () => document.body.append(AVISO));
function avisar(t, mal) { const a = AVISO; (dlg.open ? dlg : document.body).append(a); a.textContent = t; a.className = mal ? 'mal' : ''; a.hidden = false; clearTimeout(tAv); tAv = setTimeout(() => a.hidden = true, 4500); }
/* copia en el celular, para seguir vendiendo sin se\u00f1al */
const caja = { leer(k, v) { try { return JSON.parse(localStorage.getItem(k)) ?? v; } catch (x) { return v; } }, poner(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch (x) { return false; } } };
let COLA = caja.leer('nayely_cola', []);
const mias = () => D ? COLA.filter((x) => x.u === D.yo.id) : [];
const ponerCola = (l) => { COLA = l; return caja.poner('nayely_cola', l); };
const ponerCopia = () => caja.poner('nayely_datos', { D, t: Date.now() });
async function cargar() {
  try { D = await api('inicio'); ponerCopia(); }
  catch (x) { const c = x.red && caja.leer('nayely_datos', null); if (!c || !TOKEN) throw x; D = c.D; }
  if (!VISTA) VISTA = D.yo.rol === 'ADMIN' ? 'panel' : 'ruta'; pintar(); enviarCola();
}
function encolar(a, d, op, n) {
  if (COLA.some((x) => x.op === op)) return true;
  if (!ponerCola([...COLA, { op, a, u: D.yo.id, d, n, error: '' }])) { COLA.pop(); return false; }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  return true;
}
const TCOLA = { venta: 'Venta', cobro: 'Pago de deuda', gasto: 'Gasto' };
function sinRed(a, d, op) {
  const m = Math.round(Number(d.monto) * 100) / 100, c = a === 'cobro' && cl(d.clienteId), k = D.cuenta;
  if (!(m > 0)) throw new Error('Escribe un monto mayor que cero.');
  if (c && m > c.deuda) throw new Error(c.nombre + ' solo debe ' + s(c.deuda) + '.');
  if (!encolar(a, d, op, { cliente: c ? c.nombre : d.categoria, total: m, fecha: Date.now(), metodo: d.metodo || 'EFECTIVO' })) throw new Error('Este celular no permite guardar sin se\u00f1al.');
  if (c) c.deuda = Math.round((c.deuda - m) * 100) / 100;
  const efe = a === 'gasto' ? -m : d.metodo === 'EFECTIVO' ? m : 0;
  if (k) { if (a === 'gasto') k.gastos += m; else if (efe) k.cobroEfectivo += m; else k.cobroYape += m; k.esperado += efe; } else D.cajaSaldo += efe;
  ponerCopia();
}
function ventaSinRed(v, d) {
  const c = d.clienteId && cl(d.clienteId), ps = activos(D.productos).filter((p) => v.q[p.id]), q = ps.reduce((a, p) => a + v.q[p.id], 0), rec = recV();
  if (q > D.disponible) throw new Error('Solo te quedan ' + D.disponible + ' bidones llenos.');
  if (!c && d.metodo === 'FIADO') throw new Error('Para vender fiado, elige un cliente.');
  if (!c && d.vacios !== rec) throw new Error('Sin cliente registrado debes recibir un vac\u00edo por cada recarga.');
  if (d.metodo === 'FIADO' && D.yo.rol !== 'ADMIN' && c.deuda + d.total > Number(D.conf.fiadoMax || 0)) throw new Error('Supera el l\u00edmite de fiado.');
  const n = { numero: 0, fecha: Date.now(), cliente: c ? c.nombre : 'Cliente de paso', celular: c ? c.celular : '', detalle: ps.map((p) => ({ n: p.nombre, c: v.q[p.id], p: p.precio })), vacios: d.vacios, metodo: d.metodo, total: d.total };
  if (!encolar('venta', d, v.id, n)) throw new Error('Este celular no permite guardar sin se\u00f1al.');
  D.disponible -= q; D.pedidos = D.pedidos.filter((p) => p.id !== d.pedidoId);
  if (c) { c.bidones = Math.max(0, c.bidones + rec - d.vacios); if (d.metodo === 'FIADO') c.deuda += d.total; }
  if (D.cuenta) { const k = D.cuenta; k.vendidos += q; k.llenos -= q; k.enVacios += d.vacios; k[d.metodo.toLowerCase()] += d.total; if (d.metodo === 'EFECTIVO') k.esperado += d.total; }
  ponerCopia(); return n;
}
let enviando = false;
async function enviarCola() {
  if (enviando || !TOKEN || !mias().length) return;
  enviando = true; let ok = 0;
  try {
    for (const x of mias()) {
      try { const r = await api(x.a || 'venta', x.d, x.op); D = r.datos; ponerCopia(); ponerCola(COLA.filter((y) => y.op !== x.op)); ok++; }
      catch (e2) { if (e2.red || !TOKEN) break; x.error = e2.message; ponerCola(COLA); }
    }
  } finally { enviando = false; }
  if (ok && D && !(V && VISTA === 'vender' && !V.nota)) pintar(); else barraCola();
  if (ok) avisar(ok === 1 ? 'Se envi\u00f3 1 registro pendiente' : 'Se enviaron ' + ok + ' registros pendientes');
}
function barraCola() {
  const b = $('#cola'); if (!b) return; const n = mias().length, m = mias().filter((x) => x.error).length;
  b.hidden = !n && !SINRED; b.innerHTML = n ? `<span>${n === 1 ? '1 registro por enviar' : n + ' registros por enviar'}${m ? ', ' + m + ' con problema' : ''}</span>` + bt('Ver', 'verCola', '', 's c') : '<span>Sin se\u00f1al. Puedes seguir trabajando.</span>' + bt('Reintentar', 'refrescar', '', 's c');
}
window.addEventListener('online', () => { SINRED = false; enviarCola(); });
setInterval(() => { if (navigator.onLine) enviarCola(); }, 60000);
function salir() { caja.poner('nayely_datos', null); TOKEN = ''; guarda.set(''); D = null; VISTA = ''; V = null; REP = null; if (dlg.open) dlg.close(); pantallaIngreso(); }

/* ---------- ingreso ---------- */
function marcoIngreso(form) { raiz.innerHTML = `<div class="franja">AGUA OZONIZADA</div><div class="login"><div class="marca"><div class="am">Agua de Mesa</div><div class="logo g">Nayely</div></div>${form}</div>`; }
const clave = (id, l, auto) => `<div><label class="l" for="${id}">${l}</label><div style="display:flex;gap:8px"><input class="in" id="${id}" name="${id}" type="password" autocomplete="${auto}" required><button type="button" class="b s c" data-a="ver" data-i="${id}">Ver</button></div></div>`;
function pantallaIngreso(msg) {
  marcoIngreso(`<form id="fi"><div><h1>Ingresar</h1><p class="mut">Administrador y repartidores</p></div><div><label class="l" for="us">Usuario</label><input class="in" id="us" autocomplete="username" autocapitalize="none" required></div>${clave('cl', 'Contrase\u00f1a', 'current-password')}<div class="er" role="alert" ${msg ? '' : 'hidden'}>${e(msg)}</div><button class="b w">Ingresar</button><p class="ay">Si olvidaste tu contrase\u00f1a, p\u00eddele una nueva al administrador.</p>${botonInstalar()}</form>`);
  $('#fi').onsubmit = async (ev) => {
    ev.preventDefault(); const f = ev.target, b = $('.b.w', f), er = $('.er', f); b.disabled = true; b.textContent = 'Ingresando\u2026'; er.hidden = true;
    try { const r = await llamar('ingresar', $('#us').value, $('#cl').value); TOKEN = r.token; guarda.set(TOKEN); if (r.cambiar) pantallaClave(r.nombre); else await cargar(); }
    catch (x) { if (!f.isConnected) return; er.textContent = x.message; er.hidden = false; b.disabled = false; b.textContent = 'Ingresar'; }
  };
}
/* instalar como aplicativo */
let INSTALAR = null;
const yaInstalada = () => !!window.NayelyApp || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const botonInstalar = () => location.protocol === 'https:' && !yaInstalada() && (INSTALAR || ESCEL) ? bt('Instalar como aplicativo', 'instalar', '', 's w') : '';
window.addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); INSTALAR = ev; const f = $('#fi'); if (f && !$('[data-a=instalar]', f)) f.insertAdjacentHTML('beforeend', botonInstalar()); });
window.addEventListener('appinstalled', () => { INSTALAR = null; document.querySelectorAll('[data-a=instalar]').forEach((b) => b.remove()); });
function pantallaClave(n) {
  marcoIngreso(`<form id="fc"><div><h1>Crea tu contrase\u00f1a</h1><p class="mut">${n ? 'Hola, ' + e(n) + '. ' : ''}Cambia la contrase\u00f1a temporal por una que solo t\u00fa conozcas.</p></div>${clave('ca', 'Contrase\u00f1a temporal', 'current-password')}${clave('cn', 'Contrase\u00f1a nueva', 'new-password')}<p class="ay">8 caracteres como m\u00ednimo.</p><div class="er" role="alert" hidden></div><button class="b w">Guardar y entrar</button></form>`);
  $('#fc').onsubmit = async (ev) => {
    ev.preventDefault(); const f = ev.target, er = $('.er', f), b = $('.b.w', f); b.disabled = true;
    try { const r = await api('cambiarClave', { actual: $('#ca').value, nueva: $('#cn').value }, op()); TOKEN = r.r.token; guarda.set(TOKEN); await cargar(); }
    catch (x) { if (!f.isConnected) return; er.textContent = x.message; er.hidden = false; b.disabled = false; }
  };
}

/* ---------- ventanas con formulario ---------- */
// campo: {k, l, t: texto|num|dinero|sel|clave|fecha|area, v, op:[[valor,texto]], ay, req}
function formulario(titulo, campos, boton, enviar, extra) {
  const id = op();
  const c = campos.map((f) => {
    const a = `id="f_${f.k}" name="${f.k}" class="in" ${f.req ? 'required' : ''}`;
    const i = f.t === 'sel' ? `<select ${a}>${f.op.map((o) => `<option value="${e(o[0])}" ${String(o[0]) === String(f.v ?? '') ? 'selected' : ''}>${e(o[1])}</option>`).join('')}</select>`
      : f.t === 'num' || f.t === 'dinero' ? `<input ${a} type="number" min="0" step="${f.t === 'num' ? 1 : '0.01'}" inputmode="${f.t === 'num' ? 'numeric' : 'decimal'}" value="${e(f.v ?? '')}">`
        : f.t === 'clave' ? `<div style="display:flex;gap:8px"><input ${a} type="text" autocomplete="off" minlength="8" value=""><button type="button" class="b s c" data-a="generar" data-i="f_${f.k}">Generar</button></div>`
          : `<input ${a} type="${f.t === 'fecha' ? 'date' : 'text'}" value="${e(f.v ?? '')}" autocomplete="off">`;
    return `<div data-c="${f.k}"><label class="l" for="f_${f.k}">${f.l}</label>${i}${f.ay ? `<div class="ay">${f.ay}</div>` : ''}</div>`;
  }).join('');
  dlg.className = '';
  dlg.innerHTML = `<form><h2>${e(titulo)}</h2>${extra || ''}${c}<div class="er" role="alert" hidden></div><div class="bs" style="justify-content:flex-end"><button type="button" class="b s" data-a="cerrar">Cancelar</button><button class="b">${e(boton)}</button></div></form>`;
  const f = $('form', dlg);
  f.onsubmit = async (ev) => {
    ev.preventDefault(); const b = $('.b:not([type])', f), er = $('.er', f); b.disabled = true; er.hidden = true;
    try { await enviar(Object.fromEntries(new FormData(f)), id); if (f.isConnected) dlg.close(); }
    catch (x) { if (!f.isConnected) { avisar(x.message, 1); return; } er.textContent = x.message; er.hidden = false; b.disabled = false; }
  };
  if (!dlg.open) dlg.showModal();
}
const simple = (t, c, b, accion, base, msg, extra) => formulario(t, c, b, (d, id) => guardar(accion, { ...base, ...d }, id, msg || 'Guardado'), extra);
function ventana(html, ancha) { dlg.className = ancha ? 'an' : ''; dlg.innerHTML = `<div class="cu2">${html}</div>`; if (!dlg.open) dlg.showModal(); }
function confirmar(t, txt, boton, accion, d, msg) { formulario(t, [], boton, (x, id) => guardar(accion, d, id, msg), `<p>${e(txt)}</p>`); }

/* ---------- utilidades de datos ---------- */
const us = (id) => (D.usuarios || []).find((x) => x.id === id), cl = (id) => D.clientes.find((x) => x.id === id);
const activos = (l) => l.filter((x) => x.activo === 'SI');
const reps = () => activos(D.usuarios).filter((x) => x.rol === 'REPARTIDOR');
const tabla = (cab, filas, vacio) => filas.length ? `<div class="tw"><table><thead><tr>${cab.map((c) => `<th scope="col" class="${c[1] || ''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${filas.map((f) => '<tr>' + f.map((x, i) => i ? `<td class="${cab[i][1] || ''}">${x}</td>` : `<th scope="row">${x}</th>`).join('') + '</tr>').join('')}</tbody></table></div>` : `<div class="vacio">${vacio}</div>`;
const kv = (a, b, lar) => `<div class="kv${lar ? ' lar' : ''}"><span>${a}</span><b>${b}</b></div>`;
const bt = (t, a, i, c) => `<button type="button" class="b ${c || ''}" data-a="${a}" data-i="${e(i ?? '')}">${t}</button>`;
const ch = (t, c) => `<span class="ch ${c || ''}">${t}</span>`;
const K = (t, h, c) => `<section class="k ${c || ''}">${t ? `<h2>${t}</h2>` : ''}${h}</section>`;
const tit = (t, b) => `<div class="tit"><h1>${t}</h1><div class="bs">${b || ''}</div></div>`;
const anul = (v) => ch('Anulada', 'r') + `<div class="mut" style="font-size:13px;margin-top:3px">${e(v.motivo) || 'Sin motivo registrado'}</div>`;
const prestados = (n) => n === 1 ? '1 bid\u00f3n prestado' : nu(n) + ' bidones prestados';

/* ---------- pintar ---------- */
const MENU = [['panel', 'Panel'], ['vender', 'Vender'], ['pedidos', 'Pedidos'], ['clientes', 'Clientes'], ['inventario', 'Inventario'], ['caja', 'Caja'], ['repartidores', 'Repartidores'], ['reportes', 'Reportes'], ['ajustes', 'Ajustes']];
function pintar() {
  if (!D) return;
  const adm = D.yo.rol === 'ADMIN';
  if (adm) raiz.innerHTML = `<header class="top"><div class="logo">Nayely</div><nav class="m">${MENU.map((m) => `<button type="button" data-a="ir" data-i="${m[0]}" ${VISTA === m[0] ? 'aria-current="page"' : ''}>${m[1]}</button>`).join('')}</nav><span>${e(D.yo.nombre)}</span><button type="button" class="sal" data-a="salir">Cerrar sesi\u00f3n</button></header><div id="cola" class="cola" hidden></div><main>${ADMV[VISTA]()}</main>`;
  else raiz.innerHTML = `<header class="atop"><div><h1>${{ ruta: 'Hola, ' + e(D.yo.nombre), vender: 'Registrar venta', clientes: 'Clientes', micaja: 'Mi caja' }[VISTA]}</h1><div>${e(D.yo.ruta)}</div></div><button type="button" class="sal" data-a="salir">Salir</button></header><div id="cola" class="cola" hidden></div><main class="app">${APPV[VISTA]()}</main><nav class="abajo">${[['ruta', 'Ruta'], ['vender', 'Vender'], ['clientes', 'Clientes'], ['micaja', 'Mi caja']].map((m) => `<button type="button" data-a="ir" data-i="${m[0]}" ${VISTA === m[0] ? 'aria-current="page"' : ''}>${m[1]}</button>`).join('')}</nav>`;
  barraCola();
  const act = $('nav.m [aria-current]'); if (act) act.parentNode.scrollLeft = act.offsetLeft - act.parentNode.offsetLeft - 40;
  document.querySelectorAll('[data-busca]').forEach((i) => { i.value = LISTA[i.dataset.busca] || ''; filtrar(i); });
}
function filtrar(i) {
  const q = i.value.trim().toLowerCase(); LISTA[i.dataset.busca] = i.value;
  document.querySelectorAll(`[data-en="${i.dataset.busca}"]`).forEach((x) => { const f = x.closest('tr') || x; f.hidden = !!q && !x.dataset.t.includes(q); });
}
const buscable = (g, c) => `data-en="${g}" data-t="${e((c.nombre + ' ' + c.celular + ' ' + c.sector + ' ' + c.direccion).toLowerCase())}"`;
const buscador = (g) => `<input class="in" data-busca="${g}" aria-label="Buscar cliente" placeholder="Buscar por nombre, celular o sector">`;

/* ---------- vistas del administrador ---------- */
const ADMV = {
  panel() {
    const hoy = D.ventas.filter((v) => v.estado === 'OK' && v.fecha >= D.hoy), q = (l) => l.reduce((a, v) => a + v.recargas + v.envases, 0), t = (l) => l.reduce((a, v) => a + v.total, 0);
    const m = (k) => t(hoy.filter((v) => v.metodo === k)), n = q(hoy), meta = Number(D.conf.metaDiaria || 0);
    const dias = Array.from({ length: 7 }, (x, i) => { const a = D.hoy - (6 - i) * 864e5; return { a, n: q(D.ventas.filter((v) => v.estado === 'OK' && v.fecha >= a && v.fecha < a + 864e5)) }; }), mx = Math.max(1, ...dias.map((d) => d.n));
    const pasos = [['Registra tus bidones', D.inv.total > 0, 'inventario'], ['Pon tus productos y precios', activos(D.productos).length > 0, 'inventario'], ['Registra tus insumos (tapas, precintos, etiquetas)', D.insumos.length > 0, 'inventario'], ['Agrega tus clientes', D.clientes.length > 0, 'clientes'], ['Crea las cuentas de tus repartidores', D.usuarios.length > 1, 'repartidores']];
    const falta = pasos.filter((p) => !p[1]).length;
    const av = [];
    if (D.pedidos.filter((p) => !p.asignado).length) av.push([D.pedidos.filter((p) => !p.asignado).length + ' pedidos sin repartidor', 'pedidos']);
    D.insumos.filter((i) => i.activo === 'SI' && i.stock <= i.minimo).forEach((i) => av.push([`${e(i.nombre)}: quedan ${nu(i.stock)}`, 'inventario']));
    D.mantenimiento.filter((x) => x.activo === 'SI').forEach((x) => { const d = faltan(x); if (d <= 7) av.push([`${e(x.equipo)}: ${d < 0 ? 'cambio atrasado' : d === 0 ? 'cambio hoy' : 'cambio en ' + d + ' d\u00edas'}`, 'inventario']); });
    const deuda = D.clientes.reduce((a, c) => a + c.deuda, 0); if (deuda) av.push(['Te deben ' + s(deuda) + ' en total', 'clientes']);
    if (D.inv.faltantes) av.push([nu(D.inv.faltantes) + ' bidones perdidos en liquidaciones', 'inventario']);
    return tit(new Date(D.hoy + 432e5).toLocaleDateString('es-PE', { ...TZ, weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase()), bt('Registrar gasto', 'gasto', '', 's') + bt('Nueva venta', 'ir', 'vender'))
      + (falta ? K('Empieza desde cero: te faltan ' + falta + ' pasos', '<div>' + pasos.map((p, i) => `<div class="paso"><span>${i + 1}. ${p[0]}</span>${p[1] ? ch('Listo', 'g') : bt('Empezar', 'ir', p[2], 's c')}</div>`).join('') + '</div>', 'todo') : '')
      + `<div class="fila">${K('', `<div class="big">${nu(n)} ${n === 1 ? 'bid\u00f3n' : 'bidones'}</div><p class="mut" style="font-size:17px">vendidos hoy.${meta ? (n >= meta ? ' Llegaste a la meta de ' + nu(meta) + '.' : ' Faltan ' + nu(meta - n) + ' para la meta de ' + nu(meta) + '.') : ''}</p><div class="kv"><span>Venta del d\u00eda</span><b style="font-size:24px">${s(t(hoy))}</b></div><div class="barra" style="height:18px">${[['EFECTIVO', '#1c8a3f'], ['YAPE', '#1f2a7c'], ['FIADO', '#f2a22c']].map((x) => `<div style="flex:${m(x[0])} 1 0;background:${x[1]}"></div>`).join('')}</div><div class="bs"><span><i class="cu" style="background:#1c8a3f"></i>Efectivo <b>${s(m('EFECTIVO'))}</b></span><span><i class="cu" style="background:#1f2a7c"></i>Yape <b>${s(m('YAPE'))}</b></span><span><i class="cu" style="background:#f2a22c"></i>Fiado <b>${s(m('FIADO'))}</b></span></div>`, 'x2')}${K('Bidones vendidos, \u00faltimos 7 d\u00edas', `<div class="dias">${dias.map((d, i) => `<div>${d.n}<i style="height:${Math.round(d.n / mx * 140) + 3}px;${i === 6 ? 'background:#0b6fc2' : ''}"></i>${i === 6 ? 'Hoy' : new Date(d.a + 432e5).toLocaleDateString('es-PE', { ...TZ, weekday: 'short' }).replace('.', '')}</div>`).join('')}</div>`, 'x1')}</div>`
      + `<div class="fila">${K('Ventas de hoy', tabla([['N\u00b0'], ['Hora'], ['Cliente'], ['Vendi\u00f3'], ['Bidones', 'n'], ['Pago'], ['Total', 'n'], ['']], D.ventas.filter((v) => v.fecha >= D.hoy).map((v) => [v.numero, ho(v.fecha), e(v.cliente), e((us(v.usuario) || {}).nombre), v.recargas + v.envases, v.estado === 'OK' ? ch(MET[v.metodo], MCH[v.metodo]) : anul(v), s(v.total), `<div class="bs" style="flex-wrap:nowrap">${btOjo(v)}${v.estado === 'OK' ? bt('Anular', 'anular', v.id, 'r c') : ''}</div>`]), 'Todav\u00eda no hay ventas hoy.'), 'x2')}${K('Por atender', av.length ? '<div>' + av.map((a) => `<div class="paso"><b>${a[0]}</b>${bt('Ver', 'ir', a[1], 's c')}</div>`).join('') + '</div>' : '<div class="vacio">No tienes pendientes.</div>', 'x1')}</div>`;
  },
  vender() { return tit('Nueva venta') + `<div class="col">${vistaVender()}</div>`; },
  pedidos() {
    const o = [['', 'Sin repartidor'], ...activos(D.usuarios).map((u) => [u.id, u.nombre])];
    return tit('Pedidos', bt('Nuevo pedido', 'pedido')) + K('Pendientes', tabla([['Cliente'], ['Sector'], ['Bidones', 'n'], ['Nota'], ['Lleg\u00f3'], ['Reparte'], ['']], D.pedidos.map((p) => [e(p.cliente), e(p.sector), nu(p.cantidad), e(p.nota), fe(p.fecha) + ', ' + ho(p.fecha), `<select class="in" style="min-width:170px" aria-label="Repartidor para ${e(p.cliente)}" data-ch="asignar" data-i="${p.id}">${o.map((x) => `<option value="${x[0]}" ${x[0] === p.asignado ? 'selected' : ''}>${e(x[1])}</option>`).join('')}</select>`, `<div class="bs" style="flex-wrap:nowrap">${bt('Entregar', 'entregar', p.id, 'c')}${bt('Cancelar', 'cancelarPedido', p.id, 'r c')}</div>`]), 'No hay pedidos pendientes. Cuando te escriban o llamen, usa "Nuevo pedido".'), 'todo');
  },
  clientes() {
    const l = [...D.clientes].sort((a, b) => a.nombre.localeCompare(b.nombre));
    return tit('Clientes', bt('Nuevo cliente', 'cliente')) + K('', (l.length ? buscador('cli') : '') + `<div class="bs">${ch(nu(l.length) + ' clientes')}${ch('Deben ' + s(l.reduce((a, c) => a + c.deuda, 0)), 'a')}${ch(prestados(l.reduce((a, c) => a + c.bidones, 0)))}</div>` + tabla([['Cliente'], ['Sector'], ['Prestados', 'n'], ['\u00daltima compra', 'n'], ['Deuda', 'n'], ['']], l.map((c) => [`<div ${buscable('cli', c)}>${e(c.nombre)}${c.activo === 'SI' ? '' : ' ' + ch('Inactivo', 'r')}<div class="mut" style="font-weight:500">${e(c.celular)}</div></div>`, e(c.sector), nu(c.bidones), fe(c.ultimaCompra), c.deuda ? `<b>${s(c.deuda)}</b>` : s(0), bt('Abrir', 'ficha', c.id, 's c')]), 'Todav\u00eda no tienes clientes. Agrega el primero con "Nuevo cliente".'), 'todo');
  },
  inventario() {
    const i = D.inv, g = [['Llenos en planta', i.llenos, '#0b6fc2'], ['Vac\u00edos en planta', i.vacios, '#8fc4ee'], ['En reparto', i.reparto, '#1c8a3f'], ['Prestados a clientes', i.clientes, '#1f2a7c'], ['Da\u00f1ados', i.danados, '#f2a22c']];
    return tit('Inventario', bt('Ver movimientos', 'movs', '', 's') + bt('Conteo f\u00edsico', 'conteo', '', 's'))
      + K(i.total ? 'Tienes ' + nu(i.total) + ' bidones' : 'Registra tus bidones', (i.total ? `<div class="barra">${g.map((x) => `<div style="flex:${x[1]} 1 0;background:${x[2]}"></div>`).join('')}</div>` : '<p class="mut">Cuenta los bidones que tienes en la planta y reg\u00edstralos con "Agregar bidones". Los que ya tienen tus clientes se registran al crear cada cliente.</p>')
        + `<div class="est">${g.map((x) => `<div><strong>${nu(x[1])}</strong><i class="cu" style="background:${x[2]}"></i>${x[0]}</div>`).join('')}</div><div class="bs">${bt('Agregar bidones', 'bidones')}${bt('Registrar llenado', 'llenado', '', 's')}${bt('Cargar a repartidor', 'carga', '', 's')}${bt('Da\u00f1ados y bajas', 'danados', '', 's')}</div>`, 'todo')
      + `<div class="fila">${K('Productos y precios', tabla([['Producto'], ['Tipo'], ['Precio', 'n'], ['']], D.productos.map((p) => [e(p.nombre) + (p.activo === 'SI' ? '' : ' ' + ch('Oculto', 'r')), p.tipo === 'RECARGA' ? 'Recarga' : 'Con envase', s(p.precio), bt('Editar', 'producto', p.id, 's c')]), 'Agrega lo que vendes y a qu\u00e9 precio. Por ejemplo, la recarga de 20 L.') + `<div>${bt('Agregar producto', 'producto')}</div>`)}${K('Insumos', tabla([['Insumo'], ['Quedan', 'n'], ['Estado'], ['']], D.insumos.map((x) => [e(x.nombre), nu(x.stock) + ' ' + e(x.unidad), x.activo !== 'SI' ? ch('Oculto', 'r') : x.stock <= x.minimo ? ch('Comprar', 'r') : ch('Suficiente', 'g'), `<div class="bs" style="flex-wrap:nowrap">${bt('Comprar', 'comprar', x.id, 'c')}${bt('Editar', 'insumo', x.id, 's c')}</div>`]), 'Agrega tapas, precintos, etiquetas y lo que uses para llenar.') + `<div>${bt('Agregar insumo', 'insumo')}</div>`)}</div>`
      + K('Mantenimiento de la planta', tabla([['Equipo'], ['\u00daltimo cambio'], ['Pr\u00f3ximo cambio'], ['Estado'], ['']], D.mantenimiento.map((x) => { const d = faltan(x); return [e(x.equipo), fe(x.ultimo), fe(x.ultimo + x.cadaDias * 864e5), x.activo !== 'SI' ? ch('Oculto', 'r') : d < 0 ? ch('Atrasado', 'r') : d <= 7 ? ch(d ? 'Faltan ' + d + ' d\u00edas' : 'Es hoy', 'a') : ch('Al d\u00eda', 'g'), `<div class="bs" style="flex-wrap:nowrap">${bt('Ya lo cambi\u00e9', 'cambiado', x.id, 'c')}${bt('Editar', 'equipo', x.id, 's c')}</div>`]; }), 'Agrega tus filtros, la luz UV y el ozonizador para que el sistema te avise cu\u00e1ndo cambiarlos.') + `<div>${bt('Agregar equipo', 'equipo')}</div>`, 'todo');
  },
  caja() {
    const l = D.usuarios.filter((u) => u.rol !== 'ADMIN' && (u.activo === 'SI' || pendiente(u.cuenta)));
    return tit('Caja', bt('Registrar gasto', 'gasto', '', 's') + bt('Ingreso o retiro', 'cajaman', '', 's'))
      + `<div class="fila">${K('Efectivo en caja', `<div class="big">${s(D.cajaSaldo)}</div><p class="mut">Se suma cuando vendes en efectivo como administrador o cuando un repartidor entrega su dinero.</p>`, 'x1')}${K('Lo que debe entregar cada uno', tabla([['Nombre'], ['Vendi\u00f3', 'n'], ['Llenos', 'n'], ['Vac\u00edos', 'n'], ['Dinero', 'n'], ['']], l.map((u) => [e(u.nombre), nu(u.cuenta.vendidos), nu(u.cuenta.llenos), nu(u.cuenta.enVacios), s(u.cuenta.esperado), bt('Liquidar', 'liquidar', u.id, 'c')]), 'Aqu\u00ed ver\u00e1s a tus repartidores cuando crees sus cuentas.'), 'x2')}</div>`
      + `<div class="fila">${K('Movimientos de caja, \u00faltimos 7 d\u00edas', tabla([['Detalle'], ['Fecha'], ['Monto', 'n']], D.caja.map((c) => [detalleCaja(c), fe(c.fecha) + ', ' + ho(c.fecha), s(c.monto)]), 'Sin movimientos todav\u00eda.'))}${K('Liquidaciones, \u00faltimos 30 d\u00edas', tabla([['Nombre'], ['Fecha'], ['Entreg\u00f3', 'n'], ['Diferencia', 'n'], ['Bidones']], D.liquidaciones.map((q) => { const f = q.llenosEsperados + q.vaciosEsperados - q.llenos - q.vacios; return [e((us(q.usuario) || {}).nombre), fe(q.fecha) + ', ' + ho(q.fecha), s(q.entregado), q.diferencia ? ch(s(q.diferencia), q.diferencia < 0 ? 'r' : 'a') : ch('Cuadra', 'g'), f > 0 ? ch('Faltan ' + f, 'r') : f < 0 ? ch('Sobran ' + -f, 'a') : ch('Cuadran', 'g')]; }), 'Todav\u00eda no hay liquidaciones.'))}</div>`;
  },
  repartidores() {
    return tit('Repartidores', bt('Crear usuario', 'usuario')) + K('Cuentas', tabla([['Nombre'], ['Usuario'], ['Tipo'], ['Comisi\u00f3n', 'n'], ['Estado'], ['']], D.usuarios.filter((u) => u.rol !== 'ADMIN').map((u) => [`${e(u.nombre)}<div class="mut" style="font-weight:500">${e(u.ruta)}${u.celular ? ', ' + e(u.celular) : ''}</div>`, e(u.usuario), u.rol === 'PLANTA' ? 'Venta en planta' : 'Repartidor', s(u.comision), u.activo === 'SI' ? ch('Activo', 'g') : ch('Bloqueado', 'r'), `<div class="bs" style="flex-wrap:nowrap">${bt('Editar', 'usuario', u.id, 's c')}${bt('Nueva contrase\u00f1a', 'nuevaClave', u.id, 's c')}${bt(u.activo === 'SI' ? 'Bloquear' : 'Activar', 'bloquear', u.id, u.activo === 'SI' ? 'r c' : 's c')}</div>`]), 'Crea la cuenta de tu primer repartidor. Con su usuario y contrase\u00f1a entrar\u00e1 desde su celular.') + '<p class="ay">Cada persona cambia la contrase\u00f1a la primera vez que ingresa. Si bloqueas una cuenta, sus ventas se conservan.</p>', 'todo');
  },
  reportes() {
    const r = REP, h = iso(Date.now());
    const f = `<form id="frep" class="bs" style="align-items:end"><div><label class="l" for="r1">Desde</label><input class="in" type="date" id="r1" value="${r ? r.desde : h.slice(0, 8) + '01'}" required></div><div><label class="l" for="r2">Hasta</label><input class="in" type="date" id="r2" value="${r ? r.hasta : h}" required></div><button class="b">Ver reporte</button>${r ? bt('Descargar Excel', 'excel', '', 's') + bt('Imprimir o PDF', 'imprimir', '', 's') : ''}</form>`;
    if (!r) return tit('Reportes') + K('', f, 'todo');
    const barras = (o, fx) => { const l = Object.entries(o).filter((x) => x[1]).sort((a, b) => b[1] - a[1]), mx = Math.max(1, ...l.map((x) => x[1])); return l.length ? l.map((x) => `<div class="hb"><span>${e(x[0])}</span><i style="width:${x[1] / mx * 100}%"></i><b>${fx(x[1])}</b></div>`).join('') : '<div class="vacio">Sin datos en estas fechas.</div>'; };
    return tit('Reportes') + K('', f, 'todo') + `<div class="imp" style="display:flex;flex-direction:column;gap:22px"><div class="fila">${K('Ventas menos gastos', `<div class="big">${s(r.resultado)}</div><p class="mut">Con ${nu(r.bidones)} bidones vendidos. Incluye lo vendido al fiado.</p><div>${kv('Ventas', s(r.ventas))}${kv('Gastos registrados', s(-r.gastos))}${kv('Deudas que te pagaron', s(r.cobrado))}</div>`)}${K('En qu\u00e9 se gast\u00f3', barras(r.categorias, s))}</div><div class="fila">${K('C\u00f3mo te pagaron', barras(Object.fromEntries(Object.entries(r.metodos).map((x) => [MET[x[0]], x[1]])), s))}${K('Bidones por sector', barras(r.sectores, nu))}</div>${K('Por vendedor', tabla([['Nombre'], ['Bidones', 'n'], ['Venta', 'n'], ['Comisi\u00f3n ganada', 'n']], Object.entries(r.vendedores).map((x) => [e(x[0]), nu(x[1].bidones), s(x[1].total), s(x[1].comision)]), 'Sin ventas en estas fechas.') + '<p class="ay">Cuando pagues una comisi\u00f3n, reg\u00edstrala como gasto para que se descuente del resultado.</p>', 'todo')}${K('Ventas anuladas', tabla([['N\u00b0'], ['Fecha'], ['Vendi\u00f3'], ['Cliente'], ['Motivo'], ['Anul\u00f3'], ['Total', 'n']], r.lista.filter((v) => v.estado !== 'OK').map((v) => [v.numero, fe(v.fecha) + ', ' + ho(v.fecha), e(v.vendedor), e(v.cliente), e(v.motivo) || 'Sin motivo registrado', e(v.anulo) || '-', s(v.total)]), 'No hay ventas anuladas en estas fechas.'), 'todo')}</div>`;
  },
  ajustes() {
    const c = D.conf;
    return tit('Ajustes') + `<div class="fila">${K('Datos del negocio', `<div>${kv('Nombre', e(c.negocio), 1)}${kv('RUC', e(c.ruc) || '-', 1)}${kv('Registro sanitario', e(c.registro) || '-', 1)}${kv('Direcci\u00f3n', e(c.direccion) || '-', 1)}${kv('Tel\u00e9fono', e(c.telefono) || '-', 1)}${kv('Meta diaria', nu(c.metaDiaria) + ' bidones')}${kv('L\u00edmite de fiado por cliente', Number(c.fiadoMax) ? s(c.fiadoMax) : 'Repartidores no pueden fiar', 1)}${kv('Repartidores agregan clientes', c.repClientes === 'SI' ? 'S\u00ed' : 'No')}</div><div>${bt('Editar', 'conf')}</div>`)}${K('Tu QR de Yape', (c.qr ? `<img src="${e(c.qr)}" alt="QR de Yape" style="width:220px;max-width:100%;align-self:center;border-radius:10px">` : '<div class="vacio">Sube la foto de tu QR para que tus repartidores lo muestren al cobrar.</div>') + '<label class="l" for="qr">Elegir imagen del QR</label><input id="qr" type="file" accept="image/*">')}${K('Tu contrase\u00f1a', `<p class="mut">Usuario: <b>${e(D.yo.usuario)}</b></p><div>${bt('Cambiar contrase\u00f1a', 'miClave', '', 's')}</div>${botonInstalar()}`)}</div>`;
  }
};
const TCAJA = { VENTA: ['Venta', 'g'], COBRO: ['Pago de deuda', 'g'], GASTO: ['Gasto', 'a'], INGRESO: ['Ingreso', 'g'], RETIRO: ['Retiro', 'a'] };
function detalleCaja(c) {
  const t = c.tipo.startsWith('ANULA') ? ['Venta anulada', 'r'] : c.tipo.startsWith('LIQUIDA') ? ['Liquidaci\u00f3n', ''] : TCAJA[c.tipo] || [c.tipo, ''], v = c.tipo === 'VENTA' && D.ventas.find((x) => x.id === c.ref && x.estado !== 'OK');
  const [a, m] = c.detalle.split('. Motivo: ');
  return `${e(a)}<div style="margin-top:3px">${ch(t[0], t[1])}${v ? ' ' + ch('Se anul\u00f3 despu\u00e9s', 'r') : ''}</div>${t[1] === 'r' ? `<div class="mut" style="font-weight:500;margin-top:3px">Motivo: ${e(m) || 'no registrado'}</div>` : ''}`;
}
const faltan = (x) => Math.round((x.ultimo + x.cadaDias * 864e5 - D.hoy) / 864e5 - .5);
const pendiente = (c) => c.vendidos || c.llenos || c.enVacios || c.esperado || c.cobroYape;

/* ---------- venta (todos) ---------- */
function nuevaVenta(cli, ped) { V = { cli: cli || '', ped: ped || '', q: {}, vac: 0, toc: false, met: 'EFECTIVO', paga: '', id: op(), nota: null, env: false }; const r = activos(D.productos).filter((p) => p.tipo === 'RECARGA'); const p = ped && D.pedidos.find((x) => x.id === ped); if (p && r.length === 1) { V.q[r[0].id] = V.vac = p.cantidad; } }
const totV = () => activos(D.productos).reduce((a, p) => a + p.precio * (V.q[p.id] || 0), 0), recV = () => activos(D.productos).filter((p) => p.tipo === 'RECARGA').reduce((a, p) => a + (V.q[p.id] || 0), 0);
const step = (t, k, v) => `<div class="st"><span>${t}</span><div><button type="button" data-a="menos" data-i="${k}" aria-label="Quitar uno">\u2212</button><input type="number" min="0" inputmode="numeric" data-ch="cant" data-i="${k}" value="${v}" aria-label="Cantidad"><button type="button" data-a="mas" data-i="${k}" aria-label="Agregar uno">+</button></div></div>`;
/* con cuanto paga y cuanto vuelto se da (solo efectivo) */
const cent = (n) => Math.round((Number(n) || 0) * 100);
const faltaPago = (t) => V.met === 'EFECTIVO' && V.paga !== '' && cent(V.paga) < cent(t);
function textoVuelto(t) {
  if (V.paga === '') return ['', 'Escribe con cu\u00e1nto paga. Si paga exacto, d\u00e9jalo vac\u00edo.', ''];
  const d = cent(V.paga) - cent(t);
  return d < 0 ? ['r', 'Falta', s(-d / 100)] : d ? ['g', 'Vuelto que debes dar', s(d / 100)] : ['g', 'Paga exacto, sin vuelto', ''];
}
const htmlVuelto = (t) => { const v = textoVuelto(t); return `<div class="ch ${v[0]}" style="display:flex;justify-content:space-between;align-items:center;gap:12px;white-space:normal;padding:12px 14px;font-size:15px"><span>${v[1]}</span>${v[2] ? `<b style="font-size:28px;white-space:nowrap">${v[2]}</b>` : ''}</div>`; };
const cajaVuelto = (t) => `<div><label class="l" for="paga">\u00bfCon cu\u00e1nto paga el cliente? (S/)</label><input class="in" id="paga" type="number" min="0" step="0.10" inputmode="decimal" value="${e(V.paga)}" style="font-size:22px;font-weight:800"></div><div class="bs">${[10, 20, 50, 100, 200].filter((b) => b >= t).slice(0, 4).map((b) => bt('S/ ' + b, 'billete', b, 's c')).join('')}${bt('Exacto', 'billete', t.toFixed(2), 's c')}</div><div id="vuelto" role="status">${htmlVuelto(t)}</div>`;
function verVuelto() { const t = totV(), c = $('#vuelto'), b = $('[data-a=confirmar]'); if (c) c.innerHTML = htmlVuelto(t); if (b) b.disabled = !t || V.env || faltaPago(t); }
function vistaVender() {
  if (!V) nuevaVenta();
  if (V.nota) return vistaNota(V.nota);
  const ps = activos(D.productos), c = V.cli && cl(V.cli), rec = recV(), dif = rec - V.vac, t = totV();
  if (!ps.length) return K('', `<div class="vacio">${D.yo.rol === 'ADMIN' ? 'Primero agrega tus productos y precios en Inventario.' : 'El administrador todav\u00eda no registr\u00f3 los precios.'}</div>` + (D.yo.rol === 'ADMIN' ? bt('Ir a Inventario', 'ir', 'inventario') : ''));
  return K('', `<div class="st"><div style="display:block"><span class="mut">Cliente</span><div style="font-size:19px;font-weight:800">${c ? e(c.nombre) : 'Cliente de paso'}</div>${c && c.deuda ? ch('Debe ' + s(c.deuda), 'a') : ''}</div>${bt('Cambiar', 'elegir', '', 's c')}</div>`)
    + K('', ps.map((p) => step(`${e(p.nombre)}<br><span class="mut">${s(p.precio)}</span>`, p.id, V.q[p.id] || 0)).join('') + step('Vac\u00edos que recibes', 'vac', V.vac) + `<div class="ch ${dif ? 'a' : 'g'}" style="white-space:normal;padding:9px 12px">${dif > 0 ? 'Quedan prestados: ' + dif : dif < 0 ? 'Devuelve ' + -dif + ' de m\u00e1s' : 'Sin bidones prestados en esta venta'}</div><span class="mut">Llenos disponibles: <b>${nu(D.disponible)}</b></span>`)
    + `<div class="seg" role="group" aria-label="Forma de pago">${Object.keys(MET).map((m) => `<button type="button" data-a="metodo" data-i="${m}" aria-pressed="${V.met === m}">${MET[m]}</button>`).join('')}</div>`
    + K('', `${V.met === 'YAPE' ? (D.conf.qr ? `<img src="${e(D.conf.qr)}" alt="QR de Yape" style="width:220px;max-width:100%;align-self:center">` : '<div class="vacio">Falta subir tu QR de Yape en Ajustes.</div>') + '<p class="mut" style="text-align:center">Confirma la venta cuando veas que el pago lleg\u00f3.</p>' : ''}<div class="st"><span style="font-size:18px">Total</span><b style="font-size:32px">${s(t)}</b></div>${V.met === 'EFECTIVO' && t ? cajaVuelto(t) : ''}<button type="button" class="b w" data-a="confirmar" ${t && !V.env && !faltaPago(t) ? '' : 'disabled'}>${V.env ? 'Guardando\u2026' : 'Confirmar venta'}</button>`);
}
let NOTA = null;
const OJO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-4px;margin-right:6px"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const btOjo = (v) => `<button type="button" class="b s c" data-a="verNota" data-i="${e(v.id)}" title="Ver nota y volver a enviar" aria-label="Ver nota de venta N\u00b0 ${v.numero}" style="padding:0 11px">${OJO.replace(';margin-right:6px', '')}</button>`;
const btNota = (v) => `<button type="button" class="b s c" data-a="verNota" data-i="${e(v.id)}" aria-label="Ver nota de venta N\u00b0 ${v.numero}" style="white-space:nowrap">${OJO}Ver nota</button>`;
let VIEJAS = {};
function notaDe(v) {
  const c = v.clienteId && cl(v.clienteId); let d = []; try { d = JSON.parse(v.detalle); } catch (x) { /* sin detalle */ }
  return { numero: v.numero, fecha: v.fecha, cliente: v.cliente, celular: c ? c.celular : '', detalle: d, vacios: v.vacios, metodo: v.metodo, total: v.total, anulada: v.estado !== 'OK' };
}
function vistaNota(n, enVentana) {
  NOTA = n;
  const f = (a, b) => `<div class="st"><span style="font-weight:500">${a}</span><b>${b}</b></div>`;
  return K('', `<div style="text-align:center"><div class="logo" style="font-size:40px;line-height:1.5;padding-bottom:14px;color:#0b6fc2">Nayely</div><b>Nota de venta ${n.numero ? 'N\u00b0 ' + String(n.numero).padStart(6, '0') : ''}</b>${n.anulada ? '<div>' + ch('ANULADA', 'r') + '</div>' : ''}<div class="mut">${fe(n.fecha)}, ${ho(n.fecha)}</div>${pieNota().map((x) => `<div class="mut" style="font-size:13px">${e(x)}</div>`).join('')}</div><hr style="width:100%;border:0;border-top:2px dashed #a9c4db;margin:0">${f('Cliente', e(n.cliente))}${n.detalle.map((x) => f(`${x.c} \u00d7 ${e(x.n)}`, s(x.c * x.p))).join('')}${f('Vac\u00edos recibidos', n.vacios)}${f('Pago', MET[n.metodo])}<hr style="width:100%;border:0;border-top:2px dashed #a9c4db;margin:0"><div class="st"><span style="font-size:18px">Total</span><b style="font-size:32px">${s(n.total)}</b></div>${n.paga ? f('Pag\u00f3 con', s(n.paga)) + `<div class="st"><span style="font-size:18px">Vuelto</span><b style="font-size:26px;color:#14602b">${s(n.vuelto)}</b></div>` : ''}${n.numero ? '' : ch('Guardada en este celular, se enviar\u00e1 al volver la se\u00f1al', 'a').replace('class="ch a"', 'class="ch a" style="white-space:normal;text-align:center"')}<div class="mut" style="text-align:center;font-size:13px">Documento interno. No reemplaza a la boleta o factura.</div>`)
    + K('', `<div><label class="l" for="notacel">Celular del cliente</label><input class="in" id="notacel" type="tel" inputmode="numeric" placeholder="9 d\u00edgitos" value="${e(n.celular)}">${ESCEL ? '' : '<div class="ay">Se abrir\u00e1 su chat. Pega la imagen con Ctrl + V y env\u00edala.</div>'}</div>${APP ? bt('Enviar imagen al chat de este n\u00famero', 'imagen', '', 'w') + bt('Enviar solo el texto', 'textoWa', '', 's w') + bt('Enviar imagen a otro contacto', 'imagenOtro', '', 's w') : ESCEL
      ? bt('Enviar al chat de este n\u00famero', 'textoWa', '', 'w') + '<div class="ay" style="margin:0">Se abre su chat aunque no lo tengas guardado, con la nota escrita: solo toca enviar. Para mandar tambi\u00e9n la imagen, mant\u00e9n presionado el cuadro de mensaje y elige <b>Pegar</b>.</div>' + bt('Enviar imagen a un contacto guardado', 'imagen', '', 's w')
      : bt('Enviar imagen por WhatsApp', 'imagen', '', 'w')}<div class="bs">${ESCEL ? '' : bt('Enviar como texto', 'textoWa', '', 's c')}${bt('Descargar imagen', 'bajarNota', '', 's c')}</div>`) + (enVentana ? bt('Cerrar', 'cerrar', '', 's w') : bt('Registrar otra venta', 'otra', '', 's w'));
}
const APP = window.NayelyApp || null; // solo existe dentro del APK
const ESCEL = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
/* dibuja la nota de venta como imagen PNG */
async function imagenNota(n) {
  try { await Promise.all([document.fonts.load('400 120px Pacifico', 'Nayely'), document.fonts.load('800 40px Figtree', 'S/'), document.fonts.load('500 40px Figtree', 'S/')]); } catch (x) { /* usa la letra del equipo */ }
  const c = n.cli && cl(n.cli), cf = D.conf, L = [['Cliente', n.cliente], ...n.detalle.map((x) => [`${x.c} \u00d7 ${x.n}`, s(x.c * x.p)]), ['Vac\u00edos recibidos', String(n.vacios)], ['Pago', MET[n.metodo]]], P = [];
  if (n.paga) P.push(['Pag\u00f3 con', s(n.paga)], ['Vuelto', s(n.vuelto)]);
  if (c && c.bidones) P.push(['Bidones prestados que tiene', nu(c.bidones)]);
  if (c && c.deuda) P.push(['Saldo pendiente', s(c.deuda)]);
  const med = document.createElement('canvas').getContext('2d'), pie = [];
  med.font = '600 30px Figtree, Arial, sans-serif';
  [cf.telefono && 'Pedidos: ' + cf.telefono, cf.registro && 'Registro sanitario: ' + cf.registro, cf.direccion].filter(Boolean).forEach((t) => { let a = ''; t.split(' ').forEach((p) => { if (a && med.measureText(a + ' ' + p).width > 940) { pie.push(a); a = p; } else a = a ? a + ' ' + p : p; }); pie.push(a); });
  const PIE = 130 + pie.length * 42, W = 1080, H = 840 + PIE + (L.length + P.length) * 66, k = document.createElement('canvas'); k.width = W; k.height = H;
  const x = k.getContext('2d'), M = 110, letra = (p, t, f) => { x.font = `${p} ${t}px ${f || 'Figtree, Arial, sans-serif'}`; };
  let g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2450ad'); g.addColorStop(.35, '#7fc0ee'); g.addColorStop(1, '#cde6f9'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const cerro = (col, pts) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, H); pts.forEach((q) => x.lineTo(q[0], H - q[1] - Math.max(0, PIE - 130))); x.lineTo(W, H); x.fill(); };
  cerro('#5f94cf', [[0, 330], [130, 470], [250, 350], [420, 540], [600, 370], [760, 510], [900, 380], [1080, 500]]); cerro('#c4def5', [[0, 150], [170, 260], [330, 150], [540, 290], [730, 160], [900, 250], [1080, 150]]);
  x.fillStyle = '#1c7d3a'; x.fillRect(0, 0, W, 70); x.fillStyle = '#fff'; x.textAlign = 'center'; letra(700, 30); x.fillText('AGUA OZONIZADA', W / 2, 46);
  x.lineJoin = 'round'; letra(400, 150, 'Pacifico, cursive'); x.lineWidth = 30; x.strokeStyle = '#1c8a3f'; x.strokeText('Nayely', W / 2 + 8, 268); x.strokeStyle = '#fff'; x.strokeText('Nayely', W / 2, 260); x.fillStyle = '#0b6fc2'; x.fillText('Nayely', W / 2, 260);
  const top = 370, alto = H - top - PIE; x.fillStyle = '#fff'; x.beginPath(); x.moveTo(90, top); x.arcTo(1030, top, 1030, top + alto, 36); x.arcTo(1030, top + alto, 50, top + alto, 36); x.arcTo(50, top + alto, 50, top, 36); x.arcTo(50, top, 1030, top, 36); x.fill();
  let y = top + 76; x.fillStyle = '#14213d'; letra(800, 44); if (n.anulada) x.fillStyle = '#b3261e'; x.fillText((n.anulada ? 'ANULADA - ' : '') + 'Nota de venta' + (n.numero ? ' N\u00b0 ' + String(n.numero).padStart(6, '0') : ''), W / 2, y);
  y += 48; x.fillStyle = '#43536e'; letra(500, 32); x.fillText(`${fe(n.fecha)}, ${ho(n.fecha)}` + (cf.ruc ? ' - RUC ' + cf.ruc : ''), W / 2, y);
  const raya = () => { x.strokeStyle = '#a9c4db'; x.lineWidth = 3; x.setLineDash([12, 9]); x.beginPath(); x.moveTo(M, y); x.lineTo(W - M, y); x.stroke(); x.setLineDash([]); };
  const corta = (t, m) => { while (x.measureText(t).width > m && t.length > 4) t = t.replace(/\u2026$/, '').slice(0, -1) + '\u2026'; return t; };
  const fila = (a, b, col) => { y += 66; letra(800, 36); const wb = Math.min(x.measureText(b).width, 520); x.fillStyle = col || '#14213d'; x.textAlign = 'right'; x.fillText(corta(b, 520), W - M, y); letra(500, 36); x.fillStyle = '#14213d'; x.textAlign = 'left'; x.fillText(corta(a, W - 2 * M - wb - 30), M, y); };
  y += 42; raya(); y += 4; L.forEach((q) => fila(q[0], q[1])); y += 40; raya();
  y += 96; x.textAlign = 'left'; letra(700, 46); x.fillText('Total', M, y); x.textAlign = 'right'; letra(800, 84); x.fillStyle = '#1f2a7c'; x.fillText(s(n.total), W - M, y); y += 14;
  P.forEach((q) => fila(q[0], q[1], q[0] === 'Vuelto' ? '#14602b' : q[0] === 'Saldo pendiente' ? '#93241a' : ''));
  y = top + alto - 34; x.textAlign = 'center'; x.fillStyle = '#43536e'; letra(500, 26); x.fillText('Documento interno. No reemplaza a la boleta o factura.', W / 2, y);
  x.fillStyle = '#1f2a7c'; letra(800, 42); x.fillText('\u00a1Gracias por su compra!', W / 2, H - PIE + 74); letra(600, 30); pie.forEach((t, i) => x.fillText(t, W / 2, H - PIE + 124 + i * 42));
  const b = await new Promise((ok) => k.toBlob(ok, 'image/png')); if (!b) throw new Error('No se pudo crear la imagen.');
  return new File([b], 'nota_de_venta' + (n.numero ? '_' + String(n.numero).padStart(6, '0') : '') + '.png', { type: 'image/png' });
}
const enBase64 = (f) => new Promise((ok, mal) => { const l = new FileReader(); l.onload = () => ok(l.result.split(',')[1]); l.onerror = () => mal(new Error('No se pudo leer el archivo.')); l.readAsDataURL(f); });
async function bajar(f) {
  if (APP) { APP.guardarArchivo(await enBase64(f), f.name, f.type || 'application/octet-stream'); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
function celNota() {
  const t = $('#notacel').value.replace(/\D/g, '').replace(/^51(?=\d{9}$)/, '');
  if (t && t.length !== 9) throw new Error('El celular debe tener 9 d\u00edgitos.');
  NOTA.celular = t; return t;
}
const pieNota = () => { const c = D.conf; return [c.ruc && 'RUC ' + c.ruc, c.registro && 'Registro sanitario: ' + c.registro, c.direccion].filter(Boolean); };
const wa = (cel, t) => 'https://wa.me/' + (cel ? '51' + cel : '') + '?text=' + encodeURIComponent(t);
const textoNota = (n) => `*${D.conf.negocio}*\n${pieNota().map((x) => x + '\n').join('')}\n${n.anulada ? '*VENTA ANULADA*\n' : ''}*Nota de venta ${n.numero ? 'N\u00b0 ' + String(n.numero).padStart(6, '0') : ''}*\nCliente: ${n.cliente}\n${n.detalle.map((x) => `${x.c} x ${x.n}: ${s(x.c * x.p)}`).join('\n')}\nTotal: ${s(n.total)} (${MET[n.metodo]})${n.paga ? `\nPag\u00f3 con: ${s(n.paga)}\nVuelto: ${s(n.vuelto)}` : ''}\n\u00a1Gracias por su compra!${D.conf.telefono ? '\nPedidos: ' + D.conf.telefono : ''}`;
const waNota = (n) => wa(n.celular, textoNota(n));

/* ---------- vistas del repartidor ---------- */
const APPV = {
  ruta() {
    const p = [...D.pedidos].sort((a, b) => a.fecha - b.fecha), q = p[0], c = q && cl(q.clienteId);
    return `<div class="dos"><div class="paz"><strong>${nu(D.disponible)}</strong>${D.yo.rol === 'PLANTA' ? 'llenos en planta' : 'llenos te quedan'}</div><div><strong>${nu(D.cuenta.vendidos)}</strong>vendidos sin liquidar</div></div>`
      + (q ? K('', `<div><span class="mut">Siguiente entrega</span><div style="font-size:22px;font-weight:800">${e(q.cliente)}</div><div>${e(c ? c.direccion || c.sector : q.sector)}, ${nu(q.cantidad)} ${q.cantidad === 1 ? 'bid\u00f3n' : 'bidones'}</div>${q.nota ? `<div class="mut">${e(q.nota)}</div>` : ''}</div>${c ? `<div class="bs">${c.celular ? `<a class="b s" style="flex:1;display:grid;place-items:center;text-decoration:none" target="_top" href="tel:${e(c.celular)}">Llamar</a>` : ''}${c.direccion ? `<a class="b s" style="flex:1;display:grid;place-items:center;text-decoration:none" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.direccion)}">Ver mapa</a>` : ''}</div>` : ''}${bt('Entregar y cobrar', 'entregar', q.id, 'w')}`) : K('', '<div class="vacio">No tienes pedidos asignados. Igual puedes vender a cualquier cliente.</div>' + bt('Registrar venta', 'otra', '', 'w')))
      + (p.length > 1 ? K('Despu\u00e9s', p.slice(1).map((x) => `<div class="st"><div style="display:block"><b>${e(x.cliente)}</b><div class="mut">${e(x.sector)}, ${nu(x.cantidad)} bidones</div></div>${bt('Entregar', 'entregar', x.id, 's c')}</div>`).join('')) : '')
      + bt('Actualizar', 'refrescar', '', 's');
  },
  vender: vistaVender,
  clientes() {
    return buscador('cli') + (D.conf.repClientes === 'SI' ? bt('Agregar cliente nuevo', 'cliente', '', 's') : '') + (D.clientes.length ? [...D.clientes].sort((a, b) => a.nombre.localeCompare(b.nombre)).map((c) => `<div class="lc" ${buscable('cli', c)}><div><b>${e(c.nombre)}</b><div class="mut">${e(c.sector)}, ${prestados(c.bidones)}</div>${c.deuda ? ch('Debe ' + s(c.deuda), 'a') : ''}</div><div class="bs">${c.deuda ? bt('Cobrar', 'cobrar', c.id, 's c') : ''}${bt('Vender', 'venderA', c.id, 'c')}</div></div>`).join('') : K('', '<div class="vacio">Todav\u00eda no hay clientes.</div>'));
  },
  micaja() {
    const c = D.cuenta;
    return (mias().length ? '<div class="er">Tienes registros por enviar. Espera a tener se\u00f1al antes de liquidar.</div>' : '') + `<div class="k paz" style="gap:4px"><span>Debes entregar en la planta</span><b style="font-size:40px;line-height:1.1">${s(c.esperado)}</b>${D.yo.rol === 'PLANTA' ? '' : `<span>${nu(c.llenos)} bidones llenos y ${nu(c.enVacios)} vac\u00edos</span>`}</div>`
      + K('', `<div>${kv('Ventas en efectivo', s(c.efectivo))}${kv('Deudas cobradas en efectivo', s(c.cobroEfectivo))}${kv('Gastos', s(-c.gastos))}${kv('Cobrado por Yape', s(c.yape + c.cobroYape))}${kv('Vendido fiado', s(c.fiado))}${c.comision ? kv('Tu comisi\u00f3n', s(c.comision)) : ''}</div>`)
      + bt('Registrar un gasto', 'gasto', '', 's') + K('Tus ventas de hoy', tabla([['Cliente'], ['Total', 'n'], ['']], D.ventas.map((v) => [e(v.cliente) + '<div class="mut" style="font-weight:500">' + ho(v.fecha) + ', ' + (v.estado === 'OK' ? MET[v.metodo] : 'Anulada: ' + e(v.motivo || 'sin motivo')) + '</div>', s(v.total) + '<div class="mut">' + (v.recargas + v.envases) + ' bid.</div>', btNota(v)]), 'Todav\u00eda no vendes hoy.')) + '<p style="background:#fff;border-radius:12px;padding:12px 14px">Al terminar tu ruta, entrega el dinero y los bidones. El administrador registra la liquidaci\u00f3n y tu caja vuelve a cero.</p>' + bt('Cambiar mi contrase\u00f1a', 'miClave', '', 's') + botonInstalar();
  }
};

/* ---------- acciones ---------- */
const campoEst = (l, v) => ({ k: 'estado', l, t: 'sel', v, op: [['VACIO', 'Vac\u00edos'], ['LLENO', 'Llenos']] });
const visible = (o) => ({ k: 'activo', l: 'Mostrar en el sistema', t: 'sel', v: o.activo, op: [['SI', 'S\u00ed'], ['NO', 'No, ocultar']] });
function entregarClave(n, u, c, cel) {
  ventana(`<h2>Cuenta lista para ${e(n)}</h2><p>Entr\u00e9gale estos datos ahora. La contrase\u00f1a no se vuelve a mostrar.</p><div>${kv('Usuario', e(u))}${kv('Contrase\u00f1a temporal', e(c))}</div><div class="bs" style="justify-content:flex-end"><a class="b s" style="display:grid;place-items:center;text-decoration:none" target="_blank" rel="noopener" href="${e(wa(cel, `Hola ${n}, estos son tus datos para el sistema de ${D.conf.negocio}.\nUsuario: ${u}\nContrase\u00f1a temporal: ${c}\nAl entrar te pedir\u00e1 crear tu propia contrase\u00f1a.${location.protocol === 'https:' ? '\nIngresa aqu\u00ed: ' + location.origin + location.pathname : ''}`))}">Enviar por WhatsApp</a>${bt('Listo', 'cerrar')}</div>`);
}
const A = {
  ir(i) { VISTA = i; if (i === 'vender' && (!V || V.nota)) nuevaVenta(); pintar(); scrollTo(0, 0); },
  salir() { const n = mias().length; n ? formulario('Tienes registros por enviar', [], 'Cerrar sesi\u00f3n igual', async () => { setTimeout(salir, 0); }, `<p>Hay ${n} ${n === 1 ? 'registro guardado' : 'registros guardados'} en este celular. Se enviar\u00e1n cuando vuelvas a ingresar aqu\u00ed con tu usuario. No borres los datos del navegador.</p>`) : salir(); },
  verCola() {
    ventana(`<h2>Por enviar</h2><p class="mut">Est\u00e1 guardado en este equipo y se env\u00eda solo cuando hay se\u00f1al.</p>${mias().map((x) => `<div class="paso"><div><b>${TCOLA[x.a || 'venta']}: ${e(x.n.cliente)}, ${s(x.n.total)}</b><div class="mut">${fe(x.n.fecha)}, ${ho(x.n.fecha)}, ${MET[x.n.metodo]}</div>${x.error ? `<div class="er">${e(x.error)}</div>` : ''}</div>${x.error ? bt('Descartar', 'descartar', x.op, 'r c') : ''}</div>`).join('') || '<div class="vacio">No hay nada pendiente.</div>'}<div class="bs" style="justify-content:flex-end">${bt('Cerrar', 'cerrar', '', 's')}${mias().length ? bt('Enviar ahora', 'enviarYa') : ''}</div>`);
  },
  async enviarYa() { dlg.close(); await enviarCola(); if (mias().length) A.verCola(); },
  descartar(op) { const x = COLA.find((y) => y.op === op); formulario('Descartar registro', [], 'Descartar', async () => { ponerCola(COLA.filter((y) => y.op !== op)); await cargar(); }, `<p>${TCOLA[x.a || 'venta']} de ${s(x.n.total)} (${e(x.n.cliente)}) no se registrar\u00e1. Hazlo solo si ya lo registraste de otra forma.</p>`); },
  cerrar() { dlg.close(); },
  async instalar() {
    if (INSTALAR) { const x = INSTALAR; INSTALAR = null; x.prompt(); await x.userChoice; return; }
    const ip = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    ventana(`<h2>Instalar en tu celular</h2>${ip ? '<p>1. Abre esta p\u00e1gina en <b>Safari</b>.</p><p>2. Toca el bot\u00f3n <b>Compartir</b>.</p><p>3. Elige <b>Agregar a inicio</b> y luego <b>Agregar</b>.</p>' : '<p>1. Abre esta p\u00e1gina en <b>Chrome</b>.</p><p>2. Toca los <b>tres puntos</b> de arriba.</p><p>3. Elige <b>Instalar aplicaci\u00f3n</b> o <b>Agregar a la pantalla principal</b>.</p>'}${bt('Entendido', 'cerrar')}`);
  },
  ver(i, b) { const x = document.getElementById(i), o = x.type === 'password'; x.type = o ? 'text' : 'password'; b.textContent = o ? 'Ocultar' : 'Ver'; },
  generar(i) { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; document.getElementById(i).value = Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => a[n % a.length]).join(''); },
  async refrescar() { await cargar(); if (!SINRED) avisar('Actualizado'); },
  /* venta */
  mas(k) { cantidad(k, (k === 'vac' ? V.vac : V.q[k] || 0) + 1); }, menos(k) { cantidad(k, (k === 'vac' ? V.vac : V.q[k] || 0) - 1); },
  metodo(m) { V.met = m; pintar(); }, billete(b) { V.paga = b; $('#paga').value = b; verVuelto(); }, otra() { nuevaVenta(); VISTA = 'vender'; pintar(); scrollTo(0, 0); },
  venderA(i) { nuevaVenta(i); if (dlg.open) dlg.close(); VISTA = 'vender'; pintar(); scrollTo(0, 0); },
  entregar(i) { const p = D.pedidos.find((x) => x.id === i); nuevaVenta(p.clienteId, i); VISTA = 'vender'; pintar(); scrollTo(0, 0); },
  elegir() {
    LISTA.el = '';
    ventana(`<h2>Elige el cliente</h2>${buscador('el')}<div style="display:flex;flex-direction:column;gap:8px;max-height:52vh;overflow:auto">${bt('Cliente de paso', 'cliV', '', 's')}${activos(D.clientes).sort((a, b) => a.nombre.localeCompare(b.nombre)).map((c) => `<button type="button" class="b s" style="text-align:left;flex:none;padding:8px 14px" data-a="cliV" data-i="${c.id}" ${buscable('el', c)}>${e(c.nombre)}<div class="mut" style="font-weight:500">${e(c.sector)}</div></button>`).join('')}</div>${D.yo.rol === 'ADMIN' || D.conf.repClientes === 'SI' ? bt('Cliente nuevo', 'cliente') : ''}${bt('Cancelar', 'cerrar', '', 's')}`);
  },
  cliV(i) { V.cli = i; V.ped = ''; dlg.close(); pintar(); },
  async confirmar() {
    if (V.env || faltaPago(totV())) return; const v = V, t = totV(), pago = v.met === 'EFECTIVO' && v.paga !== '' ? cent(v.paga) / 100 : 0; v.env = true; pintar();
    try {
      const d = { clienteId: v.cli, pedidoId: v.ped, vacios: v.vac, metodo: v.met, total: Math.round(totV() * 100) / 100, lineas: Object.entries(v.q).map((x) => ({ id: x[0], cantidad: x[1] })) };
      try { const r = await api('venta', d, v.id); D = r.datos; ponerCopia(); v.nota = r.r; }
      catch (x) { if (!x.red) throw x; v.nota = ventaSinRed(v, d); }
      if (pago) { v.nota.paga = pago; v.nota.vuelto = (cent(pago) - cent(v.nota.total)) / 100; }
      v.nota.cli = v.cli;
      v.nota.img = imagenNota(v.nota).catch(() => null); // lista antes de tocar Enviar
      v.env = false; pintar(); scrollTo(0, 0);
    } catch (x) { v.env = false; if (D) pintar(); avisar(x.message, 1); }
  },
  async imagen() {
    const cel = celNota(), f = (await NOTA.img) || await imagenNota(NOTA);
    if (APP) { if (!cel) { $('#notacel').focus(); throw new Error('Escribe el celular del cliente.'); } APP.enviarImagen(await enBase64(f), cel, textoNota(NOTA)); return; }
    if (ESCEL && navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (x) { if (x.name !== 'AbortError') { bajar(f); avisar('La imagen se descarg\u00f3. Adj\u00fantala en WhatsApp.'); } } return; }
    let copiada = false; try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': f })]); copiada = true; } catch (x) { bajar(f); }
    window.open(cel ? 'https://wa.me/51' + cel : 'https://web.whatsapp.com/', '_blank', 'noopener');
    avisar(copiada ? 'Imagen copiada. En el chat presiona Ctrl + V y env\u00eda.' : 'La imagen se descarg\u00f3. Adj\u00fantala en el chat.');
  },
  async imagenOtro() { const f = (await NOTA.img) || await imagenNota(NOTA); APP.enviarImagen(await enBase64(f), '', textoNota(NOTA)); },
  async textoWa() {
    if (!celNota() && ESCEL) { $('#notacel').focus(); throw new Error('Escribe el celular del cliente.'); }
    const u = waNota(NOTA);
    if (APP) { location.href = u; return; }
    if (!ESCEL) { window.open(u, '_blank', 'noopener'); return; }
    try { const f = await NOTA.img; if (f) await navigator.clipboard.write([new ClipboardItem({ 'image/png': f })]); } catch (x) { /* si no se puede copiar, igual va el texto */ }
    const w = window.open(u, '_blank'); if (w) w.opener = null; else location.href = u;
  },
  async bajarNota() { bajar(await imagenNota(NOTA)); },
  verNota(i) {
    const v = D.ventas.find((x) => x.id === i) || VIEJAS[i]; if (!v) return;
    const n = notaDe(v); ventana(vistaNota(n, true)); dlg.scrollTop = 0; n.img = imagenNota(n).catch(() => null);
  },
  anular(i) {
    const v = D.ventas.find((x) => x.id === i);
    if (!(D.bd >= 2)) return avisar('Falta actualizar Codigo.gs en Apps Script para guardar el motivo.', 1);
    formulario('Anular venta N\u00b0 ' + v.numero, [{ k: 'causa', l: '\u00bfPor qu\u00e9 se anula?', t: 'sel', req: 1, op: [['', 'Elige el motivo'], ...['Error en la cantidad', 'Error en el precio o producto', 'Forma de pago equivocada', 'Cliente equivocado', 'El cliente devolvi\u00f3 o cancel\u00f3', 'Venta repetida', 'Venta de prueba', 'Otro motivo'].map((x) => [x, x])] }, { k: 'detalle', l: 'Detalle', ay: 'Obligatorio si eliges "Otro motivo".' }], 'Anular venta', async (d, id) => {
      const x = d.detalle.trim();
      if (d.causa === 'Otro motivo' && !x) throw new Error('Escribe el detalle del motivo.');
      await guardar('anularVenta', { id: i, motivo: d.causa === 'Otro motivo' ? x : d.causa + (x ? ': ' + x : '') }, id, 'Venta anulada');
    }, `<p>Venta de <b>${s(v.total)}</b> a ${e(v.cliente)}. Los bidones y el dinero vuelven a como estaban.</p>`);
  },
  /* clientes */
  cliente(i) {
    const c = i ? cl(i) : {}, adm = D.yo.rol === 'ADMIN';
    formulario(i ? 'Editar cliente' : 'Nuevo cliente', [{ k: 'nombre', l: 'Nombre o negocio', v: c.nombre, req: 1 }, { k: 'celular', l: 'Celular (opcional)', v: c.celular }, { k: 'sector', l: 'Sector o barrio', v: c.sector, req: 1 }, { k: 'direccion', l: 'Direcci\u00f3n (opcional)', v: c.direccion }, ...(adm && !i ? [{ k: 'bidones', l: '\u00bfCu\u00e1ntos bidones tuyos ya tiene?', t: 'num', v: 0 }, { k: 'deuda', l: '\u00bfCu\u00e1nto te debe hoy? (S/)', t: 'dinero', v: 0 }] : [])], 'Guardar', async (d, id) => { const r = await guardar('cliente', { ...d, id: i }, id, 'Cliente guardado'); if (!i && VISTA === 'vender' && V && !V.nota) { V.cli = r.id; pintar(); } });
  },
  async ficha(i) {
    const c = cl(i);
    ventana(`<h2>${e(c.nombre)}</h2><p class="mut">${e([c.sector, c.direccion, c.celular].filter(Boolean).join(', '))}</p><div class="dos"><div style="background:#fde8c4">Debe<strong style="font-size:24px">${s(c.deuda)}</strong></div><div style="background:#d8eafa">Tiene prestados<strong style="font-size:24px">${nu(c.bidones)}</strong></div></div><div class="bs">${c.deuda ? bt('Registrar pago', 'cobrar', i, 'c') : ''}${bt('Vender', 'venderA', i, 'c')}${bt('Editar datos', 'cliente', i, 's c')}${bt('Corregir saldos', 'ajusteCli', i, 's c')}${c.deuda && c.celular ? `<a class="b s c" style="display:grid;place-items:center;text-decoration:none" target="_blank" rel="noopener" href="${e(wa(c.celular, `Hola, le saluda ${D.conf.negocio}. Le recordamos su saldo pendiente de ${s(c.deuda)}. \u00a1Gracias!`))}">Recordar por WhatsApp</a>` : ''}</div><div id="hist"><div class="vacio">Cargando historial\u2026</div></div>${bt('Cerrar', 'cerrar', '', 's')}`, 1);
    try { const h = await api('historial', { id: i }); h.forEach((v) => { if (v.v) VIEJAS[v.v.id] = v.v; }); const x = $('#hist', dlg); if (x) x.innerHTML = tabla([['Movimiento'], ['Fecha'], ['Bidones', 'n'], ['Pago'], ['Monto', 'n'], ['']], h.map((v) => [v.t, fe(v.f), v.q || '', v.e === 'OK' ? ch(MET[v.m], MCH[v.m]) : anul({ motivo: v.r }), s(v.s), v.v ? btNota(v.v) : '']), 'Sin compras en los \u00faltimos 4 meses.'); } catch (x) { avisar(x.message, 1); }
  },
  cobrar(i) { const c = cl(i); simple('Pago de ' + c.nombre, [{ k: 'monto', l: 'Monto (S/)', t: 'dinero', v: c.deuda, req: 1 }, { k: 'metodo', l: '\u00bfC\u00f3mo pag\u00f3?', t: 'sel', op: [['EFECTIVO', 'Efectivo'], ['YAPE', 'Yape']] }], 'Registrar pago', 'cobro', { clienteId: i }, 'Pago registrado', `<p>Debe <b>${s(c.deuda)}</b></p>`); },
  ajusteCli(i) { const c = cl(i); simple('Corregir a ' + c.nombre, [{ k: 'bidones', l: 'Bidones tuyos que tiene', t: 'num', v: c.bidones }, { k: 'deuda', l: 'Deuda real (S/)', t: 'dinero', v: c.deuda }, visible(c)], 'Guardar', 'ajusteCliente', { id: i }); },
  /* inventario */
  bidones() { simple('Agregar bidones', [{ k: 'cantidad', l: 'Cantidad', t: 'num', req: 1 }, { k: 'tipo', l: '\u00bfDe d\u00f3nde salen?', t: 'sel', op: [['INICIAL', 'Ya los tengo en la planta'], ['COMPRA', 'Los acabo de comprar']] }, campoEst('\u00bfC\u00f3mo est\u00e1n?'), { k: 'costo', l: 'Costo total de la compra (S/)', t: 'dinero', v: 0, ay: 'Solo si los compraste. Se registra como gasto.' }], 'Agregar', 'bidones', {}, 'Bidones agregados', '<p class="mut">Registra por separado los vac\u00edos y los llenos.</p>'); },
  llenado() { const x = D.insumos.filter((i) => i.activo === 'SI' && i.porLlenado > 0); simple('Registrar llenado', [{ k: 'cantidad', l: '\u00bfCu\u00e1ntos bidones llenaste?', t: 'num', req: 1 }], 'Registrar', 'llenado', {}, 'Llenado registrado', `<p>Tienes <b>${nu(D.inv.vacios)}</b> vac\u00edos en la planta.</p>${x.length ? `<p class="mut">Se descontar\u00e1 por cada bid\u00f3n: ${x.map((i) => e(i.porLlenado + ' ' + i.nombre)).join(', ')}.</p>` : ''}`); },
  carga() { if (!reps().length) return avisar('Primero crea la cuenta de un repartidor.', 1); simple('Cargar a repartidor', [{ k: 'usuario', l: 'Repartidor', t: 'sel', op: reps().map((u) => [u.id, `${u.nombre}, tiene ${u.cuenta.llenos} llenos`]) }, { k: 'cantidad', l: 'Bidones llenos que lleva', t: 'num', req: 1 }], 'Registrar carga', 'carga', {}, 'Carga registrada', `<p>Hay <b>${nu(D.inv.llenos)}</b> llenos en la planta.</p>`); },
  danados() { simple('Da\u00f1ados y bajas', [{ k: 'tipo', l: '\u00bfQu\u00e9 pas\u00f3?', t: 'sel', op: [['DANADO', 'Se da\u00f1aron'], ['BAJA', 'Bot\u00e9 los que estaban da\u00f1ados']] }, { k: 'cantidad', l: 'Cantidad', t: 'num', req: 1 }, campoEst('Si se da\u00f1aron, estaban')], 'Registrar', 'bidones', {}); },
  conteo(i) {
    formulario('Conteo f\u00edsico', [{ k: 'item', l: '\u00bfQu\u00e9 contaste?', t: 'sel', op: [['BIDON', 'Bidones en la planta'], ...D.insumos.map((x) => [x.id, x.nombre])] }, { k: 'llenos', l: 'Llenos que hay de verdad', t: 'num', v: D.inv.llenos }, { k: 'vacios', l: 'Vac\u00edos que hay de verdad', t: 'num', v: D.inv.vacios }, { k: 'cantidad', l: 'Cantidad que hay de verdad', t: 'dinero', v: 0 }], 'Corregir inventario', (d, id) => guardar('conteo', d, id, 'Inventario corregido'), '<p class="mut">El sistema se ajusta a lo que contaste y guarda la diferencia.</p>');
    const f = $('#f_item'), m = () => { const b = f.value === 'BIDON'; ['llenos', 'vacios'].forEach((k) => $(`[data-c=${k}]`, dlg).hidden = !b); $('[data-c=cantidad]', dlg).hidden = b; if (!b) $('#f_cantidad').value = D.insumos.find((x) => x.id === f.value).stock; }; f.onchange = m; m();
  },
  async movs() { const l = await api('movimientos'), ub = (x) => ({ PLANTA_LLENO: 'Llenos', PLANTA_VACIO: 'Vac\u00edos', DANADO: 'Da\u00f1ados', EXTERNO: 'Fuera', FALTANTE: 'Perdidos', ALMACEN: 'Almac\u00e9n' }[x] || (x.startsWith('CLIENTE:') ? (cl(x.slice(8)) || {}).nombre || 'Cliente' : (us(x.split(':')[1]) || {}).nombre || x)); ventana(`<h2>Movimientos, \u00faltimos 30 d\u00edas</h2>${tabla([['Qu\u00e9 pas\u00f3'], ['Art\u00edculo'], ['Cantidad', 'n'], ['De'], ['A'], ['Fecha']], l.map((m) => [e(m.tipo[0] + m.tipo.slice(1).toLowerCase()), e(m.item === 'BIDON' ? 'Bid\u00f3n' : (D.insumos.find((x) => x.id === m.item) || {}).nombre), nu(m.cantidad), e(ub(m.desde)), e(ub(m.hacia)), fe(m.fecha) + ', ' + ho(m.fecha)]), 'Todav\u00eda no hay movimientos.')}${bt('Cerrar', 'cerrar', '', 's')}`, 1); },
  producto(i) { const p = D.productos.find((x) => x.id === i) || { activo: 'SI' }; simple(i ? 'Editar producto' : 'Agregar producto', [{ k: 'nombre', l: 'Nombre', v: p.nombre, req: 1, ay: 'Puedes crear varios precios. Por ejemplo, "Recarga por mayor".' }, { k: 'tipo', l: 'Tipo', t: 'sel', v: p.tipo, op: [['RECARGA', 'Recarga: el envase es prestado o se cambia'], ['ENVASE', 'Agua con envase: el cliente compra el bid\u00f3n']] }, { k: 'precio', l: 'Precio (S/)', t: 'dinero', v: p.precio, req: 1 }, ...(i ? [visible(p)] : [])], 'Guardar', 'producto', { id: i }); },
  insumo(i) { const x = D.insumos.find((y) => y.id === i) || { activo: 'SI', unidad: 'unidades', porLlenado: 1 }; simple(i ? 'Editar insumo' : 'Agregar insumo', [{ k: 'nombre', l: 'Nombre', v: x.nombre, req: 1 }, ...(i ? [] : [{ k: 'cantidad', l: '\u00bfCu\u00e1ntos tienes ahora?', t: 'dinero', v: 0 }]), { k: 'unidad', l: 'Unidad', v: x.unidad, req: 1 }, { k: 'minimo', l: 'Avisarme cuando queden', t: 'dinero', v: x.minimo ?? 0 }, { k: 'porLlenado', l: '\u00bfCu\u00e1ntos usas por cada bid\u00f3n que llenas?', t: 'dinero', v: x.porLlenado, ay: 'Pon 0 si no quieres que se descuente solo.' }, ...(i ? [visible(x)] : [])], 'Guardar', 'insumo', { id: i }); },
  comprar(i) { const x = D.insumos.find((y) => y.id === i); simple('Comprar ' + x.nombre, [{ k: 'cantidad', l: 'Cantidad comprada', t: 'dinero', req: 1 }, { k: 'costo', l: 'Costo total (S/)', t: 'dinero', v: 0, ay: 'Se registra como gasto.' }], 'Registrar compra', 'compraInsumo', { id: i }); },
  equipo(i) { const x = D.mantenimiento.find((y) => y.id === i) || { activo: 'SI' }; simple(i ? 'Editar equipo' : 'Agregar equipo', [{ k: 'equipo', l: 'Equipo o repuesto', v: x.equipo, req: 1 }, { k: 'ultimo', l: 'Fecha del \u00faltimo cambio', t: 'fecha', v: iso(x.ultimo || Date.now()), req: 1 }, { k: 'cadaDias', l: '\u00bfCada cu\u00e1ntos d\u00edas se cambia?', t: 'num', v: x.cadaDias, req: 1 }, ...(i ? [visible(x)] : [])], 'Guardar', 'mantenimiento', { id: i }); },
  cambiado(i) { const x = D.mantenimiento.find((y) => y.id === i); confirmar('Cambio de ' + x.equipo, 'Se guardar\u00e1 que lo cambiaste hoy.', 'Guardar', 'cambioHecho', { id: i }, 'Cambio registrado'); },
  /* pedidos, caja */
  pedido() { const c = activos(D.clientes); if (!c.length) return avisar('Primero agrega un cliente.', 1); simple('Nuevo pedido', [{ k: 'clienteId', l: 'Cliente', t: 'sel', op: c.sort((a, b) => a.nombre.localeCompare(b.nombre)).map((x) => [x.id, x.nombre + ', ' + x.sector]) }, { k: 'cantidad', l: 'Bidones', t: 'num', req: 1 }, { k: 'asignado', l: 'Repartidor', t: 'sel', op: [['', 'Asignar despu\u00e9s'], ...activos(D.usuarios).map((u) => [u.id, u.nombre])] }, { k: 'nota', l: 'Nota (opcional)' }], 'Guardar pedido', 'pedido', {}, 'Pedido guardado'); },
  cancelarPedido(i) { const p = D.pedidos.find((x) => x.id === i); confirmar('Cancelar pedido', 'Se cancelar\u00e1 el pedido de ' + p.cliente + '.', 'Cancelar pedido', 'estadoPedido', { id: i, cancelar: true }, 'Pedido cancelado'); },
  gasto() { simple('Registrar gasto', [{ k: 'categoria', l: 'Tipo de gasto', t: 'sel', op: ['Gasolina', 'Insumos', 'Luz y agua', 'Mantenimiento', 'Sueldos', 'Comisiones', 'Otros'].map((x) => [x, x]) }, { k: 'monto', l: 'Monto (S/)', t: 'dinero', req: 1 }, { k: 'detalle', l: 'Detalle (opcional)' }], 'Registrar', 'gasto', {}, 'Gasto registrado', '<p class="mut">Se descuenta del efectivo de tu caja.</p>'); },
  cajaman() { simple('Ingreso o retiro', [{ k: 'tipo', l: 'Movimiento', t: 'sel', op: [['INGRESO', 'Ingreso de dinero'], ['RETIRO', 'Retiro de dinero']] }, { k: 'monto', l: 'Monto (S/)', t: 'dinero', req: 1 }, { k: 'detalle', l: 'Motivo', v: '', req: 1, ay: 'Por ejemplo: dinero inicial, dep\u00f3sito al banco.' }], 'Guardar', 'caja', {}); },
  liquidar(i) { const u = us(i), c = u.cuenta, p = u.rol === 'PLANTA'; simple('Liquidar a ' + u.nombre, [{ k: 'entregado', l: 'Efectivo que entreg\u00f3 (S/)', t: 'dinero', v: c.esperado > 0 ? c.esperado : 0 }, ...(p ? [] : [{ k: 'llenos', l: 'Bidones llenos que devolvi\u00f3', t: 'num', v: c.llenos }, { k: 'vacios', l: 'Bidones vac\u00edos que devolvi\u00f3', t: 'num', v: c.enVacios }]), { k: 'nota', l: 'Nota (opcional)' }], 'Confirmar liquidaci\u00f3n', 'liquidar', { usuario: i }, 'Liquidaci\u00f3n guardada', `<div>${kv('Bidones vendidos', nu(c.vendidos))}${kv('Ventas en efectivo', s(c.efectivo))}${kv('Deudas cobradas', s(c.cobroEfectivo))}${kv('Gastos', s(-c.gastos))}${kv('Debe entregar', s(c.esperado))}${kv('Cobrado por Yape', s(c.yape + c.cobroYape))}</div><p class="mut">Cuenta el dinero y los bidones, y cambia los n\u00fameros si no coinciden.</p>`); },
  /* usuarios */
  usuario(i) {
    const u = us(i) || {};
    formulario(i ? 'Editar a ' + u.nombre : 'Crear usuario', [{ k: 'nombre', l: 'Nombre', v: u.nombre, req: 1 }, { k: 'celular', l: 'Celular', v: u.celular }, ...(i ? [] : [{ k: 'rol', l: 'Tipo de cuenta', t: 'sel', op: [['REPARTIDOR', 'Repartidor: sale a vender con carga'], ['PLANTA', 'Vendedor en planta']] }]), { k: 'ruta', l: 'Ruta', v: u.ruta, req: 1 }, { k: 'comision', l: 'Comisi\u00f3n por bid\u00f3n (S/)', t: 'dinero', v: u.comision ?? 0, ay: 'Pon 0 si le pagas sueldo fijo.' }, ...(i ? [] : [{ k: 'usuario', l: 'Usuario', req: 1, ay: 'Sin espacios ni tildes.' }, { k: 'clave', l: 'Contrase\u00f1a temporal', t: 'clave', req: 1 }])], i ? 'Guardar' : 'Crear usuario', async (d, id) => { await guardar('usuario', { ...d, id: i }, id, 'Guardado'); if (!i) entregarClaveLuego(d.nombre, d.usuario.trim().toLowerCase(), d.clave, d.celular); });
  },
  nuevaClave(i) { const u = us(i); formulario('Nueva contrase\u00f1a para ' + u.nombre, [{ k: 'clave', l: 'Contrase\u00f1a temporal', t: 'clave', req: 1 }], 'Guardar', async (d, id) => { await guardar('claveUsuario', { id: i, clave: d.clave }, id); entregarClaveLuego(u.nombre, u.usuario, d.clave, u.celular); }); },
  bloquear(i) { const u = us(i), b = u.activo === 'SI'; confirmar((b ? 'Bloquear a ' : 'Activar a ') + u.nombre, b ? 'Ya no podr\u00e1 entrar al sistema.' + (pendiente(u.cuenta) ? ' Todav\u00eda tiene dinero o bidones por liquidar: podr\u00e1s hacerlo desde Caja.' : '') : 'Podr\u00e1 entrar otra vez con su contrase\u00f1a.', b ? 'Bloquear' : 'Activar', 'estadoUsuario', { id: i }, 'Guardado'); },
  miClave() { formulario('Cambiar contrase\u00f1a', [{ k: 'actual', l: 'Contrase\u00f1a actual', req: 1 }, { k: 'nueva', l: 'Contrase\u00f1a nueva', req: 1, ay: '8 caracteres como m\u00ednimo.' }], 'Cambiar', async (d, id) => { const r = await api('cambiarClave', d, id); TOKEN = r.r.token; guarda.set(TOKEN); avisar('Contrase\u00f1a cambiada'); }); ['actual', 'nueva'].forEach((k) => { $('#f_' + k).type = 'password'; }); },
  conf() { const c = D.conf; formulario('Datos del negocio', [{ k: 'negocio', l: 'Nombre', v: c.negocio, req: 1 }, { k: 'ruc', l: 'RUC', v: c.ruc }, { k: 'registro', l: 'Registro sanitario', v: c.registro, ay: 'C\u00f3pialo tal como est\u00e1 en tu etiqueta.' }, { k: 'direccion', l: 'Direcci\u00f3n', v: c.direccion }, { k: 'telefono', l: 'Tel\u00e9fono', v: c.telefono }, { k: 'metaDiaria', l: 'Meta de bidones por d\u00eda', t: 'num', v: c.metaDiaria }, { k: 'fiadoMax', l: 'L\u00edmite de fiado por cliente (S/)', t: 'dinero', v: c.fiadoMax, ay: 'Hasta cu\u00e1nto puede deber un cliente a tus repartidores. Pon 0 para que no f\u00eden.' }, { k: 'repClientes', l: '\u00bfLos repartidores pueden agregar clientes?', t: 'sel', v: c.repClientes, op: [['SI', 'S\u00ed'], ['NO', 'No']] }], 'Guardar', async (d, id) => { if (d.registro.trim() && !(D.bd >= 4)) throw new Error('Para guardar el registro sanitario, primero publica el nuevo Codigo.gs en Apps Script.'); await guardar('configurar', d, id, 'Guardado'); }); },
  /* reportes */
  imprimir() { APP ? APP.imprimir() : print(); },
  excel() {
    const q = (v) => { v = String(v ?? ''); if (/^[=+\-@]/.test(v) && isNaN(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    const l = [['Fecha', 'Hora', 'N\u00b0', 'Vendedor', 'Cliente', 'Sector', 'Bidones', 'Vac\u00edos', 'Pago', 'Total', 'Estado', 'Motivo de anulaci\u00f3n', 'Anul\u00f3'], ...REP.lista.map((v) => [iso(v.fecha), ho(v.fecha), v.numero, v.vendedor, v.cliente, v.sector, v.bidones, v.vacios, MET[v.metodo], v.total, v.estado === 'OK' ? 'Vigente' : 'Anulada', v.motivo, v.anulo])];
    bajar(new File(['\ufeffsep=;\r\n' + l.map((f) => f.map(q).join(';')).join('\r\n')], `ventas_${REP.desde}_${REP.hasta}.csv`, { type: APP ? 'text/csv' : 'text/csv;charset=utf-8' }));
  }
};
function entregarClaveLuego(...a) { setTimeout(() => entregarClave(...a), 30); }
function cantidad(k, n) {
  n = Math.max(0, Math.floor(Number(n) || 0));
  if (k === 'vac') { V.vac = n; V.toc = true; } else { V.q[k] = n; if (!V.toc) V.vac = recV(); }
  pintar();
}

/* boton Atras del aplicativo Android */
window.atras = () => { if (dlg.open) { dlg.close(); return true; } const c = D && (D.yo.rol === 'ADMIN' ? 'panel' : 'ruta'); if (c && VISTA !== c) { A.ir(c); return true; } return false; };

/* ---------- eventos ---------- */
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-a]'); if (!b || b.disabled) return;
  try { await A[b.dataset.a](b.dataset.i, b); } catch (x) { avisar(x.message, 1); }
});
document.addEventListener('input', (ev) => { if (ev.target.dataset.busca) filtrar(ev.target); if (ev.target.id === 'paga') { V.paga = ev.target.value; verVuelto(); } });
document.addEventListener('change', async (ev) => {
  const t = ev.target;
  try {
    if (t.dataset.ch === 'cant') cantidad(t.dataset.i, t.value);
    if (t.dataset.ch === 'asignar') await guardar('estadoPedido', { id: t.dataset.i, asignado: t.value }, op(), 'Pedido asignado');
    if (t.id === 'qr' && t.files[0]) await subirQr(t.files[0]);
  } catch (x) { if (D) pintar(); avisar(x.message, 1); }
});
document.addEventListener('submit', async (ev) => {
  if (ev.target.id !== 'frep') return; ev.preventDefault();
  try { const desde = $('#r1').value, hasta = $('#r2').value, r = await api('reporte', { desde, hasta }); REP = { ...r, desde, hasta }; pintar(); } catch (x) { avisar(x.message, 1); }
});
async function subirQr(f) {
  const u = URL.createObjectURL(f), im = new Image();
  await new Promise((ok, mal) => { im.onload = ok; im.onerror = () => mal(new Error('No se pudo leer la imagen.')); im.src = u; });
  let q = '';
  for (const [w, c] of [[520, .8], [440, .7], [360, .6], [300, .5]]) {
    const k = document.createElement('canvas'), r = Math.min(1, w / Math.max(im.width, im.height)); k.width = im.width * r; k.height = im.height * r;
    const x = k.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, k.width, k.height); x.drawImage(im, 0, 0, k.width, k.height); q = k.toDataURL('image/jpeg', c); if (q.length <= 47000) break;
  }
  URL.revokeObjectURL(u);
  if (q.length > 47000) throw new Error('La imagen es muy pesada. Recorta solo el QR y prueba otra vez.');
  await guardar('configurar', { ...D.conf, qr: q }, op(), 'QR guardado. Pru\u00e9balo con tu celular antes de usarlo.');
}

/* ---------- inicio ---------- */
(async () => {
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(URL_BD)) { marcoIngreso('<form><h1>Falta conectar</h1><p>Abre el archivo <b>config.js</b> y pega el enlace de tu base de datos, el que termina en <b>/exec</b>.</p></form>'); return; }
  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
  TOKEN = guarda.get(); if (!TOKEN) return pantallaIngreso();
  marcoIngreso(''); try { await cargar(); } catch (x) { if (!D && !$('#fc')) pantallaIngreso(x.message.startsWith('Tu sesi\u00f3n') ? '' : x.message); }
})();
