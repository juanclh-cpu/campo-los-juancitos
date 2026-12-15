/**
 * Dos cosas finas:
 *  a) el orden de los eventos del mismo día (manda la hora real de carga);
 *  b) la carga histórica pegada a mano en la planilla (sin hora), donde
 *     primero va el recuento y después los movimientos.
 *
 *   node pruebas/prueba-orden.mjs
 */

import { crearEntorno } from './google-falso.mjs';

let fallas = 0;
const ok = (c, t, d) => {
  console.log((c ? '  ✓ ' : '  ✗ ') + t + (d ? ' — ' + d : ''));
  if (!c) fallas++;
};
const titulo = t => console.log('\n' + t);



function nuevoCampo() {
  const e = crearEntorno();
  e.contexto.sembrarCatalogos();
  const token = e.contexto.enlaceActivacion_().token;
  const post = cuerpo => JSON.parse(e.contexto.doPost({
    postData: { contents: JSON.stringify(Object.assign({ token }, cuerpo)) }
  }).getContent());
  const stock = () => {
    const c = e.contexto.calcularTodo_(false);
    const m = new Map();
    c.stock.forEach(s => m.set(s.potrero + '|' + s.categoria + '|' + s.dueno, s.cabezas));
    return m;
  };
  const libreta = dueno => e.contexto.calcularTodo_(false).libretas[dueno] || [];
  /** Pega filas a mano en una hoja, como hace Juan Cruz con la carga histórica. */
  const pegar = (hoja, filas) => {
    const h = e.contexto.hojaRegistro_(hoja);
    const enc = e.contexto.ESQUEMA[hoja];
    filas.forEach(f => h.appendRow(enc.map(c => (f[c] === undefined ? '' : f[c]))));
  };
  const cat = e.contexto.catalogos_();
  const potreros = cat.potreros.filter(p => p.id !== 'Corral/manga').map(p => p.id);
  return {
    potrerosSembrados: e.contexto.leerHoja_('Potreros').length,
    post, stock, libreta, pegar, entorno: e, mails: e.mails, token,
    config: (clave, valor) => {
      const h = e.contexto.hoja_('Configuración', ['clave', 'valor', 'qué es']);
      const filas = e.contexto.leerHoja_('Configuración');
      const fila = filas.find(f => String(f.clave) === clave);
      if (fila) h.getRange(fila._fila, 2).setValue(valor);
      else h.appendRow([clave, valor, '']);
    },
    revisarInactividad: () => e.contexto.revisarInactividad(),
    // La hora del campo, como la manda el celular. Con ahora() el registro es
    // del momento; con haceHoras() llegó tarde y hay que revisarlo.
    ahora: () => e.contexto.ahoraISO_(),
    haceHoras: n => e.contexto.aSello_(new Date(Date.now() - n * 3600000)),
    P1: potreros[0], P2: potreros[1], P3: potreros[2],
    D1: cat.duenos[0], D2: cat.duenos[1], D3: cat.duenos[2], D4: cat.duenos[3],
    C1: cat.categorias[0], C2: cat.categorias[1]
  };
}

titulo('1. Mismo día: mueve a las 10 y cuenta a las 11 → manda el recuento');
{
  const campo = nuevoCampo();
  campo.post({ accion: 'guardar', registros: [
    { id: 'm1', hoja: 'Movimientos', fecha: '2026-10-20', cargado_en: '2026-10-20T10:00:00',
      potrero_origen: 'Entrada al campo', potrero_destino: campo.P1, categoria: campo.C1,
      dueno: campo.D1, cabezas: 100, motivo: 'Entrada' },
    { id: 'r1', hoja: 'Recuentos', fecha: '2026-10-20', cargado_en: '2026-10-20T11:00:00',
      potrero: campo.P1, categoria: campo.C1, dueno: campo.D1, cabezas: 97 }
  ] });
  const s = campo.stock();
  ok(s.get(campo.P1 + '|' + campo.C1 + '|' + campo.D1) === 97,
    'queda lo que contó, no lo que movió', String(s.get(campo.P1 + '|' + campo.C1 + '|' + campo.D1)));
}

titulo('2. Mismo día: cuenta a las 10 y mueve a las 11 → el movimiento va después');
{
  const campo = nuevoCampo();
  campo.post({ accion: 'guardar', registros: [
    { id: 'r1', hoja: 'Recuentos', fecha: '2026-10-20', cargado_en: '2026-10-20T10:00:00',
      potrero: campo.P1, categoria: campo.C1, dueno: campo.D1, cabezas: 100 },
    { id: 'm1', hoja: 'Movimientos', fecha: '2026-10-20', cargado_en: '2026-10-20T11:00:00',
      potrero_origen: campo.P1, potrero_destino: campo.P2, categoria: campo.C1,
      dueno: campo.D1, cabezas: 40, motivo: 'Rotación' }
  ] });
  const s = campo.stock();
  ok(s.get(campo.P1 + '|' + campo.C1 + '|' + campo.D1) === 60 && s.get(campo.P2 + '|' + campo.C1 + '|' + campo.D1) === 40,
    'el recuento es la base y el movimiento se le resta',
    campo.P1 + '=' + s.get(campo.P1 + '|' + campo.C1 + '|' + campo.D1) + ' / ' + campo.P2 + '=' + s.get(campo.P2 + '|' + campo.C1 + '|' + campo.D1));
}

titulo('3. Carga histórica pegada a mano, sin hora: primero el recuento');
{
  const campo = nuevoCampo();
  // Pegadas en el orden "equivocado" a propósito: el movimiento antes del recuento.
  campo.pegar('Movimientos', [{
    id: 'h-m1', fecha: '2026-04-01', potrero_origen: campo.P1, potrero_destino: campo.P2,
    categoria: campo.C1, dueno: campo.D2, cabezas: 20, motivo: 'Rotación',
    origen_carga: 'Carga histórica', estado: 'activo'
  }]);
  campo.pegar('Recuentos', [{
    id: 'h-r1', fecha: '2026-04-01', potrero: campo.P1, categoria: campo.C1,
    dueno: campo.D2, cabezas: 80, origen_carga: 'Carga histórica', estado: 'activo'
  }]);
  const s = campo.stock();
  ok(s.get(campo.P1 + '|' + campo.C1 + '|' + campo.D2) === 60 && s.get(campo.P2 + '|' + campo.C1 + '|' + campo.D2) === 20,
    'el recuento de 80 va primero y después salen las 20',
    campo.P1 + '=' + s.get(campo.P1 + '|' + campo.C1 + '|' + campo.D2) + ' / ' + campo.P2 + '=' + s.get(campo.P2 + '|' + campo.C1 + '|' + campo.D2));
}

titulo('4. La libreta del cliente se arma con la carga histórica');
{
  const campo = nuevoCampo();
  campo.pegar('Recuentos', [{
    id: 'h-r1', fecha: '2026-04-01', potrero: campo.P1, categoria: campo.C1,
    dueno: campo.D3, cabezas: 100, origen_carga: 'Carga histórica', estado: 'activo'
  }]);
  campo.pegar('Movimientos', [
    { id: 'h-m1', fecha: '2026-05-10', potrero_origen: 'Entrada al campo',
      potrero_destino: campo.P1, categoria: campo.C1, dueno: campo.D3, cabezas: 25,
      motivo: 'Entrada', origen_carga: 'Carga histórica', estado: 'activo' },
    { id: 'h-m2', fecha: '2026-06-02', potrero_origen: campo.P1,
      potrero_destino: 'Salida del campo', categoria: campo.C1, dueno: campo.D3,
      cabezas: 30, motivo: 'Venta', origen_carga: 'Carga histórica', estado: 'activo' },
    { id: 'h-m3', fecha: '2026-06-20', potrero_origen: campo.P1, potrero_destino: campo.P2,
      categoria: campo.C1, dueno: campo.D3, cabezas: 40, motivo: 'Rotación',
      origen_carga: 'Carga histórica', estado: 'activo' }
  ]);
  campo.pegar('Sanidad', [
    { id: 'h-s1', fecha: '2026-07-01', potrero: campo.P1, tipo: 'Muerte', categoria: campo.C1,
      dueno: campo.D3, cabezas: 2, causa_producto: 'rayo',
      origen_carga: 'Carga histórica', estado: 'activo' },
    { id: 'h-s2', fecha: '2026-08-01', potrero: campo.P1, tipo: 'Cambio de categoría',
      categoria: campo.C1, categoria_destino: campo.C2, dueno: campo.D3,
      cabezas: 10, causa_producto: 'tacto', origen_carga: 'Carga histórica',
      estado: 'activo' }
  ]);

  const filas = campo.libreta(campo.D3);
  const vacas = filas.filter(f => f.categoria === campo.C1);
  const vacias = filas.filter(f => f.categoria === campo.C2);

  ok(vacas.length === 5,
    'la libreta tiene una fila por evento que cambia el stock',
    vacas.length + ' filas');
  ok(!filas.some(f => /Rotación/.test(f.comentario || '')),
    'el traslado entre potreros del mismo dueño no ensucia la libreta');
  const saldos = vacas.map(f => f.stock);
  ok(JSON.stringify(saldos) === JSON.stringify([100, 125, 95, 93, 83]),
    'el saldo corrido va bien', saldos.join(' → '));
  ok(vacas[0].ingreso === 100 && /recuento/i.test(vacas[0].comentario),
    'el primer recuento entra como ajuste de apertura');
  ok(vacas[2].egreso === 30 && /Venta/.test(vacas[2].comentario),
    'la venta sale como egreso');
  ok(vacas[3].muertes === 2 && /rayo/.test(vacas[3].comentario),
    'la muerte va en su propia columna');
  ok(vacas[4].egreso === 10 && vacias.length === 1 && vacias[0].ingreso === 10,
    'el cambio de categoría sale de una y entra en la otra',
    campo.C1 + ' -10 / ' + campo.C2 + ' +10');
  ok(vacias[0].stock === 10, 'y la categoría nueva arranca su propio saldo');
}

titulo('5. Un registro borrado deja de contar');
{
  const campo = nuevoCampo();
  campo.post({ accion: 'guardar', registros: [
    { id: 'r1', hoja: 'Recuentos', fecha: '2026-10-20', cargado_en: '2026-10-20T10:00:00',
      potrero: campo.P1, categoria: campo.C1, dueno: campo.D4, cabezas: 50 },
    { id: 's1', hoja: 'Sanidad', fecha: '2026-10-21', cargado_en: '2026-10-21T10:00:00',
      potrero: campo.P1, tipo: 'Nacimiento', categoria: campo.C2, dueno: campo.D4, cabezas: 4 }
  ] });
  ok(campo.stock().get(campo.P1 + '|' + campo.C2 + '|' + campo.D4) === 4, 'el nacimiento sumó 4');
  const r = campo.post({ accion: 'borrar', hoja: 'Sanidad', id: 's1' });
  ok(r.ok === true, 'el borrado se acepta');
  ok(campo.stock().get(campo.P1 + '|' + campo.C2 + '|' + campo.D4) === undefined,
    'después de borrarlo esa categoría queda en cero');
}

titulo('6. Datos incompletos: el script los rechaza con palabras simples');
{
  const campo = nuevoCampo();
  const r = campo.post({ accion: 'guardar', registros: [
    { id: 'x1', hoja: 'Movimientos', fecha: '2026-10-20', potrero_origen: campo.P1,
      potrero_destino: campo.P1, categoria: campo.C1, dueno: campo.D4, cabezas: 10 },
    { id: 'x2', hoja: 'Lluvias', fecha: '2026-10-20', lugar: 'Casa' }
  ] });
  const porId = Object.fromEntries(r.resultados.map(x => [x.id, x]));
  ok(porId.x1.estado === 'error' && /mismo/.test(porId.x1.mensaje),
    'avisa si el potrero de salida y el de llegada son el mismo', porId.x1.mensaje);
  ok(porId.x2.estado === 'error' && /milímetros/.test(porId.x2.mensaje),
    'avisa si faltan los milímetros', porId.x2.mensaje);
}

titulo('7. Aviso por mail cuando llegan registros');
{
  const campo = nuevoCampo();
  campo.config('mail_avisos', 'dueno@ejemplo.com');
  campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'a1', hoja: 'Lluvias', fecha: '2026-10-20', cargado_en: '2026-10-20T10:00:00',
      mm: 32, lugar: 'Casa' },
    { id: 'a2', hoja: 'Recorridas', fecha: '2026-10-20', cargado_en: '2026-10-20T10:05:00',
      potrero: campo.P1, agua: 'Poca', alambre: 'Roto', pasto: '1 Poco' }
  ] });
  ok(campo.mails.length === 1, 'llega un solo mail por envío, no uno por registro',
    campo.mails.length + ' mail(s)');
  const m = campo.mails[0];
  ok(m.para === 'dueno@ejemplo.com', 'va a quien dice la configuración', m.para);
  ok(m.asunto === 'Campo: Nahuel cargó 2 registros', 'el asunto dice quién y cuántos',
    m.asunto);
  ok(/Llovieron 32 mm/.test(m.cuerpo) && /alambre Roto/.test(m.cuerpo),
    'el cuerpo lo cuenta en castellano');

  // reenviar lo mismo no tiene que volver a avisar
  campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'a1', hoja: 'Lluvias', fecha: '2026-10-20', cargado_en: '2026-10-20T10:00:00',
      mm: 32, lugar: 'Casa' }
  ] });
  ok(campo.mails.length === 1, 'un reenvío repetido no manda otro mail',
    campo.mails.length + ' mail(s)');
}

titulo('8. Se puede apagar el aviso de cada registro');
{
  const campo = nuevoCampo();
  campo.config('mail_avisos', 'dueno@ejemplo.com');
  campo.config('avisar_cada_registro', 'no');
  campo.post({ accion: 'guardar', persona: 'Juan Cruz', registros: [
    { id: 'b1', hoja: 'Lluvias', fecha: '2026-10-20', cargado_en: '2026-10-20T10:00:00',
      mm: 10, lugar: 'Manga' }
  ] });
  ok(campo.mails.length === 0, 'con avisar_cada_registro en "no" no manda nada');
}

titulo('9. Aviso cuando hace días que nadie carga');
{
  const campo = nuevoCampo();
  campo.config('mail_avisos', 'dueno@ejemplo.com');
  campo.config('mail_encargado', 'encargado@ejemplo.com');
  campo.config('avisar_cada_registro', 'no');

  // En hora local, igual que como lo manda la app.
  const haceDias = n => {
    const d = new Date(Date.now() - n * 86400000);
    const p = x => String(x).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
      'T' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  };

  campo.pegar('Lluvias', [{ id: 'v1', fecha: haceDias(2).slice(0, 10), mm: 5,
    lugar: 'Casa', cargado_en: haceDias(2), origen_carga: 'App', estado: 'activo' }]);
  campo.revisarInactividad();
  ok(campo.mails.length === 0, 'a los 2 días no avisa');

  const campo2 = nuevoCampo();
  campo2.config('mail_avisos', 'dueno@ejemplo.com');
  campo2.config('mail_encargado', 'encargado@ejemplo.com');
  campo2.config('avisar_cada_registro', 'no');
  campo2.pegar('Lluvias', [{ id: 'v1', fecha: haceDias(7).slice(0, 10), mm: 5,
    lugar: 'Casa', cargado_en: haceDias(7), origen_carga: 'App', estado: 'activo' }]);
  campo2.revisarInactividad();
  ok(campo2.mails.length === 1, 'a los 7 días sí avisa', campo2.mails.length + ' mail(s)');
  ok(/dueno@ejemplo.com/.test(campo2.mails[0].para) &&
     /encargado@ejemplo.com/.test(campo2.mails[0].para),
    'les llega a los dos', campo2.mails[0].para);
  ok(/hace 7 días/.test(campo2.mails[0].asunto), 'y dice cuántos días',
    campo2.mails[0].asunto);

  campo2.revisarInactividad();
  ok(campo2.mails.length === 1, 'y no insiste todos los días');
}

titulo('10. Quién cargó queda guardado en la hoja');
{
  const campo = nuevoCampo();
  campo.post({ accion: 'guardar', persona: 'Juan Cruz', registros: [
    { id: 'c1', hoja: 'Lluvias', fecha: '2026-10-20', cargado_en: '2026-10-20T10:00:00',
      mm: 12, lugar: 'Casa' },
    { id: 'c2', hoja: 'Lluvias', fecha: '2026-10-21', cargado_en: '2026-10-21T10:00:00',
      mm: 8, lugar: 'Casa', persona: 'Nahuel' }
  ] });
  const filas = campo.entorno.contexto.leerHoja_('Lluvias');
  ok(filas[0].persona === 'Juan Cruz', 'toma el nombre del celular que manda',
    filas[0].persona);
  ok(filas[1].persona === 'Nahuel', 'y respeta el del registro si viene puesto',
    filas[1].persona);
}

titulo('11. Vaciar los registros deja la planilla en cero');
{
  const campo = nuevoCampo();
  campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'd1', hoja: 'Recuentos', fecha: '2026-10-20', cargado_en: '2026-10-20T10:00:00',
      potrero: campo.P1, categoria: campo.C1, dueno: campo.D1, cabezas: 40 }
  ] });
  ok(campo.stock().size === 1, 'había stock antes de vaciar');
  const borradas = campo.entorno.contexto.vaciarRegistros_();
  ok(borradas === 1, 'dice cuántas filas borró', String(borradas));
  ok(campo.entorno.contexto.leerHoja_('Recuentos').length === 0, 'la hoja quedó vacía');
  ok(campo.stock().size === 0, 'y el stock en cero');
  var cuantosPotreros = campo.entorno.contexto.leerHoja_('Potreros').length;
  ok(cuantosPotreros === campo.potrerosSembrados,
    'pero los potreros siguen estando',
    cuantosPotreros + ' potreros');
}

titulo('12. Una planilla con los encabezados viejos se pone al día sola');
{
  const campo = nuevoCampo();
  const ctx = campo.entorno.contexto;

  // Dejamos la hoja como estaba antes de que existiera la columna "persona",
  // con una fila ya cargada.
  const viejas = ['id', 'fecha', 'mm', 'lugar', 'nota', 'cargado_en',
    'dispositivo', 'origen_carga', 'estado'];
  const h = ctx.hoja_('Lluvias', viejas);
  h.clear();
  h.getRange(1, 1, 1, viejas.length).setValues([viejas]);
  h.appendRow(['vieja-1', '2026-09-01', 18, 'Casa', 'antes del cambio',
    '2026-09-01T10:00:00', 'celu-viejo', 'App', 'activo']);

  const antes = ctx.leerHoja_('Lluvias');
  ok(antes.length === 1 && antes[0].persona === undefined,
    'la hoja arranca sin la columna persona');

  // Llega un registro del celular: eso solo tiene que acomodar la hoja.
  campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'nueva-1', hoja: 'Lluvias', fecha: '2026-10-20',
      cargado_en: '2026-10-20T10:00:00', mm: 42, lugar: 'Manga' }
  ] });

  const despues = ctx.leerHoja_('Lluvias');
  ok(despues.length === 2, 'quedan las dos filas: no se perdió la vieja',
    despues.length + ' filas');
  const vieja = despues.find(f => f.id === 'vieja-1');
  const nueva = despues.find(f => f.id === 'nueva-1');
  ok(vieja && Number(vieja.mm) === 18 && vieja.lugar === 'Casa' &&
     vieja.nota === 'antes del cambio',
    'la fila vieja conservó todos sus datos en su lugar',
    vieja ? vieja.mm + ' mm en ' + vieja.lugar : 'no está');
  ok(vieja && vieja.persona === '', 'con la columna nueva vacía');
  ok(nueva && nueva.persona === 'Nahuel' && Number(nueva.mm) === 42,
    'y la nueva entró con quién la cargó',
    nueva ? nueva.persona + ', ' + nueva.mm + ' mm' : 'no está');
}

titulo('13. Mover hacienda de un potrero donde no hay: la app lo rechaza');
{
  const campo = nuevoCampo();
  // Sin ningún recuento previo: el potrero está en cero.
  const r = campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'alta-1', hoja: 'Movimientos', fecha: '2026-10-20',
      cargado_en: campo.ahora(), potrero_origen: campo.P1,
      potrero_destino: campo.P2, categoria: campo.C1, dueno: campo.D1,
      cabezas: 30, motivo: 'Rotación' }
  ] });
  ok(r.resultados[0].estado === 'error' && /no hay/.test(r.resultados[0].mensaje),
    'no entra, y dice por qué', r.resultados[0].mensaje);
  ok(campo.stock().size === 0, 'y no quedó nada cargado en ningún potrero');
}

titulo('14. Sacar más de las que hay: tampoco, y dice cuántas hay');
{
  const campo = nuevoCampo();
  campo.post({ accion: 'guardar', registros: [
    { id: 'r1', hoja: 'Recuentos', fecha: '2026-10-19', cargado_en: '2026-10-19T10:00:00',
      potrero: campo.P1, categoria: campo.C1, dueno: campo.D1, cabezas: 26 }
  ] });
  const r = campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'm1', hoja: 'Movimientos', fecha: '2026-10-20', cargado_en: campo.ahora(),
      potrero_origen: campo.P1, potrero_destino: campo.P2, categoria: campo.C1,
      dueno: campo.D1, cabezas: 30, motivo: 'Rotación' }
  ] });
  ok(r.resultados[0].estado === 'error' && /hay 26/.test(r.resultados[0].mensaje),
    'dice cuántas hay de verdad', r.resultados[0].mensaje);
  ok(campo.stock().get(campo.P1 + '|' + campo.C1 + '|' + campo.D1) === 26,
    'y las 26 siguen donde estaban');
}

titulo('14b. La carga histórica sí se da de alta sola');
{
  const campo = nuevoCampo();
  // Pegada a mano en la planilla, como la historia vieja del campo, donde
  // faltan los movimientos de entrada.
  campo.pegar('Movimientos', [{ id: 'hist-1', fecha: '2026-10-20',
    persona: 'JC', potrero_origen: campo.P1, potrero_destino: campo.P2,
    categoria: campo.C1, dueno: campo.D1, cabezas: 30, motivo: 'Rotación',
    cargado_en: '2026-10-20T10:00:00', origen_carga: 'Carga histórica',
    estado: 'activo' }]);
  const s = campo.stock();
  ok(s.get(campo.P1 + '|' + campo.C1 + '|' + campo.D1) === undefined,
    'el potrero de salida queda en cero, no en negativo',
    String(s.get(campo.P1 + '|' + campo.C1 + '|' + campo.D1)));
  ok(s.get(campo.P2 + '|' + campo.C1 + '|' + campo.D1) === 30,
    'las 30 llegaron al destino');

  const filas = campo.libreta(campo.D1);
  ok(filas.length === 1 && filas[0].ingreso === 30 && filas[0].stock === 30,
    'la libreta del cliente las anota como ingreso',
    filas.length ? ('ingreso ' + filas[0].ingreso + ', stock ' + filas[0].stock) : 'vacía');
  ok(/Alta autom/.test(filas[0].comentario) && /recuento/.test(filas[0].comentario),
    'y el comentario explica que hay que confirmarlo con un recuento',
    filas[0].comentario);
}

titulo('15. Avisos para el encargado');
{
  const campo = nuevoCampo();
  const ctx = campo.entorno.contexto;
  const h = ctx.hoja_('Avisos', ['fecha', 'mensaje', 'activo']);
  h.appendRow(['2026-11-03', 'El lunes viene el veterinario', 'sí']);
  h.appendRow(['2026-10-01', 'Aviso viejo', 'no']);
  h.appendRow(['2026-11-03', '', 'sí']);

  const avisos = ctx.catalogos_().avisos;
  ok(avisos.length === 1 && avisos[0] === 'El lunes viene el veterinario',
    'la app recibe sólo los avisos activos y con texto',
    JSON.stringify(avisos));

  ok(ctx.leerHoja_('Avisos').length === 3,
    'la hoja Avisos existe y se crea sola con armarHojas_');
}

titulo('16. Capada de terneros');
{
  const campo = nuevoCampo();
  const r = campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'r1', hoja: 'Recuentos', fecha: '2026-10-19', cargado_en: '2026-10-19T10:00:00',
      potrero: campo.P1, categoria: campo.C1, dueno: campo.D1, cabezas: 40 },
    { id: 'cap-1', hoja: 'Sanidad', fecha: '2026-10-20',
      cargado_en: '2026-10-20T10:00:00', potrero: campo.P1,
      tipo: 'Capada de terneros', categoria: campo.C1, dueno: campo.D1,
      cabezas: 12, causa_producto: '' }
  ] });
  const porId = Object.fromEntries(r.resultados.map(x => [x.id, x]));
  ok(porId['cap-1'].estado === 'guardado', 'el script la acepta como tipo válido',
    porId['cap-1'].mensaje || '');
  ok(campo.stock().get(campo.P1 + '|' + campo.C1 + '|' + campo.D1) === 40,
    'y no mueve el stock, como tratamiento o vacunación',
    String(campo.stock().get(campo.P1 + '|' + campo.C1 + '|' + campo.D1)));
}

titulo('17. Un potrero con nombre de número no se convierte en hora ni en número');
{
  const campo = nuevoCampo();
  const ctx = campo.entorno.contexto;

  // El potrero "7" con 141 cabezas: en Resumen stock la columna potreros
  // dice "7: 141", que Sheets leería como 7 horas y 141 minutos = 9:21.
  campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'n1', hoja: 'Recuentos', fecha: '2026-11-01', cargado_en: '2026-11-01T10:00:00',
      potrero: '7', categoria: campo.C1, dueno: campo.D1, cabezas: 141 },
    { id: 'n2', hoja: 'Recuentos', fecha: '2026-11-01', cargado_en: '2026-11-01T10:05:00',
      potrero: '7', categoria: campo.C2, dueno: campo.D1, cabezas: 4 }
  ] });
  ctx.escribirCalculos_(true);

  const leer = (hoja) => {
    const filas = ctx.leerHoja_(hoja);
    return filas;
  };

  const resumen = leer('Resumen stock');
  const fila141 = resumen.find(f => String(f.categoria) === campo.C1);
  const fila4 = resumen.find(f => String(f.categoria) === campo.C2);

  ok(fila141 && fila141.potreros === '7: 141',
    'la columna potreros guarda el texto tal cual, no una hora',
    fila141 ? JSON.stringify(fila141.potreros) : 'no está');
  ok(fila4 && fila4.potreros === '7: 4',
    'y también cuando los minutos serían una hora válida',
    fila4 ? JSON.stringify(fila4.potreros) : 'no está');
  ok(fila141 && typeof fila141.potreros === 'string',
    'queda guardada como texto');

  const stock = leer('Stock');
  ok(stock.every(f => typeof f.potrero === 'string'),
    'en Stock el potrero "7" sigue siendo texto, no el número 7',
    JSON.stringify(stock.map(f => f.potrero)));

  const libreta = leer('Libreta ' + campo.D1);
  ok(libreta.every(f => typeof f.Potrero === 'string'),
    'y en la libreta del cliente también',
    JSON.stringify(libreta.map(f => f.Potrero)));

  const diario = leer('Diario de ocupación');
  ok(diario.every(f => typeof f.potrero === 'string'),
    'y en el diario de ocupación');

  // Los números tienen que seguir siendo números.
  ok(stock.every(f => typeof f.cabezas === 'number'),
    'las cabezas siguen siendo números, no texto',
    JSON.stringify(stock.map(f => f.cabezas)));
  ok(fila141 && typeof fila141.cabezas === 'number',
    'también en el resumen');
}

titulo('18. Una planilla que ya tenía el valor mal guardado se arregla sola');
{
  const campo = nuevoCampo();
  const ctx = campo.entorno.contexto;
  const props = campo.entorno.propiedades;

  campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'v1', hoja: 'Recuentos', fecha: '2026-11-01', cargado_en: '2026-11-01T10:00:00',
      potrero: '7', categoria: campo.C1, dueno: campo.D1, cabezas: 141 }
  ] });

  // Dejamos la planilla como estaba antes del arreglo: sin formato de texto,
  // con la hora 9:21 en la columna potreros y sin la marca de reparado.
  const h = ctx.hoja_('Resumen stock', []);
  h.formatos = [];
  h.getRange(2, 4).setValues([['7: 141']]);
  props.delete('FORMATO_TEXTO_APLICADO');
  // En Google cada pedido es una ejecución nueva; acá el contexto se comparte,
  // así que reseteamos la marca de "ya revisé las hojas" a mano.
  ctx.HOJAS_REVISADAS = false;

  ok(ctx.leerHoja_('Resumen stock')[0].potreros === '9:21',
    'arrancamos con el error puesto, como la planilla de JC',
    JSON.stringify(ctx.leerHoja_('Resumen stock')[0].potreros));

  // Llega un registro cualquiera del celular.
  campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'v2', hoja: 'Lluvias', fecha: '2026-11-02', cargado_en: '2026-11-02T10:00:00',
      mm: 12, lugar: 'Casa' }
  ] });

  ok(ctx.leerHoja_('Resumen stock')[0].potreros === '7: 141',
    'el primer envío que llega lo deja bien, sin que nadie toque nada',
    JSON.stringify(ctx.leerHoja_('Resumen stock')[0].potreros));
  ok(!!props.get('FORMATO_TEXTO_APLICADO'), 'y queda anotado que ya se reparó');

  // Y no se repite en cada envío.
  const marca = props.get('FORMATO_TEXTO_APLICADO');
  ctx.HOJAS_REVISADAS = false;
  campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'v3', hoja: 'Lluvias', fecha: '2026-11-03', cargado_en: '2026-11-03T10:00:00',
      mm: 3, lugar: 'Casa' }
  ] });
  ok(props.get('FORMATO_TEXTO_APLICADO') === marca,
    'la reparación corre una sola vez');
}

// El script trabaja en hora argentina. Si las pruebas usaran la fecha UTC,
// entre las 21 y la medianoche darían un día de más.
const EN_EL_CAMPO = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Argentina/Buenos_Aires',
  year: 'numeric', month: '2-digit', day: '2-digit'
});
const diaDelCampo = fecha => EN_EL_CAMPO.format(fecha);
const HOY = diaDelCampo(new Date());
const haceDiasISO = n => diaDelCampo(new Date(Date.now() - n * 86400000));
const diasEntre = (desde, hasta) => Math.round(
  (new Date(hasta + 'T12:00:00Z') - new Date(desde + 'T12:00:00Z')) / 86400000);

titulo('19. Hoja Descanso: un potrero que se vacía y otro ocupado');
{
  const campo = nuevoCampo();
  const ctx = campo.entorno.contexto;
  const entrada = haceDiasISO(20);
  const salida = haceDiasISO(4);

  campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'd1', hoja: 'Recuentos', fecha: entrada, cargado_en: entrada + 'T09:00:00',
      potrero: campo.P1, categoria: campo.C1, dueno: campo.D1, cabezas: 40 },
    { id: 'd2', hoja: 'Movimientos', fecha: salida, cargado_en: salida + 'T09:00:00',
      potrero_origen: campo.P1, potrero_destino: campo.P2, categoria: campo.C1,
      dueno: campo.D1, cabezas: 40, motivo: 'Rotación' }
  ] });
  ctx.escribirCalculos_(false);

  const filas = ctx.leerHoja_('Descanso');
  const vacio = filas.find(f => f.potrero === campo.P1);
  const ocupado = filas.find(f => f.potrero === campo.P2);

  ok(!!vacio && vacio.ocupado === 'no', 'el potrero que se vació figura como no ocupado',
    vacio ? vacio.ocupado : 'no está');
  ok(vacio && vacio.cabezas_hoy === 0, 'sin cabezas', String(vacio && vacio.cabezas_hoy));
  ok(vacio && vacio.ultima_salida === salida,
    'con la fecha en que quedó vacío', String(vacio && vacio.ultima_salida));
  ok(vacio && vacio.dias_descanso === diasEntre(salida, HOY),
    'y los días de descanso bien contados',
    vacio ? vacio.dias_descanso + ' días' : '');
  ok(vacio && vacio.dias_ocupado === '', 'no dice días de ocupación');

  ok(!!ocupado && ocupado.ocupado === 'sí', 'el potrero que recibió figura como ocupado');
  ok(ocupado && ocupado.cabezas_hoy === 40, 'con sus 40 cabezas',
    String(ocupado && ocupado.cabezas_hoy));
  ok(ocupado && ocupado.dias_ocupado === diasEntre(salida, HOY),
    'y los días que lleva ocupado', ocupado ? ocupado.dias_ocupado + ' días' : '');
  ok(ocupado && ocupado.dias_descanso === '' && ocupado.ultima_salida === '',
    'sin días de descanso mientras está ocupado');

  const nuncaUsado = filas.find(f => f.potrero !== campo.P1 && f.potrero !== campo.P2);
  ok(!!nuncaUsado && nuncaUsado.ocupado === 'no' && nuncaUsado.dias_descanso === '',
    'un potrero que nunca se usó aparece vacío y sin días',
    nuncaUsado ? nuncaUsado.potrero : 'no hay');
  ok(filas.length >= campo.potrerosSembrados,
    'están todos los potreros de la planilla', filas.length + ' filas');
}

titulo('20. Al guardar, la respuesta dice cómo quedó el potrero');
{
  const campo = nuevoCampo();
  campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'e0', hoja: 'Recuentos', fecha: '2026-11-01', cargado_en: '2026-11-01T09:00:00',
      potrero: campo.P1, categoria: campo.C1, dueno: campo.D1, cabezas: 50 }
  ] });

  const r = campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'e1', hoja: 'Movimientos', fecha: '2026-11-02', cargado_en: '2026-11-02T09:00:00',
      potrero_origen: campo.P1, potrero_destino: campo.P2, categoria: campo.C1,
      dueno: campo.D1, cabezas: 20, motivo: 'Rotación' }
  ] });

  const est = r.estado_stock;
  ok(!!est, 'la respuesta trae el estado del stock');
  ok(est && est.potreros.length === 2, 'con el potrero de salida y el de llegada',
    est ? est.potreros.map(p => p.potrero).join(', ') : '');
  const origen = est && est.potreros.find(p => p.potrero === campo.P1);
  const destino = est && est.potreros.find(p => p.potrero === campo.P2);
  ok(origen && origen.grupos[0].cabezas === 30, 'en el de salida quedan 30',
    origen ? String(origen.grupos[0].cabezas) : '');
  ok(destino && destino.grupos[0].cabezas === 20, 'y en el de llegada 20');
  ok(origen && origen.grupos[0].categoria === campo.C1 &&
     origen.grupos[0].dueno === campo.D1, 'con la categoría y el dueño');
  ok(est && est.revisar.length === 0, 'y nada para revisar');

  ok(!('_guardados' in r), 'la respuesta no filtra datos internos');
}

titulo('21. Si algo queda en negativo, la respuesta lo marca para revisar');
{
  const campo = nuevoCampo();
  campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'n0', hoja: 'Recuentos', fecha: '2026-11-01', cargado_en: '2026-11-01T09:00:00',
      potrero: campo.P1, categoria: campo.C1, dueno: campo.D1, cabezas: 5 }
  ] });
  const r = campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'n1', hoja: 'Sanidad', fecha: '2026-11-02', cargado_en: '2026-11-02T09:00:00',
      potrero: campo.P1, tipo: 'Muerte', categoria: campo.C1, dueno: campo.D1,
      cabezas: 8, causa_producto: 'rayo' }
  ] });
  const est = r.estado_stock;
  ok(est && est.potreros[0].grupos[0].cabezas === -3, 'el grupo queda en -3',
    est ? String(est.potreros[0].grupos[0].cabezas) : '');
  ok(est && est.revisar.length === 1 && /-3/.test(est.revisar[0]) &&
     /Contá ese potrero/.test(est.revisar[0]),
    'y sale una línea para revisar', est ? est.revisar[0] : '');
}

titulo('22. Dos celulares mueven el mismo lote: el segundo queda a revisar');
{
  const campo = nuevoCampo();
  campo.post({ accion: 'guardar', registros: [
    { id: 'r1', hoja: 'Recuentos', fecha: '2026-11-01', cargado_en: '2026-11-01T08:00:00',
      potrero: campo.P1, categoria: campo.C1, dueno: campo.D1, cabezas: 20 }
  ] });
  // El primer celular se lleva las 20.
  campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'm1', hoja: 'Movimientos', fecha: '2026-11-02', cargado_en: campo.ahora(),
      potrero_origen: campo.P1, potrero_destino: campo.P2, categoria: campo.C1,
      dueno: campo.D1, cabezas: 20, motivo: 'Rotación' }
  ] });
  campo.mails.length = 0;
  // El segundo las había cargado antes, sin señal, y sincroniza recién ahora.
  const r = campo.post({ accion: 'guardar', persona: 'JC', registros: [
    { id: 'm2', hoja: 'Movimientos', fecha: '2026-11-02', cargado_en: campo.haceHoras(3),
      potrero_origen: campo.P1, potrero_destino: campo.P3, categoria: campo.C1,
      dueno: campo.D1, cabezas: 20, motivo: 'Rotación' }
  ] });
  ok(r.resultados[0].estado === 'a_revisar',
    'no se tira: queda guardado y marcado', r.resultados[0].estado);

  const filas = campo.entorno.contexto.leerHoja_('Movimientos');
  const m2 = filas.find(f => String(f.id) === 'm2');
  ok(m2 && String(m2.estado) === 'a revisar',
    'la fila dice "a revisar"', m2 ? String(m2.estado) : 'no está');

  const s2 = campo.stock();
  ok(s2.get(campo.P2 + '|' + campo.C1 + '|' + campo.D1) === 20 &&
     s2.get(campo.P3 + '|' + campo.C1 + '|' + campo.D1) === undefined,
    'y no cuenta en el stock: las 20 siguen donde las dejó el primero');

  const aviso = campo.mails.find(m => /A REVISAR/.test(m.asunto));
  ok(!!aviso, 'sale el aviso por mail', aviso ? aviso.asunto : 'no salió');
}

titulo('23. Manejo: inseminación, tacto y servicio con toro');
{
  const campo = nuevoCampo();
  const ctx = campo.entorno.contexto;
  const tipos = ctx.catalogos_().tipos_sanidad;
  ['Inseminación', 'Tacto', 'Servicio con toro'].forEach(t => {
    ok(tipos.indexOf(t) >= 0, 'la app ofrece "' + t + '"');
  });
  ok(ctx.catalogos_().tipos_sanidad_sin_stock.indexOf('Inseminación') >= 0,
    'y sabe que no mueven stock');

  // Las dos filas que ya están cargadas a mano en la planilla.
  campo.pegar('Recuentos', [
    { id: 'base-1', fecha: '2026-11-05', potrero: '1i', categoria: campo.C1,
      dueno: campo.D1, cabezas: 141, origen_carga: 'Carga histórica', estado: 'activo' }
  ]);
  campo.pegar('Sanidad', [
    { id: 'ins-1', fecha: '2026-11-06', potrero: '1i', tipo: 'Inseminación',
      categoria: campo.C1, dueno: campo.D1, cabezas: 141,
      causa_producto: 'toro 1', origen_carga: 'Carga histórica', estado: 'activo' },
    { id: 'ins-2', fecha: '2026-11-06', potrero: '1i', tipo: 'Inseminación',
      categoria: campo.C1, dueno: campo.D2, cabezas: 27,
      causa_producto: 'toro 2', origen_carga: 'Carga histórica', estado: 'activo' }
  ]);
  const s = campo.stock();
  ok(s.get('1i|' + campo.C1 + '|' + campo.D1) === 141,
    'las inseminaciones no tocan el stock',
    String(s.get('1i|' + campo.C1 + '|' + campo.D1)));
  ok(s.get('1i|' + campo.C1 + '|' + campo.D2) === undefined,
    'ni dan de alta hacienda que no estaba');
  ok(campo.libreta(campo.D2).length === 0,
    'ni ensucian la libreta del cliente');

  const r = campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'ins-3', hoja: 'Sanidad', fecha: '2026-11-07', cargado_en: '2026-11-07T09:00:00',
      potrero: '1i', tipo: 'Tacto', categoria: campo.C1, dueno: campo.D1,
      cabezas: 141, causa_producto: '120 preñadas' }
  ] });
  ok(r.resultados[0].estado === 'guardado', 'un tacto cargado desde la app entra bien',
    r.resultados[0].mensaje || '');
  ok(!r.estado_stock, 'y no muestra pantalla de stock, porque no lo mueve');
}

titulo('24. Un potrero dado de baja no le aparece al encargado');
{
  const campo = nuevoCampo();
  const ctx = campo.entorno.contexto;
  const h = ctx.hoja_('Potreros', []);
  const filas = ctx.leerHoja_('Potreros');
  const baja = filas[1];
  // La columna activo se edita a mano: puede decir "no", "No", "NO" o "false".
  ['no', 'No', 'NO', 'false', 'baja', 'dado de baja', 'DE BAJA'].forEach(valor => {
    h.getRange(baja._fila, 5).setValue(valor);
    const ids = ctx.catalogos_().potreros.map(p => p.id);
    ok(ids.indexOf(baja.id) < 0, 'con activo = "' + valor + '" no aparece en la grilla');
  });
  h.getRange(baja._fila, 5).setValue('sí');
  ok(ctx.catalogos_().potreros.map(p => p.id).indexOf(baja.id) >= 0,
    'y vuelve a aparecer si se le pone sí');

  // Pero si tiene hacienda, el stock y Descanso lo siguen mostrando.
  h.getRange(baja._fila, 5).setValue('no');
  campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'b1', hoja: 'Recuentos', fecha: '2026-11-02', cargado_en: '2026-11-02T09:00:00',
      potrero: baja.id, categoria: campo.C1, dueno: campo.D1, cabezas: 4 }
  ] });
  ok(campo.stock().get(baja.id + '|' + campo.C1 + '|' + campo.D1) === 4,
    'la hacienda que quedó ahí se sigue viendo en el stock');
  ctx.escribirCalculos_(false);
  const enDescanso = ctx.leerHoja_('Descanso').find(f => f.potrero === baja.id);
  ok(!!enDescanso && enDescanso.cabezas_hoy === 4,
    'y en Descanso también, para que no se olvide');
}

titulo('25. Parte semanal');
{
  const campo = nuevoCampo();
  const ctx = campo.entorno.contexto;

  campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'p1', hoja: 'Recuentos', fecha: haceDiasISO(5), cargado_en: haceDiasISO(5) + 'T09:00:00',
      potrero: campo.P1, categoria: campo.C1, dueno: campo.D1, cabezas: 60 },
    { id: 'p2', hoja: 'Lluvias', fecha: haceDiasISO(3), cargado_en: haceDiasISO(3) + 'T09:00:00',
      mm: 18, lugar: 'Casa' },
    { id: 'p3', hoja: 'Lluvias', fecha: haceDiasISO(1), cargado_en: haceDiasISO(1) + 'T09:00:00',
      mm: 12, lugar: 'Casa' },
    { id: 'p4', hoja: 'Recorridas', fecha: haceDiasISO(2), cargado_en: haceDiasISO(2) + 'T09:00:00',
      potrero: campo.P1, agua: 'Sin agua', alambre: 'Roto', pasto: '1 Poco' },
    { id: 'p5', hoja: 'Recorridas', fecha: haceDiasISO(2), cargado_en: haceDiasISO(2) + 'T09:05:00',
      potrero: campo.P2, agua: 'Bien', alambre: 'Bien', pasto: '2 Normal' },
  ] });
  // Carga histórica: sale de un potrero donde no hay nada cargado, así que el
  // cálculo le da de alta las 9 y el parte lo pone para revisar.
  campo.pegar('Movimientos', [{ id: 'p6', fecha: haceDiasISO(1), persona: 'Nahuel',
    potrero_origen: campo.P2, potrero_destino: campo.P1, categoria: campo.C1,
    dueno: campo.D2, cabezas: 9, motivo: 'Rotación',
    cargado_en: haceDiasISO(1) + 'T10:00:00', origen_carga: 'Carga histórica',
    estado: 'activo' }]);
  // Algo viejo, que no tiene que salir en el parte.
  campo.pegar('Lluvias', [{ id: 'viejo', fecha: haceDiasISO(30), mm: 99,
    lugar: 'Casa', origen_carga: 'App', estado: 'activo' }]);

  const p = ctx.parteSemanal_();
  ok(p.mmSemana === 30, 'suma los milímetros de la semana', p.mmSemana + ' mm');
  ok(p.totalRegistros === 6, 'cuenta sólo los de los últimos 7 días',
    p.totalRegistros + ' registros');
  ok(Object.keys(p.quienes).some(q => /Nahuel/.test(q)),
    'dice quién cargó y desde qué dispositivo', Object.keys(p.quienes).join(', '));
  ok(p.sinNada.length >= 1, 'marca los días sin nada anotado',
    p.sinNada.length + ' días');
  ok(p.paraRevisar.some(t => /Alta automática/.test(t)),
    'pone el alta automática para revisar', p.paraRevisar.join(' | '));
  ok(p.totalCabezas === 69, 'da el stock total', p.totalCabezas + ' cabezas');

  const html = ctx.parteEnHtml_(p);
  ok(/Parte semanal del campo/.test(html), 'el HTML tiene título');
  ok(/Para revisar/.test(html), 'y la sección para revisar');
  ok(/Sin agua/.test(html), 'incluye la recorrida con problemas');
  ok(!/agua Bien, alambre Bien/.test(html),
    'y deja afuera la recorrida que estaba toda bien');
  ok(/30 mm/.test(html), 'muestra la lluvia de la semana');
  ok(/Total en el campo/.test(html), 'y el total de hacienda');
  ok(!/99/.test(html), 'no se cuela la lluvia vieja');

  // Ojo: ya hay mails de los avisos de cada envío, así que miramos los del parte.
  const partes = () => campo.mails.filter(m => /^Parte semanal/.test(m.asunto));

  const sinMail = ctx.mandarParteSemanal();
  ok(sinMail.mandado === false && partes().length === 0,
    'sin mail_parte no manda nada', sinMail.motivo);

  campo.config('mail_parte', 'dueno@ejemplo.com');
  const conMail = ctx.mandarParteSemanal();
  ok(conMail.mandado === true && partes().length === 1,
    'con mail_parte sí lo manda', partes().length + ' parte(s)');
  ok(partes()[0].html && /Parte semanal/.test(partes()[0].html),
    'y va en HTML', partes()[0].asunto);
  ok(partes()[0].para === 'dueno@ejemplo.com', 'a quien dice la configuración',
    partes()[0].para);
}

titulo('26. Recálculo cada 5 minutos: sólo si cambió algo');
{
  const campo = nuevoCampo();
  const ctx = campo.entorno.contexto;

  const primera = ctx.recalcularSiHaceFalta(false);
  ok(primera.recalculado === true, 'la primera vez recalcula y guarda la huella',
    primera.motivo || '');

  const segunda = ctx.recalcularSiHaceFalta(false);
  ok(segunda.recalculado === false && /no cambió/.test(segunda.motivo),
    'si no cambió nada, no vuelve a recalcular', segunda.motivo);

  // Una fila pegada a mano, como las que carga JC por la API de Sheets.
  campo.pegar('Recuentos', [{ id: 'mano-1', fecha: '2026-11-08',
    potrero: campo.P1, categoria: campo.C1, dueno: campo.D1, cabezas: 77,
    origen_carga: 'Carga histórica', estado: 'activo' }]);

  const tercera = ctx.recalcularSiHaceFalta(false);
  ok(tercera.recalculado === true && tercera.cambiaron.indexOf('Recuentos') >= 0,
    'una fila pegada a mano dispara el recálculo',
    tercera.cambiaron.join(', '));
  ok(tercera.con_diario === true,
    'y como cambió el stock, también rehace el diario');
  ok(campo.stock().get(campo.P1 + '|' + campo.C1 + '|' + campo.D1) === 77,
    'el stock queda al día sin esperar a la noche');

  // Una pesada no mueve el stock, así que no hace falta rehacer el diario.
  campo.pegar('Pesadas', [{ id: 'pes-1', fecha: '2026-11-08', potrero: campo.P1,
    categoria: campo.C1, dueno: campo.D1, cabezas_pesadas: 10, kg_modo: 'total',
    kg_cargados: 4000, kg_totales: 4000, kg_promedio: 400, momento: 'Control',
    origen_carga: 'App', estado: 'activo' }]);
  const cuarta = ctx.recalcularSiHaceFalta(false);
  ok(cuarta.recalculado === true && cuarta.cambiaron.join() === 'Pesadas',
    'una pesada también dispara el recálculo', cuarta.cambiaron.join(', '));
  ok(cuarta.con_diario === false,
    'pero sin rehacer el diario, que no cambia');
}

titulo('27. Recálculo pedido desde la planilla');
{
  const campo = nuevoCampo();
  const ctx = campo.entorno.contexto;
  ctx.recalcularSiHaceFalta(false);                   // deja la huella al día

  campo.config('recalcular_pedido', 'sí');
  const r = ctx.recalcularSiHaceFalta(false);
  ok(r.recalculado === true && r.a_pedido === true,
    'con recalcular_pedido en "sí" recalcula aunque no haya cambiado nada');
  ok(r.con_diario === true, 'y hace el diario también');

  const config = ctx.leerHoja_('Configuración');
  const pedido = config.find(f => f.clave === 'recalcular_pedido');
  const ultimo = config.find(f => f.clave === 'ultimo_recalculo');
  ok(pedido && String(pedido.valor) === 'no',
    'después lo deja en "no" solo', pedido ? String(pedido.valor) : 'no está');
  ok(ultimo && /^\d{4}-\d{2}-\d{2}T/.test(String(ultimo.valor)),
    'y anota cuándo recalculó', ultimo ? String(ultimo.valor) : 'no está');

  const otra = ctx.recalcularSiHaceFalta(false);
  ok(otra.recalculado === false, 'y no se queda pedido para siempre');
}

titulo('28. accion=recalcular por la API');
{
  const campo = nuevoCampo();
  const ctx = campo.entorno.contexto;
  campo.pegar('Recuentos', [{ id: 'api-1', fecha: '2026-11-08',
    potrero: campo.P1, categoria: campo.C1, dueno: campo.D1, cabezas: 30,
    origen_carga: 'Carga histórica', estado: 'activo' }]);

  const r = JSON.parse(ctx.doGet({ parameter: {
    accion: 'recalcular', token: campo.token } }).getContent());
  ok(r.ok === true && r.recalculado === true, 'recalcula en el momento');
  ok(r.cabezas === 30 && r.lineas_stock === 1,
    'y devuelve el resumen', r.cabezas + ' cabezas, ' + r.lineas_stock + ' líneas');
  ok(typeof r.lineas_descanso === 'number' && r.lineas_descanso > 0,
    'incluyendo Descanso', String(r.lineas_descanso));

  const sinToken = JSON.parse(ctx.doGet({ parameter: {
    accion: 'recalcular', token: 'cualquiera' } }).getContent());
  ok(sinToken.ok === false && sinToken.codigo === 'token',
    'y sin el código de activación no deja');
}

titulo('29. La hoja Potreros es la lista única del campo');
{
  const campo = nuevoCampo();
  const ctx = campo.entorno.contexto;
  const h = ctx.hoja_('Potreros', []);

  const enc = h.getRange(1, 1, 1, h.getLastColumn()).getValues()[0];
  ['id', 'lote', 'hectareas', 'uso', 'activo', 'recurso', 'quien_lo_usa', 'nota']
    .forEach(c => ok(enc.indexOf(c) >= 0, 'tiene la columna "' + c + '"'));

  // Una columna propia, de las que agrega JC a mano.
  const propia = h.getLastColumn() + 1;
  h.getRange(1, propia).setValue('observaciones mías');
  h.getRange(2, propia).setValue('alambrado nuevo');

  ctx.armarHojas_();
  const enc2 = h.getRange(1, 1, 1, h.getLastColumn()).getValues()[0];
  ok(enc2.indexOf('observaciones mías') >= 0,
    'armarHojas_ no borra las columnas que no conoce');
  ok(String(h.getRange(2, propia).getValues()[0][0]) === 'alambrado nuevo',
    'ni lo que esté escrito en ellas');

  // Y volver a sembrar no pisa la lista ya cargada.
  const antes = ctx.leerHoja_('Potreros').length;
  h.getRange(2, 6).setValue('aguada');
  const r = ctx.sembrarCatalogos();
  ok(/ya estaban cargados/.test(r), 'sembrarCatalogos no vuelve a escribirla', r);
  ok(ctx.leerHoja_('Potreros').length === antes, 'quedan las mismas filas');
  ok(String(h.getRange(2, 6).getValues()[0][0]) === 'aguada',
    'y lo anotado en recurso sigue ahí');

  // La app sigue usando sólo lo que necesita.
  const p = ctx.catalogos_().potreros[0];
  ok(Object.keys(p).join(',') === 'id,lote,hectareas,uso',
    'la app recibe sólo id, lote, hectáreas y uso', Object.keys(p).join(', '));
}

titulo('30. accion=mapa: todo lo que necesita el plano en un solo pedido');
{
  const campo = nuevoCampo();
  const ctx = campo.entorno.contexto;
  const h = ctx.hoja_('Potreros', []);
  const filas = ctx.leerHoja_('Potreros');

  const ocupado = filas[0].id;      // le vamos a poner hacienda
  const descansando = filas[1].id;  // entra y sale
  const agricola = filas[2].id;     // reservado para agricultura
  const sinDatos = filas[3].id;     // nunca se usó
  const deBaja = filas[4].id;       // dado de baja

  h.getRange(filas[2]._fila, 4).setValue('Agrícola');
  h.getRange(filas[2]._fila, 7).setValue('Diego Pardo');   // quien_lo_usa
  h.getRange(filas[0]._fila, 6).setValue('aguada');        // recurso
  h.getRange(filas[4]._fila, 5).setValue('no');

  const entrada = haceDiasISO(15), salida = haceDiasISO(6);
  campo.post({ accion: 'guardar', persona: 'Nahuel', registros: [
    { id: 'm1', hoja: 'Recuentos', fecha: entrada, cargado_en: entrada + 'T09:00:00',
      potrero: ocupado, categoria: campo.C1, dueno: campo.D1, cabezas: 50 },
    { id: 'm2', hoja: 'Recuentos', fecha: entrada, cargado_en: entrada + 'T09:10:00',
      potrero: descansando, categoria: campo.C1, dueno: campo.D1, cabezas: 20 },
    { id: 'm3', hoja: 'Movimientos', fecha: salida, cargado_en: salida + 'T09:00:00',
      potrero_origen: descansando, potrero_destino: ocupado, categoria: campo.C1,
      dueno: campo.D1, cabezas: 20, motivo: 'Rotación' },
    { id: 'm4', hoja: 'Recorridas', fecha: salida, cargado_en: salida + 'T10:00:00',
      potrero: ocupado, agua: 'Sin agua', alambre: 'Bien', pasto: '2 Normal',
      nota: 'se secó el bebedero' },
    { id: 'm5', hoja: 'Sanidad', fecha: salida, cargado_en: salida + 'T11:00:00',
      potrero: ocupado, tipo: 'Vacunación', categoria: campo.C1, dueno: campo.D1,
      cabezas: 70, causa_producto: 'aftosa' },
    { id: 'm6', hoja: 'Lluvias', fecha: haceDiasISO(2), cargado_en: haceDiasISO(2) + 'T08:00:00',
      mm: 22, lugar: 'Casa' },
    { id: 'm7', hoja: 'Lluvias', fecha: haceDiasISO(20), cargado_en: haceDiasISO(20) + 'T08:00:00',
      mm: 99, lugar: 'Casa' }
  ] });

  const r = JSON.parse(ctx.doGet({ parameter: {
    accion: 'mapa', token: campo.token } }).getContent());
  ok(r.ok === true, 'contesta bien');

  const porId = Object.fromEntries(r.potreros.map(p => [p.id, p]));
  const stockDe = id => r.stock.filter(s => s.potrero === id);
  const descansoDe = id => r.descanso.find(d => d.potrero === id);

  ok(porId[agricola] && porId[agricola].uso === 'Agrícola' &&
     porId[agricola].quien_lo_usa === 'Diego Pardo',
    'el potrero agrícola viene con uso y con quién lo usa',
    porId[agricola] ? porId[agricola].quien_lo_usa : 'no está');
  ok(stockDe(agricola).length === 0, 'y sin hacienda');

  ok(stockDe(ocupado).length === 1 && stockDe(ocupado)[0].cabezas === 70,
    'el ocupado trae su hacienda con detalle',
    stockDe(ocupado).length ? String(stockDe(ocupado)[0].cabezas) : 'vacío');
  ok(stockDe(ocupado)[0].desde === entrada && stockDe(ocupado)[0].dias >= 15,
    'con desde cuándo y cuántos días', stockDe(ocupado)[0].desde);
  ok(porId[ocupado].recurso === 'aguada', 'y el recurso del potrero');
  ok(descansoDe(ocupado).ocupado === 'sí', 'Descanso lo da por ocupado');

  const dd = descansoDe(descansando);
  ok(dd && dd.ocupado === 'no' && dd.dias_descanso === diasEntre(salida, HOY),
    'el que se vació trae sus días de descanso',
    dd ? dd.dias_descanso + ' días' : 'no está');

  ok(stockDe(sinDatos).length === 0 && descansoDe(sinDatos) &&
     descansoDe(sinDatos).dias_descanso === '',
    'el que nunca se usó viene sin datos, no roto');

  ok(!porId[deBaja] || porId[deBaja].activo === false,
    'el dado de baja viene marcado para no dibujarlo',
    porId[deBaja] ? String(porId[deBaja].activo) : 'no vino');
  ok(r.potreros.every(p => typeof p.activo === 'boolean'),
    'todos traen si están activos');

  ok(r.recorridas[ocupado] && r.recorridas[ocupado].problema === true &&
     r.recorridas[ocupado].agua === 'Sin agua',
    'trae la última recorrida y si tuvo problema');
  ok(r.manejo[ocupado] && r.manejo[ocupado].tipo === 'Vacunación',
    'y el último manejo', r.manejo[ocupado] ? r.manejo[ocupado].tipo : 'no está');

  ok(r.lluvia_7_dias === 22, 'la lluvia de 7 días, sin la vieja',
    r.lluvia_7_dias + ' mm');
  ok(r.umbrales.dias_descanso_min === 20 && r.umbrales.dias_descanso_listo === 35 &&
     r.umbrales.tope_carga === 1.6,
    'los umbrales de Configuración',
    JSON.stringify(r.umbrales));
  ok(r.coeficientes['Vaquillona'] === 0.8 && r.coeficientes['Toro'] === 1.3,
    'y los coeficientes EV', 'Vaquillona ' + r.coeficientes['Vaquillona']);
  ok(typeof r.ultimo_recalculo === 'string', 'más la fecha del último recálculo');

  const sinToken = JSON.parse(ctx.doGet({ parameter: {
    accion: 'mapa', token: 'cualquiera' } }).getContent());
  ok(sinToken.ok === false, 'y sin código de activación no contesta');
}

titulo('31. Coeficientes EV');
{
  const campo = nuevoCampo();
  const ctx = campo.entorno.contexto;
  const filas = ctx.leerHoja_('Coeficientes');
  const porCat = Object.fromEntries(filas.map(f => [f.categoria, f.ev]));
  ok(porCat['Vaca parida'] === 1.15, 'la vaca parida vale 1,15',
    String(porCat['Vaca parida']));
  ok(porCat['Ternera'] === 0.5 && porCat['Ternero macho'] === 0.5,
    'los terneros 0,5');
  ok(Object.keys(porCat).length >= 12,
    'y están también las categorías de la planilla, en 1 para editar',
    Object.keys(porCat).length + ' categorías');

  // Volver a armar las hojas no pisa lo que se haya editado.
  const h = ctx.hoja_('Coeficientes', []);
  const fila = ctx.leerHoja_('Coeficientes').find(f => f.categoria === 'Toro');
  h.getRange(fila._fila, 2).setValue(1.5);
  ctx.armarHojas_();
  const despues = ctx.leerHoja_('Coeficientes').find(f => f.categoria === 'Toro');
  ok(despues.ev === 1.5, 'si se cambia un coeficiente, queda', String(despues.ev));
}

titulo('32. El dueño sale de la lista, escrito como en la planilla');
{
  const campo = nuevoCampo();
  const ctx = campo.entorno.contexto;
  // Como va a quedar la hoja: el nombre que vale, y los otros como alias.
  const h = ctx.hoja_('Dueños', ctx.ESQUEMA_REF['Dueños']);
  h.appendRow(['Marcos Verlotta', 99, 'sí', 'Marcos, Marcos Verlota', 'cliente',
    '', '', '']);

  campo.post({ accion: 'guardar', registros: [
    { id: 'base', hoja: 'Recuentos', fecha: '2026-11-01',
      cargado_en: '2026-11-01T08:00:00', potrero: campo.P1,
      categoria: campo.C1, dueno: 'marcos', cabezas: 26 }
  ] });
  const fila = ctx.leerHoja_('Recuentos').find(f => String(f.id) === 'base');
  ok(fila && String(fila.dueno) === 'Marcos Verlotta',
    'cargado como "marcos", queda guardado como "Marcos Verlotta"',
    fila ? String(fila.dueno) : 'no está');

  const s = campo.stock();
  ok(s.get(campo.P1 + '|' + campo.C1 + '|Marcos Verlotta') === 26,
    'y el stock lo junta en un solo lote');

  const r = campo.post({ accion: 'guardar', registros: [
    { id: 'raro', hoja: 'Recuentos', fecha: '2026-11-01',
      cargado_en: campo.ahora(), potrero: campo.P2, categoria: campo.C1,
      dueno: 'Pepe Naveira', cabezas: 10 }
  ] });
  ok(r.resultados[0].estado === 'error' && /no está en la lista/.test(r.resultados[0].mensaje),
    'un dueño que no está en la lista no entra', r.resultados[0].mensaje);
}

titulo('33. Dueño nuevo desde la app');
{
  const campo = nuevoCampo();
  const ctx = campo.entorno.contexto;
  const post = c => JSON.parse(ctx.doPost({ postData: { contents:
    JSON.stringify(Object.assign({ token: campo.token }, c)) } }).getContent());

  const ya = post({ accion: 'nuevo_dueno', nombre: campo.D1, persona: 'Nahuel' });
  ok(ya.ok && ya.ya_estaba && ya.dueno === campo.D1,
    'si ya estaba, no lo duplica', ya.dueno);

  const nuevo = post({ accion: 'nuevo_dueno', nombre: 'Pepe Naveira',
    persona: 'Nahuel', alias: 'Pepe naveira, Naveyra' });
  ok(nuevo.ok && nuevo.dueno === 'Pepe Naveira', 'da de alta al que no estaba',
    nuevo.error || nuevo.dueno);
  const alta = ctx.leerHoja_('Dueños').find(f => String(f.dueno) === 'Pepe Naveira');
  ok(alta && String(alta.activo) === 'sí' && String(alta.creado_por) === 'Nahuel' &&
     String(alta.origen_carga) === 'App' && String(alta.creado_en),
    'con fecha, quién lo cargó y de dónde salió',
    alta ? String(alta.creado_en) + ' / ' + String(alta.creado_por) : 'no está');
  ok(campo.mails.some(m => /dueño nuevo/i.test(m.asunto)), 'y avisa por mail');
  ok(alta && String(alta.alias) === 'Pepe naveira, Naveyra',
    'con los otros nombres con los que aparece', alta ? String(alta.alias) : '');
  const conAlias = post({ accion: 'guardar', registros: [
    { id: 'alias-1', hoja: 'Recuentos', fecha: '2026-11-01',
      cargado_en: campo.ahora(), potrero: campo.P1, categoria: campo.C1,
      dueno: 'Naveyra', cabezas: 7 }
  ] });
  ok(conAlias.resultados[0].estado === 'guardado',
    'y un registro a nombre de "Naveyra" entra', conAlias.resultados[0].mensaje);
  const filaAlias = ctx.leerHoja_('Recuentos').find(f => String(f.id) === 'alias-1');
  ok(filaAlias && String(filaAlias.dueno) === 'Pepe Naveira',
    'guardado con el nombre que vale',
    filaAlias ? String(filaAlias.dueno) : 'no está');

  const parecido = post({ accion: 'nuevo_dueno', nombre: 'Pepe Naveyra',
    persona: 'Nahuel' });
  ok(!parecido.ok && parecido.codigo === 'parecido' &&
     parecido.parecidos[0] === 'Pepe Naveira',
    'antes de crear uno parecido, pregunta', parecido.error);

  const igual = post({ accion: 'nuevo_dueno', nombre: 'Pepe Naveyra',
    persona: 'Nahuel', confirmado: true });
  ok(igual.ok && igual.dueno === 'Pepe Naveyra',
    'si Nahuel dice que es otro, lo crea igual');
}

titulo('34. La manga no es un potrero');
{
  const campo = nuevoCampo();
  campo.post({ accion: 'guardar', registros: [
    { id: 'r1', hoja: 'Recuentos', fecha: '2026-11-01',
      cargado_en: '2026-11-01T08:00:00', potrero: campo.P1,
      categoria: campo.C1, dueno: campo.D1, cabezas: 40 }
  ] });
  const r = campo.post({ accion: 'guardar', registros: [
    { id: 'm1', hoja: 'Movimientos', fecha: '2026-11-02', cargado_en: campo.ahora(),
      potrero_origen: campo.P1, potrero_destino: 'Corral/manga',
      categoria: campo.C1, dueno: campo.D1, cabezas: 40, motivo: 'Rotación' }
  ] });
  ok(r.resultados[0].estado === 'error' && /manga/.test(r.resultados[0].mensaje),
    'no se puede mandar hacienda a la manga', r.resultados[0].mensaje);

  const ok2 = campo.post({ accion: 'guardar', registros: [
    { id: 'm2', hoja: 'Movimientos', fecha: '2026-11-02', cargado_en: campo.ahora(),
      potrero_origen: campo.P1, potrero_destino: campo.P2, paso_por_manga: true,
      categoria: campo.C1, dueno: campo.D1, cabezas: 40, motivo: 'Rotación' }
  ] });
  ok(ok2.resultados[0].estado === 'guardado',
    'pero sí marcar que pasaron por la manga (la columna sigue estando)',
    ok2.resultados[0].mensaje);
  const fila = campo.entorno.contexto.leerHoja_('Movimientos')
    .find(f => String(f.id) === 'm2');
  ok(fila && String(fila.paso_por_manga) === 'sí',
    'y queda anotado en la columna', fila ? String(fila.paso_por_manga) : 'no está');
  ok(campo.mails.some(m => /por la manga/.test(m.cuerpo || '')),
    'el mail lo dice');
  ok(campo.mails.some(m => /Quedan 0 en el/.test(m.cuerpo || '')),
    'y dice cuánto quedó en el potrero',
    (campo.mails[campo.mails.length - 1] || {}).cuerpo);
}

titulo('35. La misma lluvia dos veces');
{
  const campo = nuevoCampo();
  const una = campo.post({ accion: 'guardar', registros: [
    { id: 'll1', hoja: 'Lluvias', fecha: '2026-11-02', cargado_en: campo.ahora(),
      mm: 20, lugar: 'Casa' }
  ] });
  ok(una.resultados[0].estado === 'guardado', 'la primera entra');

  const otra = campo.post({ accion: 'guardar', registros: [
    { id: 'll2', hoja: 'Lluvias', fecha: '2026-11-02', cargado_en: campo.ahora(),
      mm: 20, lugar: 'Casa' }
  ] });
  ok(otra.resultados[0].estado === 'error' && /Ya hay 20 mm/.test(otra.resultados[0].mensaje),
    'la segunda del mismo día y pluviómetro no', otra.resultados[0].mensaje);

  const otroLugar = campo.post({ accion: 'guardar', registros: [
    { id: 'll3', hoja: 'Lluvias', fecha: '2026-11-02', cargado_en: campo.ahora(),
      mm: 14, lugar: 'Manga' },
    { id: 'll4', hoja: 'Lluvias', fecha: '2026-11-03', cargado_en: campo.ahora(),
      mm: 5, lugar: 'Casa' }
  ] });
  ok(otroLugar.resultados.every(r => r.estado === 'guardado'),
    'pero otro pluviómetro y otro día sí');

  // Dos veces en el mismo envío (la cola del celular mandó repetido).
  const juntas = campo.post({ accion: 'guardar', registros: [
    { id: 'll5', hoja: 'Lluvias', fecha: '2026-11-04', cargado_en: campo.ahora(),
      mm: 8, lugar: 'Casa' },
    { id: 'll6', hoja: 'Lluvias', fecha: '2026-11-04', cargado_en: campo.ahora(),
      mm: 8, lugar: 'Casa' }
  ] });
  ok(juntas.resultados.filter(r => r.estado === 'guardado').length === 1,
    'y si vienen las dos juntas, entra una sola',
    juntas.resultados.map(r => r.estado).join(' / '));

  // Corregir = borrar la vieja y cargar la nueva: eso tiene que poder.
  campo.post({ accion: 'borrar', hoja: 'Lluvias', id: 'll1' });
  const corregida = campo.post({ accion: 'guardar', registros: [
    { id: 'll7', hoja: 'Lluvias', fecha: '2026-11-02', cargado_en: campo.ahora(),
      mm: 25, lugar: 'Casa' }
  ] });
  ok(corregida.resultados[0].estado === 'guardado',
    'si la borró porque estaba mal, puede cargar la buena',
    corregida.resultados[0].mensaje);
}

titulo('36. Un nacimiento son machos y hembras');
{
  const campo = nuevoCampo();
  const r = campo.post({ accion: 'guardar', registros: [
    { id: 'n1', hoja: 'Sanidad', fecha: '2026-11-02', cargado_en: campo.ahora(),
      tipo: 'Nacimiento', potrero: campo.P1, categoria: 'Ternero macho',
      dueno: campo.D1, cabezas: 6, grupo_id: 'g1' },
    { id: 'n2', hoja: 'Sanidad', fecha: '2026-11-02', cargado_en: campo.ahora(),
      tipo: 'Nacimiento', potrero: campo.P1, categoria: 'Ternera',
      dueno: campo.D1, cabezas: 4, grupo_id: 'g1' }
  ] });
  ok(r.resultados.every(x => x.estado === 'guardado'),
    'entran los dos renglones', r.resultados.map(x => x.mensaje || x.estado).join(' / '));
  const stock = {};
  campo.entorno.contexto.leerHoja_('Stock').forEach(f => {
    stock[String(f.potrero) + '|' + String(f.categoria)] = Number(f.cabezas);
  });
  ok(stock[campo.P1 + '|Ternero macho'] === 6 && stock[campo.P1 + '|Ternera'] === 4,
    'y el stock los separa por categoría',
    'machos ' + stock[campo.P1 + '|Ternero macho'] +
    ', hembras ' + stock[campo.P1 + '|Ternera']);
}

console.log('\n' + (fallas === 0 ? '✓ Todas las pruebas pasaron.'
  : '✗ ' + fallas + ' prueba(s) fallaron.'));
process.exit(fallas === 0 ? 0 : 1);
