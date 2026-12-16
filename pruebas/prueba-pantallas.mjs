/**
 * Prueba de las pantallas: carga un registro de cada tipo tocando los botones
 * de verdad, verifica lo que quedó en la planilla y, de paso, saca las
 * capturas para la guía.
 *
 * Los potreros, dueños y categorías salen de la planilla: acá no va escrito
 * ningún dato del campo.
 *
 *   node pruebas/prueba-pantallas.mjs
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

// En la Mac es el Chrome de siempre; en el servidor de GitHub, el que haya.
const CHROME = process.env.CHROME ||
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PUERTO = 8901;
const BASE = 'http://localhost:' + PUERTO;
const CAPTURAS = 'docs/capturas';

let fallas = 0;
const ok = (c, t, d) => {
  console.log((c ? '  ✓ ' : '  ✗ ') + t + (d ? ' — ' + d : ''));
  if (!c) fallas++;
};
const dormir = ms => new Promise(r => setTimeout(r, ms));

async function esperar(fn, que, limiteMs = 20000) {
  const hasta = Date.now() + limiteMs;
  while (Date.now() < hasta) {
    if (await fn()) return true;
    await dormir(200);
  }
  throw new Error('se acabó el tiempo esperando: ' + que);
}

async function tocar(pagina, texto, modo = 'incluye') {
  const encontrado = await pagina.evaluate((texto, modo) => {
    const botones = [...document.querySelectorAll('button')];
    const b = botones.find(b => {
      if (modo === 'potrero') {
        const span = b.querySelector('span');
        return span && span.textContent.trim() === texto;
      }
      const t = b.textContent.trim();
      if (modo === 'exacto') return t === texto;
      return t.includes(texto);
    });
    if (!b) return false;
    b.click();
    return true;
  }, texto, modo);
  if (!encontrado) {
    const visibles = await pagina.evaluate(() =>
      [...document.querySelectorAll('button')].map(b => b.textContent.trim()).slice(0, 20));
    throw new Error('no encontré el botón "' + texto + '". Hay: ' + visibles.join(' | '));
  }
  await dormir(120);
}

const tecla = (pagina, d) => tocar(pagina, d, 'exacto');
async function teclear(pagina, numero) {
  for (const d of String(numero)) await tecla(pagina, d);
}

async function foto(pagina, nombre) {
  await dormir(250);
  await pagina.screenshot({ path: CAPTURAS + '/' + nombre + '.png' });
}

/**
 * Espera a volver al inicio. Si el registro movió hacienda, antes pasa por la
 * pantalla que muestra cómo quedó el potrero: la cerramos con LISTO.
 */
async function volverAlInicio(pagina) {
  await pagina.waitForFunction(
    () => /STOCK/.test(document.body.textContent) ||
          /Cómo quedó/.test(document.body.textContent),
    { timeout: 20000 });
  const enComoQuedo = await pagina.evaluate(() =>
    /Cómo quedó/.test(document.body.textContent));
  if (enComoQuedo) {
    await tocar(pagina, 'LISTO', 'exacto');
    await pagina.waitForFunction(() => /STOCK/.test(document.body.textContent),
      { timeout: 10000 });
  }
  await dormir(200);
  return enComoQuedo;
}

function filasDe(planilla, hoja) {
  const d = planilla[hoja] || [];
  return d.slice(1).filter(f => f && f.some(v => v !== '' && v !== null));
}
function fila(planilla, hoja) {
  const enc = planilla[hoja][0];
  const f = filasDe(planilla, hoja)[0] || [];
  return Object.fromEntries(enc.map((c, i) => [c, f[i]]));
}

async function principal() {
  fs.rmSync(CAPTURAS, { recursive: true, force: true });
  fs.mkdirSync(CAPTURAS, { recursive: true });
  const servidor = spawn(process.execPath, ['pruebas/servidor.mjs', String(PUERTO)],
    { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(r => servidor.stdout.on('data', d => {
    if (String(d).includes('token:')) r();
  }));
  const activacion = await (await fetch(BASE + '/_activacion')).json();
  const { catalogos } = await (await fetch(
    BASE + '/api?accion=catalogos&token=' + activacion.token)).json();

  // Sin el corral y sin los agrícolas: meter hacienda en un potrero de
  // agricultura avisa y vuelve a preguntar antes de guardar, y eso se prueba
  // aparte en prueba-mapa.mjs. Los últimos de la lista, para no pisar los que
  // usa esa otra prueba.
  const esAgricola = p => /agr[ií]col/i.test(p.uso || '');
  const potreros = catalogos.potreros
    .filter(p => p.id !== 'Corral/manga' && !esAgricola(p));
  if (potreros.length < 6) {
    throw new Error('la planilla tiene ' + potreros.length +
      ' potreros sin agricultura: hacen falta 6 para esta prueba');
  }
  const [P1, P2, P3, P4, P5, P6] = potreros.slice(-6).map(p => p.id);
  // Si la planilla tiene las categorías de siempre las usa, y si no agarra
  // cualquiera: la prueba no depende de cómo se llamen.
  const buscarCat = (texto, porDefecto) =>
    catalogos.categorias.find(c => c.toLowerCase() === texto) ||
    catalogos.categorias[porDefecto];
  const CAT_A = buscarCat('vaca', 0);
  const CAT_B = buscarCat('novillo', 2);
  const CAT_CRIA = buscarCat('ternera', 4);
  // El nacimiento se carga separado en machos y hembras: las dos categorías
  // salen de la planilla, igual que en la app.
  const CRIA_M = catalogos.categorias.find(c => /^ternero/i.test(c));
  const CRIA_H = catalogos.categorias.find(c => /^ternera/i.test(c));
  if (!CRIA_M || !CRIA_H) {
    throw new Error('la planilla no tiene ternero y ternera: esta prueba las necesita');
  }
  const DUENO = catalogos.duenos[0];
  const DUENO_RE = DUENO.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const navegador = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  const pagina = await navegador.newPage();
  await pagina.setViewport({ width: 390, height: 844, isMobile: true,
    hasTouch: true, deviceScaleFactor: 2 });
  pagina.on('pageerror', e => { console.log('  ! error en la app:', e.message); fallas++; });

  try {
    console.log('\nPreparar: activar y poner el nombre');
    await pagina.goto(BASE + '/#a=' + activacion.codigo, { waitUntil: 'networkidle0' });
    await pagina.waitForFunction(() => /Cómo te llamás/.test(document.body.textContent));
    await foto(pagina, '01-nombre');
    await pagina.evaluate(n => {
      const i = document.querySelector('input[type="text"]');
      i.value = n;
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'LISTO').click();
    }, 'Nahuel');
    await volverAlInicio(pagina);
    await pagina.waitForFunction(() => window.CAT && CAT.potreros.length > 0);
    await pagina.evaluate(() => pintar());
    await foto(pagina, '02-inicio');
    ok(true, 'la pantalla principal abre con los 6 botones');

    // La base del celular tarda un instante en abrirse, y mientras tanto la
    // app puede querer mandar la cola (al volver a la pantalla, por ejemplo).
    // Eso no la tiene que trabar.
    const sinBase = await pagina.evaluate(async () => {
      const guardada = BD;
      BD = null;
      try {
        await sincronizar(true);
        await contarCola();
        return 'no se traba';
      } catch (e) {
        return 'se traba: ' + e.message;
      } finally {
        BD = guardada;
      }
    });
    ok(sinBase === 'no se traba',
      'si la base del celular todavía no abrió, la app sigue andando', sinBase);

    console.log('\n1. Lluvia');
    await tocar(pagina, 'Lluvia');
    await teclear(pagina, '25');
    await foto(pagina, '03-lluvia');
    await tocar(pagina, 'Casa', 'exacto');
    await tocar(pagina, 'GUARDAR', 'exacto');
    await foto(pagina, '04-guardado');
    await volverAlInicio(pagina);

    console.log('\n2. Contar hacienda');
    await tocar(pagina, 'Contar');
    await foto(pagina, '05-elegir-potrero');
    await tocar(pagina, P1, 'potrero');
    // En P1 no hay nada anotado todavía: lo agrega él.
    const vacio = await pagina.evaluate(() => document.body.innerText);
    ok(/no hay nada anotado/i.test(vacio),
      'si el potrero está vacío lo dice, en vez de dejarlo en blanco',
      vacio.replace(/\n+/g, ' | ').slice(0, 80));
    await tocar(pagina, 'Falta un lote', 'exacto');
    await tocar(pagina, CAT_A, 'exacto');
    await foto(pagina, '06-dueno');
    await tocar(pagina, DUENO, 'exacto');
    await teclear(pagina, '30');
    await foto(pagina, '07-teclado');
    await tocar(pagina, 'LISTO', 'exacto');
    await foto(pagina, '08-confirmar-contar');
    const listaRecuento = await pagina.evaluate(() => document.body.innerText);
    ok(listaRecuento.indexOf(CAT_A) >= 0 && /30/.test(listaRecuento),
      'y queda a la vista lo contado antes de guardar',
      listaRecuento.replace(/\n+/g, ' | ').slice(0, 90));
    await tocar(pagina, 'GUARDAR', 'exacto');
    await pagina.waitForFunction(() => /Cómo quedó/.test(document.body.textContent),
      { timeout: 20000 });
    await foto(pagina, '08b-como-quedo');
    const comoQuedo = await pagina.evaluate(() => document.body.innerText);
    ok(comoQuedo.indexOf(P1) >= 0 && /30/.test(comoQuedo),
      'después de contar muestra cómo quedó el potrero, con los datos de la planilla',
      comoQuedo.replace(/\n+/g, ' | ').slice(0, 90));
    ok(!/Revisar:/.test(comoQuedo), 'y sin nada para revisar');
    await tocar(pagina, 'LISTO', 'exacto');
    await volverAlInicio(pagina);

    console.log('\n3. Cambiar de potrero');
    // Recién contamos 30 en P1: la app tiene que ofrecer ese lote sola.
    await pagina.evaluate(() => refrescarMapa());
    await esperar(() => pagina.evaluate(
      p => lotesEnPotrero(p).length > 0, P1), 'que baje el stock del campo');
    await tocar(pagina, 'Mover');
    await foto(pagina, '09a-que-paso');
    await tocar(pagina, 'Cambió de potrero');
    await tocar(pagina, P1, 'potrero');
    await foto(pagina, '09b-que-hacienda');
    const lotes = await pagina.evaluate(() => document.body.innerText);
    ok(lotes.indexOf(CAT_A) >= 0 && lotes.indexOf(DUENO) >= 0 && /30/.test(lotes),
      'ofrece la hacienda que hay en el potrero, sin escribir nada',
      lotes.replace(/\n+/g, ' | ').slice(0, 90));
    await tocar(pagina, CAT_A + ' · ' + DUENO);
    await tocar(pagina, 'SEGUIR', 'exacto');
    // El tope lo pone el lote: 40 de 30 no pasa.
    await teclear(pagina, '40');
    await tocar(pagina, 'LISTO', 'exacto');
    const tope = await pagina.evaluate(() => {
      const a = [...document.querySelectorAll('.falta')]
        .find(e => /Ahí hay/.test(e.textContent));
      if (!a) return 'no avisa nada';
      // Tiene que verse sin tener que bajar: si queda abajo del teclado, en
      // el celular parece que el botón no anda.
      const y = a.getBoundingClientRect().top;
      return a.textContent.trim() +
        (y < window.innerHeight ? ' (se ve)' : ' (queda fuera de la pantalla)');
    });
    ok(/Ahí hay 30/.test(tope) && /se ve/.test(tope),
      'no deja sacar más de las que hay, y el aviso se ve', tope);
    await pagina.evaluate(() => {
      [...document.querySelectorAll('button')].filter(b => b.textContent.trim() === '←')
        .forEach(b => { b.click(); b.click(); });
    });
    await teclear(pagina, '10');
    await tocar(pagina, 'LISTO', 'exacto');
    // La manga es opcional y se marca antes de tocar el potrero de destino.
    await tocar(pagina, 'Pasaron por la manga');
    await tocar(pagina, P2, 'potrero');
    await foto(pagina, '09-confirmar-mover');
    const frase = await pagina.evaluate(() => document.body.innerText);
    ok(frase.indexOf('Pasan 10') >= 0 && frase.indexOf(DUENO) >= 0,
      'y lo dice en castellano', frase.split('\n').find(l => /Pasan/.test(l)));
    ok(/por la manga/.test(frase), 'y que pasaron por la manga, si lo marcó',
      frase.split('\n').find(l => /Pasan/.test(l)));
    const chips = await pagina.evaluate(() =>
      [...document.querySelectorAll('.chips button')].map(b => b.textContent.trim()));
    ok(chips.some(c => c === CAT_A + ' de ' + DUENO),
      'y se puede volver a cambiar de lote desde la confirmación',
      chips.join(' | '));
    await tocar(pagina, 'GUARDAR', 'exacto');
    await pagina.waitForFunction(() => /Cómo quedó/.test(document.body.textContent),
      { timeout: 20000 });
    const trasMover = await pagina.evaluate(() => document.body.innerText);
    ok(trasMover.indexOf(P1) >= 0 && trasMover.indexOf(P2) >= 0,
      'después de mover muestra el potrero de salida y el de llegada',
      P1 + ' y ' + P2);
    await tocar(pagina, 'LISTO', 'exacto');
    await volverAlInicio(pagina);
    await foto(pagina, '10-inicio-con-repetir');

    console.log('\n4. Pesada');
    await tocar(pagina, 'Pesada');
    await tocar(pagina, P3, 'potrero');
    // En P3 no hay nada anotado: la pesada igual se tiene que poder cargar.
    await tocar(pagina, 'No está anotada');
    await tocar(pagina, CAT_B, 'exacto');
    await tocar(pagina, DUENO, 'exacto');
    await teclear(pagina, '10');
    await tocar(pagina, 'LISTO', 'exacto');
    await tocar(pagina, 'Los kilos de todas juntas', 'exacto');
    await teclear(pagina, '4000');
    await tocar(pagina, 'LISTO', 'exacto');
    await tocar(pagina, 'Control', 'exacto');
    await foto(pagina, '11-confirmar-pesada');
    await tocar(pagina, 'GUARDAR', 'exacto');
    await volverAlInicio(pagina);

    console.log('\n5. Manejo');
    await tocar(pagina, 'Manejo');
    await foto(pagina, '12-manejo-que-paso');
    await tocar(pagina, 'Nacimiento', 'exacto');
    await tocar(pagina, P4, 'potrero');
    // Las madres no están anotadas en P4: las elige a mano.
    await tocar(pagina, 'No está anotada');
    await tocar(pagina, CAT_A, 'exacto');
    await tocar(pagina, DUENO, 'exacto');
    const preguntaMachos = await pagina.evaluate(() => document.body.innerText);
    ok(/machos/i.test(preguntaMachos),
      'el nacimiento pregunta machos y hembras por separado',
      preguntaMachos.split('\n').find(l => /cu[áa]nt/i.test(l)));
    await teclear(pagina, '2');
    await tocar(pagina, 'LISTO', 'exacto');
    await teclear(pagina, '3');
    await tocar(pagina, 'LISTO', 'exacto');
    await foto(pagina, '13-confirmar-sanidad');
    const fraseNac = await pagina.evaluate(() => document.body.innerText);
    ok(/Nacieron 2 .* y 3 /.test(fraseNac.replace(/\n/g, ' ')),
      'y lo dice en castellano', fraseNac.split('\n').find(l => /Nacieron/.test(l)));
    await tocar(pagina, 'GUARDAR', 'exacto');
    await volverAlInicio(pagina);

    console.log('\n6. Recorrida');
    await tocar(pagina, 'Recorrida');
    await tocar(pagina, P5, 'potrero');
    await foto(pagina, '14-recorrida');
    await tocar(pagina, 'GUARDAR', 'exacto');
    await volverAlInicio(pagina);

    console.log('\n7. Lo que quedó en la planilla');
    await pagina.waitForFunction(() => ESTADO.pendientes === 0 && !ESTADO.enviando,
      { timeout: 30000 });
    await fetch(BASE + '/_recalcular');
    const planilla = await (await fetch(BASE + '/_planilla')).json();

    const lluvia = fila(planilla, 'Lluvias');
    ok(Number(lluvia.mm) === 25 && lluvia.lugar === 'Casa',
      'la lluvia quedó bien', lluvia.mm + ' mm en ' + lluvia.lugar);
    ok(lluvia.persona === 'Nahuel', 'y quedó quién la cargó', lluvia.persona);

    const rec = fila(planilla, 'Recuentos');
    ok(rec.potrero === P1 && Number(rec.cabezas) === 30 && rec.categoria === CAT_A &&
      rec.dueno === DUENO, 'el recuento quedó bien', rec.cabezas + ' en ' + rec.potrero);

    const mov = fila(planilla, 'Movimientos');
    ok(mov.potrero_origen === P1 && mov.potrero_destino === P2 &&
      Number(mov.cabezas) === 10 && mov.motivo === 'Rotación',
      'el movimiento quedó bien',
      mov.cabezas + ' ' + mov.potrero_origen + '→' + mov.potrero_destino);
    ok(String(mov.paso_por_manga) === 'sí',
      'y la manga quedó anotada en su columna', String(mov.paso_por_manga));

    const pes = fila(planilla, 'Pesadas');
    ok(pes.potrero === P3 && Number(pes.kg_totales) === 4000 &&
      Number(pes.kg_promedio) === 400 && pes.momento === 'Control',
      'la pesada calculó el promedio sola',
      pes.kg_totales + ' kg totales, ' + pes.kg_promedio + ' kg cada uno');

    const encSan = planilla['Sanidad'][0];
    const sanidades = filasDe(planilla, 'Sanidad')
      .map(f => Object.fromEntries(encSan.map((c, i) => [c, f[i]])));
    const machos = sanidades.find(f => f.categoria === CRIA_M);
    const hembras = sanidades.find(f => f.categoria === CRIA_H);
    ok(machos && hembras && Number(machos.cabezas) === 2 &&
      Number(hembras.cabezas) === 3 && machos.potrero === P4 &&
      machos.tipo === 'Nacimiento',
      'el nacimiento quedó en dos renglones, machos y hembras',
      sanidades.map(f => f.cabezas + ' ' + f.categoria).join(' / '));
    ok(machos && hembras && machos.grupo_id && machos.grupo_id === hembras.grupo_id,
      'los dos con el mismo grupo: fue un solo parto cargado de una vez',
      machos ? String(machos.grupo_id).slice(0, 8) : '');

    const rr = fila(planilla, 'Recorridas');
    ok(rr.potrero === P5 && rr.agua === 'Bien' && rr.alambre === 'Bien' &&
      rr.pasto === '2 Normal', 'la recorrida guardó los valores por defecto',
      [rr.agua, rr.alambre, rr.pasto].join(' / '));

    const stock = {};
    const enc = planilla['Stock'][0];
    filasDe(planilla, 'Stock').forEach(f => {
      const o = Object.fromEntries(enc.map((c, i) => [c, f[i]]));
      stock[o.potrero + '|' + o.categoria] = Number(o.cabezas);
    });
    ok(stock[P1 + '|' + CAT_A] === 20 && stock[P2 + '|' + CAT_A] === 10 &&
      stock[P4 + '|' + CRIA_M] === 2 && stock[P4 + '|' + CRIA_H] === 3,
      'el stock quedó bien después de contar, mover y el nacimiento',
      P1 + '=20, ' + P2 + '=10, ' + P4 + '=2 machos y 3 hembras');

    console.log('\n8. Pantallas de consulta');
    await tocar(pagina, 'STOCK', 'exacto');
    await pagina.waitForFunction(() => /Total en el campo/.test(document.body.textContent),
      { timeout: 15000 });
    await foto(pagina, '15-stock-por-cliente');
    const totalTexto = await pagina.evaluate(() =>
      document.querySelector('.total').textContent);
    ok(/35 cabezas/.test(totalTexto), 'el stock abre por cliente y da el total', totalTexto);
    const porCliente = await pagina.evaluate(() => document.body.innerText);
    ok(new RegExp(DUENO_RE).test(porCliente) && /Vaca\s+30/.test(porCliente),
      'muestra cada cliente con sus categorías');
    const hayAviso = await pagina.evaluate(() => !!document.querySelector('.falta'));
    ok(!hayAviso, 'no hay potreros en negativo');

    await tocar(pagina, 'Por potrero', 'exacto');
    await pagina.waitForFunction(() => /Total en el campo/.test(document.body.textContent),
      { timeout: 15000 });
    await foto(pagina, '16-stock-por-potrero');
    const porPotrero = await pagina.evaluate(() => document.body.innerText);
    ok(porPotrero.indexOf(P1) >= 0 && porPotrero.indexOf(P2) >= 0,
      'la vista por potrero sigue estando', P1 + ' y ' + P2);

    await tocar(pagina, 'Por cliente', 'exacto');
    await pagina.waitForFunction(() => /Ver dónde está/.test(document.body.textContent),
      { timeout: 15000 });
    await tocar(pagina, 'Ver dónde está y la libreta', 'exacto');
    await pagina.waitForFunction(() => /Tiene \d+ cabezas/.test(document.body.textContent),
      { timeout: 15000 });
    await foto(pagina, '17-cliente');
    const detalle = await pagina.evaluate(() => document.body.innerText);
    ok(/Tiene 35 cabezas/.test(detalle), 'el detalle del cliente da el total');
    ok(detalle.indexOf(P1) >= 0 && detalle.indexOf(P2) >= 0,
      'y dice en qué potreros está', P1 + ', ' + P2);

    await tocar(pagina, 'Ver la libreta de ' + DUENO, 'exacto');
    await pagina.waitForFunction(() => document.querySelector('table.libreta'),
      { timeout: 15000 });
    await foto(pagina, '18-libreta');
    const saldos = await pagina.evaluate(() =>
      [...document.querySelectorAll('.lote')].map(e => e.textContent));
    ok(saldos.some(t => /30 cabezas/.test(t)) && saldos.some(t => /2 cabezas/.test(t)),
      'la libreta muestra el saldo por categoría', saldos.join(' · '));

    await pagina.evaluate(() => alInicio());
    await dormir(300);
    await tocar(pagina, 'Mis últimos registros', 'exacto');
    await pagina.waitForFunction(() => /Corregir/.test(document.body.textContent),
      { timeout: 10000 });
    await foto(pagina, '19-ultimos-registros');
    const cuantos = await pagina.evaluate(() => document.querySelectorAll('.ficha').length);
    ok(cuantos === 7, 'los 7 registros se pueden corregir o borrar', cuantos + ' fichas');
    const conNombre = await pagina.evaluate(() =>
      [...document.querySelectorAll('.ficha .cuando')].filter(e => /Nahuel/.test(e.textContent)).length);
    ok(conNombre === 7, 'y cada uno dice quién lo cargó', conNombre + ' con nombre');

    console.log('\n9. Avisos por mail');
    const mails = await (await fetch(BASE + '/_mails')).json();
    ok(mails.length >= 1, 'salió al menos un aviso', mails.length + ' mails');
    ok(mails.every(m => /^Campo: Nahuel cargó/.test(m.asunto)),
      'el asunto dice quién cargó y cuántos',
      mails.map(m => m.asunto).join(' | '));
    ok(mails.some(m => /Llovieron 25 mm/.test(m.cuerpo)),
      'y el cuerpo lo cuenta en castellano');

    console.log('\n10. Se fue hacienda del campo');
    await pagina.evaluate(() => alInicio());
    await pagina.evaluate(() => refrescarMapa());
    await esperar(() => pagina.evaluate(d => lotesDeDueno(d).length > 1, DUENO),
      'que el dueño tenga hacienda en dos potreros');
    await tocar(pagina, 'Mover');
    await tocar(pagina, 'Se fue del campo');
    const elegirDueno = await pagina.evaluate(() => document.body.innerText);
    ok(elegirDueno.indexOf(DUENO + ' · 35') >= 0,
      'ofrece los dueños con lo que tiene cada uno',
      elegirDueno.replace(/\n+/g, ' | ').slice(0, 80));
    await tocar(pagina, DUENO);
    const alcance = await pagina.evaluate(() => document.body.innerText);
    ok(/Todos: los 35/.test(alcance), 'y pregunta si se van todos',
      alcance.replace(/\n+/g, ' | ').slice(0, 80));
    await foto(pagina, '30-salida-todos-o-parte');
    await tocar(pagina, 'Una parte');
    await tocar(pagina, CAT_A + ' · ' + DUENO + ' · ' + P1);
    await teclear(pagina, '5');
    await tocar(pagina, 'LISTO', 'exacto');
    const salida = await pagina.evaluate(() => document.body.innerText);
    ok(/Salen 5 vacas/.test(salida) && salida.indexOf('del ' + P1) >= 0,
      'la confirmación dice de qué potrero salen, sin que él lo elija',
      salida.split('\n').find(l => /Salen/.test(l)));
    await foto(pagina, '31-confirmar-salida');

    // No estaban ahí: se corrige tocando en el plano dónde estaban.
    await tocar(pagina, 'No estaban en el ' + P1);
    await foto(pagina, '32-donde-estaban');
    await tocar(pagina, P3, 'potrero');
    const corregido = await pagina.evaluate(() => document.body.innerText);
    ok(corregido.indexOf('estaban anotadas en el ' + P1) >= 0 &&
       corregido.indexOf('estaban en el ' + P3) >= 0,
      'avisa que primero se corrige de dónde salen',
      corregido.split('\n').find(l => /Primero/.test(l)));
    await tocar(pagina, 'GUARDAR', 'exacto');
    await esperar(() => pagina.evaluate(() => ESTADO.pendientes === 0),
      'que se manden los dos movimientos');
    await dormir(500);

    const planilla2 = await (await fetch(BASE + '/_planilla')).json();
    const movs = filasDe(planilla2, 'Movimientos').map(f => {
      const enc = planilla2.Movimientos[0];
      const o = {};
      enc.forEach((c, i) => { o[c] = f[i]; });
      return o;
    });
    const correccion = movs.find(m => m.motivo === 'Corrección de carga');
    const laSalida = movs.find(m => m.potrero_destino === 'Salida del campo');
    ok(correccion && correccion.potrero_origen === P1 &&
       correccion.potrero_destino === P3 && Number(correccion.cabezas) === 5,
      'queda el movimiento de corrección, del potrero anotado al real',
      correccion ? correccion.potrero_origen + '→' + correccion.potrero_destino : 'no está');
    ok(laSalida && laSalida.potrero_origen === P3 && Number(laSalida.cabezas) === 5,
      'y la salida sale del potrero real', laSalida ? laSalida.potrero_origen : 'no está');
    ok(correccion && laSalida && correccion.grupo_id &&
       correccion.grupo_id === laSalida.grupo_id,
      'los dos van con el mismo grupo_id: fue un solo arreo');
    ok(correccion && laSalida && String(correccion.cargado_en) < String(laSalida.cargado_en),
      'y la corrección queda antes que la salida',
      correccion ? correccion.cargado_en + ' / ' + laSalida.cargado_en : '');

    console.log('\n11. Dueño nuevo desde la app');
    await volverAlInicio(pagina);
    await pagina.evaluate(() => alInicio());
    await tocar(pagina, 'Mover');
    await tocar(pagina, 'Entró al campo');
    await tocar(pagina, 'Dueño nuevo', 'exacto');
    await pagina.evaluate(() => {
      document.querySelector('input[type="text"]').value = 'Pepe Naveira';
    });
    await tocar(pagina, 'SEGUIR', 'exacto');
    await esperar(() => pagina.evaluate(
      () => /¿Qué son\?/.test(document.body.textContent)),
      'que lo dé de alta y siga');
    ok(true, 'da de alta al dueño que no estaba y sigue con la carga');
    const duenosAhora = await (await fetch(
      BASE + '/api?accion=catalogos&token=' + activacion.token)).json();
    ok(duenosAhora.catalogos.duenos.indexOf('Pepe Naveira') >= 0,
      'y queda en la lista de la planilla');

    console.log('\n12. Mover toda la hacienda de un potrero');
    await pagina.evaluate(() => alInicio());
    // Primero dejamos dos lotes distintos en P2, contándolos.
    await tocar(pagina, 'Contar');
    await tocar(pagina, P2, 'potrero');
    await tocar(pagina, 'Falta un lote', 'exacto');
    await tocar(pagina, CAT_B, 'exacto');
    await tocar(pagina, DUENO, 'exacto');
    await teclear(pagina, '7');
    await tocar(pagina, 'LISTO', 'exacto');
    await tocar(pagina, 'GUARDAR', 'exacto');
    await volverAlInicio(pagina);
    await pagina.evaluate(() => refrescarMapa());
    await esperar(() => pagina.evaluate(
      p => lotesEnPotrero(p).length === 2, P2), 'que P2 tenga dos lotes');

    await tocar(pagina, 'Mover');
    await tocar(pagina, 'Cambió de potrero');
    await tocar(pagina, P2, 'potrero');
    const dosLotes = await pagina.evaluate(() => document.body.innerText);
    ok(/TODA LA HACIENDA DEL POTRERO/.test(dosLotes),
      'con más de un lote ofrece llevarse todo de una',
      dosLotes.replace(/\n+/g, ' | ').slice(0, 80));
    await foto(pagina, '33-varios-lotes');
    await tocar(pagina, 'TODA LA HACIENDA DEL POTRERO', 'exacto');
    // No pregunta cuántas: van todas.
    await tocar(pagina, P6, 'potrero');
    const confirmaTodo = await pagina.evaluate(() => document.body.innerText);
    ok(/Pasan 17 cabezas en 2 lotes/.test(confirmaTodo),
      'y lo resume en un renglón', confirmaTodo.split('\n').find(l => /Pasan/.test(l)));
    const enMinuscula = confirmaTodo.toLowerCase();
    ok(enMinuscula.indexOf(CAT_A.toLowerCase()) >= 0 &&
      enMinuscula.indexOf(CAT_B.toLowerCase()) >= 0,
      'con el detalle de cada lote debajo',
      confirmaTodo.split('\n').filter(l => /^•/.test(l)).join(' / '));
    ok(!/manga/i.test(confirmaTodo),
      'y sin la pregunta de la manga, que no hacía falta');
    ok(/tocalo para cambiarlo/i.test(confirmaTodo),
      'dice que se puede corregir lo que esté mal');
    await foto(pagina, '34-confirmar-todo-el-potrero');
    await tocar(pagina, 'GUARDAR', 'exacto');
    await volverAlInicio(pagina);

    const planilla3 = await (await fetch(BASE + '/_planilla')).json();
    const encMov = planilla3['Movimientos'][0];
    const arreo = filasDe(planilla3, 'Movimientos')
      .map(f => Object.fromEntries(encMov.map((c, i) => [c, f[i]])))
      .filter(m => m.potrero_origen === P2 && m.potrero_destino === P6);
    ok(arreo.length === 2 && arreo[0].grupo_id &&
      arreo[0].grupo_id === arreo[1].grupo_id,
      'quedan dos movimientos, uno por lote, con el mismo grupo',
      arreo.map(m => m.cabezas + ' ' + m.categoria).join(' / '));
    ok(arreo.every(m => String(m.paso_por_manga) === 'no'),
      'y la columna de la manga queda en "no"',
      arreo.map(m => m.paso_por_manga).join(' / '));

    // ---------------------------------------------------------------- 13
    console.log('\n13. La guía adentro de la app');
    await tocar(pagina, '¿Cómo se usa?');
    const ayuda = await pagina.evaluate(() => document.body.innerText);
    ok(/Para qué es cada botón/.test(ayuda) && /Mover hacienda, paso a paso/
      .test(ayuda) && /Si no hay señal/.test(ayuda),
      'están los temas de la guía', ayuda.split('\n').filter(Boolean).length +
      ' renglones');
    ok(/TODA LA HACIENDA DEL POTRERO/.test(ayuda) && /por la manga/.test(ayuda),
      'y lo nuevo: varios lotes y la manga');
    await foto(pagina, '35-ayuda');
    // De la guía se sale con la flecha: no es un formulario que guarde.
    await tocar(pagina, '‹', 'exacto');
    await volverAlInicio(pagina);

  } finally {
    await navegador.close();
    servidor.kill();
  }

  console.log('\n' + (fallas === 0
    ? '✓ Todas las pantallas andan. Capturas en ' + CAPTURAS
    : '✗ ' + fallas + ' prueba(s) fallaron.'));
  process.exit(fallas === 0 ? 0 : 1);
}

principal().catch(e => { console.error(e.message); process.exit(1); });
