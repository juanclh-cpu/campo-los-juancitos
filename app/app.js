/* Campo — registro de lo que pasa en el campo.
   Todo se guarda primero en el celular y se manda cuando hay señal.
   Sin frameworks: un solo archivo, para que ande rápido en un Android barato. */

'use strict';

// ===========================================================================
// 1. Cosas sueltas
// ===========================================================================

/* Subir esto y VERSION en sw.js juntos en cada cambio. Se ve abajo de la
   pantalla principal, para saber de un vistazo qué versión tiene el teléfono. */
var VERSION = 'v22';

var ENTRADA_CAMPO = 'Entrada al campo';
var SALIDA_CAMPO = 'Salida del campo';
var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function uuid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    var r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

function hoyISO() {
  var d = new Date();
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' +
    ('0' + d.getDate()).slice(-2);
}

function ahoraISO() {
  var d = new Date();
  return hoyISO() + 'T' + ('0' + d.getHours()).slice(-2) + ':' +
    ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2);
}

/**
 * La hora de hace unos segundos. Sirve cuando se guardan varios registros de
 * una vez y el orden importa: la corrección de carga tiene que haber pasado
 * antes del movimiento que la usa.
 */
function ahoraISOMenos(segundos) {
  var d = new Date(new Date().getTime() - (segundos || 0) * 1000);
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' +
    ('0' + d.getDate()).slice(-2) + 'T' + ('0' + d.getHours()).slice(-2) + ':' +
    ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2);
}

function diasDesde(iso, dias) {
  var d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + dias);
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' +
    ('0' + d.getDate()).slice(-2);
}

/** "viernes 31 de octubre" — y "Hoy" / "Ayer" cuando corresponde. */
function fechaEnPalabras(iso, corto) {
  if (iso === hoyISO()) return 'Hoy';
  if (iso === diasDesde(hoyISO(), -1)) return 'Ayer';
  if (iso === diasDesde(hoyISO(), -2)) return 'Anteayer';
  var d = new Date(iso + 'T12:00:00');
  if (corto) return d.getDate() + '/' + (d.getMonth() + 1);
  return DIAS[d.getDay()] + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()];
}

function numeroLindo(n) {
  var s = String(n).replace('.', ',');
  return s;
}

function el(tag, clase, texto) {
  var e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto !== undefined && texto !== null) e.textContent = texto;
  return e;
}

function boton(texto, alApretar, clase) {
  var b = el('button', clase, texto);
  b.addEventListener('click', alApretar);
  return b;
}

// ===========================================================================
// 2. Configuración guardada en el celular
// ===========================================================================

var CFG = {api: '', token: '', dispositivo: '', persona: ''};
var PREFS = {};
var CAT = null;

function cargarCfg() {
  try {
    var c = JSON.parse(localStorage.getItem('cfg') || '{}');
    Object.keys(c).forEach(function (k) { CFG[k] = c[k]; });
  } catch (e) {}
  try { PREFS = JSON.parse(localStorage.getItem('prefs') || '{}'); } catch (e) { PREFS = {}; }
  try { CAT = JSON.parse(localStorage.getItem('catalogos') || 'null'); } catch (e) { CAT = null; }
  if (!CFG.dispositivo) {
    CFG.dispositivo = 'celu-' + uuid().slice(0, 6);
    guardarCfg();
  }
}

function guardarCfg() { localStorage.setItem('cfg', JSON.stringify(CFG)); }
function guardarPrefs() { localStorage.setItem('prefs', JSON.stringify(PREFS)); }

function guardarCatalogos(c) {
  CAT = c;
  localStorage.setItem('catalogos', JSON.stringify(c));
  localStorage.setItem('catalogos_fecha', hoyISO());
}

/** Potreros agrupados por lote, respetando el orden numérico de los lotes. */
function potrerosPorLote() {
  var grupos = {};
  (CAT && CAT.potreros ? CAT.potreros : []).forEach(function (p) {
    var lote = p.lote || 'Otros';
    if (!grupos[lote]) grupos[lote] = [];
    grupos[lote].push(p);
  });
  return Object.keys(grupos).sort(function (a, b) {
    var na = parseInt(a, 10), nb = parseInt(b, 10);
    if (isNaN(na) && isNaN(nb)) return a.localeCompare(b);
    if (isNaN(na)) return 1;
    if (isNaN(nb)) return -1;
    return na - nb;
  }).map(function (lote) { return {lote: lote, potreros: grupos[lote]}; });
}

function datosPotrero(id) {
  var lista = (CAT && CAT.potreros) ? CAT.potreros : [];
  for (var i = 0; i < lista.length; i++) if (lista[i].id === id) return lista[i];
  return null;
}

/** Días desde el último registro cargado en este celular. null si nunca. */
function diasSinCargar() {
  if (!PREFS.ultimoRegistro) return null;
  var d = new Date(PREFS.ultimoRegistro + 'T12:00:00');
  var hoy = new Date(hoyISO() + 'T12:00:00');
  return Math.round((hoy - d) / 86400000);
}

function recordarPotrero(id) {
  if (!id || id === ENTRADA_CAMPO || id === SALIDA_CAMPO) return;
  var u = (PREFS.ultimosPotreros || []).filter(function (p) { return p !== id; });
  u.unshift(id);
  PREFS.ultimosPotreros = u.slice(0, 3);
  guardarPrefs();
}

// ===========================================================================
// 3. Base de datos del celular (IndexedDB)
// ===========================================================================

var BD = null;

/**
 * La base del celular, donde esperan los registros hasta que haya señal.
 * Se puede llamar las veces que haga falta: si ya está abierta, contesta al
 * toque. Si la primera vez falla (el navegador todavía no la dejó abrir),
 * se vuelve a intentar antes de guardar, en vez de perder el registro.
 */
function abrirBD() {
  if (BD) return Promise.resolve(BD);
  return new Promise(function (listo, falla) {
    var p = indexedDB.open('campo', 1);
    p.onupgradeneeded = function (e) {
      var bd = e.target.result;
      if (!bd.objectStoreNames.contains('cola')) {
        bd.createObjectStore('cola', {keyPath: 'id'});
      }
      if (!bd.objectStoreNames.contains('enviados')) {
        bd.createObjectStore('enviados', {keyPath: 'id'});
      }
    };
    p.onsuccess = function (e) { BD = e.target.result; listo(BD); };
    p.onerror = function () { falla(p.error); };
  });
}

function tx(almacen, modo) {
  return BD.transaction(almacen, modo).objectStore(almacen);
}

function pedir(peticion) {
  return new Promise(function (listo, falla) {
    peticion.onsuccess = function () { listo(peticion.result); };
    peticion.onerror = function () { falla(peticion.error); };
  });
}

function guardarEnCola(item) { return pedir(tx('cola', 'readwrite').put(item)); }
function sacarDeCola(id) { return pedir(tx('cola', 'readwrite').delete(id)); }
function leerCola() { return pedir(tx('cola', 'readonly').getAll()); }
function leerUnoDeCola(id) { return pedir(tx('cola', 'readonly').get(id)); }
function guardarEnviado(item) { return pedir(tx('enviados', 'readwrite').put(item)); }
function leerEnviados() { return pedir(tx('enviados', 'readonly').getAll()); }
function sacarEnviado(id) { return pedir(tx('enviados', 'readwrite').delete(id)); }

/** Tira de "enviados" lo que pasó de 24 horas: ahí sólo vive lo corregible. */
async function limpiarEnviados() {
  var limite = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  var todos = await leerEnviados();
  for (var i = 0; i < todos.length; i++) {
    if (!todos[i].guardado_en || todos[i].guardado_en < limite) {
      await sacarEnviado(todos[i].id);
    }
  }
}

// ===========================================================================
// 4. Hablar con la planilla
// ===========================================================================

function urlApi(params) {
  var q = Object.keys(params).map(function (k) {
    return k + '=' + encodeURIComponent(params[k]);
  }).join('&');
  return CFG.api + (CFG.api.indexOf('?') >= 0 ? '&' : '?') + q;
}

async function apiGet(accion, extra) {
  var params = Object.assign({accion: accion, token: CFG.token}, extra || {});
  var r = await fetch(urlApi(params), {method: 'GET', redirect: 'follow'});
  if (!r.ok) throw new Error('No pude leer la planilla');
  return await r.json();
}

async function apiPost(cuerpo) {
  cuerpo.token = CFG.token;
  cuerpo.dispositivo = CFG.dispositivo;
  cuerpo.persona = CFG.persona;
  // Sin encabezados propios: así el navegador no pide permiso extra al servidor.
  var r = await fetch(CFG.api, {
    method: 'POST',
    redirect: 'follow',
    body: JSON.stringify(cuerpo)
  });
  if (!r.ok) throw new Error('No pude escribir en la planilla');
  return await r.json();
}

// ===========================================================================
// 5. Cola de envío
// ===========================================================================

var ESTADO = {pendientes: 0, problemas: 0, enviando: false, ultimoEnvio: null};

/* Cómo quedó el stock después de cada guardado, por id de registro. Lo manda
   el script con la respuesta del POST: la cuenta la hace la planilla, no el
   teléfono. Se usa una vez, para mostrar la pantalla, y se tira. */
var ESTADO_STOCK_POR_ID = {};
var TEMPORIZADOR = null;

async function contarCola() {
  if (!BD) { ESTADO.pendientes = 0; return; }
  var cola = await leerCola();
  ESTADO.pendientes = cola.filter(function (c) { return !c.error; }).length;
  ESTADO.problemas = cola.filter(function (c) { return !!c.error; }).length;
  return cola;
}

/** Pone un registro en la cola y dispara el envío. */
async function encolarGuardar(registro, sinMandar) {
  if (!BD) await abrirBD();
  registro.cargado_en = registro.cargado_en || ahoraISO();
  registro.persona = registro.persona || CFG.persona;
  registro.dispositivo = CFG.dispositivo;
  registro.origen_carga = 'App';
  PREFS.ultimoRegistro = hoyISO();
  guardarPrefs();
  await guardarEnCola({
    id: registro.id, op: 'guardar', tipo: registro.hoja,
    registro: registro, creado: new Date().toISOString(), error: ''
  });
  await contarCola();
  if (!sinMandar) sincronizar();
}

async function encolarBorrar(tipo, idRegistro) {
  var enCola = await leerUnoDeCola(idRegistro);
  if (enCola && enCola.op === 'guardar') {
    // Todavía no salió del celular: lo saco y listo.
    await sacarDeCola(idRegistro);
    await contarCola();
    return;
  }
  await guardarEnCola({
    id: 'borrar-' + idRegistro, op: 'borrar', tipo: tipo, idRegistro: idRegistro,
    creado: new Date().toISOString(), error: ''
  });
  await sacarEnviado(idRegistro);
  await contarCola();
  sincronizar();
}

/**
 * Manda todo lo que está esperando. Si un registro ya estaba en la planilla,
 * el script contesta "repetido" y lo sacamos igual: reenviar no duplica.
 */
async function sincronizar(forzar) {
  // Puede llamarse antes de que termine de abrirse la base del celular (al
  // volver a la app, por ejemplo). Sin base no hay cola que mandar.
  if (!BD) return;
  if (ESTADO.enviando) return;
  if (!CFG.api || !CFG.token) return;
  if (!navigator.onLine && !forzar) { pintarEstado(); return; }

  var cola = await leerCola();
  var pendientes = cola.filter(function (c) { return !c.error; });
  if (!pendientes.length) { pintarEstado(); return; }

  ESTADO.enviando = true;
  pintarEstado();
  try {
    var borrados = pendientes.filter(function (c) { return c.op === 'borrar'; });
    for (var i = 0; i < borrados.length; i++) {
      try {
        var rb = await apiPost({accion: 'borrar', hoja: borrados[i].tipo,
          id: borrados[i].idRegistro});
        if (rb.ok || (rb.error && /no encontr/i.test(rb.error))) {
          await sacarDeCola(borrados[i].id);
        } else {
          await marcarProblema(borrados[i], rb.error || 'No se pudo borrar');
        }
      } catch (e) { break; }   // sin señal: queda para después
    }

    // En el orden en que pasaron las cosas en el campo, no en el que la base
    // los devuelve: la planilla valida cada movimiento contra lo que hay en el
    // potrero, y un recuento que llega después del movimiento que lo usa no
    // sirve de nada.
    var guardar = pendientes.filter(function (c) { return c.op === 'guardar'; })
      .sort(function (a, b) {
        var fa = (a.registro.fecha || '') + ' ' + (a.registro.cargado_en || '');
        var fb = (b.registro.fecha || '') + ' ' + (b.registro.cargado_en || '');
        return fa < fb ? -1 : (fa > fb ? 1 : 0);
      });
    while (guardar.length) {
      // Con foto van de a pocos: pesan y la red del campo es flaca.
      var conFoto = guardar.slice(0, 3).some(function (c) { return !!c.registro.foto; });
      var lote = guardar.splice(0, conFoto ? 2 : 10);
      var respuesta = await apiPost({
        accion: 'guardar',
        registros: lote.map(function (c) { return c.registro; })
      });
      if (!respuesta.ok) {
        if (respuesta.codigo === 'token') {
          for (var k = 0; k < lote.length; k++) {
            await marcarProblema(lote[k], 'Hay que activar la app de nuevo');
          }
        }
        break;
      }
      var porId = {};
      (respuesta.resultados || []).forEach(function (r) { porId[r.id] = r; });
      if (respuesta.estado_stock) {
        lote.forEach(function (c) { ESTADO_STOCK_POR_ID[c.id] = respuesta.estado_stock; });
      }
      for (var j = 0; j < lote.length; j++) {
        var res = porId[lote[j].id];
        if (!res) continue;
        if (res.estado === 'guardado' || res.estado === 'repetido') {
          await sacarDeCola(lote[j].id);
          await guardarEnviado({
            id: lote[j].id, tipo: lote[j].tipo, registro: lote[j].registro,
            guardado_en: new Date().toISOString()
          });
        } else {
          await marcarProblema(lote[j], res.mensaje || 'No se pudo guardar');
        }
      }
      ESTADO.ultimoEnvio = ahoraISO();
    }
  } catch (e) {
    // Sin señal o la planilla no contesta: se reintenta solo.
  } finally {
    ESTADO.enviando = false;
    await contarCola();
    pintarEstado();
    programarReintento();
  }
}

async function marcarProblema(item, mensaje) {
  item.error = mensaje;
  await guardarEnCola(item);
}

function programarReintento() {
  if (TEMPORIZADOR) clearTimeout(TEMPORIZADOR);
  if (ESTADO.pendientes > 0) {
    TEMPORIZADOR = setTimeout(function () { sincronizar(); }, 60000);
  }
}

window.addEventListener('online', function () { sincronizar(true); });
document.addEventListener('visibilitychange', function () {
  if (!document.hidden) sincronizar();
});

// ===========================================================================
// 6. Navegación entre pantallas
// ===========================================================================

var PILA = [];
var RAIZ = document.getElementById('pantalla');

function ir(nombre, datos) {
  PILA.push({nombre: nombre, datos: datos || {}});
  pintar();
}

function reemplazar(nombre, datos) {
  PILA[PILA.length - 1] = {nombre: nombre, datos: datos || {}};
  pintar();
}

function volver() {
  PILA.pop();
  if (!PILA.length) PILA.push({nombre: 'inicio', datos: {}});
  pintar();
}

function alInicio() {
  PILA = [{nombre: 'inicio', datos: {}}];
  pintar();
}

function pintar() {
  var actual = PILA[PILA.length - 1];
  var armar = PANTALLAS[actual.nombre] || PANTALLAS.inicio;
  RAIZ.innerHTML = '';
  RAIZ.appendChild(armar(actual.datos || {}));
  window.scrollTo(0, 0);
}

/** Barra verde arriba + cuerpo. */
function marco(titulo, cuerpo, opciones) {
  opciones = opciones || {};
  var cont = document.createDocumentFragment();
  var barra = el('div', 'barra');
  if (!opciones.sinVolver) {
    barra.appendChild(boton('‹', opciones.alVolver || volver, 'volver'));
  }
  barra.appendChild(el('h1', null, titulo));
  if (opciones.derecha) barra.appendChild(opciones.derecha);
  cont.appendChild(barra);
  var c = el('div', 'cuerpo');
  if (Array.isArray(cuerpo)) {
    cuerpo.forEach(function (n) { if (n) c.appendChild(n); });
  } else if (cuerpo) {
    c.appendChild(cuerpo);
  }
  cont.appendChild(c);
  return cont;
}

// ===========================================================================
// 7. Estado del envío
// ===========================================================================

function nodoEstado() {
  var d = el('div', 'estado');
  d.id = 'estado';
  var texto, clase;
  if (ESTADO.problemas > 0) {
    clase = 'problema';
    texto = '⚠ ' + ESTADO.problemas + (ESTADO.problemas === 1
      ? ' registro con problema' : ' registros con problema');
    d.addEventListener('click', function () { ir('problemas'); });
  } else if (ESTADO.enviando) {
    clase = 'espera';
    texto = '↑ Mandando…';
  } else if (ESTADO.pendientes > 0) {
    clase = 'espera';
    texto = ESTADO.pendientes + (ESTADO.pendientes === 1
      ? ' registro esperando señal' : ' registros esperando señal');
  } else {
    clase = 'ok';
    texto = '✓ Todo enviado';
  }
  d.className = 'estado ' + clase;
  d.appendChild(el('span', null, texto));
  return d;
}

function pintarEstado() {
  var viejo = document.getElementById('estado');
  if (viejo && viejo.parentNode) viejo.parentNode.replaceChild(nodoEstado(), viejo);
}

// ===========================================================================
// 8. Pantallas: activación y PIN
// ===========================================================================

var PANTALLAS = {};

function decodificarCodigo(codigo) {
  var limpio = String(codigo).trim().replace(/^.*#a=/, '').replace(/\s+/g, '');
  var b64 = limpio.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  var datos = JSON.parse(decodeURIComponent(escape(atob(b64))));
  if (!datos.u || !datos.t) throw new Error('código incompleto');
  return datos;
}

PANTALLAS.activar = function (datos) {
  var cuerpo = [];
  if (datos.error) cuerpo.push(el('div', 'falta', datos.error));
  cuerpo.push(el('p', 'pregunta', 'Hay que activar la app'));
  cuerpo.push(el('p', null,
    'Pegá acá el código de activación que te pasó Juan Cruz. Es una sola vez.'));
  var caja = el('textarea');
  caja.rows = 4;
  caja.placeholder = 'Pegar el código acá';
  cuerpo.push(caja);
  cuerpo.push(boton('ACTIVAR', function () {
    var info;
    try {
      info = decodificarCodigo(caja.value);
    } catch (e) {
      return reemplazar('activar', {error: 'Ese código no sirve. Pedí uno nuevo.'});
    }
    CFG.api = info.u;
    CFG.token = info.t;
    guardarCfg();
    ir('nombre', {primera: true});
  }, 'ancho'));
  return marco('Activar', cuerpo, {sinVolver: true});
};

/**
 * Quién carga. Va en cada registro, así se sabe quién anotó qué.
 * Se pregunta una vez y se puede cambiar desde la pantalla principal.
 */
PANTALLAS.nombre = function (datos) {
  var cuerpo = [];
  if (datos.aviso) cuerpo.push(el('div', 'falta', datos.aviso));
  cuerpo.push(el('p', 'pregunta', '¿Cómo te llamás?'));
  cuerpo.push(el('p', null,
    'Va en cada cosa que cargues, para saber quién la anotó.'));
  var entrada = el('input');
  entrada.type = 'text';
  entrada.value = CFG.persona || '';
  entrada.placeholder = 'Tu nombre';
  entrada.autocapitalize = 'words';
  cuerpo.push(entrada);
  cuerpo.push(boton('LISTO', async function () {
    var nombre = entrada.value.trim();
    if (!nombre) {
      return reemplazar('nombre', Object.assign({}, datos,
        {aviso: 'Escribí tu nombre para seguir.'}));
    }
    CFG.persona = nombre;
    guardarCfg();
    if (datos.primera) {
      PILA = [{nombre: 'inicio', datos: {}}];
      await arrancarDatos();
      pintar();
    } else {
      volver();
    }
  }, 'ancho'));
  return marco('Tu nombre', cuerpo, {sinVolver: !!datos.primera});
};

// ===========================================================================
// 9. Pantalla principal
// ===========================================================================

var BOTONES_INICIO = [
  {ico: '🌧️', texto: 'Lluvia', pantalla: 'lluvia'},
  {ico: '🐄', texto: 'Mover', pantalla: 'queMovimiento'},
  {ico: '🔢', texto: 'Contar', pantalla: 'contar'},
  {ico: '⚖️', texto: 'Pesada', pantalla: 'pesada'},
  {ico: '🩺', texto: 'Manejo', pantalla: 'sanidad'},
  {ico: '👁️', texto: 'Recorrida', pantalla: 'recorrida'}
];

PANTALLAS.inicio = function () {
  var cuerpo = [];
  cuerpo.push(nodoEstado());

  if (!CAT) {
    cuerpo.push(el('div', 'falta',
      'Falta bajar la lista de potreros. Buscá un lugar con señal y abrí la app otra vez.'));
  }

  ((CAT && CAT.avisos) || []).forEach(function (m) {
    cuerpo.push(el('div', 'falta', '📣 ' + m));
  });

  var sinCargar = diasSinCargar();
  var limite = (CAT && CAT.dias_sin_registrar) || 5;
  if (sinCargar !== null && sinCargar >= limite) {
    cuerpo.push(el('div', 'falta', 'Hace ' + sinCargar + ' días que no cargás nada. ' +
      'Si quedó algo sin anotar, cargalo ahora: podés poner la fecha de atrás.'));
  }

  var menu = el('div', 'menu');
  BOTONES_INICIO.forEach(function (b) {
    var bt = boton('', function () { ir(b.pantalla); });
    bt.appendChild(el('span', 'ico', b.ico));
    bt.appendChild(el('span', null, b.texto));
    menu.appendChild(bt);
  });
  cuerpo.push(menu);

  // Repetir el último movimiento: el traslado de rutina en dos toques.
  var um = PREFS.ultimoMovimiento;
  if (um && um.categoria && um.dueno) {
    cuerpo.push(boton('🔁 Repetir: ' + um.cabezas + ' ' +
      pluralizar(um.categoria, um.cabezas) + ' ' + um.dueno + ' ' +
      um.potrero_origen + ' → ' + um.potrero_destino,
      function () {
        ir('mover', {repetir: true, valores: {
          fecha: hoyISO(),
          potrero_origen: um.potrero_origen,
          potrero_destino: um.potrero_destino,
          categoria: um.categoria,
          dueno: um.dueno,
          cabezas: um.cabezas,
          motivo: um.motivo
        }});
      }, 'repetir'));
  }

  cuerpo.push(boton('🗺️ MAPA DEL CAMPO', function () { ir('mapa'); }, 'ancho'));
  cuerpo.push(boton('STOCK', function () { ir('stock'); }, 'ancho'));
  cuerpo.push(boton('Mis últimos registros', function () { ir('ultimos'); }, 'secundario'));

  cuerpo.push(boton('¿Cómo se usa?', function () { ir('ayuda'); }, 'secundario'));
  cuerpo.push(boton('Carga: ' + (CFG.persona || 'sin nombre') + ' — cambiar',
    function () { ir('nombre', {}); }, 'secundario'));
  cuerpo.push(el('p', 'pie', 'Campo LJ ' + VERSION + ' · ' + fechaEnPalabras(hoyISO())));
  return marco('Registro Campo LJ', cuerpo, {sinVolver: true});
};

// ===========================================================================
// 10. Piezas que se reusan: fecha, potrero, teclado, foto
// ===========================================================================

/** Chip con la fecha: un toque y la cambia. */
function chipFecha(valores, alCambiar) {
  return boton('📅 ' + fechaEnPalabras(valores.fecha), function () {
    ir('fecha', {valores: valores, alCambiar: alCambiar});
  }, 'fecha-chip');
}

PANTALLAS.fecha = function (datos) {
  var cuerpo = [el('p', 'pregunta', '¿De qué día es?')];
  var opciones = el('div', 'opciones una');
  [['Hoy', hoyISO()], ['Ayer', diasDesde(hoyISO(), -1)],
    ['Anteayer', diasDesde(hoyISO(), -2)]].forEach(function (o) {
    var b = boton(o[0] + ' · ' + fechaEnPalabras(o[1], true), function () {
      datos.valores.fecha = o[1];
      volver();
      if (datos.alCambiar) datos.alCambiar();
    });
    if (datos.valores.fecha === o[1]) b.className = 'elegido';
    opciones.appendChild(b);
  });
  cuerpo.push(opciones);

  cuerpo.push(el('p', 'lote', 'Otro día'));
  var entrada = el('input');
  entrada.type = 'date';
  entrada.value = datos.valores.fecha;
  entrada.max = hoyISO();
  entrada.addEventListener('change', function () {
    if (entrada.value) {
      datos.valores.fecha = entrada.value;
      volver();
      if (datos.alCambiar) datos.alCambiar();
    }
  });
  cuerpo.push(entrada);
  return marco('Fecha', cuerpo);
};

/** Grilla de potreros por lote, con los últimos 3 usados arriba. */
function grillaPotreros(opciones) {
  var cuerpo = [];
  var elegir = opciones.alElegir;
  var excluir = opciones.excluir;

  function botonPotrero(p) {
    var b = boton('', function () { elegir(p.id); });
    b.appendChild(el('span', null, p.id));
    if (p.hectareas) b.appendChild(el('small', null, numeroLindo(p.hectareas) + ' ha'));
    else if (p.uso) b.appendChild(el('small', null, p.uso));
    if (opciones.elegido === p.id) b.className = 'elegido';
    return b;
  }

  if (opciones.entrada) {
    var be = boton(opciones.entrada, function () { elegir(opciones.entrada); },
      'especial');
    var ge = el('div', 'potreros');
    ge.appendChild(be);
    cuerpo.push(ge);
  }

  var recientes = (PREFS.ultimosPotreros || []).filter(function (id) {
    return id !== excluir && datosPotrero(id);
  });
  if (recientes.length) {
    cuerpo.push(el('p', 'lote', 'Los últimos que usaste'));
    var g = el('div', 'potreros');
    recientes.forEach(function (id) { g.appendChild(botonPotrero(datosPotrero(id))); });
    cuerpo.push(g);
  }

  potrerosPorLote().forEach(function (grupo) {
    var lista = grupo.potreros.filter(function (p) { return p.id !== excluir; });
    if (!lista.length) return;
    cuerpo.push(el('p', 'lote', isNaN(parseInt(grupo.lote, 10))
      ? grupo.lote : 'Lote ' + grupo.lote));
    var gg = el('div', 'potreros');
    lista.forEach(function (p) { gg.appendChild(botonPotrero(p)); });
    cuerpo.push(gg);
  });

  if (opciones.salida) {
    var gs = el('div', 'potreros');
    gs.appendChild(boton(opciones.salida, function () { elegir(opciones.salida); },
      'especial'));
    cuerpo.push(gs);
  }
  return cuerpo;
}

/** Teclado numérico propio: grande, sin el del sistema. */
function tecladoNumerico(opciones) {
  var valor = opciones.inicial !== undefined && opciones.inicial !== null
    ? String(opciones.inicial).replace('.', ',') : '';
  var cont = el('div');
  // El aviso va arriba del todo: si fuera abajo del teclado, en el celular
  // queda fuera de la pantalla y parece que el botón no anda.
  var aviso = el('div', 'falta');
  aviso.style.display = 'none';
  cont.appendChild(aviso);
  var visor = el('div', 'visor vacio');
  cont.appendChild(visor);

  function repintar() {
    visor.innerHTML = '';
    visor.appendChild(document.createTextNode(valor || '0'));
    if (opciones.unidad) {
      visor.appendChild(el('span', 'unidad', ' ' + opciones.unidad));
    }
    visor.className = valor ? 'visor' : 'visor vacio';
    if (opciones.alCambiar) opciones.alCambiar(valor);
  }
  repintar();

  function agregar(d) {
    if (d === ',') {
      if (!opciones.decimales || valor.indexOf(',') >= 0) return;
      valor = (valor || '0') + ',';
    } else if (valor.replace(/[^0-9]/g, '').length < 7) {
      if (valor === '0') valor = d; else valor += d;
    }
    repintar();
  }

  var teclado = el('div', 'teclado');
  ['1', '2', '3', '4', '5', '6', '7', '8', '9'].forEach(function (d) {
    teclado.appendChild(boton(d, function () { agregar(d); }));
  });
  teclado.appendChild(boton('←', function () {
    valor = valor.slice(0, -1);
    repintar();
  }));
  teclado.appendChild(boton('0', function () { agregar('0'); }));
  teclado.appendChild(boton(opciones.decimales ? ',' : 'C', function () {
    if (opciones.decimales) agregar(',');
    else { valor = ''; repintar(); }
  }));
  cont.appendChild(teclado);

  (opciones.extras || []).forEach(function (n) { if (n) cont.appendChild(n); });

  cont.appendChild(boton(opciones.textoListo || 'LISTO', function () {
    if (valor === '' || valor === ',') return;
    var n = parseFloat(valor.replace(',', '.'));
    // No se pueden sacar más de las que hay: el tope lo pone el lote.
    if (opciones.tope && n > opciones.tope) {
      aviso.textContent = opciones.textoTope
        ? opciones.textoTope(opciones.tope)
        : 'Hay ' + opciones.tope + ', no ' + n + '.';
      aviso.style.display = '';
      aviso.scrollIntoView({block: 'nearest'});
      return;
    }
    opciones.alListo(n);
  }, 'ancho'));
  return cont;
}

/** Comprime la foto en el celular: 1280 px de lado mayor y ~300 KB. */
function comprimirFoto(archivo) {
  return new Promise(function (listo, falla) {
    var lector = new FileReader();
    lector.onload = function () {
      var img = new Image();
      img.onload = function () {
        var max = 1280;
        var escala = Math.min(1, max / Math.max(img.width, img.height));
        var lienzo = document.createElement('canvas');
        lienzo.width = Math.round(img.width * escala);
        lienzo.height = Math.round(img.height * escala);
        lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
        var calidad = 0.82;
        var datos = lienzo.toDataURL('image/jpeg', calidad);
        while (datos.length * 0.75 > 300 * 1024 && calidad > 0.3) {
          calidad -= 0.1;
          datos = lienzo.toDataURL('image/jpeg', calidad);
        }
        listo(datos);
      };
      img.onerror = function () { falla(new Error('no pude leer la foto')); };
      img.src = lector.result;
    };
    lector.onerror = function () { falla(new Error('no pude leer la foto')); };
    lector.readAsDataURL(archivo);
  });
}

function nodoFoto(valores, repintarConfirmacion) {
  var cont = el('div');
  var entrada = el('input');
  entrada.type = 'file';
  entrada.accept = 'image/*';
  entrada.capture = 'environment';
  entrada.style.display = 'none';
  entrada.addEventListener('change', async function () {
    if (!entrada.files || !entrada.files[0]) return;
    try {
      valores.foto = await comprimirFoto(entrada.files[0]);
    } catch (e) {
      valores.foto = null;
    }
    repintarConfirmacion();
  });
  cont.appendChild(entrada);
  cont.appendChild(boton(valores.foto ? '📷 Foto puesta — cambiar' : '📷 Sacar una foto',
    function () { entrada.click(); }, 'secundario'));
  if (valores.foto) {
    cont.appendChild(boton('Quitar la foto', function () {
      valores.foto = null;
      repintarConfirmacion();
    }, 'secundario'));
  }
  return cont;
}

// ===========================================================================
// 11. Formularios: una decisión por pantalla
// ===========================================================================

function textoOpcion(o) { return (typeof o === 'string') ? o : o.texto; }
function valorOpcion(o) { return (typeof o === 'string') ? o : o.valor; }

/** Pasos visibles de una definición, según lo que ya se eligió. */
function pasosVisibles(def, valores) {
  return def.pasos.filter(function (p) { return !p.si || p.si(valores); });
}

PANTALLAS.form = function (datos) {
  var def = datos.def;
  var valores = datos.valores;
  var pasos = pasosVisibles(def, valores);
  var i = datos.paso || 0;

  if (i >= pasos.length) return confirmacion(def, valores);

  var paso = pasos[i];
  var cuerpo = [];
  cuerpo.push(chipFecha(valores, function () {
    reemplazar('form', {def: def, valores: valores, paso: i});
  }));
  cuerpo.push(el('p', 'paso', 'Paso ' + (i + 1) + ' de ' + pasos.length));
  cuerpo.push(el('p', 'pregunta', typeof paso.pregunta === 'function'
    ? paso.pregunta(valores) : paso.pregunta));

  function seguir(valor) {
    valores[paso.campo] = valor;
    if (paso.campo === 'potrero' || paso.campo === 'potrero_origen' ||
        paso.campo === 'potrero_destino') {
      recordarPotrero(valor);
    }
    if (paso.recordar) {
      PREFS[paso.recordar] = valor;
      guardarPrefs();
    }
    ir('form', {def: def, valores: valores, paso: i + 1});
  }

  if (paso.tipo === 'potreroMapa') {
    cuerpo.push(selectorEnMapa({
      alElegir: seguir,
      excluir: paso.excluir ? valores[paso.excluir] : null,
      marcados: paso.marcados ? paso.marcados(valores) : null,
      pieMarcados: paso.pieMarcados,
      modo: paso.modo
    }));
    // Marca opcional: se deja apretada antes de tocar el potrero.
    if (paso.marca) {
      var puesta = !!valores[paso.marca.campo];
      cuerpo.push(boton((puesta ? '✓ ' : '') + paso.marca.texto, function () {
        valores[paso.marca.campo] = !puesta;
        reemplazar('form', {def: def, valores: valores, paso: i});
      }, puesta ? 'elegido' : 'secundario'));
    }

  } else if (paso.tipo === 'lote') {
    // Qué hacienda, de lo que hay anotado: nada de escribir el dueño.
    var lotes = paso.lotes(valores);
    if (!lotes.length) {
      cuerpo.push(el('p', 'vacio-aviso', paso.vacio ||
        'Acá no hay hacienda anotada. Contá el potrero primero.'));
    }

    var mismoLote = function (a, b) {
      return a.categoria === b.categoria && a.dueno === b.dueno &&
        a.potrero === b.potrero;
    };
    // Si volvió atrás y cambió de potrero, lo que había marcado ya no vale.
    var elegidos = (valores._lotes || []).filter(function (m) {
      return lotes.some(function (l) { return mismoLote(l, m); });
    });
    valores._lotes = elegidos;
    var esteEsta = function (l) {
      return elegidos.some(function (m) { return mismoLote(l, m); });
    };

    function seguirConLotes(lista) {
      valores._lotes = lista;
      if (lista.length === 1) {
        var l = lista[0];
        valores.categoria = l.categoria;
        valores.dueno = l.dueno;
        valores._tope = l.cabezas;
        // Para que quede el chip arriba de la confirmación y pueda volver a
        // cambiar de lote sin rehacer todo.
        valores[paso.campo] = l.categoria + ' de ' + l.dueno;
        if (paso.conPotrero) {
          valores[paso.conPotrero] = l.potrero;
          recordarPotrero(l.potrero);
        }
      } else {
        // Varios lotes juntos: van enteros, así que las cabezas ya están.
        delete valores.categoria;
        delete valores.dueno;
        delete valores._tope;
        valores.cabezas = lista.reduce(function (a, m) { return a + m.cabezas; }, 0);
        valores[paso.campo] = lista.length + ' lotes';
      }
      ir('form', {def: def, valores: valores, paso: i + 1});
    }

    if (paso.varios && lotes.length > 1) {
      cuerpo.push(boton('TODA LA HACIENDA DEL POTRERO', function () {
        seguirConLotes(lotes.slice());
      }, 'ancho'));
    }

    lotes.forEach(function (l) {
      var b = boton('', function () {
        if (!paso.varios) return seguirConLotes([l]);
        // Con varios, cada toque marca o desmarca, y abajo está el SEGUIR.
        valores._lotes = esteEsta(l)
          ? elegidos.filter(function (m) { return !mismoLote(l, m); })
          : elegidos.concat([l]);
        reemplazar('form', {def: def, valores: valores, paso: i});
      }, 'lote-boton');
      b.appendChild(el('span', null, l.categoria + ' · ' + l.dueno +
        (paso.conPotrero ? ' · ' + l.potrero : '')));
      b.appendChild(el('b', null, String(l.cabezas)));
      var marcado = paso.varios
        ? esteEsta(l)
        : (valores.categoria === l.categoria && valores.dueno === l.dueno);
      if (marcado) b.className = 'lote-boton elegido';
      cuerpo.push(b);
    });

    if (paso.varios && elegidos.length) {
      var cabezas = elegidos.reduce(function (a, m) { return a + m.cabezas; }, 0);
      cuerpo.push(boton(elegidos.length === 1
        ? 'SEGUIR' : 'SEGUIR con ' + elegidos.length + ' lotes (' + cabezas + ')',
        function () { seguirConLotes(elegidos); }, 'ancho pegado-abajo'));
    }
    if (paso.aMano) {
      // Si lo que pesó o curó no está anotado (vino a la manga de otro lado,
      // el recuento está viejo), que pueda seguir igual, a mano.
      cuerpo.push(boton(paso.aMano, function () {
        valores._aMano = true;
        delete valores._tope;
        reemplazar('form', {def: def, valores: valores, paso: i});
      }, 'secundario'));
    }
    var cuando = cuandoBajeElStock();
    if (cuando && !navigator.onLine) {
      cuerpo.push(el('div', 'estado espera', 'Esto es lo que había el ' +
        fechaEnPalabras(cuando.slice(0, 10), true) + ' a las ' +
        cuando.slice(11, 16)));
    }

  } else if (paso.tipo === 'dueno') {
    var cont = el('div', 'opciones una');
    (paso.duenos ? paso.duenos(valores) : catDuenos()).forEach(function (o) {
      var b = boton(textoOpcion(o), function () { seguir(valorOpcion(o)); });
      if (valores[paso.campo] === valorOpcion(o)) b.className = 'elegido';
      cont.appendChild(b);
    });
    cuerpo.push(cont);
    cuerpo.push(boton('Dueño nuevo', function () {
      ir('duenoNuevo', {def: def, valores: valores, paso: i, campo: paso.campo});
    }, 'secundario'));

  } else if (paso.tipo === 'potrero') {
    grillaPotreros({
      alElegir: seguir,
      elegido: valores[paso.campo],
      excluir: paso.excluir ? valores[paso.excluir] : null,
      entrada: paso.entrada ? ENTRADA_CAMPO : null,
      salida: paso.salida ? SALIDA_CAMPO : null
    }).forEach(function (n) { cuerpo.push(n); });

  } else if (paso.tipo === 'opciones') {
    var lista = (typeof paso.opciones === 'function') ? paso.opciones(valores) : paso.opciones;
    var cont = el('div', 'opciones' + (paso.columnas === 1 ? ' una' : ''));
    var preferido = paso.recordar ? PREFS[paso.recordar] : null;
    lista.forEach(function (o) {
      var b = boton(textoOpcion(o), function () { seguir(valorOpcion(o)); });
      if (valores[paso.campo] === valorOpcion(o) ||
          (!valores[paso.campo] && preferido === valorOpcion(o))) {
        b.className = 'elegido';
      }
      cont.appendChild(b);
    });
    cuerpo.push(cont);

  } else if (paso.tipo === 'numero') {
    if (paso.tope && valores._tope) {
      cuerpo.push(boton('TODAS (' + valores._tope + ')', function () {
        seguir(valores._tope);
      }, 'ancho'));
    }
    cuerpo.push(tecladoNumerico({
      unidad: paso.unidad,
      tope: paso.tope ? valores._tope : 0,
      textoTope: paso.textoTope,
      decimales: !!paso.decimales,
      inicial: valores['_' + paso.campo] !== undefined
        ? valores['_' + paso.campo] : valores[paso.campo],
      alCambiar: function (t) { valores['_' + paso.campo] = t; },
      alListo: function (v) { delete valores['_' + paso.campo]; seguir(v); }
    }));
  }

  return marco(def.titulo, cuerpo);
};

/**
 * Elegir un potrero tocándolo en el plano, que es como lo piensa Nahuel.
 * Abajo queda la lista de siempre, por si el plano no bajó o prefiere buscar
 * por nombre.
 */
function selectorEnMapa(opciones) {
  var cont = el('div');
  var cache = leerCache('mapa');

  function elegir(id) {
    if (opciones.excluir === id) return;
    if (esInstalacion(id)) return;
    opciones.alElegir(id);
  }

  function pintar() {
    cont.innerHTML = '';
    var d = cache ? cache.datos : null;
    if (d && GEO) {
      var ix = armarIndice(d);
      cont.appendChild(dibujarMapa(d, ix, opciones.modo || 'descanso', elegir));
      (opciones.marcados || []).forEach(function (id) {
        var poly = cont.querySelector('[data-potrero="' + id + '"]');
        if (poly) {
          poly.setAttribute('class', poly.getAttribute('class') + ' marcado');
        }
      });
      if (opciones.marcados && opciones.marcados.length) {
        cont.appendChild(el('p', 'pie', opciones.pieMarcados ||
          ('Marcado: ' + opciones.marcados.join(', '))));
      }
      if (!navigator.onLine && cache.cuando) {
        cont.appendChild(el('div', 'estado espera', 'Datos del ' +
          fechaEnPalabras(cache.cuando.slice(0, 10), true) + ' ' +
          cache.cuando.slice(11, 16)));
      }
    } else {
      cont.appendChild(el('p', 'vacio-aviso',
        'Todavía no bajé el plano. Elegilo de la lista.'));
    }

    var verLista = el('details');
    var resumen = el('summary', null, 'Buscarlo en la lista');
    verLista.appendChild(resumen);
    grillaPotreros({
      alElegir: elegir,
      excluir: opciones.excluir || null,
      entrada: opciones.entrada || null,
      salida: opciones.salida || null
    }).forEach(function (n) { verLista.appendChild(n); });
    cont.appendChild(verLista);
  }

  pintar();
  if (!GEO) cargarGeo().then(pintar);
  return cont;
}

/**
 * Dueño nuevo. Lo da de alta en la planilla (y le avisa a JC), pero antes la
 * app mira si no es alguien que ya está escrito de otra forma: "Marcos" y
 * "Marcos Verlotta" tienen que ser el mismo cliente, no dos.
 */
PANTALLAS.duenoNuevo = function (datos) {
  var cuerpo = [el('p', 'pregunta', '¿Cómo se llama?')];
  var entrada = el('input');
  entrada.type = 'text';
  entrada.placeholder = 'Nombre y apellido';
  entrada.value = datos.nombre || '';
  cuerpo.push(entrada);

  if (datos.error) cuerpo.push(el('div', 'falta', datos.error));

  function seguirCon(nombre) {
    // El dueño nuevo se usa desde el formulario y desde el recuento.
    if (datos.alElegir) {
      PILA.pop();
      return datos.alElegir(nombre);
    }
    datos.valores[datos.campo] = nombre;
    PILA.pop();
    ir('form', {def: datos.def, valores: datos.valores, paso: datos.paso + 1});
  }

  // Si se parece a uno que ya está, se pregunta antes de crear otro.
  if (datos.parecidos && datos.parecidos.length) {
    cuerpo.push(el('div', 'aviso-agricola', '⚠️ ¿No será alguno de estos?'));
    datos.parecidos.forEach(function (d) {
      cuerpo.push(boton('Sí, es ' + d, function () { seguirCon(d); }, 'ancho'));
    });
    cuerpo.push(boton('No, es otro: dalo de alta', function () {
      alta(datos.nombre, true);
    }, 'secundario'));
    return marco('Dueño nuevo', cuerpo);
  }

  function alta(nombre, confirmado) {
    // Sin señal no se puede dar de alta: la planilla es la que manda la lista.
    if (!navigator.onLine) {
      return reemplazar('duenoNuevo', Object.assign({}, datos, {nombre: nombre,
        error: 'Para dar de alta un dueño hace falta señal. Buscá un lugar ' +
          'con señal, o cargalo después.'}));
    }
    reemplazar('duenoNuevo', Object.assign({}, datos,
      {nombre: nombre, error: 'Dándolo de alta…'}));
    apiPost({accion: 'nuevo_dueno', nombre: nombre, confirmado: !!confirmado})
      .then(function (r) {
        if (r.ok) return seguirCon(r.dueno);
        if (r.codigo === 'parecido') {
          return reemplazar('duenoNuevo', Object.assign({}, datos,
            {nombre: nombre, parecidos: r.parecidos, error: null}));
        }
        reemplazar('duenoNuevo', Object.assign({}, datos,
          {nombre: nombre, error: r.error || 'No se pudo dar de alta.'}));
      })
      .catch(function () {
        reemplazar('duenoNuevo', Object.assign({}, datos,
          {nombre: nombre, error: 'No pude hablar con la planilla.'}));
      });
  }

  cuerpo.push(boton('SEGUIR', function () {
    var nombre = entrada.value.trim();
    if (nombre.length < 3) return;
    alta(nombre, false);
  }, 'ancho'));
  return marco('Dueño nuevo', cuerpo);
};

/** Última pantalla: lo dice en castellano y se guarda. */
function confirmacion(def, valores) {
  var cuerpo = [];
  function repintarme() { reemplazar('form', {def: def, valores: valores, paso: 999}); }

  if (valores._falta) cuerpo.push(el('div', 'falta', valores._falta));
  cuerpo.push(el('div', 'frase', def.frase(valores)));
  (def.detalle ? def.detalle(valores) : []).forEach(function (linea) {
    cuerpo.push(el('p', 'renglon-detalle', linea));
  });
  if (def.aviso) cuerpo.push(el('p', null, def.aviso(valores)));

  // Chips para volver a cualquier dato sin perder el resto.
  var chips = el('div', 'chips');
  chips.appendChild(boton('📅 ' + fechaEnPalabras(valores.fecha, true), function () {
    ir('fecha', {valores: valores, alCambiar: repintarme});
  }));
  pasosVisibles(def, valores).forEach(function (p, idx) {
    var v = valores[p.campo];
    if (v === undefined || v === '') return;
    chips.appendChild(boton(p.chip ? p.chip(v, valores) : String(v), function () {
      ir('form', {def: def, valores: valores, paso: idx});
    }));
  });
  cuerpo.push(chips);
  cuerpo.push(el('p', 'pie', 'Si algo está mal, tocalo para cambiarlo.'));

  (def.inline || []).forEach(function (campo) {
    cuerpo.push(el('p', 'lote', campo.etiqueta));
    var lista = (typeof campo.opciones === 'function')
      ? campo.opciones(valores) : campo.opciones;
    if (valores[campo.campo] === undefined && campo.defecto !== undefined) {
      valores[campo.campo] = (typeof campo.defecto === 'function')
        ? campo.defecto(valores) : campo.defecto;
    }
    var cont = el('div', 'opciones' + (campo.columnas === 1 ? ' una' : ''));
    lista.forEach(function (o) {
      var b = boton(textoOpcion(o), function () {
        valores[campo.campo] = valorOpcion(o);
        repintarme();
      });
      if (valores[campo.campo] === valorOpcion(o)) b.className = 'elegido';
      cont.appendChild(b);
    });
    cuerpo.push(cont);
  });

  if (def.textoCorto) {
    var etiqueta = def.textoCorto.etiqueta;
    var ejemplo = def.textoCorto.ejemplo;
    cuerpo.push(el('p', 'lote',
      typeof etiqueta === 'function' ? etiqueta(valores) : etiqueta));
    var ec = el('input');
    ec.type = 'text';
    ec.value = valores[def.textoCorto.campo] || '';
    ec.placeholder = (typeof ejemplo === 'function' ? ejemplo(valores) : ejemplo) || '';
    ec.addEventListener('input', function () {
      valores[def.textoCorto.campo] = ec.value;
    });
    cuerpo.push(ec);
  }

  if (def.conFoto) cuerpo.push(nodoFoto(valores, repintarme));

  cuerpo.push(el('p', 'lote', 'Nota (si querés)'));
  var nota = el('textarea');
  nota.rows = 2;
  nota.value = valores.nota || '';
  nota.placeholder = 'No hace falta escribir nada';
  nota.addEventListener('input', function () { valores.nota = nota.value; });
  cuerpo.push(nota);

  var aviso = def.advertencia ? def.advertencia(valores) : '';
  if (aviso) cuerpo.push(el('div', 'aviso-agricola', '⚠️ ' + aviso));

  (def.botones ? def.botones(valores, repintarme) : []).forEach(function (b) {
    cuerpo.push(boton(b.texto, b.alApretar, b.clase || 'secundario'));
  });

  cuerpo.push(boton('GUARDAR', function () {
    var falta = def.validar ? def.validar(valores) : '';
    if (falta) {
      valores._falta = falta;
      return repintarme();
    }
    if (aviso && !valores._avisoVisto) {
      return ir('confirmarAviso', {def: def, valores: valores, aviso: aviso});
    }
    guardarRegistro(def, valores);
  }, 'ancho'));

  return marco(def.titulo, cuerpo);
}

/** Cuando algo no cuadra, se pregunta de nuevo antes de guardar. */
PANTALLAS.confirmarAviso = function (datos) {
  var cuerpo = [];
  cuerpo.push(el('div', 'aviso-agricola', '⚠️ ' + datos.aviso));
  cuerpo.push(el('div', 'frase', datos.def.frase(datos.valores)));
  cuerpo.push(boton('SÍ, GUARDAR IGUAL', function () {
    datos.valores._avisoVisto = true;
    guardarRegistro(datos.def, datos.valores);
  }, 'ancho'));
  cuerpo.push(boton('No, volver', function () { volver(); }, 'secundario'));
  return marco('Un momento', cuerpo);
};

/** ¿Este registro mueve el stock? Los tipos los dice la planilla. */
function mueveStock(registro) {
  if (registro.hoja === 'Movimientos' || registro.hoja === 'Recuentos') return true;
  if (registro.hoja === 'Sanidad') {
    var sinStock = (CAT && CAT.tipos_sanidad_sin_stock) || [];
    return sinStock.indexOf(registro.tipo) < 0;
  }
  return false;
}

/** Pantalla verde y vuelta sola al inicio. */
function armarRegistro(def, valores, extra) {
  var registro = {id: uuid(), hoja: def.tipo, fecha: valores.fecha,
    nota: valores.nota || ''};
  def.campos.forEach(function (c) {
    if (valores[c] !== undefined && valores[c] !== null) registro[c] = valores[c];
  });
  if (def.conFoto && valores.foto) registro.foto = valores.foto;
  return Object.assign(registro, extra || {});
}

async function guardarRegistro(def, valores) {
  delete valores._mm;
  delete valores._avisoVisto;
  var varios = def.registros ? def.registros(valores) : null;
  if (varios) return guardarVarios(def, valores, varios);
  var registro = armarRegistro(def, valores);
  if (def.alGuardar) def.alGuardar(valores);

  RAIZ.innerHTML = '';
  var tapa = el('div', 'listo');
  tapa.appendChild(el('div', 'tic', '✓'));
  tapa.appendChild(el('p', null, 'LISTO, GUARDADO'));
  tapa.appendChild(el('small', null, navigator.onLine
    ? 'Se está mandando a la planilla' : 'Se manda cuando haya señal'));
  RAIZ.appendChild(tapa);

  // Si el registro mueve hacienda y hay señal, esperamos la respuesta de la
  // planilla para mostrar cómo quedó el potrero. Sin señal, como siempre.
  if (mueveStock(registro) && navigator.onLine) {
    await encolarGuardar(registro, true);
    try {
      await sincronizar(true);
    } catch (e) {}
    var estado = ESTADO_STOCK_POR_ID[registro.id];
    delete ESTADO_STOCK_POR_ID[registro.id];
    refrescarMapa();
    if (estado && estado.potreros && estado.potreros.length) {
      PILA = [{nombre: 'inicio', datos: {}}];
      ir('comoQuedo', {estado: estado});
      return;
    }
  } else {
    await encolarGuardar(registro);
  }
  setTimeout(alInicio, 1300);
}

/**
 * Varios registros de una sola vez: la salida de todos los animales de un
 * cliente son tantos movimientos como potreros donde estaban. Van con el
 * mismo grupo_id para que en la planilla se vea que fue un solo arreo.
 */
async function guardarVarios(def, valores, lista) {
  var grupo = uuid();
  var registros = lista.map(function (extra, i) {
    // Un segundo de diferencia entre uno y otro, en el orden en que van: así
    // la planilla los toma en ese orden y no en el que se le ocurra.
    return armarRegistro(def, valores, Object.assign({grupo_id: grupo,
      cargado_en: ahoraISOMenos(lista.length - 1 - i)}, extra));
  });
  if (def.alGuardar) def.alGuardar(valores);

  RAIZ.innerHTML = '';
  var tapa = el('div', 'listo');
  tapa.appendChild(el('div', 'tic', '✓'));
  tapa.appendChild(el('p', null, 'LISTO, GUARDADO'));
  tapa.appendChild(el('small', null, registros.length + ' movimientos. ' +
    (navigator.onLine ? 'Se están mandando a la planilla'
      : 'Se mandan cuando haya señal')));
  RAIZ.appendChild(tapa);

  for (var i = 0; i < registros.length; i++) {
    await encolarGuardar(registros[i], navigator.onLine);
  }
  if (navigator.onLine) {
    try { await sincronizar(true); } catch (e) {}
    var estado = ESTADO_STOCK_POR_ID[registros[registros.length - 1].id];
    registros.forEach(function (r) { delete ESTADO_STOCK_POR_ID[r.id]; });
    refrescarMapa();
    if (estado && estado.potreros && estado.potreros.length) {
      PILA = [{nombre: 'inicio', datos: {}}];
      return ir('comoQuedo', {estado: estado});
    }
  }
  setTimeout(alInicio, 1300);
}

/** Cómo quedó el potrero después de guardar, con los datos de la planilla. */
PANTALLAS.comoQuedo = function (datos) {
  var estado = datos.estado || {potreros: [], revisar: []};
  var hayQueRevisar = (estado.revisar || []).length > 0;
  var cuerpo = [];

  cuerpo.push(el('div', 'estado ok', '✓ Guardado'));

  (estado.revisar || []).forEach(function (t) {
    cuerpo.push(el('div', 'falta', 'Revisar: ' + t));
  });

  estado.potreros.forEach(function (p) {
    var grupo = el('div', 'grupo-potrero');
    grupo.appendChild(el('h3', null, p.potrero));
    var datosP = datosPotrero(p.potrero);
    if (datosP && datosP.hectareas) {
      grupo.appendChild(el('div', 'sub', numeroLindo(datosP.hectareas) + ' ha'));
    }
    if (!p.grupos.length) {
      grupo.appendChild(el('div', 'sub', 'Quedó sin hacienda'));
    }
    p.grupos.forEach(function (g) {
      var linea = el('div', 'linea');
      linea.appendChild(el('span', null, g.categoria + ' · ' + g.dueno));
      var b = el('b', null, String(g.cabezas));
      if (g.cabezas < 0) b.style.color = '#b71c1c';
      linea.appendChild(b);
      grupo.appendChild(linea);
    });
    cuerpo.push(grupo);
  });

  cuerpo.push(boton('LISTO', alInicio, 'ancho'));

  // Si no hay nada raro, vuelve sola: no le agregamos un toque a cada carga.
  if (!hayQueRevisar) {
    setTimeout(function () {
      var actual = PILA[PILA.length - 1];
      if (actual && actual.nombre === 'comoQuedo') alInicio();
    }, 8000);
  }
  return marco('Cómo quedó', cuerpo, {alVolver: alInicio});
};

// ===========================================================================
// 12. Los seis formularios
// ===========================================================================

function catCategorias() { return (CAT && CAT.categorias) ? CAT.categorias : []; }
function catDuenos() { return (CAT && CAT.duenos) ? CAT.duenos : []; }

// ---------------------------------------------------------------------------
// La hacienda que hay hoy, para no tener que escribirla
// ---------------------------------------------------------------------------

/**
 * Nahuel no elige de dónde sale la hacienda ni escribe el dueño: sale de lo
 * que hay anotado. Todo esto lee el último mapa que bajó la app, que trae el
 * stock entero y queda guardado para cuando no hay señal.
 */
function stockDeAhora() {
  var c = leerCache('mapa');
  var d = c && c.datos;
  return (d && d.stock) ? d.stock : [];
}

function cuandoBajeElStock() {
  var c = leerCache('mapa');
  return c ? c.cuando : null;
}

/** Los lotes de un potrero: cada dueño con su categoría y sus cabezas. */
function lotesEnPotrero(potrero) {
  return stockDeAhora()
    .filter(function (s) { return s.potrero === potrero && s.cabezas > 0; })
    .sort(function (a, b) { return b.cabezas - a.cabezas; });
}

/** Los lotes de un dueño, en todo el campo. */
function lotesDeDueno(dueno) {
  return stockDeAhora()
    .filter(function (s) { return s.dueno === dueno && s.cabezas > 0; })
    .sort(function (a, b) { return b.cabezas - a.cabezas; });
}

/** Cuántas cabezas hay de esa categoría y ese dueño en ese potrero. */
function cabezasDelLote(potrero, categoria, dueno) {
  var n = 0;
  stockDeAhora().forEach(function (s) {
    if (s.potrero === potrero && s.categoria === categoria && s.dueno === dueno) {
      n = s.cabezas;
    }
  });
  return n;
}

/** Los dueños que hoy tienen hacienda en el campo, el que más primero. */
function duenosConHacienda() {
  var por = {}, orden = [];
  stockDeAhora().forEach(function (s) {
    if (s.cabezas <= 0) return;
    if (por[s.dueno] === undefined) { por[s.dueno] = 0; orden.push(s.dueno); }
    por[s.dueno] += s.cabezas;
  });
  return orden.sort(function (a, b) { return por[b] - por[a]; })
    .map(function (d) { return {dueno: d, cabezas: por[d]}; });
}

/** La manga y los galpones no son potreros: no se les manda hacienda. */
function esInstalacion(id) {
  if (id === 'Corral/manga') return true;
  var p = datosPotrero(id);
  return !!(p && p.uso === 'Instalaciones');
}

/** "133 Vaquillona de Los Juanes", para los botones y las frases. */
function loteEnPalabras(l) {
  return l.cabezas + ' ' + pluralizar(l.categoria, l.cabezas) + ' de ' + l.dueno;
}

/** "Vaca" → "vacas", "Ternero macho" → "terneros machos", "Vaca CUT" → "vacas CUT". */
function pluralizar(texto, cantidad) {
  if (cantidad === 1) return texto.toLowerCase();
  return texto.split(' ').map(function (p) {
    if (p === p.toUpperCase() && p.length <= 4) return p;   // CUT queda igual
    var b = p.toLowerCase();
    if (/[aeiouáéíóú]$/.test(b)) return b + 's';
    if (/[zZ]$/.test(b)) return b.slice(0, -1) + 'ces';
    return b + 'es';
  }).join(' ');
}

function cabezasEnPalabras(v) {
  return v.cabezas + ' ' + pluralizar(v.categoria || '', v.cabezas);
}

var PASO_CATEGORIA = {
  campo: 'categoria', tipo: 'opciones', pregunta: '¿Qué son?',
  opciones: catCategorias
};
// El dueño sale siempre de la lista de la planilla: si se escribiera a mano,
// el mismo cliente terminaría con dos libretas. Si no está, "Dueño nuevo" lo
// da de alta y le avisa a JC.
var PASO_DUENO = {
  campo: 'dueno', tipo: 'dueno', pregunta: '¿De quién son?'
};

/**
 * El movimiento "a mano", con todos los pasos. Ya no se entra por acá desde
 * la pantalla principal: queda para repetir el último y para corregir uno
 * que se cargó mal, que es donde hace falta tocar cualquier dato.
 */
/** ¿Elige el lote de lo que hay anotado, o lo pone a mano? */
function aMano(v) { return !!v._aMano; }
function deLoAnotado(v) { return !v._aMano; }

/**
 * La categoría de los terneros recién nacidos, como esté escrita en la
 * planilla. Si no están las dos, el nacimiento se carga como antes, con una
 * sola categoría.
 */
function catCria(sexo) {
  var busco = (sexo === 'macho') ? 'ternero' : 'ternera';
  var hay = catCategorias().filter(function (c) {
    return String(c).toLowerCase().indexOf(busco) === 0;
  });
  return hay.length ? hay[0] : '';
}

function naceSexado(v) {
  return v.tipo === 'Nacimiento' && !!catCria('macho') && !!catCria('hembra');
}

function defMover() {
  return {
    tipo: 'Movimientos',
    titulo: 'Mover hacienda',
    campos: ['potrero_origen', 'potrero_destino', 'categoria', 'dueno',
      'cabezas', 'motivo', 'paso_por_manga', 'grupo_id'],
    pasos: [
      {campo: 'potrero_origen', tipo: 'potrero', pregunta: '¿De dónde salen?',
        entrada: true, chip: function (v) { return 'de ' + v; }},
      {campo: 'potrero_destino', tipo: 'potrero', pregunta: '¿A dónde van?',
        salida: true, excluir: 'potrero_origen', chip: function (v) { return 'a ' + v; }},
      PASO_CATEGORIA,
      PASO_DUENO,
      {campo: 'cabezas', tipo: 'numero', pregunta: '¿Cuántas cabezas?',
        unidad: 'cabezas', chip: function (v) { return v + ' cabezas'; }}
    ],
    inline: [{
      campo: 'motivo', etiqueta: '¿Por qué se mueven?',
      opciones: function () { return (CAT && CAT.motivos) || []; },
      defecto: function (v) {
        if (v.potrero_origen === ENTRADA_CAMPO) return 'Entrada';
        if (v.potrero_destino === SALIDA_CAMPO) return 'Venta';
        return 'Rotación';
      }
    }],
    advertencia: function (v) {
      var p = datosPotrero(v.potrero_destino);
      if (p && p.uso === 'Agrícola') {
        return 'Ese potrero es de agricultura. ¿Seguro?';
      }
      return '';
    },
    frase: function (v) {
      var que = cabezasEnPalabras(v) + ' de ' + v.dueno;
      if (v.potrero_origen === ENTRADA_CAMPO) return 'Entran ' + que + ' al ' + v.potrero_destino;
      if (v.potrero_destino === SALIDA_CAMPO) return 'Salen ' + que + ' del ' + v.potrero_origen;
      return 'Pasan ' + que + ' del ' + v.potrero_origen + ' al ' + v.potrero_destino;
    },
    validar: function (v) {
      if (!v.potrero_origen) return 'Falta decir de dónde salen.';
      if (!v.potrero_destino) return 'Falta decir a dónde van.';
      if (!v.categoria) return 'Falta decir qué son.';
      if (!v.dueno) return 'Falta decir de quién son.';
      if (!v.cabezas) return 'Faltan las cabezas.';
      if (!v.motivo) return 'Falta decir por qué se mueven.';
      return '';
    },
    alGuardar: function (v) {
      PREFS.ultimoMovimiento = {
        potrero_origen: v.potrero_origen, potrero_destino: v.potrero_destino,
        categoria: v.categoria, dueno: v.dueno, cabezas: v.cabezas, motivo: v.motivo
      };
      guardarPrefs();
    }
  };
}

/**
 * Cambiar de potrero. Arranca por el plano: Nahuel toca el potrero donde
 * están, elige qué hacienda de la que hay anotada ahí y toca el potrero a
 * donde la lleva. No escribe el dueño ni elige de una lista de nombres.
 */
function defRotar() {
  return {
    tipo: 'Movimientos',
    titulo: 'Cambiar de potrero',
    campos: ['potrero_origen', 'potrero_destino', 'categoria', 'dueno',
      'cabezas', 'motivo', 'paso_por_manga'],
    pasos: [
      {campo: 'potrero_origen', tipo: 'potreroMapa',
        pregunta: '¿En qué potrero están?',
        chip: function (v) { return 'del ' + v; }},
      {campo: '_lote', tipo: 'lote', pregunta: '¿Cuáles?', varios: true,
        lotes: function (v) { return lotesEnPotrero(v.potrero_origen); },
        vacio: 'En ese potrero no hay hacienda anotada. Si hay, contalo primero.',
        chip: function (v) { return v; }},
      {campo: 'cabezas', tipo: 'numero', pregunta: '¿Cuántas pasaron?',
        // Con varios lotes van todas: no hay nada que preguntar.
        si: function (v) { return (v._lotes || []).length < 2; },
        unidad: 'cabezas', tope: true,
        textoTope: function (t) { return 'Ahí hay ' + t + ', no más.'; },
        chip: function (v) { return v + ' cabezas'; }},
      {campo: 'potrero_destino', tipo: 'potreroMapa',
        pregunta: '¿A qué potrero las llevaste?', excluir: 'potrero_origen',
        marcados: function (v) { return [v.potrero_origen]; },
        pieMarcados: 'El potrero marcado es de donde salen.',
        marca: {campo: 'paso_por_manga', texto: 'Pasaron por la manga'},
        chip: function (v) { return 'al ' + v; }}
    ],
    advertencia: function (v) {
      var p = datosPotrero(v.potrero_destino);
      if (p && p.uso === 'Agrícola') return 'Ese potrero es de agricultura. ¿Seguro?';
      return '';
    },
    frase: function (v) {
      var lotes = v._lotes || [];
      var que = lotes.length > 1
        ? v.cabezas + ' cabezas en ' + lotes.length + ' lotes'
        : cabezasEnPalabras(v) + ' de ' + v.dueno;
      return 'Pasan ' + que + ' del ' + v.potrero_origen + ' al ' +
        v.potrero_destino + (v.paso_por_manga ? ', por la manga' : '');
    },
    detalle: function (v) {
      var lotes = v._lotes || [];
      if (lotes.length < 2) return [];
      return lotes.map(function (l) {
        return '• ' + l.cabezas + ' ' + pluralizar(l.categoria, l.cabezas) +
          ' de ' + l.dueno;
      });
    },
    validar: function (v) {
      if (!v.potrero_origen) return 'Falta decir en qué potrero estaban.';
      if ((v._lotes || []).length < 2 && (!v.categoria || !v.dueno)) {
        return 'Falta decir cuáles.';
      }
      if (!v.cabezas) return 'Faltan las cabezas.';
      if (!v.potrero_destino) return 'Falta decir a dónde las llevaste.';
      return '';
    },
    registros: function (v) {
      var lotes = v._lotes || [];
      if (lotes.length > 1) {
        // Un renglón por lote: la planilla lleva cada dueño por separado.
        return lotes.map(function (l) {
          return {categoria: l.categoria, dueno: l.dueno, cabezas: l.cabezas,
            motivo: 'Rotación'};
        });
      }
      return [{motivo: 'Rotación'}];
    },
    alGuardar: function (v) {
      // Un arreo de varios lotes no se repite de un toque: queda el anterior.
      if ((v._lotes || []).length > 1) return;
      PREFS.ultimoMovimiento = {
        potrero_origen: v.potrero_origen, potrero_destino: v.potrero_destino,
        categoria: v.categoria, dueno: v.dueno, cabezas: v.cabezas,
        motivo: 'Rotación'
      };
      guardarPrefs();
    }
  };
}

/**
 * Entró hacienda al campo. Acá sí hay que elegir el dueño de la lista,
 * porque todavía no hay nada anotado; si no está, se da de alta.
 */
function defEntrada() {
  return {
    tipo: 'Movimientos',
    titulo: 'Entró hacienda',
    campos: ['potrero_origen', 'potrero_destino', 'categoria', 'dueno',
      'cabezas', 'motivo', 'paso_por_manga'],
    pasos: [
      {campo: 'dueno', tipo: 'dueno', pregunta: '¿De quién son?',
        chip: function (v) { return 'de ' + v; }},
      Object.assign({}, PASO_CATEGORIA),
      {campo: 'cabezas', tipo: 'numero', pregunta: '¿Cuántas entraron?',
        unidad: 'cabezas', chip: function (v) { return v + ' cabezas'; }},
      {campo: 'potrero_destino', tipo: 'potreroMapa',
        pregunta: '¿A qué potrero las largaste?',
        marca: {campo: 'paso_por_manga', texto: 'Pasaron por la manga'},
        chip: function (v) { return 'al ' + v; }}
    ],
    advertencia: function (v) {
      var p = datosPotrero(v.potrero_destino);
      if (p && p.uso === 'Agrícola') return 'Ese potrero es de agricultura. ¿Seguro?';
      return '';
    },
    frase: function (v) {
      return 'Entran ' + cabezasEnPalabras(v) + ' de ' + v.dueno + ' al ' +
        v.potrero_destino + (v.paso_por_manga ? ', por la manga' : '');
    },
    validar: function (v) {
      if (!v.dueno) return 'Falta decir de quién son.';
      if (!v.categoria) return 'Falta decir qué son.';
      if (!v.cabezas) return 'Faltan las cabezas.';
      if (!v.potrero_destino) return 'Falta decir a qué potrero las largaste.';
      return '';
    },
    registros: function (v) {
      return [{potrero_origen: ENTRADA_CAMPO, motivo: 'Entrada'}];
    }
  };
}

/**
 * Se fue hacienda del campo. Nahuel elige el dueño y después "todos" o "una
 * parte": de qué potrero salen lo pone la app, con lo que hay anotado, y él
 * sólo confirma. Si no estaban ahí, lo arregla tocando el plano.
 */
function defSalida() {
  var unaParte = function (v) { return v._alcance === 'Una parte'; };
  return {
    tipo: 'Movimientos',
    titulo: 'Se fue hacienda',
    campos: ['potrero_origen', 'potrero_destino', 'categoria', 'dueno',
      'cabezas', 'motivo'],
    pasos: [
      {campo: 'dueno', tipo: 'dueno', pregunta: '¿De quién se van?',
        duenos: function () {
          return duenosConHacienda().map(function (d) {
            return {texto: d.dueno + ' · ' + d.cabezas, valor: d.dueno};
          });
        },
        chip: function (v) { return 'de ' + v; }},
      {campo: '_alcance', tipo: 'opciones', columnas: 1,
        pregunta: '¿Se van todos sus animales?',
        opciones: function (v) {
          var total = lotesDeDueno(v.dueno).reduce(function (a, l) {
            return a + l.cabezas;
          }, 0);
          return [{texto: 'Todos: los ' + total, valor: 'Todos'},
            {texto: 'Una parte', valor: 'Una parte'}];
        },
        chip: function (v) { return v === 'Todos' ? 'todos' : 'una parte'; }},
      {campo: '_lote', tipo: 'lote', si: unaParte, pregunta: '¿Cuáles se van?',
        conPotrero: 'potrero_origen',
        lotes: function (v) { return lotesDeDueno(v.dueno); },
        vacio: 'Ese dueño no tiene hacienda anotada en el campo.',
        chip: function (v) { return v; }},
      {campo: 'cabezas', tipo: 'numero', si: unaParte,
        pregunta: '¿Cuántas se van?', unidad: 'cabezas', tope: true,
        textoTope: function (t) { return 'De ésas hay ' + t + ', no más.'; },
        chip: function (v) { return v + ' cabezas'; }}
    ],
    inline: [{
      campo: 'motivo', etiqueta: '¿Por qué se van?',
      opciones: function () { return (CAT && CAT.motivos_salida) || ['Venta']; },
      defecto: 'Venta'
    }],
    frase: function (v) {
      var lotes = lotesDeDueno(v.dueno);
      if (v._alcance === 'Todos') {
        var total = lotes.reduce(function (a, l) { return a + l.cabezas; }, 0);
        return 'Se van del campo ' + total + ' ' +
          pluralizar('animal', total) + ' de ' + v.dueno + ': ' +
          lotes.map(function (l) {
            return l.cabezas + ' ' + l.categoria + ' del ' + l.potrero;
          }).join(', ');
      }
      return 'Salen ' + cabezasEnPalabras(v) + ' de ' + v.dueno + ' del ' +
        v.potrero_origen;
    },
    aviso: function (v) {
      if (v._origenAnotado) {
        return 'Primero se corrige: estaban anotadas en el ' + v._origenAnotado +
          ' y en realidad estaban en el ' + v.potrero_origen + '.';
      }
      return '';
    },
    botones: function (v) {
      if (v._alcance !== 'Una parte' || !v.potrero_origen) return [];
      return [{texto: 'No estaban en el ' + v.potrero_origen,
        alApretar: function () {
          ir('corregirOrigen', {def: defSalida(), valores: v});
        }}];
    },
    validar: function (v) {
      if (!v.dueno) return 'Falta decir de quién se van.';
      if (!v.motivo) return 'Falta decir por qué se van.';
      if (v._alcance === 'Todos') {
        if (!lotesDeDueno(v.dueno).length) {
          return 'Ese dueño no tiene hacienda anotada.';
        }
        return '';
      }
      if (!v.potrero_origen || !v.categoria) return 'Falta decir cuáles se van.';
      if (!v.cabezas) return 'Faltan las cabezas.';
      return '';
    },
    registros: function (v) {
      var salida = (CAT && CAT.salida_campo) || SALIDA_CAMPO;
      if (v._alcance === 'Todos') {
        return lotesDeDueno(v.dueno).map(function (l) {
          return {potrero_origen: l.potrero, potrero_destino: salida,
            categoria: l.categoria, dueno: l.dueno, cabezas: l.cabezas};
        });
      }
      var regs = [{potrero_origen: v.potrero_origen, potrero_destino: salida}];
      // Estaban anotadas en otro potrero: primero se arregla eso, y después
      // salen del potrero donde estaban de verdad.
      if (v._origenAnotado) {
        regs.unshift({potrero_origen: v._origenAnotado,
          potrero_destino: v.potrero_origen,
          motivo: (CAT && CAT.motivo_correccion) || 'Corrección de carga',
          nota: 'Estaban anotadas en el ' + v._origenAnotado +
            ' y estaban en el ' + v.potrero_origen + '. ' + (v.nota || '')});
      }
      return regs;
    }
  };
}

/** Si no estaban donde dice la planilla, se toca en el plano dónde estaban. */
PANTALLAS.corregirOrigen = function (datos) {
  var v = datos.valores;
  var cuerpo = [el('p', 'pregunta', '¿En qué potrero estaban?')];
  cuerpo.push(el('p', null, 'En la planilla figuran en el ' +
    (v._origenAnotado || v.potrero_origen) + '. Tocá dónde estaban de verdad: ' +
    'se arregla solo y le llega un aviso a JC.'));
  cuerpo.push(selectorEnMapa({
    alElegir: function (id) {
      if (!v._origenAnotado) v._origenAnotado = v.potrero_origen;
      if (id === v._origenAnotado) delete v._origenAnotado;
      v.potrero_origen = id;
      // El tope ahora lo pone el potrero nuevo.
      v._tope = cabezasDelLote(id, v.categoria, v.dueno) || v.cabezas;
      PILA.pop();
      ir('form', {def: datos.def, valores: v, paso: 999});
    },
    marcados: [v._origenAnotado || v.potrero_origen],
    pieMarcados: 'El marcado es donde figuran ahora.'
  }));
  return marco('¿Dónde estaban?', cuerpo);
};

/** Qué clase de movimiento es: lo primero que se pregunta. */
PANTALLAS.queMovimiento = function () {
  var cuerpo = [el('p', 'pregunta', '¿Qué pasó con la hacienda?')];
  [['Cambió de potrero', 'rotar', 'De un potrero a otro, dentro del campo'],
    ['Entró al campo', 'entrada', 'Llegó hacienda de afuera'],
    ['Se fue del campo', 'salida', 'Venta, devolución, faena']
  ].forEach(function (o) {
    var b = boton('', function () { ir(o[1]); }, 'ancho opcion-grande');
    b.appendChild(el('span', null, o[0]));
    b.appendChild(el('small', null, o[2]));
    cuerpo.push(b);
  });
  return marco('Mover hacienda', cuerpo);
};

function defContar() {
  return {
    tipo: 'Recuentos',
    titulo: 'Contar hacienda',
    campos: ['potrero', 'categoria', 'dueno', 'cabezas'],
    pasos: [
      {campo: 'potrero', tipo: 'potrero', pregunta: '¿Qué potrero contaste?',
        chip: function (v) { return 'en ' + v; }},
      PASO_CATEGORIA,
      PASO_DUENO,
      {campo: 'cabezas', tipo: 'numero', pregunta: '¿Cuántas contaste?',
        unidad: 'cabezas', chip: function (v) { return v + ' cabezas'; }}
    ],
    frase: function (v) {
      return 'En el ' + v.potrero + ' hay ' + cabezasEnPalabras(v) + ' de ' + v.dueno;
    },
    aviso: function (v) {
      return 'Esto reemplaza lo que estaba anotado de ' +
        pluralizar(v.categoria, 2) + ' de ' + v.dueno + ' en el ' + v.potrero + '.';
    },
    validar: function (v) {
      if (!v.potrero) return 'Falta el potrero.';
      if (!v.categoria) return 'Falta decir qué son.';
      if (!v.dueno) return 'Falta decir de quién son.';
      if (v.cabezas === undefined || v.cabezas === null) return 'Faltan las cabezas.';
      return '';
    }
  };
}

function defPesada() {
  return {
    tipo: 'Pesadas',
    titulo: 'Pesada',
    campos: ['potrero', 'categoria', 'dueno', 'cabezas_pesadas', 'kg_modo',
      'kg_cargados', 'momento'],
    conFoto: true,
    pasos: [
      {campo: 'potrero', tipo: 'potreroMapa', pregunta: '¿De qué potrero son?',
        chip: function (v) { return 'del ' + v; }},
      {campo: '_lote', tipo: 'lote', pregunta: '¿Cuáles pesaste?',
        si: deLoAnotado, lotes: function (v) { return lotesEnPotrero(v.potrero); },
        vacio: 'En ese potrero no hay hacienda anotada.',
        aMano: 'No está anotada: la elijo a mano',
        chip: function (v) { return v; }},
      Object.assign({si: aMano}, PASO_CATEGORIA),
      Object.assign({si: aMano}, PASO_DUENO),
      {campo: 'cabezas_pesadas', tipo: 'numero', pregunta: '¿Cuántas pesaste?',
        unidad: 'cabezas', tope: true,
        textoTope: function (t) { return 'Ahí hay ' + t + ', no más.'; },
        chip: function (v) { return v + ' pesadas'; }},
      {campo: 'kg_modo', tipo: 'opciones', pregunta: '¿Qué kilos vas a poner?',
        columnas: 1,
        opciones: [
          {valor: 'total', texto: 'Los kilos de todas juntas'},
          {valor: 'promedio', texto: 'Los kilos de cada una'}
        ],
        chip: function (v) { return v === 'total' ? 'kilos totales' : 'kilos de cada una'; }},
      {campo: 'kg_cargados', tipo: 'numero', decimales: true, unidad: 'kg',
        pregunta: '¿Cuántos kilos?',
        chip: function (v) { return numeroLindo(v) + ' kg'; }},
      {campo: 'momento', tipo: 'opciones', pregunta: '¿Qué pesada es?', columnas: 1,
        opciones: ['Entrada', 'Salida', 'Control']}
    ],
    frase: function (v) {
      var total = v.kg_modo === 'promedio'
        ? Math.round(v.kg_cargados * v.cabezas_pesadas) : v.kg_cargados;
      var prom = v.kg_modo === 'promedio'
        ? v.kg_cargados : Math.round(v.kg_cargados / v.cabezas_pesadas);
      return 'Pesada de ' + v.cabezas_pesadas + ' ' +
        pluralizar(v.categoria, v.cabezas_pesadas) + ' de ' + v.dueno +
        ' en el ' + v.potrero + ': ' + numeroLindo(total) + ' kg en total, ' +
        numeroLindo(prom) + ' kg cada una';
    },
    validar: function (v) {
      if (!v.potrero) return 'Falta el potrero.';
      if (!v.categoria) return 'Falta decir qué son.';
      if (!v.dueno) return 'Falta decir de quién son.';
      if (!v.cabezas_pesadas) return 'Faltan las cabezas pesadas.';
      if (!v.kg_modo) return 'Falta decir si son los kilos de todas o de cada una.';
      if (!v.kg_cargados) return 'Faltan los kilos.';
      if (!v.momento) return 'Falta decir si es entrada, salida o control.';
      return '';
    }
  };
}

function defSanidad() {
  return {
    tipo: 'Sanidad',      // el nombre de la hoja no cambia
    titulo: 'Manejo',
    campos: ['potrero', 'tipo', 'categoria', 'categoria_destino', 'dueno',
      'cabezas', 'causa_producto'],
    // machos y hembras no son columnas de la hoja: salen como dos renglones.
    conFoto: true,
    textoCorto: {
      campo: 'causa_producto',
      etiqueta: function (v) {
        if (v.tipo === 'Inseminación' || v.tipo === 'Tacto') {
          return 'Detalle (toro / pajuela / resultado)';
        }
        return 'Causa o producto (si querés)';
      },
      ejemplo: function (v) {
        if (v.tipo === 'Inseminación') return 'toro, pajuela...';
        if (v.tipo === 'Tacto') return 'resultado del tacto...';
        return 'empaste, aftosa, mancha...';
      }
    },
    pasos: [
      {campo: 'tipo', tipo: 'opciones', pregunta: '¿Qué pasó?', columnas: 1,
        opciones: function () { return (CAT && CAT.tipos_sanidad) || []; }},
      {campo: 'potrero', tipo: 'potreroMapa', pregunta: '¿En qué potrero?',
        chip: function (v) { return 'en ' + v; }},
      {campo: '_lote', tipo: 'lote', si: deLoAnotado,
        pregunta: function (v) {
          return v.tipo === 'Nacimiento' ? '¿De qué madres nacieron?' : '¿Cuáles?';
        },
        lotes: function (v) { return lotesEnPotrero(v.potrero); },
        vacio: 'En ese potrero no hay hacienda anotada.',
        aMano: 'No está anotada: la elijo a mano',
        chip: function (v) { return v; }},
      Object.assign({si: function (v) {
        // Si la planilla no tiene ternero y ternera, el nacimiento se carga
        // con una categoría sola, como antes.
        return aMano(v) || (v.tipo === 'Nacimiento' && !naceSexado(v));
      }}, PASO_CATEGORIA),
      {campo: 'categoria_destino', tipo: 'opciones', pregunta: '¿A qué categoría pasan?',
        opciones: function (v) {
          return catCategorias().filter(function (c) { return c !== v.categoria; });
        },
        si: function (v) { return v.tipo === 'Cambio de categoría'; },
        chip: function (v) { return 'pasan a ' + v; }},
      Object.assign({si: aMano}, PASO_DUENO),
      {campo: 'machos', tipo: 'numero', si: naceSexado,
        pregunta: '¿Cuántos machos nacieron?', unidad: 'machos',
        chip: function (v) { return v + ' machos'; }},
      {campo: 'hembras', tipo: 'numero', si: naceSexado,
        pregunta: '¿Cuántas hembras nacieron?', unidad: 'hembras',
        chip: function (v) { return v + ' hembras'; }},
      {campo: 'cabezas', tipo: 'numero', pregunta: '¿Cuántas cabezas?',
        si: function (v) { return !naceSexado(v); },
        unidad: 'cabezas', tope: true,
        textoTope: function (t) { return 'Ahí hay ' + t + ', no más.'; },
        chip: function (v) { return v + ' cabezas'; }}
    ],
    registros: function (v) {
      if (!naceSexado(v)) return null;
      // Un nacimiento son dos renglones: los terneros y las terneras, cada
      // uno con su categoría, que es como entran al stock.
      var lista = [];
      if (v.machos) lista.push({categoria: catCria('macho'), cabezas: v.machos});
      if (v.hembras) lista.push({categoria: catCria('hembra'), cabezas: v.hembras});
      return lista;
    },
    frase: function (v) {
      var que = cabezasEnPalabras(v) + ' de ' + v.dueno;
      var donde = ' en el ' + v.potrero;
      if (v.tipo === 'Nacimiento') {
        if (naceSexado(v)) {
          var partes = [];
          if (v.machos) partes.push(v.machos + ' ' + pluralizar(catCria('macho'), v.machos));
          if (v.hembras) partes.push(v.hembras + ' ' + pluralizar(catCria('hembra'), v.hembras));
          return 'Nacieron ' + partes.join(' y ') + ' de ' + v.dueno + donde;
        }
        return 'Nacieron ' + que + donde;
      }
      if (v.tipo === 'Muerte') return 'Murieron ' + que + donde;
      if (v.tipo === 'Enfermo') return 'Hay ' + que + ' enfermas' + donde;
      if (v.tipo === 'Tratamiento') return 'Tratamiento a ' + que + donde;
      if (v.tipo === 'Vacunación') return 'Vacunación de ' + que + donde;
      if (v.tipo === 'Capada de terneros') return 'Se caparon ' + que + donde;
      if (v.tipo === 'Inseminación') return 'Se inseminaron ' + que + donde;
      if (v.tipo === 'Tacto') return 'Se tactaron ' + que + donde;
      if (v.tipo === 'Servicio con toro') return 'Servicio con toro a ' + que + donde;
      if (v.tipo === 'Cambio de categoría') {
        return que + donde + ' pasan a ' + (v.categoria_destino || '').toLowerCase();
      }
      return que + donde;
    },
    validar: function (v) {
      if (!v.tipo) return 'Falta decir qué pasó.';
      if (!v.potrero) return 'Falta el potrero.';
      if (!v.categoria) return 'Falta decir qué son.';
      if (v.tipo === 'Cambio de categoría' && !v.categoria_destino) {
        return 'Falta decir a qué categoría pasan.';
      }
      if (!v.dueno) return 'Falta decir de quién son.';
      if (naceSexado(v)) {
        if (!v.machos && !v.hembras) return 'Faltan los terneros nacidos.';
        return '';
      }
      if (!v.cabezas) return 'Faltan las cabezas.';
      return '';
    }
  };
}

function defRecorrida() {
  return {
    tipo: 'Recorridas',
    titulo: 'Recorrida',
    campos: ['potrero', 'agua', 'alambre', 'pasto'],
    conFoto: true,
    pasos: [
      {campo: 'potrero', tipo: 'potrero', pregunta: '¿Qué potrero recorriste?',
        chip: function (v) { return v; }}
    ],
    inline: [
      {campo: 'agua', etiqueta: '¿Cómo está el agua?',
        opciones: ['Bien', 'Poca', 'Sin agua'], defecto: 'Bien'},
      {campo: 'alambre', etiqueta: '¿Cómo está el alambre?',
        opciones: ['Bien', 'Roto'], defecto: 'Bien'},
      {campo: 'pasto', etiqueta: '¿Cómo está el pasto?',
        opciones: ['1 Poco', '2 Normal', '3 Mucho'], defecto: '2 Normal'}
    ],
    frase: function (v) { return 'Recorrida del ' + v.potrero; },
    validar: function (v) {
      if (!v.potrero) return 'Falta el potrero.';
      if (!v.agua) return 'Falta decir cómo está el agua.';
      if (!v.alambre) return 'Falta decir cómo está el alambre.';
      if (!v.pasto) return 'Falta decir cómo está el pasto.';
      return '';
    }
  };
}

function pantallaForm(crearDef) {
  return function (datos) {
    datos = datos || {};
    var def = crearDef();
    var valores = Object.assign({fecha: hoyISO()}, datos.valores || {});
    return PANTALLAS.form({
      def: def, valores: valores,
      paso: datos.repetir ? 999 : (datos.paso || 0)
    });
  };
}

PANTALLAS.mover = pantallaForm(defMover);
PANTALLAS.rotar = pantallaForm(defRotar);
PANTALLAS.entrada = pantallaForm(defEntrada);
PANTALLAS.salida = pantallaForm(defSalida);
PANTALLAS.contarUno = pantallaForm(defContar);
PANTALLAS.pesada = pantallaForm(defPesada);
PANTALLAS.sanidad = pantallaForm(defSanidad);
PANTALLAS.recorrida = pantallaForm(defRecorrida);

// Lluvia va en una sola pantalla: es el registro de todos los días.
PANTALLAS.lluvia = function (datos) {
  datos = datos || {};
  var valores = Object.assign({
    fecha: hoyISO(),
    lugar: PREFS.ultimoLugarLluvia || 'Casa'
  }, datos.valores || {});
  var def = {
    tipo: 'Lluvias', titulo: 'Lluvia',
    campos: ['mm', 'lugar'],
    validar: function (v) {
      if (v.mm === undefined || v.mm === null) return 'Faltan los milímetros.';
      if (!v.lugar) return 'Falta decir de qué pluviómetro.';
      return '';
    }
  };

  function repintarme() { reemplazar('lluvia', {valores: valores}); }

  var extras = [];
  extras.push(el('p', 'lote', '¿Qué pluviómetro?'));
  var cont = el('div', 'opciones');
  ((CAT && CAT.lugares_lluvia) || ['Casa', 'Manga', 'Otro']).forEach(function (o) {
    var b = boton(o, function () {
      valores.lugar = o;
      PREFS.ultimoLugarLluvia = o;
      guardarPrefs();
      repintarme();
    });
    if (valores.lugar === o) b.className = 'elegido';
    cont.appendChild(b);
  });
  extras.push(cont);
  extras.push(el('p', 'lote', 'Nota (si querés)'));
  var nota = el('textarea');
  nota.rows = 2;
  nota.value = valores.nota || '';
  nota.placeholder = 'No hace falta escribir nada';
  nota.addEventListener('input', function () { valores.nota = nota.value; });
  extras.push(nota);

  var cuerpo = [];
  if (valores._falta) cuerpo.push(el('div', 'falta', valores._falta));
  cuerpo.push(chipFecha(valores, repintarme));
  cuerpo.push(tecladoNumerico({
    unidad: 'mm', decimales: true, textoListo: 'GUARDAR',
    inicial: valores._mm !== undefined ? valores._mm : valores.mm,
    alCambiar: function (t) { valores._mm = t; },
    extras: extras,
    alListo: function (mm) {
      valores.mm = mm;
      var falta = def.validar(valores);
      if (falta) { valores._falta = falta; return repintarme(); }
      guardarRegistro(def, valores);
    }
  }));
  return marco('Lluvia', cuerpo);
};


/**
 * Contar hacienda. Arranca por el plano, y después la app le muestra lo que
 * tiene anotado en ese potrero para que confirme o corrija cada lote: no hay
 * que acordarse de qué había. Se manda un recuento por cada lote contado.
 */
PANTALLAS.contar = function (datos) {
  datos = datos || {};
  var valores = {fecha: datos.fecha || hoyISO()};
  var cuerpo = [chipFecha(valores, function () {
    reemplazar('contar', {fecha: valores.fecha});
  })];
  cuerpo.push(el('p', 'pregunta', '¿Qué potrero contaste?'));
  cuerpo.push(selectorEnMapa({
    alElegir: function (id) {
      recordarPotrero(id);
      ir('contarLotes', {potrero: id, fecha: valores.fecha});
    }
  }));
  return marco('Contar hacienda', cuerpo);
};

PANTALLAS.contarLotes = function (datos) {
  datos = datos || {};
  var potrero = datos.potrero;
  var fecha = datos.fecha || hoyISO();
  // La lista arranca con lo que hay anotado; lo que no esté se agrega.
  var lotes = datos.lotes || lotesEnPotrero(potrero).map(function (l) {
    return {categoria: l.categoria, dueno: l.dueno, anotadas: l.cabezas,
      contadas: null};
  });
  var base = {potrero: potrero, fecha: fecha, lotes: lotes};
  function paso(extra) {
    reemplazar('contarLotes', Object.assign({}, base, extra || {}));
  }

  // --- Cuántas hay de este lote ---
  if (datos.modo === 'cuantas') {
    var l = lotes[datos.indice];
    var cuantas = [el('p', 'pregunta', '¿Cuántas contaste?')];
    cuantas.push(el('p', 'lote', l.categoria + ' de ' + l.dueno));
    if (l.anotadas !== null) {
      cuantas.push(boton('ESTÁN LAS ' + l.anotadas, function () {
        l.contadas = l.anotadas;
        paso();
      }, 'ancho'));
    }
    cuantas.push(tecladoNumerico({
      unidad: 'cabezas',
      inicial: l.contadas !== null ? l.contadas : null,
      alListo: function (n) { l.contadas = n; paso(); }
    }));
    return marco('Contar en el ' + potrero, cuantas);
  }

  // --- Un lote que no estaba anotado ---
  if (datos.modo === 'categoria' || datos.modo === 'dueno') {
    var eligiendo = [el('p', 'pregunta', datos.modo === 'categoria'
      ? '¿Qué contaste que no estaba anotado?' : '¿De quién son?')];
    var cont = el('div', 'opciones' + (datos.modo === 'dueno' ? ' una' : ''));
    var lista = datos.modo === 'categoria' ? catCategorias() : catDuenos();
    lista.forEach(function (o) {
      cont.appendChild(boton(o, function () {
        if (datos.modo === 'categoria') return paso({modo: 'dueno', categoria: o});
        lotes.push({categoria: datos.categoria, dueno: o, anotadas: null,
          contadas: null});
        paso({modo: 'cuantas', indice: lotes.length - 1});
      }));
    });
    eligiendo.push(cont);
    if (datos.modo === 'dueno') {
      eligiendo.push(boton('Dueño nuevo', function () {
        ir('duenoNuevo', {alElegir: function (nombre) {
          lotes.push({categoria: datos.categoria, dueno: nombre,
            anotadas: null, contadas: null});
          paso({modo: 'cuantas', indice: lotes.length - 1});
        }});
      }, 'secundario'));
    }
    return marco('Contar en el ' + potrero, eligiendo);
  }

  // --- La lista ---
  var cuandoFue = {fecha: fecha};
  var cuerpo = [chipFecha(cuandoFue, function () {
    paso({fecha: cuandoFue.fecha});
  })];
  cuerpo.push(el('p', 'pregunta', '¿Qué hay en el ' + potrero + '?'));
  if (!lotes.length) {
    cuerpo.push(el('p', 'vacio-aviso',
      'Acá no hay nada anotado. Agregá lo que contaste.'));
  }
  lotes.forEach(function (l, i) {
    var b = boton('', function () { paso({modo: 'cuantas', indice: i}); },
      'lote-boton' + (l.contadas !== null ? ' elegido' : ''));
    var span = el('span');
    span.appendChild(el('b', null, l.categoria + ' · ' + l.dueno));
    span.appendChild(el('small', null, l.contadas === null
      ? (l.anotadas === null ? 'tocá para contarlas'
        : 'anotadas ' + l.anotadas + ' · tocá para contarlas')
      : (l.anotadas === null ? 'no figuraba en la planilla'
        : (l.contadas === l.anotadas ? 'igual que lo anotado'
          : 'estaban anotadas ' + l.anotadas))));
    b.appendChild(span);
    b.appendChild(el('b', 'numerote', l.contadas === null ? '—' : String(l.contadas)));
    cuerpo.push(b);
  });
  cuerpo.push(boton('Falta un lote', function () { paso({modo: 'categoria'}); },
    'secundario'));

  var contados = lotes.filter(function (l) { return l.contadas !== null; });
  if (contados.length) {
    cuerpo.push(el('div', 'frase', 'En el ' + potrero + ' hay ' +
      contados.map(function (l) {
        return l.contadas + ' ' + pluralizar(l.categoria, l.contadas) +
          ' de ' + l.dueno;
      }).join(', ')));
    cuerpo.push(boton('GUARDAR', function () {
      guardarRegistro({
        tipo: 'Recuentos', titulo: 'Contar hacienda',
        campos: ['potrero', 'categoria', 'dueno', 'cabezas'],
        registros: function () {
          return contados.map(function (l) {
            return {categoria: l.categoria, dueno: l.dueno, cabezas: l.contadas};
          });
        }
      }, {fecha: fecha, potrero: potrero});
    }, 'ancho'));
  }
  if (lotes.length && contados.length < lotes.length) {
    cuerpo.push(el('p', 'pie', 'Lo que no cuentes queda como está.'));
  }
  return marco('Contar en el ' + potrero, cuerpo);
};

var PANTALLA_DE_TIPO = {
  'Lluvias': 'lluvia', 'Movimientos': 'mover', 'Recuentos': 'contarUno',
  'Pesadas': 'pesada', 'Sanidad': 'sanidad', 'Recorridas': 'recorrida'
};

// ===========================================================================
// 13. Hacienda hoy
// ===========================================================================

function guardarCache(clave, datos) {
  try {
    localStorage.setItem(clave, JSON.stringify({cuando: ahoraISO(), datos: datos}));
  } catch (e) {}
}

function leerCache(clave) {
  try { return JSON.parse(localStorage.getItem(clave) || 'null'); } catch (e) { return null; }
}

/**
 * Stock. Se entra por cliente, que es como se piensa la hacienda de terceros,
 * y con un toque se pasa a la vista por potrero, que es la que sirve para
 * salir a buscar los animales al campo. Los dos salen del mismo cálculo.
 */
PANTALLAS.stock = function (datos) {
  var vista = datos.vista || 'cliente';
  var cuerpo = [];
  var cont = el('div');
  var cache = leerCache('stock');

  var selector = el('div', 'opciones');
  [['cliente', 'Por cliente'], ['potrero', 'Por potrero']].forEach(function (o) {
    var b = boton(o[1], function () { reemplazar('stock', {vista: o[0]}); });
    if (vista === o[0]) b.className = 'elegido';
    selector.appendChild(b);
  });
  cuerpo.push(selector);
  cuerpo.push(cont);

  function pintarTodo(lista, cuando, enVivo) {
    cont.innerHTML = '';
    if (!enVivo) {
      cont.appendChild(el('div', 'estado espera', cuando
        ? 'Sin señal. Esto es de ' + fechaEnPalabras(cuando.slice(0, 10)) +
          ' a las ' + cuando.slice(11, 16)
        : 'Sin señal y todavía no bajé los datos'));
    }
    if (!lista || !lista.length) {
      cont.appendChild(el('p', 'vacio-aviso', 'Todavía no hay hacienda anotada.'));
      return;
    }
    if (vista === 'cliente') pintarPorCliente(lista);
    else pintarPorPotrero(lista);

    var total = lista.reduce(function (a, s) { return a + s.cabezas; }, 0);
    cont.appendChild(el('div', 'total', 'Total en el campo: ' + total + ' cabezas'));
    avisarNegativos(lista);
    if (vista === 'cliente') {
      cont.appendChild(boton('Ver la libreta de otro cliente',
        function () { ir('libretas'); }, 'secundario'));
    }
  }

  function pintarPorCliente(lista) {
    var porDueno = {};
    var orden = [];
    lista.forEach(function (s) {
      if (!porDueno[s.dueno]) { porDueno[s.dueno] = []; orden.push(s.dueno); }
      porDueno[s.dueno].push(s);
    });
    orden.sort();
    orden.forEach(function (dueno) {
      var filas = porDueno[dueno];
      var total = filas.reduce(function (a, s) { return a + s.cabezas; }, 0);

      var tarjeta = el('div', 'grupo-potrero');
      var cab = el('div', 'linea');
      cab.style.borderTop = 'none';
      cab.style.marginTop = '0';
      cab.style.paddingTop = '0';
      cab.appendChild(el('h3', null, dueno));
      cab.appendChild(el('b', null, total + ' cab.'));
      tarjeta.appendChild(cab);

      var porCategoria = {};
      filas.forEach(function (s) {
        porCategoria[s.categoria] = (porCategoria[s.categoria] || 0) + s.cabezas;
      });
      Object.keys(porCategoria).sort().forEach(function (cat) {
        var linea = el('div', 'linea');
        linea.appendChild(el('span', null, cat));
        linea.appendChild(el('b', null, String(porCategoria[cat])));
        tarjeta.appendChild(linea);
      });

      tarjeta.appendChild(boton('Ver dónde está y la libreta',
        function () { ir('cliente', {dueno: dueno}); }, 'secundario'));
      cont.appendChild(tarjeta);
    });
  }

  function pintarPorPotrero(lista) {
    var porPotrero = {};
    var orden = [];
    lista.forEach(function (s) {
      if (!porPotrero[s.potrero]) { porPotrero[s.potrero] = []; orden.push(s.potrero); }
      porPotrero[s.potrero].push(s);
    });
    orden.forEach(function (potrero) {
      var grupo = el('div', 'grupo-potrero');
      var p = datosPotrero(potrero);
      grupo.appendChild(el('h3', null, potrero));
      var sub = [];
      if (p && p.hectareas) sub.push(numeroLindo(p.hectareas) + ' ha');
      if (p && p.uso) sub.push(p.uso);
      var dias = porPotrero[potrero][0].dias;
      if (dias !== '' && dias !== undefined && dias !== null) {
        sub.push(dias + (dias === 1 ? ' día' : ' días'));
      }
      if (sub.length) grupo.appendChild(el('div', 'sub', sub.join(' · ')));
      porPotrero[potrero].forEach(function (s) {
        var linea = el('div', 'linea');
        linea.appendChild(el('span', null, s.categoria + ' · ' + s.dueno));
        linea.appendChild(el('b', null, String(s.cabezas)));
        grupo.appendChild(linea);
      });
      cont.appendChild(grupo);
    });
  }

  function avisarNegativos(lista) {
    var enRojo = lista.filter(function (s) { return s.cabezas < 0; });
    if (!enRojo.length) return;
    cont.appendChild(el('div', 'falta',
      'Hay potreros con número negativo (' +
      enRojo.map(function (s) { return s.potrero; }).join(', ') +
      '). Quiere decir que se sacó hacienda de ahí sin haberla contado antes. ' +
      'Contá ese potrero con el botón Contar y se arregla.'));
  }

  pintarTodo(cache ? cache.datos : null, cache ? cache.cuando : null, false);

  if (navigator.onLine) {
    cont.innerHTML = '';
    cont.appendChild(el('p', 'vacio-aviso', 'Buscando los datos…'));
    apiGet('stock').then(function (r) {
      if (!r.ok) throw new Error(r.error || 'error');
      guardarCache('stock', r.stock);
      pintarTodo(r.stock, ahoraISO(), true);
    }).catch(function () {
      pintarTodo(cache ? cache.datos : null, cache ? cache.cuando : null, false);
    });
  }
  return marco('Stock', cuerpo);
};

/** Un cliente: cuánto tiene de cada categoría y en qué potrero está. */
PANTALLAS.cliente = function (datos) {
  var cuerpo = [];
  var cache = leerCache('stock');
  var lista = (cache && cache.datos ? cache.datos : [])
    .filter(function (s) { return s.dueno === datos.dueno; });

  if (!lista.length) {
    cuerpo.push(el('p', 'vacio-aviso',
      'Este cliente no tiene hacienda anotada en el campo.'));
  } else {
    var total = lista.reduce(function (a, s) { return a + s.cabezas; }, 0);
    cuerpo.push(el('div', 'total', 'Tiene ' + total + ' cabezas en el campo'));

    var porCategoria = {};
    var orden = [];
    lista.forEach(function (s) {
      if (!porCategoria[s.categoria]) { porCategoria[s.categoria] = []; orden.push(s.categoria); }
      porCategoria[s.categoria].push(s);
    });
    orden.sort();
    orden.forEach(function (cat) {
      var filas = porCategoria[cat];
      var suma = filas.reduce(function (a, s) { return a + s.cabezas; }, 0);
      var tarjeta = el('div', 'grupo-potrero');
      var cab = el('div', 'linea');
      cab.style.borderTop = 'none';
      cab.style.marginTop = '0';
      cab.style.paddingTop = '0';
      cab.appendChild(el('h3', null, cat));
      cab.appendChild(el('b', null, suma + ' cab.'));
      tarjeta.appendChild(cab);
      filas.forEach(function (s) {
        var linea = el('div', 'linea');
        var donde = s.potrero;
        var p = datosPotrero(s.potrero);
        if (p && p.hectareas) donde += ' · ' + numeroLindo(p.hectareas) + ' ha';
        if (s.dias !== '' && s.dias !== undefined && s.dias !== null) {
          donde += ' · hace ' + s.dias + (s.dias === 1 ? ' día' : ' días');
        }
        linea.appendChild(el('span', null, donde));
        linea.appendChild(el('b', null, String(s.cabezas)));
        tarjeta.appendChild(linea);
      });
      cuerpo.push(tarjeta);
    });
  }

  cuerpo.push(boton('Ver la libreta de ' + datos.dueno,
    function () { ir('libreta', {dueno: datos.dueno}); }, 'ancho'));
  return marco(datos.dueno, cuerpo);
};

// ===========================================================================
// 14. Libretas por cliente
// ===========================================================================

PANTALLAS.libretas = function () {
  var cuerpo = [el('p', 'pregunta', '¿De qué cliente?')];
  cuerpo.push(el('p', null,
    'Están todos, incluso los que hoy no tienen hacienda en el campo.'));
  var cont = el('div', 'opciones una');
  var lista = catDuenos();
  var cache = leerCache('libretaDuenos');
  if (cache && cache.datos) {
    cache.datos.forEach(function (d) {
      if (lista.indexOf(d) < 0) lista = lista.concat([d]);
    });
  }
  lista.forEach(function (d) {
    cont.appendChild(boton(d, function () { ir('libreta', {dueno: d}); }));
  });
  cuerpo.push(cont);
  if (!lista.length) {
    cuerpo.push(el('p', 'vacio-aviso', 'Todavía no hay clientes cargados.'));
  }
  return marco('Libretas', cuerpo);
};

PANTALLAS.libreta = function (datos) {
  var cuerpo = [];
  var cont = el('div');
  var claveCache = 'libreta:' + datos.dueno;
  var cache = leerCache(claveCache);

  function pintarLibreta(filas, cuando, enVivo) {
    cont.innerHTML = '';
    if (!enVivo) {
      cont.appendChild(el('div', 'estado espera', cuando
        ? 'Sin señal. Esto es de ' + fechaEnPalabras(cuando.slice(0, 10))
        : 'Sin señal y todavía no bajé esta libreta'));
    }
    if (!filas || !filas.length) {
      cont.appendChild(el('p', 'vacio-aviso', 'Esta libreta todavía está vacía.'));
      return;
    }
    // Lo último arriba, que es lo que se mira.
    var porCategoria = {};
    filas.forEach(function (f) {
      if (!porCategoria[f.categoria]) porCategoria[f.categoria] = [];
      porCategoria[f.categoria].push(f);
    });
    Object.keys(porCategoria).forEach(function (cat) {
      var grupo = porCategoria[cat];
      var ultimo = grupo[grupo.length - 1];
      cont.appendChild(el('p', 'lote', cat + ' — hoy: ' + ultimo.stock + ' cabezas'));
      var caja = el('div', 'scroll-x');
      var t = el('table', 'libreta');
      var thead = el('tr');
      ['Fecha', 'Ingreso', 'Egreso', 'Muertes', 'Stock', 'Potrero', 'Comentario']
        .forEach(function (h, i) {
          var th = el('th', (i === 0 || i >= 5) ? 'izq' : null, h);
          thead.appendChild(th);
        });
      t.appendChild(thead);
      grupo.slice().reverse().forEach(function (f) {
        var tr = el('tr', /recuento/i.test(f.comentario || '') ? 'ajuste' : null);
        tr.appendChild(el('td', 'izq', fechaEnPalabras(f.fecha, true)));
        tr.appendChild(el('td', null, f.ingreso || ''));
        tr.appendChild(el('td', null, f.egreso || ''));
        tr.appendChild(el('td', null, f.muertes || ''));
        tr.appendChild(el('td', null, String(f.stock)));
        tr.appendChild(el('td', 'izq', f.potrero || ''));
        tr.appendChild(el('td', 'izq', f.comentario || ''));
        t.appendChild(tr);
      });
      caja.appendChild(t);
      cont.appendChild(caja);
    });
  }

  cuerpo.push(cont);
  pintarLibreta(cache ? cache.datos : null, cache ? cache.cuando : null, false);

  if (navigator.onLine) {
    cont.innerHTML = '';
    cont.appendChild(el('p', 'vacio-aviso', 'Buscando la libreta…'));
    apiGet('libreta', {dueno: datos.dueno}).then(function (r) {
      if (!r.ok) throw new Error(r.error || 'error');
      guardarCache(claveCache, r.filas);
      if (r.duenos) guardarCache('libretaDuenos', r.duenos);
      pintarLibreta(r.filas, ahoraISO(), true);
    }).catch(function () {
      pintarLibreta(cache ? cache.datos : null, cache ? cache.cuando : null, false);
    });
  }
  return marco(datos.dueno, cuerpo);
};

// ===========================================================================
// 15. Mis últimos registros
// ===========================================================================

/** Una línea en castellano que describe el registro. */
function resumenRegistro(tipo, r) {
  if (tipo === 'Lluvias') {
    return numeroLindo(r.mm) + ' mm en ' + (r.lugar || '').toLowerCase();
  }
  if (tipo === 'Movimientos') {
    if (r.potrero_origen === ENTRADA_CAMPO) {
      return 'Entraron ' + r.cabezas + ' ' + pluralizar(r.categoria, r.cabezas) +
        ' de ' + r.dueno + ' al ' + r.potrero_destino;
    }
    if (r.potrero_destino === SALIDA_CAMPO) {
      return 'Salieron ' + r.cabezas + ' ' + pluralizar(r.categoria, r.cabezas) +
        ' de ' + r.dueno + ' del ' + r.potrero_origen;
    }
    return r.cabezas + ' ' + pluralizar(r.categoria, r.cabezas) + ' de ' + r.dueno +
      ': ' + r.potrero_origen + ' → ' + r.potrero_destino;
  }
  if (tipo === 'Recuentos') {
    return 'Conté ' + r.cabezas + ' ' + pluralizar(r.categoria, r.cabezas) +
      ' de ' + r.dueno + ' en el ' + r.potrero;
  }
  if (tipo === 'Pesadas') {
    return 'Pesada de ' + r.cabezas_pesadas + ' ' +
      pluralizar(r.categoria, r.cabezas_pesadas) + ' en el ' + r.potrero +
      ' (' + numeroLindo(r.kg_cargados) + ' kg ' +
      (r.kg_modo === 'promedio' ? 'cada una' : 'en total') + ')';
  }
  if (tipo === 'Sanidad') {
    return r.tipo + ': ' + r.cabezas + ' ' + pluralizar(r.categoria, r.cabezas) +
      ' de ' + r.dueno + ' en el ' + r.potrero;
  }
  if (tipo === 'Recorridas') {
    return 'Recorrida del ' + r.potrero + ' — agua ' + r.agua +
      ', alambre ' + r.alambre + ', pasto ' + r.pasto;
  }
  return tipo;
}

async function listaDeRegistros() {
  var cola = await leerCola();
  var enviados = await leerEnviados();
  var items = [];
  cola.forEach(function (c) {
    if (c.op !== 'guardar') return;
    items.push({
      id: c.id, tipo: c.tipo, registro: c.registro,
      estado: c.error ? 'mal' : 'pendiente', mensaje: c.error,
      cuando: c.registro.cargado_en
    });
  });
  enviados.forEach(function (e) {
    items.push({
      id: e.id, tipo: e.tipo, registro: e.registro, estado: 'guardado',
      cuando: e.registro.cargado_en
    });
  });
  items.sort(function (a, b) { return (a.cuando < b.cuando) ? 1 : -1; });
  return items;
}

PANTALLAS.ultimos = function () {
  var cuerpo = [nodoEstado()];
  var cont = el('div');
  cont.appendChild(el('p', 'vacio-aviso', 'Buscando…'));
  cuerpo.push(cont);

  listaDeRegistros().then(function (items) {
    cont.innerHTML = '';
    if (!items.length) {
      cont.appendChild(el('p', 'vacio-aviso',
        'Todavía no cargaste nada en las últimas 24 horas.'));
      return;
    }
    cont.appendChild(el('p', null,
      'Lo de las últimas 24 horas. Se puede corregir o borrar.'));
    items.forEach(function (it) {
      var ficha = el('div', 'ficha' + (it.estado === 'guardado' ? '' : ' ' + it.estado));
      var cuando = (it.cuando || '').slice(11, 16);
      ficha.appendChild(el('div', 'cuando',
        fechaEnPalabras(it.registro.fecha) +
        (it.registro.persona ? ' · ' + it.registro.persona : '') +
        (cuando ? ' · ' + cuando : '') +
        (it.estado === 'pendiente' ? ' · esperando señal' : '') +
        (it.estado === 'mal' ? ' · ' + it.mensaje : '')));
      ficha.appendChild(el('div', 'que', resumenRegistro(it.tipo, it.registro)));
      var acciones = el('div', 'acciones');
      acciones.appendChild(boton('Corregir', function () {
        ir('corregir', {item: it});
      }));
      acciones.appendChild(boton('Borrar', function () {
        ir('borrar', {item: it});
      }));
      ficha.appendChild(acciones);
      cont.appendChild(ficha);
    });
  });
  return marco('Mis últimos registros', cuerpo);
};

PANTALLAS.borrar = function (datos) {
  var it = datos.item;
  var cuerpo = [];
  cuerpo.push(el('div', 'frase', resumenRegistro(it.tipo, it.registro)));
  cuerpo.push(el('p', 'pregunta', '¿Lo borro?'));
  cuerpo.push(boton('SÍ, BORRALO', async function () {
    await encolarBorrar(it.tipo, it.id);
    PILA.pop();
    reemplazar('ultimos', {});
  }, 'ancho'));
  cuerpo.push(boton('No, dejalo', function () { volver(); }, 'secundario'));
  return marco('Borrar', cuerpo);
};

/** Corregir = borrar el viejo y cargar uno nuevo con los datos a la vista. */
PANTALLAS.corregir = function (datos) {
  var it = datos.item;
  var cuerpo = [];
  cuerpo.push(el('div', 'frase', resumenRegistro(it.tipo, it.registro)));
  cuerpo.push(el('p', null,
    'Se borra este y cargás uno nuevo, con los datos ya puestos para cambiar lo que esté mal.'));
  cuerpo.push(boton('CORREGIR', async function () {
    await encolarBorrar(it.tipo, it.id);
    var valores = Object.assign({}, it.registro);
    delete valores.id;
    delete valores.hoja;
    delete valores.cargado_en;
    delete valores.foto;
    PILA = [{nombre: 'inicio', datos: {}}];
    ir(PANTALLA_DE_TIPO[it.tipo], {valores: valores, repetir: true});
  }, 'ancho'));
  cuerpo.push(boton('Dejar así', function () { volver(); }, 'secundario'));
  return marco('Corregir', cuerpo);
};

PANTALLAS.problemas = function () {
  var cuerpo = [];
  var cont = el('div');
  cuerpo.push(cont);
  leerCola().then(function (cola) {
    var malos = cola.filter(function (c) { return !!c.error; });
    cont.innerHTML = '';
    if (!malos.length) {
      cont.appendChild(el('p', 'vacio-aviso', 'No hay nada con problemas.'));
      return;
    }
    cont.appendChild(el('p', null, 'Esto no se pudo guardar en la planilla:'));
    malos.forEach(function (c) {
      var ficha = el('div', 'ficha mal');
      ficha.appendChild(el('div', 'cuando', c.error));
      ficha.appendChild(el('div', 'que', c.op === 'borrar'
        ? 'Borrar un registro' : resumenRegistro(c.tipo, c.registro)));
      var acciones = el('div', 'acciones');
      acciones.appendChild(boton('Probar de nuevo', async function () {
        c.error = '';
        await guardarEnCola(c);
        await contarCola();
        sincronizar(true);
        reemplazar('problemas', {});
      }));
      acciones.appendChild(boton('Tirarlo', async function () {
        await sacarDeCola(c.id);
        await contarCola();
        reemplazar('problemas', {});
      }));
      ficha.appendChild(acciones);
      cont.appendChild(ficha);
    });
  });
  return marco('Registros con problema', cuerpo);
};

// ===========================================================================
// 15b. ¿Cómo se usa?: la guía adentro de la app, para leer sin señal
// ===========================================================================

/**
 * Lo mismo que dice la hoja impresa, en la pantalla y sin fotos: la pantalla
 * de verdad la tiene enfrente mientras lee.
 */
var AYUDA = [
  {titulo: 'Lo primero',
    lineas: ['Tu nombre va en todo lo que cargues, para saber quién lo anotó. ' +
      'No hay ninguna clave que recordar.',
      'Si te lo preguntan, lo cambiás desde el botón de abajo de todo.']},
  {titulo: 'Para qué es cada botón',
    lineas: ['🌧️ Lluvia — los milímetros y el pluviómetro. Si ese día ya ' +
      'cargaste ese pluviómetro, te avisa: no se suma dos veces.',
      '🐄 Mover — cambió de potrero, entró al campo o se fue del campo.',
      '🔢 Contar — tocás el potrero y te muestra lo que está anotado. ' +
      'Confirmás o ponés lo que contaste. Lo que no tocás queda igual.',
      '⚖️ Pesada — el potrero, cuáles pesaste, cuántas y los kilos. La cuenta ' +
      'la hace sola y podés sacarle foto al ticket.',
      '🩺 Manejo — nacimiento, muerte, enfermo, tratamiento, vacunación, ' +
      'capada, inseminación, tacto o servicio.',
      '👁️ Recorrida — cómo está el agua, el alambre y el pasto. Ya vienen en ' +
      '“Bien”: si está todo bien, es un toque.']},
  {titulo: 'Mover hacienda, paso a paso',
    lineas: ['1. Tocás en el plano el potrero donde están.',
      '2. Te muestra lo que hay adentro. Tocás un lote, o varios, o TODA LA ' +
      'HACIENDA DEL POTRERO.',
      '3. Si es un lote solo te pregunta cuántas, con el botón TODAS. Si ' +
      'elegiste varios, van todas y no pregunta nada.',
      '4. Tocás a qué potrero las llevaste. Si pasaron por la manga, marcalo ' +
      'ahí abajo antes de elegir.',
      'Al final te lo dice en castellano y guardás. Si algo está mal, tocá ese ' +
      'dato y lo cambiás, sin rehacer todo.']},
  {titulo: 'El mapa',
    lineas: ['El plano del campo entero, de pie: los potreros del camino quedan ' +
      'abajo, como cuando entrás. Con dos dedos se agranda.',
      'Tocá un potrero y te muestra lo que tiene, hace cuánto está ocupado o ' +
      'descansando, la última recorrida y el último manejo.',
      'Descanso: rojo recién salió, amarillo descansando, verde listo, azul con ' +
      'hacienda. Carga muestra si está muy cargado y Clientes lo pinta según de ' +
      'quién es la hacienda.',
      'Los rayados grises son de agricultura: ahí no se mete hacienda.']},
  {titulo: 'Si no hay señal',
    lineas: ['Cargá igual. Arriba va a decir “1 registro esperando señal”.',
      'Cuando pases por un lugar con señal se manda solo. No cargues de nuevo: ' +
      'no se pierde y no se duplica.',
      'El mapa también se ve, con los datos de la última vez.']},
  {titulo: 'Si te equivocaste',
    lineas: ['“Mis últimos registros” te muestra lo de las últimas 24 horas.',
      'Corregir borra el anterior y te abre uno nuevo con los datos puestos. ' +
      'Borrar lo saca.']},
  {titulo: 'La fecha',
    lineas: ['Siempre arranca en hoy. Si estás cargando algo de ayer, tocá el ' +
      'botón de la fecha arriba de todo y elegí Ayer. También podés elegir ' +
      'otro día.']}
];

PANTALLAS.ayuda = function () {
  var cuerpo = [];
  AYUDA.forEach(function (tema) {
    var caja = el('div', 'tema-ayuda');
    caja.appendChild(el('h3', null, tema.titulo));
    tema.lineas.forEach(function (t) { caja.appendChild(el('p', null, t)); });
    cuerpo.push(caja);
  });
  cuerpo.push(el('p', 'pie', 'Si algo no anda o no estás seguro, no lo cargues ' +
    'dos veces: avisale a Juan Cruz.'));
  return marco('¿Cómo se usa?', cuerpo);
};

// ===========================================================================
// 17. Mapa del campo
// ===========================================================================

var GEO = null;                 // el plano: polígonos y linderos
var COLORES_CLIENTE = 12;       // cuántos colores distintos para los dueños
var CARGA_AMARILLA = 0.7;       // a partir de este porcentaje del tope, amarillo

/** Baja el plano una sola vez. Queda cacheado por el service worker. */
async function cargarGeo() {
  if (GEO) return GEO;
  try {
    var r = await fetch('potreros-geo.json');
    GEO = ponerDePie(await r.json());
  } catch (e) {
    GEO = null;
  }
  return GEO;
}

/**
 * El plano del campo viene acostado (de este a oeste). En el celular, de pie
 * entra mucho más grande, y los potreros del camino —los números bajos—
 * quedan abajo, que es por donde se entra al campo.
 */
function ponerDePie(g) {
  if (!g || g.dePie) return g;
  var girar = function (q) { return [-q[1], q[0]]; };
  (g.potreros || []).forEach(function (geo) {
    geo.pts = (geo.pts || []).map(girar);
  });
  var c = String(g.viewBox).split(/\s+/).map(Number);
  var x0 = c[0], y0 = c[1], ancho = c[2], alto = c[3];
  g.viewBox = [-(y0 + alto), x0, alto, ancho].join(' ');
  // Lo que antes quedaba al oeste ahora queda arriba, y así con los cuatro.
  var l = g.linderos || {};
  g.linderos = {norte: l.oeste, este: l.norte, sur: l.este, oeste: l.sur};
  g.dePie = true;
  return g;
}

/**
 * Color de un potrero según cuántos días lleva descansando.
 * Devuelve el nombre del color, no el color: así se puede probar.
 */
function colorDescanso(fila, umbrales) {
  if (!fila) return 'sindatos';
  if (fila.ocupado === 'sí') return 'azul';
  var dias = fila.dias_descanso;
  if (dias === '' || dias === null || dias === undefined) return 'sindatos';
  if (dias < umbrales.dias_descanso_min) return 'rojo';
  if (dias <= umbrales.dias_descanso_listo) return 'amarillo';
  return 'verde';
}

/** Color de un potrero según la carga: equivalentes vaca por hectárea. */
function colorCarga(evPorHa, tope) {
  if (evPorHa === null || evPorHa === undefined || !tope) return 'sindatos';
  if (evPorHa <= 0) return 'sindatos';
  if (evPorHa > tope) return 'rojo';
  if (evPorHa > tope * CARGA_AMARILLA) return 'amarillo';
  return 'verde';
}

/** Equivalentes vaca por hectárea de un potrero. null si no se puede saber. */
function evPorHectarea(grupos, hectareas, coeficientes) {
  if (!hectareas || !grupos || !grupos.length) return null;
  var ev = grupos.reduce(function (a, g) {
    var coef = coeficientes[g.categoria];
    return a + g.cabezas * (coef === undefined ? 1 : coef);
  }, 0);
  if (ev <= 0) return null;
  return Math.round(ev / hectareas * 100) / 100;
}

/** Los datos del mapa, ordenados por potrero para dibujar rápido. */
function armarIndice(datos) {
  var ix = {potreros: {}, stock: {}, descanso: {}, duenos: []};
  (datos.potreros || []).forEach(function (p) { ix.potreros[p.id] = p; });
  (datos.descanso || []).forEach(function (d) { ix.descanso[d.potrero] = d; });
  (datos.stock || []).forEach(function (s) {
    if (!ix.stock[s.potrero]) ix.stock[s.potrero] = [];
    ix.stock[s.potrero].push(s);
    if (ix.duenos.indexOf(s.dueno) < 0) ix.duenos.push(s.dueno);
  });
  ix.duenos.sort();
  return ix;
}

/**
 * Potreros con hacienda que el plano no dibuja (están en la lista pero no
 * tienen polígono). Sin este aviso esa hacienda desaparece del mapa.
 */
function conHaciendaSinDibujo(d, ix, geo) {
  var plano = geo || GEO;
  if (!plano) return [];
  var dibujados = {};
  (plano.potreros || []).forEach(function (g) { dibujados[g.id] = true; });
  var fuera = [];
  (d.stock || []).forEach(function (s) {
    if (!dibujados[s.potrero] && ix.potreros[s.potrero] &&
        fuera.indexOf(s.potrero) < 0) fuera.push(s.potrero);
  });
  return fuera.sort();
}

/** Hacienda metida en un potrero de agricultura: hay que sacarla de ahí. */
function haciendaEnAgricola(d, ix) {
  var salida = [];
  Object.keys(ix.stock || {}).forEach(function (id) {
    var p = ix.potreros[id];
    if (!p || p.uso !== 'Agrícola') return;
    var cabezas = ix.stock[id].reduce(function (a, g) { return a + g.cabezas; }, 0);
    if (cabezas > 0) salida.push({id: id, cabezas: cabezas});
  });
  salida.sort(function (a, b) { return b.cabezas - a.cabezas; });
  return salida;
}

/** Qué tipo de dibujo le toca a cada polígono del plano. */
function claseDePotrero(geo, ix) {
  var p = ix.potreros[geo.id];
  if (p && p.activo === false) return 'oculto';
  var instalacion = geo.car && geo.car !== 'Pastoreo';
  if (instalacion) return 'instalacion';
  if (p && p.uso === 'Instalaciones') return 'instalacion';
  if (p && p.uso === 'Agrícola') return 'agricola';
  if (!p) return 'sinlista';
  return 'potrero';
}

PANTALLAS.mapa = function (datos) {
  var modo = datos.modo || 'descanso';
  var cuerpo = [];
  var cont = el('div');

  var selector = el('div', 'modos');
  [['descanso', 'Descanso'], ['carga', 'Carga'], ['clientes', 'Clientes']]
    .forEach(function (o) {
      var b = boton(o[1], function () { reemplazar('mapa', {modo: o[0]}); });
      if (modo === o[0]) b.className = 'elegido';
      selector.appendChild(b);
    });

  var cache = leerCache('mapa');
  cuerpo.push(cont);

  function pintarTodo(d, cuando, enVivo) {
    cont.innerHTML = '';
    if (!d) {
      cont.appendChild(el('p', 'vacio-aviso',
        'Sin señal y todavía no bajé el mapa. Buscá un lugar con señal.'));
      return;
    }
    var ix = armarIndice(d);

    cont.appendChild(franjaDelCampo(d, ix));
    cont.appendChild(selector);
    if (!enVivo) {
      cont.appendChild(el('div', 'estado espera', 'Datos del ' +
        (cuando ? fechaEnPalabras(cuando.slice(0, 10), true) + ' ' +
          cuando.slice(11, 16) : 'último rato')));
    }
    cont.appendChild(dibujarMapa(d, ix, modo));
    cont.appendChild(leyendaDe(modo, d, ix));

    var sinDibujo = conHaciendaSinDibujo(d, ix);
    if (sinDibujo.length) {
      cont.appendChild(el('p', 'pie', 'Con hacienda pero sin dibujo en el plano: ' +
        sinDibujo.join(', ') + '.'));
    }
    if (d.fuera_de_lista && d.fuera_de_lista.length) {
      cont.appendChild(el('p', 'pie',
        'Con hacienda pero sin figurar en la lista de potreros: ' +
        d.fuera_de_lista.join(', ') + '.'));
    }
    var enAgricola = haciendaEnAgricola(d, ix);
    if (enAgricola.length) {
      cont.appendChild(el('p', 'aviso-agricola',
        'Hay hacienda en potreros de agricultura: ' +
        enAgricola.map(function (a) { return a.id + ' (' + a.cabezas + ')'; })
          .join(', ') + '.'));
    }
  }

  pintarTodo(cache ? cache.datos : null, cache ? cache.cuando : null, false);

  cargarGeo().then(function () {
    if (!navigator.onLine) {
      pintarTodo(cache ? cache.datos : null, cache ? cache.cuando : null, false);
      return;
    }
    cont.innerHTML = '';
    cont.appendChild(el('p', 'vacio-aviso', 'Buscando el mapa…'));
    return apiGet('mapa').then(function (r) {
      if (!r.ok) throw new Error(r.error || 'error');
      guardarCache('mapa', r);
      pintarTodo(r, ahoraISO(), true);
    }).catch(function () {
      pintarTodo(cache ? cache.datos : null, cache ? cache.cuando : null, false);
    });
  });

  return marco('Mapa', cuerpo);
};

/** La franja de arriba: lo que hay que saber de un vistazo. */
function franjaDelCampo(d, ix) {
  var franja = el('div', 'franja');

  var total = (d.stock || []).reduce(function (a, s) { return a + s.cabezas; }, 0);
  var listos = (d.descanso || []).filter(function (f) {
    var p = ix.potreros[f.potrero];
    if (!p || p.activo === false || p.uso === 'Agrícola' ||
        p.uso === 'Instalaciones') return false;
    return colorDescanso(f, d.umbrales) === 'verde';
  }).length;
  var conProblema = Object.keys(d.recorridas || {}).filter(function (k) {
    return d.recorridas[k].problema && ix.potreros[k] &&
      ix.potreros[k].activo !== false;
  });

  function dato(valor, texto, clase) {
    var c = el('div', 'dato' + (clase ? ' ' + clase : ''));
    c.appendChild(el('b', null, String(valor)));
    c.appendChild(el('span', null, texto));
    return c;
  }

  franja.appendChild(dato(total, 'cabezas en el campo'));
  franja.appendChild(dato(numeroLindo(d.lluvia_7_dias || 0) + ' mm',
    'llovió en 7 días'));
  franja.appendChild(dato(listos, 'potreros listos para entrar',
    listos > 0 ? 'ok' : ''));
  franja.appendChild(dato(conProblema.length,
    conProblema.length ? 'con problema: ' + conProblema.join(', ')
      : 'potreros con problema',
    conProblema.length ? 'mal' : ''));
  return franja;
}

/** El plano en sí. */
/**
 * alTocar: qué hacer cuando Nahuel toca un potrero. Sin eso abre la ficha,
 * que es lo de siempre; las pantallas que eligen potrero en el mapa le pasan
 * la suya.
 */
function dibujarMapa(d, ix, modo, alTocar) {
  var caja = el('div', 'mapa-caja');
  if (!GEO) {
    caja.appendChild(el('p', 'vacio-aviso', 'No pude bajar el plano.'));
    return caja;
  }

  var NS = 'http://www.w3.org/2000/svg';
  var medida = String(GEO.viewBox).split(/\s+/).map(Number);
  caja.style.aspectRatio = medida[2] + ' / ' + medida[3];
  var svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', GEO.viewBox);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

  // Rayado para los potreros de agricultura.
  var defs = document.createElementNS(NS, 'defs');
  defs.innerHTML = '<pattern id="rayado" width="10" height="10" ' +
    'patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
    '<rect width="10" height="10" fill="#dcdcd4"/>' +
    '<line x1="0" y1="0" x2="0" y2="10" stroke="#a9a9a0" stroke-width="4"/>' +
    '</pattern>';
  svg.appendChild(defs);

  var lienzo = document.createElementNS(NS, 'g');
  svg.appendChild(lienzo);

  (GEO.potreros || []).forEach(function (geo) {
    var clase = claseDePotrero(geo, ix);
    if (clase === 'oculto') return;
    dibujarPotrero(NS, lienzo, geo, clase, d, ix, modo, alTocar);
  });

  dibujarLinderos(NS, lienzo, GEO);
  caja.appendChild(svg);

  var envoltorio = el('div');
  envoltorio.appendChild(caja);
  envoltorio.appendChild(hacerZoom(svg, lienzo));
  return envoltorio;
}

function centroDe(pts) {
  var x = 0, y = 0;
  pts.forEach(function (p) { x += p[0]; y += p[1]; });
  return [x / pts.length, y / pts.length];
}

function cajaDe(pts) {
  var xs = pts.map(function (p) { return p[0]; });
  var ys = pts.map(function (p) { return p[1]; });
  return {
    ancho: Math.max.apply(null, xs) - Math.min.apply(null, xs),
    alto: Math.max.apply(null, ys) - Math.min.apply(null, ys)
  };
}

function dibujarPotrero(NS, lienzo, geo, clase, d, ix, modo, alTocar) {
  var p = ix.potreros[geo.id];
  var grupos = ix.stock[geo.id] || [];
  var cabezas = grupos.reduce(function (a, g) { return a + g.cabezas; }, 0);

  var poly = document.createElementNS(NS, 'polygon');
  poly.setAttribute('points', geo.pts.map(function (q) { return q.join(','); }).join(' '));
  poly.setAttribute('data-potrero', geo.id);
  poly.setAttribute('class', 'potrero ' + claseColor(clase, geo, d, ix, modo));
  if (clase === 'agricola') poly.setAttribute('fill', 'url(#rayado)');

  var descanso = ix.descanso[geo.id];
  if (clase === 'potrero' && descanso && descanso.ocupado === 'sí' &&
      descanso.dias_ocupado !== '' && descanso.dias_ocupado > d.umbrales.dias_ocupado_max) {
    poly.setAttribute('class', poly.getAttribute('class') + ' ocupado-de-mas');
  }

  if (clase !== 'instalacion') {
    poly.addEventListener('click', function () {
      if (alTocar) alTocar(geo.id);
      else ir('ficha', {potrero: geo.id});
    });
  }
  lienzo.appendChild(poly);

  if (clase === 'instalacion') return;

  var centro = centroDe(geo.pts);
  var caja = cajaDe(geo.pts);
  var etiqueta = geo.id;
  var tam = Math.min(caja.ancho / (etiqueta.length * 0.62), caja.alto * 0.5, 34);
  if (tam < 7) return;

  var claro = ['azul', 'rojo', 'verde'].indexOf(
    claseColor(clase, geo, d, ix, modo).replace('p-', '')) >= 0 ||
    /p-cliente/.test(claseColor(clase, geo, d, ix, modo));

  var t = document.createElementNS(NS, 'text');
  t.setAttribute('x', centro[0]);
  t.setAttribute('y', centro[1] + tam * 0.34);
  t.setAttribute('font-size', tam);
  t.setAttribute('class', 'etiqueta' + (claro ? ' clara' : ''));
  t.textContent = etiqueta;
  lienzo.appendChild(t);

  // En los grandes entra también la hacienda que tienen.
  if (clase === 'potrero' && cabezas > 0 && caja.alto > 46 && tam >= 14) {
    var t2 = document.createElementNS(NS, 'text');
    t2.setAttribute('x', centro[0]);
    t2.setAttribute('y', centro[1] + tam * 1.25);
    t2.setAttribute('font-size', tam * 0.62);
    t2.setAttribute('class', 'etiqueta-chica' + (claro ? ' clara' : ''));
    t2.setAttribute('fill', claro ? '#fff' : '#333');
    t2.textContent = cabezas + ' cab.';
    lienzo.appendChild(t2);
  }

  if (clase === 'agricola' && caja.alto > 58 && caja.ancho > 95 && tam >= 14) {
    var t3 = document.createElementNS(NS, 'text');
    t3.setAttribute('x', centro[0]);
    t3.setAttribute('y', centro[1] + tam * 1.2);
    t3.setAttribute('font-size', Math.min(tam * 0.5, 15));
    t3.setAttribute('class', 'etiqueta-chica');
    // Si hay hacienda adentro, el cartel no puede decir sólo "no entrar":
    // lo importante es que hay animales donde no tendría que haber.
    t3.setAttribute('fill', cabezas > 0 ? '#c62828' : '#5f6368');
    t3.textContent = cabezas > 0
      ? cabezas + ' cab. en agricultura'
      : 'Agricultura: no entrar';
    lienzo.appendChild(t3);
    var quien = p && p.quien_lo_usa;
    if (quien && caja.alto > 80) {
      var t4 = document.createElementNS(NS, 'text');
      t4.setAttribute('x', centro[0]);
      t4.setAttribute('y', centro[1] + tam * 1.85);
      t4.setAttribute('font-size', Math.min(tam * 0.46, 14));
      t4.setAttribute('class', 'etiqueta-chica');
      t4.setAttribute('fill', '#5f6368');
      t4.textContent = quien;
      lienzo.appendChild(t4);
    }
  }
}

/** La clase CSS con el color que le toca al potrero en este modo. */
function claseColor(clase, geo, d, ix, modo) {
  if (clase === 'instalacion') return 'p-gris';
  if (clase === 'agricola') return 'p-gris';
  if (clase === 'sinlista') return 'p-sindatos';

  var grupos = ix.stock[geo.id] || [];
  if (modo === 'descanso') {
    return 'p-' + colorDescanso(ix.descanso[geo.id], d.umbrales);
  }
  if (modo === 'carga') {
    var p = ix.potreros[geo.id];
    var ev = evPorHectarea(grupos, p ? p.hectareas : 0, d.coeficientes || {});
    return 'p-' + colorCarga(ev, d.umbrales.tope_carga);
  }
  // Clientes: manda el dueño que más cabezas tiene en el potrero.
  if (!grupos.length) return 'p-sindatos';
  var porDueno = {};
  grupos.forEach(function (g) {
    porDueno[g.dueno] = (porDueno[g.dueno] || 0) + g.cabezas;
  });
  var mayor = Object.keys(porDueno).sort(function (a, b) {
    return porDueno[b] - porDueno[a];
  })[0];
  var i = ix.duenos.indexOf(mayor);
  return 'p-cliente-' + (i < 0 ? 0 : i % COLORES_CLIENTE);
}

function dibujarLinderos(NS, lienzo, geo) {
  var l = geo.linderos || {};
  var caja = geo.viewBox.split(/\s+/).map(Number);
  var x0 = caja[0], y0 = caja[1], ancho = caja[2], alto = caja[3];
  function texto(t, x, y, rotar) {
    if (!t) return;
    var e = document.createElementNS(NS, 'text');
    e.setAttribute('x', x);
    e.setAttribute('y', y);
    e.setAttribute('class', 'lindero');
    if (rotar) e.setAttribute('transform', 'rotate(' + rotar + ' ' + x + ' ' + y + ')');
    e.textContent = [].concat(t).join(' · ');
    lienzo.appendChild(e);
  }
  texto(l.norte, x0 + ancho / 2, y0 + 12);
  texto(l.sur, x0 + ancho / 2, y0 + alto - 4);
  texto(l.oeste, x0 + 10, y0 + alto / 2, -90);
  texto(l.este, x0 + ancho - 6, y0 + alto / 2, 90);
}

/** Zoom con dos dedos y arrastre con uno. */
function hacerZoom(svg, lienzo) {
  var escala = 1, dx = 0, dy = 0;
  var punteros = {};
  var distanciaInicial = 0, escalaInicial = 1;
  var movido = 0;

  function aplicar() {
    lienzo.setAttribute('transform',
      'translate(' + dx + ' ' + dy + ') scale(' + escala + ')');
  }

  svg.addEventListener('pointerdown', function (e) {
    punteros[e.pointerId] = {x: e.clientX, y: e.clientY};
    movido = 0;
    if (Object.keys(punteros).length === 2) {
      var p = Object.keys(punteros).map(function (k) { return punteros[k]; });
      distanciaInicial = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      escalaInicial = escala;
    }
    svg.setPointerCapture(e.pointerId);
  });

  svg.addEventListener('pointermove', function (e) {
    var anterior = punteros[e.pointerId];
    if (!anterior) return;
    var claves = Object.keys(punteros);
    if (claves.length === 1) {
      var mx = e.clientX - anterior.x, my = e.clientY - anterior.y;
      movido += Math.abs(mx) + Math.abs(my);
      var ancho = svg.clientWidth || 1;
      var caso = Number(svg.getAttribute('viewBox').split(/\s+/)[2]) / ancho;
      dx += mx * caso;
      dy += my * caso;
      aplicar();
    }
    punteros[e.pointerId] = {x: e.clientX, y: e.clientY};
    if (claves.length === 2 && distanciaInicial) {
      var p = claves.map(function (k) { return punteros[k]; });
      var ahora = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      escala = Math.min(8, Math.max(1, escalaInicial * (ahora / distanciaInicial)));
      movido += 20;
      aplicar();
    }
  });

  function soltar(e) {
    delete punteros[e.pointerId];
    if (Object.keys(punteros).length < 2) distanciaInicial = 0;
  }
  svg.addEventListener('pointerup', soltar);
  svg.addEventListener('pointercancel', soltar);
  // Un arrastre no tiene que abrir la ficha del potrero.
  svg.addEventListener('click', function (e) {
    if (movido > 12) { e.stopPropagation(); e.preventDefault(); }
  }, true);

  return boton('Ver todo el campo', function () {
    escala = 1; dx = 0; dy = 0;
    aplicar();
  }, 'secundario');
}

function leyendaDe(modo, d, ix) {
  var cont = el('div', 'leyenda');
  function item(color, texto) {
    var i = el('div', 'item');
    var c = el('span', 'cuadro');
    c.style.background = color;
    i.appendChild(c);
    i.appendChild(el('span', null, texto));
    cont.appendChild(i);
  }
  if (modo === 'descanso') {
    item('#e53935', 'Recién salió (menos de ' + d.umbrales.dias_descanso_min + ' días)');
    item('#f9a825', 'Descansando');
    item('#43a047', 'Listo para entrar (más de ' + d.umbrales.dias_descanso_listo + ')');
    item('#1e88e5', 'Con hacienda');
  } else if (modo === 'carga') {
    item('#43a047', 'Holgado');
    item('#f9a825', 'Cerca del tope');
    item('#e53935', 'Pasado de ' + numeroLindo(d.umbrales.tope_carga) + ' EV/ha');
    item('#eceff1', 'Vacío');
  } else {
    ix.duenos.forEach(function (dueno, i) {
      var muestra = el('div', 'item');
      var c = el('span', 'cuadro');
      c.className = 'cuadro p-cliente-' + (i % COLORES_CLIENTE);
      muestra.appendChild(c);
      muestra.appendChild(el('span', null, dueno));
      cont.appendChild(muestra);
    });
    if (!ix.duenos.length) item('#eceff1', 'Todavía no hay hacienda');
  }
  item('#cfd3cd', 'Agricultura e instalaciones');
  return cont;
}

/** La ficha de un potrero: todo lo que se sabe de él, en una pantalla. */
PANTALLAS.ficha = function (datos) {
  var cache = leerCache('mapa');
  var d = cache ? cache.datos : null;
  var id = datos.potrero;
  var cuerpo = [];

  if (!d) {
    cuerpo.push(el('p', 'vacio-aviso', 'Todavía no bajé los datos del mapa.'));
    return marco(id, cuerpo);
  }

  var ix = armarIndice(d);
  var p = ix.potreros[id];
  var grupos = ix.stock[id] || [];
  var descanso = ix.descanso[id];
  var cabezas = grupos.reduce(function (a, g) { return a + g.cabezas; }, 0);

  if (p && p.uso === 'Agrícola') {
    cuerpo.push(el('div', 'aviso-agricola', 'Reservado para agricultura' +
      (p.quien_lo_usa ? ' (' + p.quien_lo_usa + ')' : '') + '. No meter hacienda.'));
  }

  var ficha = el('div', 'grupo-potrero');
  if (p) {
    if (p.hectareas) ficha.appendChild(el('p', 'ficha-dato',
      numeroLindo(p.hectareas) + ' hectáreas'));
    if (p.uso) ficha.appendChild(el('p', 'ficha-dato', 'Uso: ' + p.uso));
    if (p.recurso) ficha.appendChild(el('p', 'ficha-dato', 'Recurso: ' + p.recurso));
    if (p.nota) ficha.appendChild(el('p', 'ficha-dato', p.nota));
  } else {
    ficha.appendChild(el('p', 'ficha-dato', 'Este potrero no está en la lista.'));
  }
  cuerpo.push(ficha);

  // --- hacienda ------------------------------------------------------------
  var haciendaCaja = el('div', 'grupo-potrero');
  haciendaCaja.appendChild(el('h3', null, 'Hacienda'));
  if (!grupos.length) {
    haciendaCaja.appendChild(el('div', 'sub', 'No tiene hacienda.'));
  } else {
    grupos.slice().sort(function (a, b) {
      return (a.dueno + a.categoria).localeCompare(b.dueno + b.categoria);
    }).forEach(function (g) {
      var linea = el('div', 'linea');
      var texto = g.categoria + ' · ' + g.dueno;
      if (g.dias !== '' && g.dias !== null && g.dias !== undefined) {
        texto += ' · hace ' + g.dias + (g.dias === 1 ? ' día' : ' días');
      }
      linea.appendChild(el('span', null, texto));
      linea.appendChild(el('b', null, String(g.cabezas)));
      haciendaCaja.appendChild(linea);
    });
    var ev = evPorHectarea(grupos, p ? p.hectareas : 0, d.coeficientes || {});
    var total = el('div', 'linea');
    total.appendChild(el('span', null, 'Total' +
      (ev ? ' · ' + numeroLindo(ev) + ' EV por hectárea' : '')));
    total.appendChild(el('b', null, String(cabezas)));
    haciendaCaja.appendChild(total);
  }
  cuerpo.push(haciendaCaja);

  // --- descanso ------------------------------------------------------------
  if (descanso) {
    var texto;
    if (descanso.ocupado === 'sí') {
      texto = descanso.dias_ocupado === ''
        ? 'Con hacienda.'
        : 'Ocupado hace ' + descanso.dias_ocupado +
          (descanso.dias_ocupado === 1 ? ' día.' : ' días.');
    } else if (descanso.dias_descanso === '') {
      texto = 'Vacío. Todavía no hay registro de cuándo salió la hacienda.';
    } else {
      texto = 'Descansando hace ' + descanso.dias_descanso +
        (descanso.dias_descanso === 1 ? ' día' : ' días') +
        (descanso.ultima_salida ? ' (salió el ' +
          fechaEnPalabras(descanso.ultima_salida, true) + ').' : '.');
    }
    cuerpo.push(el('div', 'total', texto));
  }

  // --- última recorrida y último manejo ------------------------------------
  var r = (d.recorridas || {})[id];
  if (r) {
    var caja = el('div', 'grupo-potrero' );
    caja.appendChild(el('h3', null, 'Última recorrida'));
    caja.appendChild(el('div', 'sub', fechaEnPalabras(r.fecha)));
    var linea = el('div', 'linea');
    linea.appendChild(el('span', null, 'Agua ' + r.agua + ' · alambre ' +
      r.alambre + ' · pasto ' + r.pasto));
    caja.appendChild(linea);
    if (r.problema) {
      caja.appendChild(el('div', 'falta', 'Revisar: ' +
        (r.agua !== 'Bien' ? 'agua ' + r.agua.toLowerCase() : '') +
        (r.agua !== 'Bien' && r.alambre !== 'Bien' ? ', ' : '') +
        (r.alambre !== 'Bien' ? 'alambre ' + r.alambre.toLowerCase() : '')));
    }
    if (r.nota) caja.appendChild(el('div', 'sub', r.nota));
    cuerpo.push(caja);
  }

  var m = (d.manejo || {})[id];
  if (m) {
    var cajaM = el('div', 'grupo-potrero');
    cajaM.appendChild(el('h3', null, 'Último manejo'));
    cajaM.appendChild(el('div', 'sub', fechaEnPalabras(m.fecha)));
    var lineaM = el('div', 'linea');
    lineaM.appendChild(el('span', null, m.tipo + ' · ' + m.categoria +
      ' · ' + m.dueno + (m.detalle ? ' · ' + m.detalle : '')));
    lineaM.appendChild(el('b', null, String(m.cabezas)));
    cajaM.appendChild(lineaM);
    cuerpo.push(cajaM);
  }

  // --- qué hacer desde acá --------------------------------------------------
  cuerpo.push(boton('Sacar hacienda de acá', function () {
    PILA = [{nombre: 'inicio', datos: {}}];
    ir('rotar', {valores: {potrero_origen: id}, paso: 1});
  }, 'ancho'));
  cuerpo.push(boton('Contar este potrero', function () {
    PILA = [{nombre: 'inicio', datos: {}}];
    ir('contarLotes', {potrero: id});
  }, 'ancho'));

  return marco(id, cuerpo);
};

// ===========================================================================
// 16. Arranque
// ===========================================================================

/**
 * Baja el stock de todo el campo y lo guarda. De acá sale lo que la app
 * ofrece cuando hay que elegir hacienda (el plano, los lotes de un potrero,
 * los animales de un cliente), así que se baja al abrir la app y después de
 * cada movimiento, y queda guardado para cuando no hay señal.
 */
async function refrescarMapa() {
  if (!navigator.onLine) return;
  try {
    var r = await apiGet('mapa');
    if (r.ok) guardarCache('mapa', r);
  } catch (e) {}
}

/**
 * Baja las listas de potreros, dueños y categorías cada vez que se abre la
 * app con señal. Son unos pocos kilobytes y así un cambio hecho en la planilla
 * aparece en el teléfono la próxima vez que lo abren, sin esperar a mañana.
 * Si no hay señal queda la copia guardada.
 */
async function arrancarDatos() {
  await contarCola();
  pintarEstado();
  if (!navigator.onLine) return;
  try {
    var r = await apiGet('catalogos');
    if (r.ok) {
      var antes = JSON.stringify(CAT);
      guardarCatalogos(r.catalogos);
      var cambiaron = antes !== JSON.stringify(CAT);
      if (cambiaron && PILA.length && PILA[PILA.length - 1].nombre === 'inicio') {
        pintar();
      }
    }
  } catch (e) {}
  // Que un problema mandando no deje la app a medio arrancar.
  try { await sincronizar(); } catch (e) {}
  await refrescarMapa();
}

async function arrancar() {
  cargarCfg();

  if (location.hash.indexOf('#a=') === 0) {
    try {
      var info = decodificarCodigo(location.hash);
      CFG.api = info.u;
      CFG.token = info.t;
      guardarCfg();
    } catch (e) {}
    // El código no queda a la vista ni en el historial.
    history.replaceState(null, '', location.pathname + location.search);
  }

  try {
    await abrirBD();
    await limpiarEnviados();
  } catch (e) {
    // Si no se pudo abrir, se reintenta sola al primer registro que se cargue.
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }

  if (!CFG.api || !CFG.token) { PILA = [{nombre: 'activar', datos: {}}]; return pintar(); }
  if (!CFG.persona) { PILA = [{nombre: 'nombre', datos: {primera: true}}]; return pintar(); }

  PILA = [{nombre: 'inicio', datos: {}}];
  pintar();
  arrancarDatos();
}

arrancar();
