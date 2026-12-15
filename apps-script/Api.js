/**
 * API del Web App.
 *
 *   GET  ?accion=ping|catalogos|stock|libreta|ultimos&token=...
 *   POST body JSON {token, accion:"guardar"|"borrar"|"editar", ...}
 *
 * El token vive en Script Properties (clave TOKEN). El celular lo recibe una
 * sola vez, en el código de activación, y lo guarda. Nunca más se muestra.
 */

var PROP_TOKEN = 'TOKEN';
var PROP_TOKEN_CREADO = 'TOKEN_CREADO';

/**
 * Se corre una vez por ejecución, antes de escribir: si al código se le sumó
 * una columna y la planilla todavía no la tiene, la agrega sin perder nada.
 * Así una versión nueva del script no necesita que nadie apriete un botón.
 */
var HOJAS_REVISADAS = false;
function asegurarHojasAlDia_() {
  if (HOJAS_REVISADAS) return;
  HOJAS_REVISADAS = true;
  try {
    armarHojas_();
    ponerHojasAlDia_();
    asegurarFormatoTexto_();
  } catch (e) {
    registrarLog_('no pude poner las hojas al día', '', '', 0, 0, 0,
      String(e && e.message ? e.message : e));
  }
}

function tokenGuardado_() {
  return PropertiesService.getScriptProperties().getProperty(PROP_TOKEN) || '';
}

function tokenValido_(recibido) {
  var esperado = tokenGuardado_();
  if (!esperado) return false;
  recibido = texto_(recibido);
  if (recibido.length !== esperado.length) return false;
  var dif = 0;
  for (var i = 0; i < esperado.length; i++) {
    dif |= (esperado.charCodeAt(i) ^ recibido.charCodeAt(i));
  }
  return dif === 0;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function error_(mensaje, codigo) {
  return json_({ok: false, error: mensaje, codigo: codigo || 'error'});
}

// ---------------------------------------------------------------------------
// GET
// ---------------------------------------------------------------------------

function doGet(e) {
  try {
    var p = (e && e.parameter) ? e.parameter : {};
    var accion = texto_(p.accion) || 'ping';

    if (accion === 'ping' && !p.token) {
      return json_({ok: true, servicio: 'Registro Campo Los Juancitos'});
    }
    if (!tokenValido_(p.token)) {
      return error_('Código de activación no válido', 'token');
    }

    if (accion === 'ping') {
      return json_({ok: true, hoy: hoyISO_()});
    }
    if (accion === 'catalogos') {
      return json_({ok: true, hoy: hoyISO_(), catalogos: catalogos_()});
    }
    if (accion === 'stock') {
      var c = calcularTodo_();
      return json_({ok: true, hoy: hoyISO_(), stock: c.stock, resumen: c.resumen});
    }
    if (accion === 'libreta') {
      var dueno = texto_(p.dueno);
      var calc = calcularTodo_();
      return json_({
        ok: true,
        dueno: dueno,
        filas: dueno ? (calc.libretas[dueno] || []) : [],
        duenos: Object.keys(calc.libretas).sort()
      });
    }
    if (accion === 'mapa') {
      return json_(Object.assign({ok: true}, datosMapa_()));
    }
    if (accion === 'recalcular') {
      return json_(Object.assign({ok: true}, recalcularSiHaceFalta(true)));
    }
    if (accion === 'ultimos') {
      return json_({ok: true, registros: ultimosRegistros_(texto_(p.dispositivo))});
    }
    return error_('Acción desconocida: ' + accion, 'accion');
  } catch (err) {
    return error_(String(err && err.message ? err.message : err), 'interno');
  }
}

function catalogos_() {
  // Un potrero dado de baja no tiene que aparecer en la grilla de la app.
  var potreros = leerHoja_(HOJA.POTREROS)
    .filter(function (f) { return estaActivo_(f.activo); })
    .map(function (f) {
      return {
        id: texto_(f.id),
        lote: texto_(f.lote),
        hectareas: aNumero_(f.hectareas),
        uso: texto_(f.uso)
      };
    });
  // Una fila nueva sin número de orden va al final, no al principio.
  var orden_ = function (f) {
    var n = aNumero_(f.orden);
    return n > 0 ? n : 9999;
  };
  var duenos = leerHoja_(HOJA.DUENOS)
    .filter(function (f) { return estaActivo_(f.activo); })
    .sort(function (a, b) { return orden_(a) - orden_(b); })
    .map(function (f) { return texto_(f.dueno); })
    .filter(function (d) { return d; });
  var categorias = leerHoja_(HOJA.CATEGORIAS)
    .filter(function (f) { return estaActivo_(f.activo); })
    .sort(function (a, b) { return orden_(a) - orden_(b); })
    .map(function (f) { return texto_(f.categoria); })
    .filter(function (c) { return c; });

  // Avisos para el encargado: se cargan a mano en la hoja Avisos y se ven
  // arriba de todo en la pantalla de inicio hasta que se ponen en "no".
  var avisos = leerHoja_(HOJA.AVISOS)
    .filter(function (f) { return estaActivo_(f.activo) && texto_(f.mensaje); })
    .map(function (f) { return texto_(f.mensaje); });

  return {
    potreros: potreros,
    duenos: duenos,
    avisos: avisos,
    categorias: categorias,
    tipos_sanidad: TIPOS_SANIDAD,
    tipos_sanidad_sin_stock: TIPOS_SANIDAD_SIN_STOCK,
    motivos: MOTIVOS_MOVIMIENTO,
    motivos_salida: MOTIVOS_SALIDA,
    motivo_correccion: MOTIVO_CORRECCION,
    lugares_lluvia: LUGARES_LLUVIA,
    entrada_campo: ENTRADA_CAMPO,
    salida_campo: SALIDA_CAMPO,
    dias_sin_registrar: Math.round(aNumero_(config_('dias_sin_registrar', '5')))
  };
}

/**
 * ¿Se parecen dos nombres? Sirve para no terminar con "Marcos Verlotta" y
 * "Marcos Verlota" como si fueran dos personas. Compara sin acentos ni
 * mayúsculas y perdona una letra de diferencia.
 */
function seParecen_(a, b) {
  var x = sinAcentos_(a), y = sinAcentos_(b);
  if (!x || !y) return false;
  if (x === y) return true;
  // Uno adentro del otro: "marcos" y "marcos verlotta".
  if (x.length >= 4 && y.length >= 4 && (x.indexOf(y) >= 0 || y.indexOf(x) >= 0)) {
    return true;
  }
  if (Math.abs(x.length - y.length) > 1) return false;
  // Una sola letra de diferencia (cambiada, de más o de menos).
  var i = 0, j = 0, diferencias = 0;
  while (i < x.length && j < y.length) {
    if (x.charAt(i) === y.charAt(j)) { i++; j++; continue; }
    if (++diferencias > 1) return false;
    if (x.length > y.length) i++;
    else if (y.length > x.length) j++;
    else { i++; j++; }
  }
  return (diferencias + (x.length - i) + (y.length - j)) <= 1;
}

/**
 * Da de alta un dueño que no estaba, desde la app. Antes de crearlo, si se
 * parece a uno que ya existe, lo devuelve para preguntar "¿es este?" y no
 * terminar con el mismo cliente escrito de tres formas.
 */
function nuevoDueno_(nombre, persona, confirmado, alias) {
  var limpio = texto_(nombre).replace(/\s+/g, ' ');
  if (limpio.length < 3) {
    return {ok: false, error: 'El nombre es muy corto', codigo: 'nombre'};
  }

  var filas = leerHoja_(HOJA.DUENOS);
  var oficiales = duenosOficiales_();
  var yaEsta = oficiales[sinAcentos_(limpio)];
  if (yaEsta) return {ok: true, dueno: yaEsta, ya_estaba: true, cambio: false};

  if (!confirmado) {
    var parecidos = [];
    filas.forEach(function (f) {
      var d = texto_(f.dueno);
      if (!d || !estaActivo_(f.activo)) return;
      var nombres = [d].concat(texto_(f.alias).split(/[,;]/));
      for (var i = 0; i < nombres.length; i++) {
        if (seParecen_(limpio, nombres[i])) { parecidos.push(d); return; }
      }
    });
    if (parecidos.length) {
      return {ok: false, codigo: 'parecido', parecidos: parecidos,
        error: '¿No será ' + parecidos[0] + '?'};
    }
  }

  var orden = 0;
  filas.forEach(function (f) { orden = Math.max(orden, aNumero_(f.orden)); });
  var h = hoja_(HOJA.DUENOS, ESQUEMA_REF[HOJA.DUENOS]);
  h.appendRow(ESQUEMA_REF[HOJA.DUENOS].map(function (col) {
    if (col === 'dueno') return limpio;
    if (col === 'orden') return orden + 1;
    if (col === 'activo') return 'sí';
    if (col === 'tipo') return 'cliente';
    if (col === 'alias') return texto_(alias);
    if (col === 'creado_en') return ahoraISO_();
    if (col === 'creado_por') return texto_(persona);
    if (col === 'origen_carga') return 'App';
    return '';
  }));
  registrarLog_('dueño nuevo', persona, '', 1, 1, 0, limpio);
  avisarDuenoNuevo_(limpio, persona);
  return {ok: true, dueno: limpio, cambio: false};
}

/** Registros de las últimas 24 h, para "Mis últimos registros". */
function ultimosRegistros_(dispositivo) {
  var limite = new Date(new Date().getTime() - 24 * 3600 * 1000);
  var limiteTexto = Utilities.formatDate(limite, TZ, "yyyy-MM-dd'T'HH:mm:ss");
  var salida = [];
  Object.keys(ESQUEMA).forEach(function (nombre) {
    leerHoja_(nombre).forEach(function (f) {
      // Acá no se usa esRegistroActivo_: lo que quedó "a revisar" tiene que
      // verse en la app, que es donde Nahuel lo arregla.
      if (texto_(f.estado) === 'borrado') return;
      var sello = aSello_(f.cargado_en);
      if (!sello || sello < limiteTexto) return;
      if (dispositivo && texto_(f.dispositivo) !== dispositivo) return;
      var r = {hoja: nombre, id: texto_(f.id), fecha: aISO_(f.fecha), cargado_en: sello};
      ESQUEMA[nombre].forEach(function (col) {
        if (CONTROL.indexOf(col) < 0 && col !== 'id' && col !== 'fecha') {
          r[col] = (f[col] instanceof Date) ? aISO_(f[col]) : f[col];
        }
      });
      salida.push(r);
    });
  });
  salida.sort(function (a, b) { return a.cargado_en < b.cargado_en ? 1 : -1; });
  return salida.slice(0, 60);
}

// ---------------------------------------------------------------------------
// POST
// ---------------------------------------------------------------------------

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var cuerpo = {};
    try {
      cuerpo = JSON.parse(e.postData.contents);
    } catch (err) {
      return error_('No pude leer el pedido', 'cuerpo');
    }
    if (!tokenValido_(cuerpo.token)) {
      return error_('Código de activación no válido', 'token');
    }

    if (!lock.tryLock(30000)) {
      return error_('La planilla está ocupada, probá de nuevo', 'ocupado');
    }

    asegurarHojasAlDia_();

    var accion = texto_(cuerpo.accion) || 'guardar';
    var respuesta;
    if (accion === 'guardar') {
      respuesta = guardarRegistros_(cuerpo.registros || [],
        texto_(cuerpo.dispositivo), texto_(cuerpo.persona));
    } else if (accion === 'borrar') {
      respuesta = borrarRegistro_(texto_(cuerpo.hoja), texto_(cuerpo.id));
    } else if (accion === 'editar') {
      respuesta = editarRegistro_(texto_(cuerpo.hoja), texto_(cuerpo.id), cuerpo.campos || {});
    } else if (accion === 'nuevo_dueno') {
      respuesta = nuevoDueno_(texto_(cuerpo.nombre), texto_(cuerpo.persona),
        cuerpo.confirmado === true, texto_(cuerpo.alias));
    } else {
      return error_('Acción desconocida: ' + accion, 'accion');
    }

    var calculo = null;
    if (respuesta.cambio) {
      try {
        calculo = escribirCalculos_(false);
        if (accion === 'guardar') {
          respuesta.estado_stock = estadoStockDe_(respuesta._guardados || [], calculo);
        }
      } catch (err) {
        respuesta.aviso = 'Guardado, pero el stock se recalcula más tarde';
      }
    }
    // El mail sale recién acá, después de recalcular: así puede decir cuánto
    // quedó en el potrero.
    if (accion === 'guardar') {
      avisarRegistros_(respuesta._avisar || [], texto_(cuerpo.persona),
        texto_(cuerpo.dispositivo), calculo);
    }
    delete respuesta._guardados;
    delete respuesta._avisar;
    return json_(respuesta);
  } catch (err) {
    return error_(String(err && err.message ? err.message : err), 'interno');
  } finally {
    try { lock.releaseLock(); } catch (err) {}
  }
}

/** Ids ya presentes en una hoja. */
function idsDeHoja_(nombre) {
  var h = hojaRegistro_(nombre);
  var ultima = h.getLastRow();
  var set = {};
  if (ultima < 2) return set;
  var ids = h.getRange(2, 1, ultima - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    var id = texto_(ids[i][0]);
    if (id) set[id] = i + 2;
  }
  return set;
}

/**
 * Guarda un lote de registros. Un id que ya está en la hoja se descarta:
 * reenviar el mismo registro nunca duplica.
 */
/**
 * Todo lo que hace falta para decidir si un registro entra, leído una sola vez
 * por envío: los dueños con sus alias, las categorías, los potreros y el stock
 * de hoy. El stock se va actualizando a medida que entran los registros, así
 * un envío con varios movimientos del mismo lote se valida encadenado.
 */
function contextoDeGuardado_() {
  var ctx = {duenos: duenosOficiales_(), categorias: {}, potreros: {},
    stock: {}, lluvias: {}, haciaStock: true};
  // Lo que ya está anotado de lluvia, para no sumar dos veces el mismo día.
  leerHoja_(HOJA.LLUVIAS).forEach(function (f) {
    if (!esRegistroActivo_(f.estado)) return;
    ctx.lluvias[claveLluvia_(aISO_(f.fecha), f.lugar)] = aNumero_(f.mm);
  });
  leerHoja_(HOJA.CATEGORIAS).forEach(function (f) {
    var c = texto_(f.categoria);
    if (c && estaActivo_(f.activo)) ctx.categorias[sinAcentos_(c)] = c;
  });
  leerHoja_(HOJA.POTREROS).forEach(function (f) {
    var id = texto_(f.id);
    if (!id) return;
    ctx.potreros[id] = {activo: estaActivo_(f.activo), uso: texto_(f.uso)};
  });
  try {
    calcularTodo_(false).stock.forEach(function (s) {
      ctx.stock[clave_(s.potrero, s.categoria, s.dueno)] = s.cabezas;
    });
  } catch (err) {
    // Si el cálculo falla, no trabamos la carga: se valida lo demás y el
    // stock queda para el recálculo.
    ctx.haciaStock = false;
  }
  return ctx;
}

/** Un pluviómetro, un día: una sola medición. */
function claveLluvia_(fecha, lugar) {
  return texto_(fecha) + '|' + sinAcentos_(texto_(lugar));
}

/** Cuántas cabezas hay hoy de ese dueño y categoría en ese potrero. */
function hayEnElLote_(ctx, potrero, categoria, dueno) {
  var n = ctx.stock[clave_(potrero, categoria, dueno)];
  return (typeof n === 'number') ? n : 0;
}

function sumarAlLote_(ctx, potrero, categoria, dueno, delta) {
  if (!potrero || potrero === ENTRADA_CAMPO || potrero === SALIDA_CAMPO) return;
  var k = clave_(potrero, categoria, dueno);
  ctx.stock[k] = hayEnElLote_(ctx, potrero, categoria, dueno) + delta;
}

/** La manga y los galpones no son potreros con hacienda. */
function esInstalacion_(ctx, potrero) {
  if (potrero === CORRAL) return true;
  var p = ctx.potreros[potrero];
  return !!(p && p.uso === 'Instalaciones');
}

/**
 * ¿El lote da para este movimiento? Devuelve '' si da, o la explicación.
 * Sólo mira los movimientos: una muerte o un cambio de categoría de más deja
 * el potrero en negativo, y eso ya se avisa solo al terminar de guardar.
 */
function faltaStock_(d, ctx) {
  if (!ctx.haciaStock) return '';
  var origen = d.potrero_origen;
  if (!origen || origen === ENTRADA_CAMPO) return '';
  var hay = hayEnElLote_(ctx, origen, d.categoria, d.dueno);
  if (hay <= 0) {
    return 'En el ' + origen + ' no hay ' + d.categoria + ' de ' + d.dueno +
      '. Contá ese potrero o elegí otro.';
  }
  if (d.cabezas > hay) {
    return 'En el ' + origen + ' hay ' + hay + ' ' + d.categoria + ' de ' +
      d.dueno + ', no ' + d.cabezas + '.';
  }
  return '';
}

/**
 * Un registro que tardó en llegar se cargó sin señal: si para cuando llega el
 * lote ya no da (otro celular lo movió antes), no se tira, queda "a revisar".
 */
function llegoTarde_(r) {
  var sello = texto_(r.cargado_en);
  if (!sello) return false;
  // Los dos son la hora del campo escrita igual ("2026-12-15T10:05:00"), así
  // que alcanza con compararlos como texto.
  return sello < Utilities.formatDate(
    new Date(new Date().getTime() - MINUTOS_PARA_REVISAR * 60000),
    TZ, "yyyy-MM-dd'T'HH:mm:ss");
}

/**
 * Cómo queda el stock de un lote después de un registro, para ir siguiendo el
 * envío. Es la misma cuenta que hace Stock.js, en chiquito: acá sólo hace
 * falta para saber si el próximo movimiento del mismo envío entra o no.
 */
function aplicarAlStock_(ctx, tipo, d) {
  if (tipo === HOJA.MOVIMIENTOS) {
    sumarAlLote_(ctx, d.potrero_origen, d.categoria, d.dueno, -d.cabezas);
    sumarAlLote_(ctx, d.potrero_destino, d.categoria, d.dueno, d.cabezas);
  } else if (tipo === HOJA.RECUENTOS) {
    // Un recuento no suma ni resta: manda. Lo que contó es lo que hay.
    ctx.stock[clave_(d.potrero, d.categoria, d.dueno)] = d.cabezas;
  } else if (tipo === HOJA.SANIDAD) {
    if (d.tipo === 'Nacimiento') {
      sumarAlLote_(ctx, d.potrero, d.categoria, d.dueno, d.cabezas);
    } else if (d.tipo === 'Muerte') {
      sumarAlLote_(ctx, d.potrero, d.categoria, d.dueno, -d.cabezas);
    } else if (d.tipo === 'Cambio de categoría') {
      sumarAlLote_(ctx, d.potrero, d.categoria, d.dueno, -d.cabezas);
      sumarAlLote_(ctx, d.potrero, d.categoria_destino, d.dueno, d.cabezas);
    }
  }
}

function guardarRegistros_(registros, dispositivo, persona) {
  var resultados = [];
  var porTipo = {};
  var repetidos = 0, guardados = 0;
  var avisar = [];
  var guardadosDatos = [];
  var aRevisar = [];
  var ctx = contextoDeGuardado_();
  var existentes = {};

  // En el mismo envío pueden venir un recuento de las 10 y un movimiento de
  // las 11 que sale de ese potrero. Para que el segundo se valide contra lo
  // que dejó el primero, se recorre todo el envío en orden de fecha y hora,
  // igual que el cálculo del stock.
  var cola = [];
  registros.forEach(function (r, i) {
    // "hoja" es a qué hoja va el registro. No se llama "tipo" porque Sanidad
    // ya tiene una columna "tipo" (Nacimiento, Muerte, ...).
    var tipo = texto_(r.hoja);
    if (!ESQUEMA[tipo]) {
      resultados.push({id: texto_(r.id), estado: 'error',
        mensaje: 'Tipo desconocido: ' + tipo});
      return;
    }
    if (!existentes[tipo]) existentes[tipo] = idsDeHoja_(tipo);
    cola.push({tipo: tipo, r: r, orden: i,
      fecha: aISO_(r.fecha), sello: aSello_(r.cargado_en)});
  });
  cola.sort(function (a, b) {
    if (a.fecha !== b.fecha) return a.fecha < b.fecha ? -1 : 1;
    if (a.sello !== b.sello) return a.sello < b.sello ? -1 : 1;
    return a.orden - b.orden;
  });

  cola.forEach(function (item) {
    var tipo = item.tipo;
    var r = item.r;
    var id = texto_(r.id);
    if (!id) {
      resultados.push({id: '', estado: 'error', mensaje: 'Falta el id'});
      return;
    }
    if (existentes[tipo][id]) {
      resultados.push({id: id, estado: 'repetido'});
      repetidos++;
      return;
    }
    // Se valida lo que mandó el celular tal cual (para poder decir "falta la
    // categoría" cuando no viene) y recién después se normaliza, que es donde
    // "marcos" pasa a ser "Marcos Verlotta".
    var problema = validar_(tipo, r, ctx);
    if (problema) {
      resultados.push({id: id, estado: 'error', mensaje: problema});
      return;
    }
    var datos = normalizar_(tipo, r, ctx);
    if (r.foto) {
      try {
        datos.foto_url = guardarFoto_(r.foto, tipo, datos.fecha, id);
      } catch (err) {
        datos.foto_url = 'ERROR AL GUARDAR FOTO';
      }
    }
    datos.cargado_en = texto_(r.cargado_en) || ahoraISO_();
    datos.persona = texto_(r.persona) || persona;
    datos.dispositivo = texto_(r.dispositivo) || dispositivo;
    datos.origen_carga = texto_(r.origen_carga) || 'App';
    datos.estado = 'activo';

    // El lote tiene que dar. Si el registro se cargó sin señal y para cuando
    // llega otro celular ya movió esa hacienda, no se tira: queda guardado
    // como "a revisar", sin entrar en ninguna cuenta.
    var falta = (tipo === HOJA.MOVIMIENTOS) ? faltaStock_(datos, ctx) : '';
    if (falta) {
      if (!llegoTarde_(r)) {
        resultados.push({id: id, estado: 'error', mensaje: falta});
        return;
      }
      datos.estado = 'a revisar';
      aRevisar.push(Object.assign({hoja: tipo, motivo: falta}, datos));
      resultados.push({id: id, estado: 'a_revisar', mensaje: falta});
    } else {
      aplicarAlStock_(ctx, tipo, datos);
      if (tipo === HOJA.LLUVIAS) {
        ctx.lluvias[claveLluvia_(datos.fecha, datos.lugar)] = datos.mm;
      }
      guardadosDatos.push(Object.assign({hoja: tipo}, datos));
      resultados.push({id: id, estado: 'guardado'});
    }

    if (!porTipo[tipo]) porTipo[tipo] = [];
    porTipo[tipo].push(ESQUEMA[tipo].map(function (col) {
      var v = datos[col];
      return (v === undefined || v === null) ? '' : v;
    }));
    existentes[tipo][id] = true;
    avisar.push(Object.assign({hoja: tipo}, datos));
    guardados++;
  });

  Object.keys(porTipo).forEach(function (tipo) {
    var filas = porTipo[tipo];
    if (!filas.length) return;
    var h = hojaRegistro_(tipo);
    h.getRange(h.getLastRow() + 1, 1, filas.length, ESQUEMA[tipo].length)
      .setValues(filas);
  });

  registrarLog_('guardar', persona, dispositivo, registros.length, guardados,
    repetidos, aRevisar.length ? aRevisar.length + ' a revisar' : '');
  if (aRevisar.length) avisarARevisar_(aRevisar, persona);
  return {ok: true, resultados: resultados, cambio: guardados > 0,
    _guardados: guardadosDatos, _avisar: avisar};
}

/** Marca un registro como borrado (no se borra la fila). */
function borrarRegistro_(tipo, id) {
  if (!ESQUEMA[tipo]) return {ok: false, error: 'Tipo desconocido'};
  var h = hojaRegistro_(tipo);
  var existentes = idsDeHoja_(tipo);
  var fila = existentes[id];
  if (!fila) return {ok: false, error: 'No encontré ese registro'};
  var col = ESQUEMA[tipo].indexOf('estado') + 1;
  h.getRange(fila, col).setValue('borrado');
  registrarLog_('borrar', '', '', 1, 1, 0, tipo + ' ' + id);
  return {ok: true, cambio: true};
}

/** Corrige campos de un registro ya guardado. */
function editarRegistro_(tipo, id, campos) {
  if (!ESQUEMA[tipo]) return {ok: false, error: 'Tipo desconocido'};
  var h = hojaRegistro_(tipo);
  var fila = idsDeHoja_(tipo)[id];
  if (!fila) return {ok: false, error: 'No encontré ese registro'};
  var enc = ESQUEMA[tipo];
  var actual = h.getRange(fila, 1, 1, enc.length).getValues()[0];
  var objeto = {};
  enc.forEach(function (c, i) { objeto[c] = actual[i]; });
  Object.keys(campos).forEach(function (c) {
    if (enc.indexOf(c) >= 0 && CONTROL.indexOf(c) < 0 && c !== 'id') {
      objeto[c] = campos[c];
    }
  });
  objeto.fecha = aISO_(objeto.fecha);
  var problema = validar_(tipo, objeto);
  if (problema) return {ok: false, error: problema};
  var normalizado = normalizar_(tipo, objeto);
  enc.forEach(function (c) {
    if (CONTROL.indexOf(c) < 0 && normalizado[c] !== undefined) objeto[c] = normalizado[c];
  });
  h.getRange(fila, 1, 1, enc.length)
    .setValues([enc.map(function (c) {
      return (objeto[c] === undefined || objeto[c] === null) ? '' : objeto[c];
    })]);
  registrarLog_('editar', '', '', 1, 1, 0, tipo + ' ' + id);
  return {ok: true, cambio: true};
}

/**
 * Cómo quedaron los potreros que tocó este envío, para mostrarlo en el
 * celular apenas se guarda. Sale del cálculo de verdad, no de una cuenta
 * hecha en el teléfono.
 */
function estadoStockDe_(guardados, calculo) {
  var potreros = [];
  var ids = {};
  guardados.forEach(function (r) {
    ids[texto_(r.id)] = true;
    var hoja = texto_(r.hoja);
    var toca = [];
    if (hoja === HOJA.MOVIMIENTOS) {
      toca = [texto_(r.potrero_origen), texto_(r.potrero_destino)];
    } else if (hoja === HOJA.RECUENTOS) {
      toca = [texto_(r.potrero)];
    } else if (hoja === HOJA.SANIDAD &&
        TIPOS_SANIDAD_SIN_STOCK.indexOf(texto_(r.tipo)) < 0) {
      toca = [texto_(r.potrero)];
    }
    toca.forEach(function (p) {
      if (!p || p === ENTRADA_CAMPO || p === SALIDA_CAMPO) return;
      if (potreros.indexOf(p) < 0) potreros.push(p);
    });
  });
  if (!potreros.length) return null;

  var revisar = [];
  var salida = potreros.map(function (p) {
    var grupos = calculo.stock.filter(function (s) { return s.potrero === p; })
      .map(function (s) {
        if (s.cabezas < 0) {
          revisar.push('El ' + p + ' quedó en ' + s.cabezas + ' ' + s.categoria +
            ' de ' + s.dueno + '. Contá ese potrero.');
        }
        return {categoria: s.categoria, dueno: s.dueno, cabezas: s.cabezas};
      });
    return {potrero: p, grupos: grupos};
  });

  (calculo.altas || []).forEach(function (a) {
    if (!ids[texto_(a.id)]) return;
    revisar.push('Se dieron de alta ' + a.cabezas + ' ' + a.categoria + ' de ' +
      a.dueno + ' en el ' + a.potrero + ': se movieron ' + a.movidas +
      ' y había ' + a.habia + ' cargadas. Contá ese potrero.');
  });

  return {potreros: salida, revisar: revisar};
}

// ---------------------------------------------------------------------------
// Validación y normalización
// ---------------------------------------------------------------------------

/**
 * Lo que tiene que cumplir un potrero para recibir o entregar hacienda.
 * Devuelve '' si está bien, o la explicación en castellano.
 */
function problemaDePotrero_(ctx, potrero, donde) {
  if (esInstalacion_(ctx, potrero)) {
    return 'La manga no es un potrero: la hacienda sigue siendo del potrero ' +
      'de donde vino. Marcá "Pasaron por la manga".';
  }
  var p = ctx.potreros[potrero];
  if (!p) return 'El potrero ' + potrero + ' no está en la lista.';
  if (!p.activo) return 'El potrero ' + potrero + ' está dado de baja.';
  return '';
}

function validar_(tipo, r, ctx) {
  ctx = ctx || {duenos: {}, categorias: {}, potreros: {}, stock: {}};
  if (!aISO_(r.fecha)) return 'Falta la fecha';
  if (tipo === HOJA.LLUVIAS) {
    if (texto_(r.mm) === '') return 'Faltan los milímetros';
    if (aNumero_(r.mm) < 0) return 'Los milímetros no pueden ser negativos';
    if (!texto_(r.lugar)) return 'Falta el lugar del pluviómetro';
    // La misma lluvia cargada dos veces duplica el milimetraje del mes.
    var yaEsta = (ctx.lluvias || {})[claveLluvia_(aISO_(r.fecha), r.lugar)];
    if (yaEsta !== undefined) {
      return 'Ya hay ' + yaEsta + ' mm anotados en ' + texto_(r.lugar) +
        ' ese día. Si están mal, corregilos desde "Mis últimos registros".';
    }
  }
  if (tipo === HOJA.MOVIMIENTOS) {
    var origen = texto_(r.potrero_origen);
    var destino = texto_(r.potrero_destino);
    if (!origen) return 'Falta de dónde salen';
    if (!destino) return 'Falta a dónde van';
    if (origen === destino) {
      return 'El potrero de salida y el de llegada son el mismo';
    }
    if (!texto_(r.categoria)) return 'Falta la categoría';
    if (!texto_(r.dueno)) return 'Falta el dueño';
    if (aNumero_(r.cabezas) <= 0) return 'Faltan las cabezas';
    if (origen !== ENTRADA_CAMPO) {
      var pe = problemaDePotrero_(ctx, origen, 'origen');
      if (pe) return pe;
    }
    if (destino !== SALIDA_CAMPO) {
      var pd = problemaDePotrero_(ctx, destino, 'destino');
      if (pd) return pd;
    }
    if (destino === SALIDA_CAMPO && !texto_(r.motivo)) {
      return 'Falta decir por qué se van del campo';
    }
  }
  if (tipo === HOJA.RECUENTOS) {
    if (!texto_(r.potrero)) return 'Falta el potrero';
    if (!texto_(r.categoria)) return 'Falta la categoría';
    if (!texto_(r.dueno)) return 'Falta el dueño';
    if (texto_(r.cabezas) === '') return 'Faltan las cabezas';
    if (aNumero_(r.cabezas) < 0) return 'Las cabezas no pueden ser negativas';
  }
  if (tipo === HOJA.PESADAS) {
    if (!texto_(r.potrero)) return 'Falta el potrero';
    if (!texto_(r.categoria)) return 'Falta la categoría';
    if (!texto_(r.dueno)) return 'Falta el dueño';
    if (aNumero_(r.cabezas_pesadas) <= 0) return 'Faltan las cabezas pesadas';
    if (aNumero_(r.kg_cargados) <= 0) return 'Faltan los kilos';
    if (['total', 'promedio'].indexOf(texto_(r.kg_modo)) < 0) {
      return 'Falta decir si son kilos totales o promedio';
    }
    if (!texto_(r.momento)) return 'Falta si es entrada, salida o control';
  }
  if (tipo === HOJA.SANIDAD) {
    if (!texto_(r.potrero)) return 'Falta el potrero';
    if (TIPOS_SANIDAD.indexOf(texto_(r.tipo)) < 0) return 'Falta qué pasó';
    if (!texto_(r.categoria)) return 'Falta la categoría';
    if (!texto_(r.dueno)) return 'Falta el dueño';
    if (aNumero_(r.cabezas) <= 0) return 'Faltan las cabezas';
    if (texto_(r.tipo) === 'Cambio de categoría') {
      if (!texto_(r.categoria_destino)) return 'Falta la categoría nueva';
      if (texto_(r.categoria_destino) === texto_(r.categoria)) {
        return 'La categoría nueva es igual a la vieja';
      }
    }
  }
  // El dueño y la categoría tienen que existir en las hojas de referencia.
  // normalizar_ ya dejó el nombre oficial si lo encontró; si acá no está en
  // la lista es porque de verdad no existe.
  if (texto_(r.dueno) && !ctx.duenos[sinAcentos_(r.dueno)]) {
    return 'El dueño "' + texto_(r.dueno) + '" no está en la lista. ' +
      'Pedile a JC que lo dé de alta.';
  }
  if (texto_(r.categoria) && !ctx.categorias[sinAcentos_(r.categoria)]) {
    return 'La categoría "' + texto_(r.categoria) + '" no está en la lista.';
  }
  if (texto_(r.categoria_destino) &&
      !ctx.categorias[sinAcentos_(r.categoria_destino)]) {
    return 'La categoría "' + texto_(r.categoria_destino) + '" no está en la lista.';
  }

  if (tipo === HOJA.RECORRIDAS) {
    if (!texto_(r.potrero)) return 'Falta el potrero';
    if (!texto_(r.agua)) return 'Falta cómo está el agua';
    if (!texto_(r.alambre)) return 'Falta cómo está el alambre';
    if (!texto_(r.pasto)) return 'Falta cómo está el pasto';
  }
  return '';
}

/** El nombre tal como está escrito en la hoja, si lo encontramos. */
function oficial_(mapa, nombre) {
  var t = texto_(nombre);
  if (!t) return '';
  return (mapa || {})[sinAcentos_(t)] || t;
}

function normalizar_(tipo, r, ctx) {
  ctx = ctx || {duenos: {}, categorias: {}};
  var d = {id: texto_(r.id), fecha: aISO_(r.fecha), nota: texto_(r.nota),
    persona: texto_(r.persona)};
  if (tipo === HOJA.LLUVIAS) {
    d.mm = aNumero_(r.mm);
    d.lugar = texto_(r.lugar);
  } else if (tipo === HOJA.MOVIMIENTOS) {
    d.potrero_origen = texto_(r.potrero_origen);
    d.potrero_destino = texto_(r.potrero_destino);
    d.categoria = oficial_(ctx.categorias, r.categoria);
    d.dueno = oficial_(ctx.duenos, r.dueno);
    d.cabezas = Math.round(aNumero_(r.cabezas));
    d.motivo = texto_(r.motivo) || 'Otro';
    d.paso_por_manga = (r.paso_por_manga === true ||
      texto_(r.paso_por_manga).toLowerCase() === 'sí') ? 'sí' : 'no';
    d.grupo_id = texto_(r.grupo_id);
  } else if (tipo === HOJA.RECUENTOS) {
    d.potrero = texto_(r.potrero);
    d.categoria = oficial_(ctx.categorias, r.categoria);
    d.dueno = oficial_(ctx.duenos, r.dueno);
    d.cabezas = Math.round(aNumero_(r.cabezas));
  } else if (tipo === HOJA.PESADAS) {
    d.potrero = texto_(r.potrero);
    d.categoria = oficial_(ctx.categorias, r.categoria);
    d.dueno = oficial_(ctx.duenos, r.dueno);
    d.cabezas_pesadas = Math.round(aNumero_(r.cabezas_pesadas));
    d.kg_modo = texto_(r.kg_modo);
    d.kg_cargados = aNumero_(r.kg_cargados);
    if (d.kg_modo === 'promedio') {
      d.kg_promedio = d.kg_cargados;
      d.kg_totales = Math.round(d.kg_cargados * d.cabezas_pesadas * 100) / 100;
    } else {
      d.kg_totales = d.kg_cargados;
      d.kg_promedio = d.cabezas_pesadas
        ? Math.round(d.kg_cargados / d.cabezas_pesadas * 100) / 100 : '';
    }
    d.momento = texto_(r.momento);
    d.foto_url = texto_(r.foto_url);
  } else if (tipo === HOJA.SANIDAD) {
    d.potrero = texto_(r.potrero);
    d.tipo = texto_(r.tipo);
    d.categoria = oficial_(ctx.categorias, r.categoria);
    d.categoria_destino = oficial_(ctx.categorias, r.categoria_destino);
    d.dueno = oficial_(ctx.duenos, r.dueno);
    d.cabezas = Math.round(aNumero_(r.cabezas));
    d.causa_producto = texto_(r.causa_producto);
    d.foto_url = texto_(r.foto_url);
    d.grupo_id = texto_(r.grupo_id);
  } else if (tipo === HOJA.RECORRIDAS) {
    d.potrero = texto_(r.potrero);
    d.agua = texto_(r.agua);
    d.alambre = texto_(r.alambre);
    d.pasto = texto_(r.pasto);
    d.foto_url = texto_(r.foto_url);
  }
  return d;
}

// ---------------------------------------------------------------------------
// Fotos
// ---------------------------------------------------------------------------

/** Guarda la foto en Drive (subcarpeta propia) y devuelve el link. */
function guardarFoto_(dataUrl, tipo, fecha, id) {
  var m = String(dataUrl).match(/^data:(image\/[a-z+]+);base64,(.+)$/i);
  if (!m) return '';
  var blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1],
    tipo + '_' + fecha + '_' + id + '.jpg');
  var archivo = carpetaFotos_().createFile(blob);
  return archivo.getUrl();
}

function carpetaFotos_() {
  var archivo = DriveApp.getFileById(ss_().getId());
  var padres = archivo.getParents();
  var base = padres.hasNext() ? padres.next() : DriveApp.getRootFolder();
  var sub = base.getFoldersByName(CARPETA_FOTOS);
  return sub.hasNext() ? sub.next() : base.createFolder(CARPETA_FOTOS);
}
