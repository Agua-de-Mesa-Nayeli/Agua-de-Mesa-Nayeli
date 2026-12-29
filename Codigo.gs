/**
 * AGUA NAYELY - Sistema de ventas, inventario y reparto
 * BASE DE DATOS: este archivo se pega en Apps Script, dentro de la hoja de Google.
 *
 * Instalaci\u00f3n: en la hoja de Google, men\u00fa "Agua Nayely" > "1. Instalar sistema".
 * El sistema empieza vac\u00edo: no trae clientes, precios ni bidones de ejemplo.
 */

const TZ = 'America/Lima';
const HORAS_SESION = 14;

const TABLAS = {
  Config: ['clave', 'valor'],
  Usuarios: ['id', 'fecha', 'nombre', 'celular', 'ruta', 'usuario', 'rol', 'activo', 'cambiar', 'comision', 'meta', 'ultimaLiq', 'version', 'sal', 'hash'],
  Productos: ['id', 'fecha', 'nombre', 'tipo', 'precio', 'activo'],
  Clientes: ['id', 'fecha', 'nombre', 'celular', 'sector', 'direccion', 'deuda', 'ultimaCompra', 'activo'],
  Insumos: ['id', 'fecha', 'nombre', 'unidad', 'minimo', 'porLlenado', 'activo'],
  Saldos: ['item', 'ubicacion', 'cantidad'],
  Movimientos: ['id', 'fecha', 'tipo', 'item', 'cantidad', 'desde', 'hacia', 'usuario', 'ref', 'nota'],
  Pedidos: ['id', 'fecha', 'clienteId', 'cliente', 'sector', 'cantidad', 'nota', 'asignado', 'estado', 'ventaId'],
  Ventas: ['id', 'fecha', 'numero', 'usuario', 'clienteId', 'cliente', 'sector', 'detalle', 'recargas', 'envases', 'vacios', 'metodo', 'total', 'comision', 'estado', 'pedidoId', 'motivo', 'anulo', 'anulada'],
  Cobros: ['id', 'fecha', 'usuario', 'clienteId', 'cliente', 'metodo', 'monto'],
  Gastos: ['id', 'fecha', 'usuario', 'categoria', 'detalle', 'monto'],
  Caja: ['id', 'fecha', 'tipo', 'detalle', 'monto', 'usuario', 'ref'],
  Liquidaciones: ['id', 'fecha', 'usuario', 'esperado', 'entregado', 'diferencia', 'llenosEsperados', 'llenos', 'vaciosEsperados', 'vacios', 'nota'],
  Mantenimiento: ['id', 'fecha', 'equipo', 'ultimo', 'cadaDias', 'activo'],
  Auditoria: ['id', 'fecha', 'usuario', 'accion', 'detalle']
};
const NUMEROS = ['comision', 'meta', 'version', 'precio', 'deuda', 'minimo', 'porLlenado', 'cantidad', 'numero', 'recargas', 'envases', 'vacios', 'total', 'monto', 'esperado', 'entregado', 'diferencia', 'llenosEsperados', 'llenos', 'vaciosEsperados', 'cadaDias'];
const FECHAS = ['fecha', 'ultimaLiq', 'ultimaCompra', 'ultimo', 'anulada'];

const CONFIG_INICIAL = {
  negocio: 'Agua Nayely', ruc: '', registro: '', direccion: '', telefono: '',
  metaDiaria: '0', fiadoMax: '0', repClientes: 'SI', qr: ''
};

// Ubicaciones de los bidones
const LLENO = 'PLANTA_LLENO', VACIO = 'PLANTA_VACIO', DANADO = 'DANADO', EXTERNO = 'EXTERNO', FALTANTE = 'FALTANTE', ALMACEN = 'ALMACEN', BIDON = 'BIDON';

/* ===================== MEN\u00da E INSTALACI\u00d3N ===================== */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Agua Nayely')
    .addItem('1. Instalar sistema', 'instalar')
    .addItem('Restablecer contrase\u00f1a del administrador', 'restablecerAdmin')
    .addSeparator()
    .addItem('Borrar datos de prueba', 'borrarPruebas')
    .addToUi();
}

function instalar() {
  const ui = SpreadsheetApp.getUi(); // falla fuera de la hoja: nadie puede llamarla desde la web
  const props = PropertiesService.getScriptProperties();
  const libro = SpreadsheetApp.getActiveSpreadsheet();
  props.setProperty('LIBRO', libro.getId());
  if (!props.getProperty('SECRETO')) props.setProperty('SECRETO', Utilities.getUuid() + Utilities.getUuid());
  libro.setSpreadsheetTimeZone(TZ);
  Object.keys(TABLAS).forEach(function (n) {
    if (libro.getSheetByName(n)) { titulos_(libro.getSheetByName(n), n); return; } // nunca borra lo que ya existe
    const cols = TABLAS[n], h = libro.insertSheet(n), filas = h.getMaxRows() - 1;
    h.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#1f2a7c').setFontColor('#ffffff');
    h.setFrozenRows(1);
    cols.forEach(function (c, i) {
      const f = NUMEROS.indexOf(c) >= 0 ? '0.##' : FECHAS.indexOf(c) >= 0 ? 'dd/mm/yyyy hh:mm' : '@';
      h.getRange(2, i + 1, filas, 1).setNumberFormat(f);
    });
  });
  const conf = config_();
  Object.keys(CONFIG_INICIAL).forEach(function (k) { if (!(k in conf)) agregar_('Config', { clave: k, valor: CONFIG_INICIAL[k] }); });
  if (leer_('Usuarios').some(function (u) { return u.rol === 'ADMIN'; })) {
    ui.alert('El sistema ya estaba instalado. No se borr\u00f3 nada.');
    return;
  }
  const clave = claveTemporal_();
  crearCuenta_({ nombre: 'Administrador', celular: '', ruta: 'Planta', usuario: 'admin', rol: 'ADMIN', comision: 0, meta: 0 }, clave);
  SpreadsheetApp.flush();
  ui.alert('Sistema instalado', 'Anota estos datos para tu primer ingreso:\n\nUsuario: admin\nContrase\u00f1a temporal: ' + clave + '\n\nEl sistema te pedir\u00e1 cambiarla al entrar.', ui.ButtonSet.OK);
}

/** Agrega los t\u00edtulos de las columnas nuevas a una hoja que ya exist\u00eda. */
function titulos_(h, n) {
  const c = TABLAS[n], r = h.getRange(1, 1, 1, c.length), v = r.getValues()[0];
  if (v.some(function (x, i) { return x !== c[i]; })) r.setValues([c]).setFontWeight('bold').setBackground('#1f2a7c').setFontColor('#ffffff');
}

function restablecerAdmin() {
  const ui = SpreadsheetApp.getUi();
  const a = leer_('Usuarios').filter(function (u) { return u.rol === 'ADMIN'; })[0];
  if (!a) { ui.alert('Primero usa "1. Instalar sistema".'); return; }
  const clave = claveTemporal_();
  ponerClave_(a, clave, 'SI');
  actualizar_('Usuarios', a._fila, { activo: 'SI' });
  SpreadsheetApp.flush();
  ui.alert('Contrase\u00f1a nueva', 'Usuario: ' + a.usuario + '\nContrase\u00f1a temporal: ' + clave, ui.ButtonSet.OK);
}

/** Deja el sistema listo para empezar: borra ventas, caja y movimientos. Antes guarda una copia. */
function borrarPruebas() {
  const ui = SpreadsheetApp.getUi();
  MEMO = {};
  const n = leer_('Ventas').length;
  const p = ui.prompt('Borrar datos de prueba',
    'Se borrar\u00e1n: ventas (' + n + '), cobros, gastos, caja, liquidaciones, pedidos y movimientos. La numeraci\u00f3n vuelve a empezar en 1.\n\n' +
    'Se conservan: productos, precios, insumos, clientes, usuarios, mantenimiento y ajustes.\n\n' +
    'Primero se guardar\u00e1 una copia de respaldo en tu Google Drive.\n\nPara continuar escribe BORRAR:', ui.ButtonSet.OK_CANCEL);
  if (p.getSelectedButton() !== ui.Button.OK) return;
  if (p.getResponseText().trim().toUpperCase() !== 'BORRAR') { ui.alert('No se borr\u00f3 nada. Ten\u00edas que escribir BORRAR.'); return; }
  const b = ui.alert('Inventario y deudas',
    '\u00bfQuieres dejar tambi\u00e9n en CERO los bidones, los insumos y lo que deben tus clientes?\n\n' +
    'S\u00cd: todo en cero, para contarlo y registrarlo otra vez.\nNO: se mantienen las cantidades y deudas que ves ahora. Lo que tengan los repartidores vuelve a la planta.', ui.ButtonSet.YES_NO_CANCEL);
  if (b !== ui.Button.YES && b !== ui.Button.NO) { ui.alert('No se borr\u00f3 nada.'); return; }
  const cero = b === ui.Button.YES;
  const candado = LockService.getScriptLock();
  if (!candado.tryLock(25000)) { ui.alert('El sistema est\u00e1 en uso. Intenta otra vez en un minuto. No se borr\u00f3 nada.'); return; }
  let copia;
  try {
    copia = 'Respaldo BD Agua Nayely ' + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH.mm');
    libro_().copy(copia); // si el respaldo falla, no se borra nada
    MEMO = {};
    const juntos = {};
    if (!cero) leer_('Saldos').forEach(function (x) {
      if (!x.cantidad || x.item === 'CAJA' || x.ubicacion === FALTANTE) return;
      const u = x.ubicacion.indexOf('REP_LLENO:') === 0 ? LLENO : x.ubicacion.indexOf('REP_VACIO:') === 0 ? VACIO : x.ubicacion, k = x.item + '|' + u;
      juntos[k] = juntos[k] || { tipo: 'SALDO INICIAL', item: x.item, cantidad: 0, desde: EXTERNO, hacia: u, nota: 'Inicio despu\u00e9s de las pruebas' };
      juntos[k].cantidad = red_(juntos[k].cantidad + x.cantidad);
    });
    ['Ventas', 'Cobros', 'Gastos', 'Caja', 'Liquidaciones', 'Pedidos', 'Movimientos', 'Saldos', 'Auditoria'].forEach(function (h) {
      const hj = hoja_(h), f = hj.getLastRow();
      if (f > 1) hj.getRange(2, 1, f - 1, TABLAS[h].length).clearContent();
    });
    SpreadsheetApp.flush();
    MEMO = {};
    const adm = leer_('Usuarios').filter(function (x) { return x.rol === 'ADMIN'; })[0];
    const movs = Object.keys(juntos).map(function (k) { return juntos[k]; });
    if (movs.length) mover_(adm, movs, '');
    leer_('Clientes').slice().forEach(function (c) { actualizar_('Clientes', c._fila, cero ? { deuda: 0, ultimaCompra: '' } : { ultimaCompra: '' }); });
    leer_('Usuarios').slice().forEach(function (x) { if (x.rol !== 'ADMIN') actualizar_('Usuarios', x._fila, { ultimaLiq: ahora_() }); });
    PropertiesService.getScriptProperties().setProperty('NUMERO', '0');
    agregar_('Auditoria', { id: id_('a'), fecha: ahora_(), usuario: adm.usuario, accion: 'borrarPruebas', detalle: cero ? 'Todo en cero' : 'Se mantuvo el inventario' });
    SpreadsheetApp.flush();
  } finally { candado.releaseLock(); }
  ui.alert('Listo', 'Se borraron los datos de prueba. La pr\u00f3xima venta ser\u00e1 la N\u00b0 1.\n\nCopia de respaldo en tu Google Drive:\n' + copia + '\n\nRecarga la p\u00e1gina del sistema con Ctrl + F5.', ui.ButtonSet.OK);
}

/** La pagina web llama aqui. Solo se aceptan estas dos funciones. */
function doPost(ev) {
  let r;
  try {
    const p = JSON.parse(ev.postData.contents), a = Array.isArray(p.a) ? p.a : [];
    if (p.f === 'ingresar') r = ingresar_(a[0], a[1]);
    else if (p.f === 'api') r = api_(a[0], a[1], a[2], a[3]);
    else r = JSON.stringify({ ok: false, error: 'Solicitud no v\u00e1lida.' });
  } catch (x) { r = JSON.stringify({ ok: false, error: 'Solicitud no v\u00e1lida.' }); }
  return ContentService.createTextOutput(r).setMimeType(ContentService.MimeType.JSON);
}
function doGet() { return ContentService.createTextOutput('La base de datos de Agua Nayely est\u00e1 funcionando.'); }

/* ===================== ENTRADA DESDE LA WEB ===================== */

function ingresar_(usuario, clave) {
  return responder_(function () {
    usuario = String(usuario || '').trim().toLowerCase().slice(0, 40);
    clave = String(clave || '').slice(0, 100);
    const cache = CacheService.getScriptCache(), kf = 'fallos_' + usuario;
    const fallos = Number(cache.get(kf) || 0);
    if (fallos >= 6) throw aviso_('Demasiados intentos. Espera 10 minutos y vuelve a probar.');
    const u = leer_('Usuarios').filter(function (x) { return x.usuario === usuario; })[0];
    const hash = hash_(clave, u ? u.sal : 'x');
    if (!u || u.hash !== hash) {
      cache.put(kf, String(fallos + 1), 600);
      throw aviso_('Usuario o contrase\u00f1a incorrectos.');
    }
    if (u.activo !== 'SI') throw aviso_('Esta cuenta est\u00e1 bloqueada. Habla con el administrador.');
    cache.remove(kf);
    return { token: firmar_(u), cambiar: u.cambiar === 'SI', nombre: u.nombre };
  });
}

function api_(token, accion, json, op) {
  return responder_(function () {
    let u = verificar_(token);
    const a = Object.prototype.hasOwnProperty.call(ACCIONES, accion) ? ACCIONES[accion] : null;
    if (!a) throw aviso_('Acci\u00f3n desconocida.');
    const d = json ? JSON.parse(json) : {};
    if (u.cambiar === 'SI' && accion !== 'cambiarClave') throw aviso_('CAMBIAR_CLAVE');
    if (a.roles.indexOf(u.rol) < 0) throw aviso_('Tu cuenta no tiene permiso para esto.');
    if (!a.escribe) return a.f(u, d);

    const candado = LockService.getScriptLock();
    if (!candado.tryLock(25000)) throw aviso_('El sistema est\u00e1 ocupado. Intenta otra vez.');
    try {
      MEMO = {};
      u = verificar_(token);
      if (a.roles.indexOf(u.rol) < 0) throw aviso_('Tu cuenta no tiene permiso para esto.');
      const cache = CacheService.getScriptCache();
      const k = /^[a-z0-9-]{8,40}$/i.test(op || '') ? 'op_' + u.id + '_' + op : '';
      const previo = k && cache.get(k); // si el celular reintenta, no se registra dos veces
      if (previo) return { r: JSON.parse(previo), datos: accion === 'cambiarClave' ? null : datos_(u) };
      d._op = k ? op : '';
      const r = a.f(u, d) || {};
      delete d._op;
      const copia = JSON.parse(JSON.stringify(d));
      ['clave', 'actual', 'nueva', 'qr'].forEach(function (c) { if (c in copia) copia[c] = '***'; });
      agregar_('Auditoria', { id: id_('a'), fecha: ahora_(), usuario: u.usuario, accion: accion, detalle: JSON.stringify(copia).slice(0, 500) });
      SpreadsheetApp.flush();
      if (k) cache.put(k, JSON.stringify(r), 21600);
      return { r: r, datos: accion === 'cambiarClave' ? null : datos_(verificarId_(u.id)) };
    } finally { candado.releaseLock(); }
  });
}

function responder_(f) {
  MEMO = {};
  try { return JSON.stringify({ ok: true, v: f() }); }
  catch (e) {
    if (e && e.aviso) return JSON.stringify({ ok: false, error: e.message });
    console.error(e && e.stack || e);
    return JSON.stringify({ ok: false, error: 'No se pudo completar. Intenta otra vez; si se repite, avisa al administrador.' });
  }
}
function aviso_(t) { const e = new Error(t); e.aviso = true; return e; }

/* ===================== ACCIONES ===================== */

const TODOS = ['ADMIN', 'REPARTIDOR', 'PLANTA'], ADM = ['ADMIN'];
const ACCIONES = {
  inicio: { roles: TODOS, f: function (u) { return datos_(u); } },
  historial: { roles: TODOS, f: historial_ },
  reporte: { roles: ADM, f: reporte_ },
  movimientos: { roles: ADM, f: function () { return leerDesde_('Movimientos', Date.now() - 30 * 864e5).reverse().slice(0, 150); } },
  cambiarClave: { roles: TODOS, escribe: true, f: cambiarClave_ },
  venta: { roles: TODOS, escribe: true, f: venta_ },
  cobro: { roles: TODOS, escribe: true, f: cobro_ },
  gasto: { roles: TODOS, escribe: true, f: gasto_ },
  cliente: { roles: TODOS, escribe: true, f: cliente_ },
  anularVenta: { roles: ADM, escribe: true, f: anularVenta_ },
  ajusteCliente: { roles: ADM, escribe: true, f: ajusteCliente_ },
  bidones: { roles: ADM, escribe: true, f: bidones_ },
  llenado: { roles: ADM, escribe: true, f: llenado_ },
  carga: { roles: ADM, escribe: true, f: carga_ },
  conteo: { roles: ADM, escribe: true, f: conteo_ },
  insumo: { roles: ADM, escribe: true, f: insumo_ },
  compraInsumo: { roles: ADM, escribe: true, f: compraInsumo_ },
  producto: { roles: ADM, escribe: true, f: producto_ },
  pedido: { roles: ADM, escribe: true, f: pedido_ },
  estadoPedido: { roles: ADM, escribe: true, f: estadoPedido_ },
  liquidar: { roles: ADM, escribe: true, f: liquidar_ },
  caja: { roles: ADM, escribe: true, f: cajaManual_ },
  usuario: { roles: ADM, escribe: true, f: usuario_ },
  claveUsuario: { roles: ADM, escribe: true, f: claveUsuario_ },
  estadoUsuario: { roles: ADM, escribe: true, f: estadoUsuario_ },
  mantenimiento: { roles: ADM, escribe: true, f: mantenimiento_ },
  cambioHecho: { roles: ADM, escribe: true, f: cambioHecho_ },
  configurar: { roles: ADM, escribe: true, f: configurar_ }
};

/* ---------- Ventas ---------- */

function venta_(u, d) {
  const id = d._op ? 'v' + d._op : id_('v');
  const ya = d._op && leerDesde_('Ventas', Date.now() - 45 * 864e5).filter(function (x) { return x.id === id; })[0];
  if (ya) return notaDe_(ya);
  const metodo = opcion_(d.metodo, ['EFECTIVO', 'YAPE', 'FIADO'], 'Elige la forma de pago.');
  const prods = porId_(leer_('Productos'));
  let recargas = 0, envases = 0, total = 0;
  const detalle = [];
  (Array.isArray(d.lineas) ? d.lineas : []).slice(0, 30).forEach(function (l) {
    const p = prods[l.id], c = entero_(l.cantidad, 'cantidad');
    if (!c) return;
    if (!p || p.activo !== 'SI') throw aviso_('Un producto ya no est\u00e1 disponible. Actualiza la p\u00e1gina.');
    if (p.tipo === 'RECARGA') recargas += c; else envases += c;
    total += p.precio * c;
    detalle.push({ n: p.nombre, c: c, p: p.precio });
  });
  total = red_(total);
  if (!detalle.length) throw aviso_('Agrega al menos un bid\u00f3n.');
  if (d.total !== undefined && Math.abs(Number(d.total) - total) > 0.009) throw aviso_('El precio cambi\u00f3: ahora el total es S/ ' + total.toFixed(2) + '. Revisa la venta.');
  const vacios = entero_(d.vacios, 'bidones vac\u00edos');
  const cli = d.clienteId ? buscar_('Clientes', d.clienteId, 'El cliente no existe.') : null;
  if (!cli && metodo === 'FIADO') throw aviso_('Para vender fiado, elige un cliente.');
  if (!cli && vacios !== recargas) throw aviso_('Sin cliente registrado debes recibir un vac\u00edo por cada recarga. Si vas a prestar bidones, elige un cliente.');
  if (metodo === 'FIADO' && u.rol !== 'ADMIN') {
    const max = Number(config_().fiadoMax || 0);
    if (!max) throw aviso_('El administrador no ha activado la venta al fiado.');
    if (red_(cli.deuda + total) > max) throw aviso_('Supera el l\u00edmite de fiado de S/ ' + max.toFixed(2) + '. El cliente ya debe S/ ' + cli.deuda.toFixed(2) + '.');
  }
  let ped = null;
  if (d.pedidoId) {
    ped = buscar_('Pedidos', d.pedidoId, 'El pedido no existe.');
    if (ped.estado !== 'PENDIENTE') throw aviso_('Ese pedido ya fue atendido.');
    if (u.rol !== 'ADMIN' && ped.asignado !== u.id) throw aviso_('Ese pedido no est\u00e1 asignado a ti.');
  }
  const esRep = u.rol === 'REPARTIDOR';
  const origen = esRep ? 'REP_LLENO:' + u.id : LLENO, destVac = esRep ? 'REP_VACIO:' + u.id : VACIO;
  const donde = cli ? 'CLIENTE:' + cli.id : EXTERNO;
  const movs = [];
  if (recargas) movs.push({ tipo: 'VENTA', item: BIDON, cantidad: recargas, desde: origen, hacia: donde });
  if (envases) movs.push({ tipo: 'VENTA DE ENVASE', item: BIDON, cantidad: envases, desde: origen, hacia: EXTERNO });
  if (vacios) {
    // Si el cliente entrega m\u00e1s vac\u00edos de los que ten\u00eda prestados, el resto entra como bid\u00f3n propio de \u00e9l.
    const suyos = cli ? Math.min(vacios, saldo_(BIDON, donde) + recargas) : 0;
    if (suyos) movs.push({ tipo: 'VAC\u00cdO RECIBIDO', item: BIDON, cantidad: suyos, desde: donde, hacia: destVac });
    if (vacios - suyos) movs.push({ tipo: 'VAC\u00cdO RECIBIDO', item: BIDON, cantidad: vacios - suyos, desde: EXTERNO, hacia: destVac });
  }
  mover_(u, movs, id);
  const f = ahora_(), numero = correlativo_();
  agregar_('Ventas', {
    id: id, fecha: f, numero: numero, usuario: u.id, clienteId: cli ? cli.id : '', cliente: cli ? cli.nombre : 'Cliente de paso', sector: cli ? cli.sector : 'Sin sector',
    detalle: JSON.stringify(detalle), recargas: recargas, envases: envases, vacios: vacios, metodo: metodo, total: total,
    comision: red_(u.comision * (recargas + envases)), estado: 'OK', pedidoId: ped ? ped.id : ''
  });
  if (cli) actualizar_('Clientes', cli._fila, { deuda: red_(cli.deuda + (metodo === 'FIADO' ? total : 0)), ultimaCompra: f });
  if (ped) actualizar_('Pedidos', ped._fila, { estado: 'ENTREGADO', ventaId: id });
  if (u.rol === 'ADMIN' && metodo === 'EFECTIVO') caja_(u, 'VENTA', 'Venta N\u00b0 ' + numero, total, id);
  return { numero: numero, fecha: f, cliente: cli ? cli.nombre : 'Cliente de paso', celular: cli ? cli.celular : '', detalle: detalle, vacios: vacios, metodo: metodo, total: total };
}
function notaDe_(v) {
  return { numero: v.numero, fecha: v.fecha, cliente: v.cliente, celular: '', detalle: JSON.parse(v.detalle), vacios: v.vacios, metodo: v.metodo, total: v.total };
}

function anularVenta_(u, d) {
  const v = leerDesde_('Ventas', Date.now() - 60 * 864e5).filter(function (x) { return x.id === d.id; })[0];
  if (!v) throw aviso_('No se encontr\u00f3 la venta.');
  if (v.estado !== 'OK') throw aviso_('Esa venta ya est\u00e1 anulada.');
  const motivo = texto_(d.motivo, 'motivo de la anulaci\u00f3n', 160);
  const dueno = buscar_('Usuarios', v.usuario, 'No se encontr\u00f3 al vendedor.');
  if (dueno.rol !== 'ADMIN' && v.fecha <= dueno.ultimaLiq) throw aviso_('Esa venta ya entr\u00f3 en una liquidaci\u00f3n y no se puede anular.');
  const cli = v.clienteId ? buscar_('Clientes', v.clienteId, 'No se encontr\u00f3 al cliente.') : null;
  if (v.metodo === 'FIADO' && cli.deuda < v.total) throw aviso_('El cliente ya pag\u00f3 parte de esta venta. No se puede anular.');
  const movs = leerDesde_('Movimientos', v.fecha - 60000).filter(function (m) { return m.ref === v.id && m.tipo !== 'ANULACI\u00d3N'; });
  mover_(u, movs.reverse().map(function (m) { return { tipo: 'ANULACI\u00d3N', item: m.item, cantidad: m.cantidad, desde: m.hacia, hacia: m.desde, nota: 'Venta N\u00b0 ' + v.numero + ': ' + motivo }; }), v.id);
  titulos_(hoja_('Ventas'), 'Ventas');
  actualizar_('Ventas', v._fila, { estado: 'ANULADA', motivo: motivo, anulo: u.nombre, anulada: ahora_() });
  if (v.metodo === 'FIADO') actualizar_('Clientes', cli._fila, { deuda: red_(cli.deuda - v.total) });
  if (dueno.rol === 'ADMIN' && v.metodo === 'EFECTIVO') caja_(u, 'ANULACI\u00d3N', 'Venta N\u00b0 ' + v.numero + '. Motivo: ' + motivo, -v.total, v.id);
  if (v.pedidoId) {
    const p = leer_('Pedidos').filter(function (x) { return x.id === v.pedidoId; })[0];
    if (p) actualizar_('Pedidos', p._fila, { estado: 'PENDIENTE', ventaId: '' });
  }
}

function cobro_(u, d) {
  const id = d._op ? 'b' + d._op : id_('b');
  if (yaEsta_('Cobros', d._op, id)) return;
  const cli = buscar_('Clientes', d.clienteId, 'Elige un cliente.');
  const metodo = opcion_(d.metodo, ['EFECTIVO', 'YAPE'], 'Elige c\u00f3mo te pag\u00f3.');
  const monto = dinero_(d.monto, 'monto', true);
  if (monto > cli.deuda) throw aviso_(cli.nombre + ' solo debe S/ ' + cli.deuda.toFixed(2) + '.');
  agregar_('Cobros', { id: id, fecha: ahora_(), usuario: u.id, clienteId: cli.id, cliente: cli.nombre, metodo: metodo, monto: monto });
  actualizar_('Clientes', cli._fila, { deuda: red_(cli.deuda - monto) });
  if (u.rol === 'ADMIN' && metodo === 'EFECTIVO') caja_(u, 'COBRO', 'Deuda de ' + cli.nombre, monto, id);
}

/** Un registro reenviado desde un celular sin se\u00f1al no se guarda dos veces. */
function yaEsta_(hoja, op, id) {
  return !!op && leerDesde_(hoja, Date.now() - 45 * 864e5).some(function (x) { return x.id === id; });
}
function gasto_(u, d) {
  const id = d._op ? 'g' + d._op : id_('g');
  if (yaEsta_('Gastos', d._op, id)) return;
  registrarGasto_(u, texto_(d.categoria, 'categor\u00eda', 40), texto_(d.detalle, 'detalle', 120, true), dinero_(d.monto, 'monto', true), id);
}
function registrarGasto_(u, categoria, detalle, monto, id) {
  id = id || id_('g');
  agregar_('Gastos', { id: id, fecha: ahora_(), usuario: u.id, categoria: categoria, detalle: detalle, monto: monto });
  if (u.rol === 'ADMIN') caja_(u, 'GASTO', categoria + (detalle ? ': ' + detalle : ''), -monto, id);
}

/* ---------- Clientes ---------- */

function cliente_(u, d) {
  if (u.rol !== 'ADMIN' && config_().repClientes !== 'SI') throw aviso_('Solo el administrador puede agregar o cambiar clientes.');
  const c = { nombre: texto_(d.nombre, 'nombre', 80), celular: celular_(d.celular, true), sector: texto_(d.sector, 'sector', 50), direccion: texto_(d.direccion, 'direcci\u00f3n', 160, true) };
  const todos = leer_('Clientes');
  if (todos.some(function (x) { return x.id !== d.id && x.activo === 'SI' && x.nombre.toLowerCase() === c.nombre.toLowerCase() && x.sector.toLowerCase() === c.sector.toLowerCase(); })) throw aviso_('Ya tienes un cliente con ese nombre en ese sector.');
  if (d.id) { actualizar_('Clientes', buscar_('Clientes', d.id, 'El cliente no existe.')._fila, c); return { id: d.id }; }
  const id = id_('c');
  const tiene = u.rol === 'ADMIN' ? entero_(d.bidones, 'bidones prestados') : 0;
  if (tiene) mover_(u, [{ tipo: 'SALDO INICIAL', item: BIDON, cantidad: tiene, desde: EXTERNO, hacia: 'CLIENTE:' + id, nota: c.nombre }], id);
  agregar_('Clientes', Object.assign(c, { id: id, fecha: ahora_(), deuda: u.rol === 'ADMIN' ? dinero_(d.deuda, 'deuda') : 0, ultimaCompra: '', activo: 'SI' }));
  return { id: id };
}

function ajusteCliente_(u, d) {
  const c = buscar_('Clientes', d.id, 'El cliente no existe.');
  ajustar_(u, BIDON, 'CLIENTE:' + c.id, entero_(d.bidones, 'bidones prestados'), 'Ajuste de ' + c.nombre);
  actualizar_('Clientes', c._fila, { deuda: dinero_(d.deuda, 'deuda'), activo: d.activo === 'NO' ? 'NO' : 'SI' });
}

/* ---------- Inventario ---------- */

function bidones_(u, d) {
  const n = entero_(d.cantidad, 'cantidad', true);
  const t = opcion_(d.tipo, ['INICIAL', 'COMPRA', 'DANADO', 'BAJA'], 'Elige qu\u00e9 vas a registrar.');
  const est = opcion_(d.estado || 'VACIO', ['VACIO', 'LLENO'], 'Elige si est\u00e1n vac\u00edos o llenos.') === 'LLENO' ? LLENO : VACIO;
  const m = { INICIAL: ['SALDO INICIAL', EXTERNO, est], COMPRA: ['COMPRA', EXTERNO, est], DANADO: ['DA\u00d1ADO', est, DANADO], BAJA: ['BAJA', DANADO, EXTERNO] }[t];
  mover_(u, [{ tipo: m[0], item: BIDON, cantidad: n, desde: m[1], hacia: m[2], nota: texto_(d.nota, 'nota', 120, true) }], '');
  const costo = t === 'COMPRA' ? dinero_(d.costo, 'costo') : 0;
  if (costo) registrarGasto_(u, 'Bidones', n + ' bidones comprados', costo);
}

function llenado_(u, d) {
  const n = entero_(d.cantidad, 'cantidad', true);
  const movs = [{ tipo: 'LLENADO', item: BIDON, cantidad: n, desde: VACIO, hacia: LLENO }];
  leer_('Insumos').forEach(function (i) {
    if (i.activo === 'SI' && i.porLlenado > 0) movs.push({ tipo: 'USO EN LLENADO', item: i.id, cantidad: red_(i.porLlenado * n), desde: ALMACEN, hacia: EXTERNO, nota: i.nombre });
  });
  mover_(u, movs, id_('l'));
}

function carga_(u, d) {
  const r = buscar_('Usuarios', d.usuario, 'Elige un repartidor.');
  if (r.rol !== 'REPARTIDOR' || r.activo !== 'SI') throw aviso_('Elige un repartidor activo.');
  mover_(u, [{ tipo: 'CARGA', item: BIDON, cantidad: entero_(d.cantidad, 'cantidad', true), desde: LLENO, hacia: 'REP_LLENO:' + r.id, nota: r.nombre }], '');
}

function conteo_(u, d) {
  if (d.item === BIDON) {
    ajustar_(u, BIDON, LLENO, entero_(d.llenos, 'llenos'), 'Conteo f\u00edsico');
    ajustar_(u, BIDON, VACIO, entero_(d.vacios, 'vac\u00edos'), 'Conteo f\u00edsico');
  } else {
    const i = buscar_('Insumos', d.item, 'El insumo no existe.');
    ajustar_(u, i.id, ALMACEN, dinero_(d.cantidad, 'cantidad'), 'Conteo f\u00edsico de ' + i.nombre);
  }
}
function ajustar_(u, item, ubic, real, nota) {
  const dif = red_(real - saldo_(item, ubic));
  if (dif > 0) mover_(u, [{ tipo: 'AJUSTE', item: item, cantidad: dif, desde: EXTERNO, hacia: ubic, nota: nota }], '');
  if (dif < 0) mover_(u, [{ tipo: 'AJUSTE', item: item, cantidad: -dif, desde: ubic, hacia: EXTERNO, nota: nota }], '');
}

function insumo_(u, d) {
  const o = { nombre: texto_(d.nombre, 'nombre', 60), unidad: texto_(d.unidad, 'unidad', 20), minimo: dinero_(d.minimo, 'm\u00ednimo'), porLlenado: dinero_(d.porLlenado, 'uso por bid\u00f3n'), activo: d.activo === 'NO' ? 'NO' : 'SI' };
  if (d.id) { actualizar_('Insumos', buscar_('Insumos', d.id, 'El insumo no existe.')._fila, o); return; }
  const id = id_('i'), hay = dinero_(d.cantidad, 'cantidad');
  agregar_('Insumos', Object.assign(o, { id: id, fecha: ahora_() }));
  if (hay) mover_(u, [{ tipo: 'SALDO INICIAL', item: id, cantidad: hay, desde: EXTERNO, hacia: ALMACEN, nota: o.nombre }], '');
}
function compraInsumo_(u, d) {
  const i = buscar_('Insumos', d.id, 'El insumo no existe.'), n = dinero_(d.cantidad, 'cantidad', true), costo = dinero_(d.costo, 'costo');
  mover_(u, [{ tipo: 'COMPRA', item: i.id, cantidad: n, desde: EXTERNO, hacia: ALMACEN, nota: i.nombre }], '');
  if (costo) registrarGasto_(u, 'Insumos', n + ' ' + i.unidad + ' de ' + i.nombre, costo);
}

function producto_(u, d) {
  const o = { nombre: texto_(d.nombre, 'nombre', 60), tipo: opcion_(d.tipo, ['RECARGA', 'ENVASE'], 'Elige el tipo.'), precio: dinero_(d.precio, 'precio', true), activo: d.activo === 'NO' ? 'NO' : 'SI' };
  if (d.id) actualizar_('Productos', buscar_('Productos', d.id, 'El producto no existe.')._fila, o);
  else agregar_('Productos', Object.assign(o, { id: id_('p'), fecha: ahora_() }));
}

/* ---------- Pedidos ---------- */

function pedido_(u, d) {
  const c = buscar_('Clientes', d.clienteId, 'Elige un cliente.');
  agregar_('Pedidos', { id: id_('d'), fecha: ahora_(), clienteId: c.id, cliente: c.nombre, sector: c.sector, cantidad: entero_(d.cantidad, 'cantidad', true), nota: texto_(d.nota, 'nota', 160, true), asignado: vendedorOk_(d.asignado), estado: 'PENDIENTE', ventaId: '' });
}
function estadoPedido_(u, d) {
  const p = buscar_('Pedidos', d.id, 'El pedido no existe.');
  if (p.estado !== 'PENDIENTE') throw aviso_('Ese pedido ya fue atendido.');
  actualizar_('Pedidos', p._fila, d.cancelar ? { estado: 'CANCELADO' } : { asignado: vendedorOk_(d.asignado) });
}
function vendedorOk_(id) {
  if (!id) return '';
  if (buscar_('Usuarios', id, 'Elige un repartidor.').activo !== 'SI') throw aviso_('Esa cuenta est\u00e1 bloqueada.');
  return id;
}

/* ---------- Caja y liquidaci\u00f3n ---------- */

function cuenta_(r) {
  const des = r.ultimaLiq || r.fecha || 0;
  const c = { vendidos: 0, efectivo: 0, yape: 0, fiado: 0, cobroEfectivo: 0, cobroYape: 0, gastos: 0, comision: 0, vacios: 0 };
  const mio = function (x) { return x.usuario === r.id && x.fecha > des; };
  leerDesde_('Ventas', des).filter(mio).forEach(function (v) {
    if (v.estado !== 'OK') return;
    c.vendidos += v.recargas + v.envases; c.vacios += v.vacios; c.comision += v.comision;
    c[v.metodo.toLowerCase()] += v.total;
  });
  leerDesde_('Cobros', des).filter(mio).forEach(function (x) { if (x.metodo === 'EFECTIVO') c.cobroEfectivo += x.monto; else c.cobroYape += x.monto; });
  leerDesde_('Gastos', des).filter(mio).forEach(function (x) { c.gastos += x.monto; });
  Object.keys(c).forEach(function (k) { c[k] = red_(c[k]); });
  c.esperado = red_(c.efectivo + c.cobroEfectivo - c.gastos);
  c.llenos = saldo_(BIDON, 'REP_LLENO:' + r.id);
  c.enVacios = saldo_(BIDON, 'REP_VACIO:' + r.id);
  return c;
}

function liquidar_(u, d) {
  const r = buscar_('Usuarios', d.usuario, 'Elige un repartidor.');
  if (r.rol === 'ADMIN') throw aviso_('Las ventas del administrador ya entran directo a la caja.');
  const c = cuenta_(r), llenos = entero_(d.llenos, 'llenos'), vacios = entero_(d.vacios, 'vac\u00edos'), entregado = dinero_(d.entregado, 'dinero entregado');
  const movs = [];
  [['REP_LLENO:' + r.id, LLENO, c.llenos, llenos], ['REP_VACIO:' + r.id, VACIO, c.enVacios, vacios]].forEach(function (x) {
    const ok = Math.min(x[2], x[3]);
    if (ok) movs.push({ tipo: 'DEVOLUCI\u00d3N', item: BIDON, cantidad: ok, desde: x[0], hacia: x[1], nota: r.nombre });
    if (x[2] > x[3]) movs.push({ tipo: 'FALTANTE', item: BIDON, cantidad: x[2] - x[3], desde: x[0], hacia: FALTANTE, nota: r.nombre });
    if (x[3] > x[2]) movs.push({ tipo: 'SOBRANTE', item: BIDON, cantidad: x[3] - x[2], desde: EXTERNO, hacia: x[1], nota: r.nombre });
  });
  const id = id_('q');
  mover_(u, movs, id);
  const f = ahora_(), dif = red_(entregado - c.esperado);
  agregar_('Liquidaciones', { id: id, fecha: f, usuario: r.id, esperado: c.esperado, entregado: entregado, diferencia: dif, llenosEsperados: c.llenos, llenos: llenos, vaciosEsperados: c.enVacios, vacios: vacios, nota: texto_(d.nota, 'nota', 160, true) });
  actualizar_('Usuarios', r._fila, { ultimaLiq: f });
  if (entregado) caja_(u, 'LIQUIDACI\u00d3N', 'Entrega de ' + r.nombre, entregado, id);
  return { diferencia: dif };
}

function cajaManual_(u, d) {
  const t = opcion_(d.tipo, ['INGRESO', 'RETIRO'], 'Elige ingreso o retiro.'), m = dinero_(d.monto, 'monto', true);
  caja_(u, t, texto_(d.detalle, 'detalle', 120), t === 'INGRESO' ? m : -m, '');
}
function caja_(u, tipo, detalle, monto, ref) {
  agregar_('Caja', { id: id_('j'), fecha: ahora_(), tipo: tipo, detalle: detalle, monto: monto, usuario: u.id, ref: ref });
  ponerSaldo_('CAJA', 'CAJA', red_(saldo_('CAJA', 'CAJA') + monto));
}

/* ---------- Usuarios ---------- */

function usuario_(u, d) {
  const o = { nombre: texto_(d.nombre, 'nombre', 60), celular: celular_(d.celular, true), ruta: texto_(d.ruta, 'ruta', 40), comision: dinero_(d.comision, 'comisi\u00f3n'), meta: entero_(d.meta, 'meta') };
  if (d.id) { actualizar_('Usuarios', buscar_('Usuarios', d.id, 'La cuenta no existe.')._fila, o); return; }
  o.rol = opcion_(d.rol, ['REPARTIDOR', 'PLANTA'], 'Elige el tipo de cuenta.');
  o.usuario = String(d.usuario || '').trim().toLowerCase();
  if (!/^[a-z0-9._]{3,30}$/.test(o.usuario)) throw aviso_('El usuario necesita entre 3 y 30 letras o n\u00fameros, sin espacios ni tildes.');
  if (leer_('Usuarios').some(function (x) { return x.usuario === o.usuario; })) throw aviso_('Ese usuario ya existe. Prueba con otro.');
  crearCuenta_(o, claveOk_(d.clave));
}
function claveUsuario_(u, d) {
  const r = buscar_('Usuarios', d.id, 'La cuenta no existe.');
  if (r.rol === 'ADMIN') throw aviso_('Cambia tu propia contrase\u00f1a desde Ajustes.');
  ponerClave_(r, claveOk_(d.clave), 'SI');
}
function estadoUsuario_(u, d) {
  const r = buscar_('Usuarios', d.id, 'La cuenta no existe.');
  if (r.rol === 'ADMIN') throw aviso_('No puedes bloquear al administrador.');
  actualizar_('Usuarios', r._fila, { activo: r.activo === 'SI' ? 'NO' : 'SI', version: r.version + 1 });
}
function cambiarClave_(u, d) {
  if (hash_(String(d.actual || ''), u.sal) !== u.hash) throw aviso_('La contrase\u00f1a actual no es correcta.');
  const n = claveOk_(d.nueva);
  if (n === d.actual) throw aviso_('La contrase\u00f1a nueva debe ser distinta.');
  ponerClave_(u, n, 'NO');
  MEMO = {};
  return { token: firmar_(verificarId_(u.id)) };
}
function crearCuenta_(o, clave) {
  const sal = Utilities.getUuid();
  agregar_('Usuarios', Object.assign({}, o, { id: id_('u'), fecha: ahora_(), activo: 'SI', cambiar: 'SI', ultimaLiq: '', version: 1, sal: sal, hash: hash_(clave, sal) }));
}
function ponerClave_(r, clave, cambiar) {
  const sal = Utilities.getUuid();
  actualizar_('Usuarios', r._fila, { sal: sal, hash: hash_(clave, sal), cambiar: cambiar, version: r.version + 1 });
}
function claveOk_(c) {
  c = String(c || '');
  if (c.length < 8 || c.length > 100) throw aviso_('La contrase\u00f1a debe tener 8 caracteres como m\u00ednimo.');
  return c;
}

/* ---------- Mantenimiento y ajustes ---------- */

function mantenimiento_(u, d) {
  const o = { equipo: texto_(d.equipo, 'equipo', 60), cadaDias: entero_(d.cadaDias, 'd\u00edas', true), activo: d.activo === 'NO' ? 'NO' : 'SI', ultimo: dia0_(d.ultimo) };
  if (d.id) actualizar_('Mantenimiento', buscar_('Mantenimiento', d.id, 'No existe.')._fila, o);
  else agregar_('Mantenimiento', Object.assign(o, { id: id_('m'), fecha: ahora_() }));
}
function cambioHecho_(u, d) { actualizar_('Mantenimiento', buscar_('Mantenimiento', d.id, 'No existe.')._fila, { ultimo: ahora_() }); }

function configurar_(u, d) {
  const n = {
    negocio: texto_(d.negocio, 'nombre del negocio', 60), ruc: texto_(d.ruc, 'RUC', 11, true), registro: texto_(d.registro, 'registro sanitario', 40, true), direccion: texto_(d.direccion, 'direcci\u00f3n', 160, true), telefono: texto_(d.telefono, 'tel\u00e9fono', 60, true),
    metaDiaria: String(entero_(d.metaDiaria, 'meta')), fiadoMax: String(dinero_(d.fiadoMax, 'l\u00edmite de fiado')), repClientes: d.repClientes === 'NO' ? 'NO' : 'SI'
  };
  if (d.qr !== undefined) {
    if (d.qr && (d.qr.length > 48000 || !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+\/=]+$/.test(d.qr))) throw aviso_('La imagen del QR no es v\u00e1lida. Prueba con otra foto.');
    n.qr = d.qr;
  }
  leer_('Config').slice().forEach(function (f) { if (f.clave in n) { actualizar_('Config', f._fila, { valor: n[f.clave] }); delete n[f.clave]; } });
  Object.keys(n).forEach(function (k) { agregar_('Config', { clave: k, valor: n[k] }); }); // datos nuevos que la hoja a\u00fan no ten\u00eda
}

/* ===================== LECTURAS PARA LA PANTALLA ===================== */

function datos_(u) {
  const conf = config_(), adm = u.rol === 'ADMIN', hoy = dia0_(dia_(Date.now()));
  const sal = {};
  leer_('Saldos').forEach(function (s) { sal[s.item + '|' + s.ubicacion] = s.cantidad; });
  const S = function (i, k) { return sal[i + '|' + k] || 0; };
  const r = {
    yo: { id: u.id, nombre: u.nombre, rol: u.rol, ruta: u.ruta, usuario: u.usuario, comision: u.comision, meta: u.meta },
    bd: 4, hoy: hoy, conf: conf,
    productos: leer_('Productos').map(limpio_),
    clientes: leer_('Clientes').filter(function (c) { return adm || c.activo === 'SI'; }).map(function (c) { c = limpio_(c); c.bidones = S(BIDON, 'CLIENTE:' + c.id); return c; }),
    pedidos: leer_('Pedidos').filter(function (p) { return p.estado === 'PENDIENTE' && (adm || p.asignado === u.id); }).map(limpio_),
    disponible: u.rol === 'REPARTIDOR' ? S(BIDON, 'REP_LLENO:' + u.id) : S(BIDON, LLENO)
  };
  if (!adm) {
    r.cuenta = cuenta_(u);
    r.ventas = leerDesde_('Ventas', hoy).filter(function (v) { return v.usuario === u.id; }).map(limpio_).reverse();
    return r;
  }
  const us = leer_('Usuarios');
  r.usuarios = us.map(function (x) {
    const o = { id: x.id, nombre: x.nombre, celular: x.celular, ruta: x.ruta, usuario: x.usuario, rol: x.rol, activo: x.activo, comision: x.comision, meta: x.meta, ultimaLiq: x.ultimaLiq };
    if (x.rol !== 'ADMIN') o.cuenta = cuenta_(x);
    return o;
  });
  r.ventas = leerDesde_('Ventas', hoy - 6 * 864e5).map(limpio_).reverse();
  r.insumos = leer_('Insumos').map(function (i) { i = limpio_(i); i.stock = S(i.id, ALMACEN); return i; });
  r.mantenimiento = leer_('Mantenimiento').map(limpio_);
  const inv = { llenos: S(BIDON, LLENO), vacios: S(BIDON, VACIO), danados: S(BIDON, DANADO), faltantes: S(BIDON, FALTANTE), clientes: 0, reparto: 0 };
  Object.keys(sal).forEach(function (k) {
    if (k.indexOf('BIDON|CLIENTE:') === 0) inv.clientes += sal[k];
    if (k.indexOf('BIDON|REP_') === 0) inv.reparto += sal[k];
  });
  inv.total = inv.llenos + inv.vacios + inv.danados + inv.clientes + inv.reparto;
  r.inv = inv;
  r.cajaSaldo = S('CAJA', 'CAJA');
  r.caja = leerDesde_('Caja', hoy - 6 * 864e5).map(limpio_).reverse().slice(0, 80);
  r.liquidaciones = leerDesde_('Liquidaciones', hoy - 30 * 864e5).map(limpio_).reverse().slice(0, 40);
  return r;
}

function historial_(u, d) {
  const desde = Date.now() - 120 * 864e5, id = String(d.id || '');
  const v = leerDesde_('Ventas', desde).filter(function (x) { return x.clienteId === id; }).map(function (x) { return { f: x.fecha, t: 'Venta N\u00b0 ' + x.numero, q: x.recargas + x.envases, m: x.metodo, s: x.total, e: x.estado, r: x.motivo, v: { id: x.id, numero: x.numero, fecha: x.fecha, clienteId: x.clienteId, cliente: x.cliente, detalle: x.detalle, vacios: x.vacios, metodo: x.metodo, total: x.total, estado: x.estado } }; });
  const c = leerDesde_('Cobros', desde).filter(function (x) { return x.clienteId === id; }).map(function (x) { return { f: x.fecha, t: 'Pago de deuda', m: x.metodo, s: x.monto, e: 'OK' }; });
  return v.concat(c).sort(function (a, b) { return b.f - a.f; }).slice(0, 40);
}

function reporte_(u, d) {
  const des = dia0_(d.desde), has = dia0_(d.hasta) + 864e5;
  if (has <= des) throw aviso_('La fecha final debe ser igual o posterior a la inicial.');
  const en = function (x) { return x.fecha >= des && x.fecha < has; };
  const nombres = {}; leer_('Usuarios').forEach(function (x) { nombres[x.id] = x.nombre; });
  const r = { ventas: 0, bidones: 0, gastos: 0, cobrado: 0, metodos: { EFECTIVO: 0, YAPE: 0, FIADO: 0 }, vendedores: {}, sectores: {}, categorias: {}, dias: {}, lista: [] };
  leerDesde_('Ventas', des).filter(en).forEach(function (v) {
    const q = v.recargas + v.envases, n = nombres[v.usuario] || '-';
    r.lista.push({ fecha: v.fecha, numero: v.numero, vendedor: n, cliente: v.cliente, sector: v.sector, bidones: q, vacios: v.vacios, metodo: v.metodo, total: v.total, estado: v.estado, motivo: v.motivo, anulo: v.anulo, anulada: v.anulada });
    if (v.estado !== 'OK') return;
    r.ventas += v.total; r.bidones += q; r.metodos[v.metodo] += v.total;
    const w = r.vendedores[n] = r.vendedores[n] || { bidones: 0, total: 0, comision: 0 };
    w.bidones += q; w.total += v.total; w.comision += v.comision;
    r.sectores[v.sector] = (r.sectores[v.sector] || 0) + q;
    const k = dia_(v.fecha); r.dias[k] = (r.dias[k] || 0) + q;
  });
  leerDesde_('Gastos', des).filter(en).forEach(function (g) { r.gastos += g.monto; r.categorias[g.categoria] = (r.categorias[g.categoria] || 0) + g.monto; });
  leerDesde_('Cobros', des).filter(en).forEach(function (c) { r.cobrado += c.monto; });
  r.ventas = red_(r.ventas); r.gastos = red_(r.gastos); r.cobrado = red_(r.cobrado); r.resultado = red_(r.ventas - r.gastos);
  return r;
}

/* ===================== MOVIMIENTOS Y SALDOS ===================== */

function saldo_(item, ubic) {
  const f = leer_('Saldos').filter(function (s) { return s.item === item && s.ubicacion === ubic; })[0];
  return f ? f.cantidad : 0;
}
function ponerSaldo_(item, ubic, n) {
  const f = leer_('Saldos').filter(function (s) { return s.item === item && s.ubicacion === ubic; })[0];
  if (f) actualizar_('Saldos', f._fila, { cantidad: n });
  else agregar_('Saldos', { item: item, ubicacion: ubic, cantidad: n });
}
/** Mueve existencias. Primero comprueba todo; si algo no alcanza, no guarda nada. */
function mover_(u, movs, ref) {
  const n = {};
  const val = function (i, k) { const c = i + '|' + k; if (!(c in n)) n[c] = { i: i, k: k, v: saldo_(i, k) }; return n[c]; };
  movs.forEach(function (m) {
    if (m.desde !== EXTERNO) {
      const o = val(m.item, m.desde);
      o.v = red_(o.v - m.cantidad);
      if (o.v < 0) throw aviso_(faltan_(m, red_(o.v + m.cantidad)));
    }
    if (m.hacia !== EXTERNO) { const o = val(m.item, m.hacia); o.v = red_(o.v + m.cantidad); }
  });
  const f = ahora_();
  agregarVarios_('Movimientos', movs.map(function (m) { return { id: id_('x'), fecha: f, tipo: m.tipo, item: m.item, cantidad: m.cantidad, desde: m.desde, hacia: m.hacia, usuario: u.id, ref: ref || '', nota: m.nota || '' }; }));
  Object.keys(n).forEach(function (c) { ponerSaldo_(n[c].i, n[c].k, n[c].v); });
}
function faltan_(m, hay) {
  const q = hay + ' ';
  if (m.desde === LLENO) return 'No alcanza: hay ' + q + 'bidones llenos en la planta.';
  if (m.desde === VACIO) return 'No alcanza: hay ' + q + 'bidones vac\u00edos en la planta.';
  if (m.desde === DANADO) return 'Solo hay ' + q + 'bidones da\u00f1ados.';
  if (m.desde === ALMACEN) return 'No alcanza ' + (m.nota || 'el insumo') + ': quedan ' + hay + '.';
  if (m.desde.indexOf('REP_LLENO') === 0) return 'No alcanza: al repartidor le quedan ' + q + 'bidones llenos. El administrador debe registrar la carga.';
  if (m.desde.indexOf('REP_VACIO') === 0) return 'El repartidor solo tiene ' + q + 'bidones vac\u00edos.';
  return 'No alcanzan los bidones: hay ' + hay + '.';
}

/* ===================== HOJAS ===================== */

let MEMO = {}, LIBRO = null;

function libro_() {
  if (!LIBRO) {
    const id = PropertiesService.getScriptProperties().getProperty('LIBRO');
    if (!id) throw aviso_('Falta instalar: abre la hoja de Google y usa el men\u00fa "Agua Nayely".');
    LIBRO = SpreadsheetApp.openById(id);
  }
  return LIBRO;
}
function hoja_(n) { const h = libro_().getSheetByName(n); if (!h) throw new Error('Falta la hoja ' + n); return h; }

function objeto_(n, fila, num) {
  const o = { _fila: num };
  TABLAS[n].forEach(function (c, i) {
    const v = fila[i];
    if (FECHAS.indexOf(c) >= 0) o[c] = v instanceof Date ? v.getTime() : (Number(v) || 0);
    else if (NUMEROS.indexOf(c) >= 0) o[c] = Number(v) || 0;
    else o[c] = String(v === null || v === undefined ? '' : v).trim();
  });
  return o;
}
function limpio_(o) { const c = Object.assign({}, o); delete c._fila; return c; }

function leer_(n) {
  if (!MEMO[n]) {
    const h = hoja_(n), f = h.getLastRow();
    MEMO[n] = f < 2 ? [] : h.getRange(2, 1, f - 1, TABLAS[n].length).getValues().map(function (x, i) { return objeto_(n, x, i + 2); });
  }
  return MEMO[n];
}
/** Lee desde el final hacia arriba solo lo necesario, para que siga r\u00e1pido con los a\u00f1os. */
function leerDesde_(n, desde) {
  if (MEMO[n]) return MEMO[n].filter(function (x) { return x.fecha >= desde; });
  const k = n + '@';
  if (MEMO[k] && MEMO[k].desde <= desde) return MEMO[k].filas.filter(function (x) { return x.fecha >= desde; });
  const h = hoja_(n), B = 800;
  let fin = h.getLastRow(), filas = [];
  while (fin >= 2) {
    const ini = Math.max(2, fin - B + 1);
    const b = h.getRange(ini, 1, fin - ini + 1, TABLAS[n].length).getValues().map(function (x, i) { return objeto_(n, x, ini + i); });
    filas = b.concat(filas);
    if (b[0].fecha < desde) break;
    fin = ini - 1;
  }
  filas = filas.filter(function (x) { return x.fecha >= desde; });
  MEMO[k] = { desde: desde, filas: filas };
  return filas;
}
function celda_(c, v) {
  if (FECHAS.indexOf(c) >= 0) return v ? new Date(v) : '';
  if (NUMEROS.indexOf(c) >= 0) return Number(v) || 0;
  v = String(v === undefined || v === null ? '' : v);
  return /^[=+\-@']/.test(v) ? ' ' + v : v; // evita que un texto se convierta en f\u00f3rmula
}
function agregar_(n, o) { agregarVarios_(n, [o]); }
function agregarVarios_(n, lista) {
  if (!lista.length) return;
  const h = hoja_(n), f = h.getLastRow() + 1, cols = TABLAS[n];
  if (f + lista.length - 1 > h.getMaxRows()) h.insertRowsAfter(h.getMaxRows(), 500);
  const filas = lista.map(function (o) { return cols.map(function (c) { return celda_(c, o[c]); }); });
  h.getRange(f, 1, filas.length, cols.length).setValues(filas);
  // La copia en memoria se mantiene al d\u00eda para no volver a leer la hoja.
  filas.forEach(function (x, i) {
    if (MEMO[n]) MEMO[n].push(objeto_(n, x, f + i));
    if (MEMO[n + '@']) MEMO[n + '@'].filas.push(objeto_(n, x, f + i));
  });
}
function actualizar_(n, fila, cambios) {
  const h = hoja_(n), cols = TABLAS[n], m = MEMO[n] && MEMO[n][fila - 2];
  delete MEMO[n + '@'];
  if (m) {
    const nuevo = cols.map(function (c) { return celda_(c, c in cambios ? cambios[c] : m[c]); });
    h.getRange(fila, 1, 1, cols.length).setValues([nuevo]);
    MEMO[n][fila - 2] = objeto_(n, nuevo, fila);
  } else {
    Object.keys(cambios).forEach(function (c) { h.getRange(fila, cols.indexOf(c) + 1).setValue(celda_(c, cambios[c])); });
    delete MEMO[n];
  }
}
function buscar_(n, id, msg) {
  const f = leer_(n).filter(function (x) { return x.id === String(id || ''); })[0];
  if (!f) throw aviso_(msg);
  return f;
}
function porId_(l) { const o = {}; l.forEach(function (x) { o[x.id] = x; }); return o; }
function config_() { const o = {}; leer_('Config').forEach(function (f) { o[f.clave] = f.valor; }); return o; }
function correlativo_() {
  const p = PropertiesService.getScriptProperties(), n = Number(p.getProperty('NUMERO') || 0) + 1;
  p.setProperty('NUMERO', String(n));
  return n;
}

/* ===================== SEGURIDAD Y VALIDACI\u00d3N ===================== */

function secreto_() { return PropertiesService.getScriptProperties().getProperty('SECRETO') || ''; }
function hash_(clave, sal) {
  const s = secreto_();
  let b = Utilities.computeHmacSha256Signature(sal + '|' + clave, s);
  for (let i = 0; i < 300; i++) b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, b);
  return 'h' + Utilities.base64EncodeWebSafe(b);
}
function firmar_(u) {
  const t = [u.id, u.version, Date.now() + HORAS_SESION * 36e5].join('.');
  return t + '.' + Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(t, secreto_()));
}
function verificar_(token) {
  const p = String(token || '').split('.'), t = p.slice(0, 3).join('.');
  if (p.length !== 4 || !secreto_() || p[3] !== Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(t, secreto_())) || Number(p[2]) < Date.now()) throw aviso_('SESION');
  const u = verificarId_(p[0]);
  if (String(u.version) !== p[1]) throw aviso_('SESION');
  return u;
}
function verificarId_(id) {
  const u = leer_('Usuarios').filter(function (x) { return x.id === id; })[0];
  if (!u || u.activo !== 'SI') throw aviso_('SESION');
  return u;
}
function claveTemporal_() {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid()).slice(0, 10).map(function (b) { return a[(b + 256) % a.length]; }).join('');
}
function id_(p) { return p + Utilities.getUuid().replace(/-/g, '').slice(0, 12); }

let ULTIMA = 0;
function ahora_() { ULTIMA = Math.max(Date.now(), ULTIMA + 1); return ULTIMA; }
function dia_(ms) { return Utilities.formatDate(new Date(ms), TZ, 'yyyy-MM-dd'); }
function dia0_(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) throw aviso_('Revisa la fecha.');
  return new Date(s + 'T00:00:00-05:00').getTime();
}
function red_(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }
function texto_(v, campo, max, opcional) {
  v = String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
  if (!v && !opcional) throw aviso_('Completa: ' + campo + '.');
  return v;
}
function numero_(v, campo) {
  const n = v === '' || v === undefined || v === null ? 0 : Number(String(v).replace(',', '.'));
  if (!isFinite(n) || n < 0 || n > 1e7) throw aviso_('Revisa: ' + campo + '.');
  return n;
}
function entero_(v, campo, obligatorio) {
  const n = numero_(v, campo);
  if (n !== Math.floor(n)) throw aviso_('Usa un n\u00famero entero en: ' + campo + '.');
  if (obligatorio && !n) throw aviso_('Escribe un n\u00famero mayor que cero en: ' + campo + '.');
  return n;
}
function dinero_(v, campo, obligatorio) {
  const n = red_(numero_(v, campo));
  if (obligatorio && !n) throw aviso_('Escribe un n\u00famero mayor que cero en: ' + campo + '.');
  return n;
}
function celular_(v, opcional) {
  v = String(v || '').replace(/\D/g, '');
  if (v.length === 11 && v.indexOf('51') === 0) v = v.slice(2);
  if (!v && opcional) return '';
  if (v.length !== 9) throw aviso_('El celular debe tener 9 d\u00edgitos.');
  return v;
}
function opcion_(v, lista, msg) { if (lista.indexOf(v) < 0) throw aviso_(msg); return v; }
