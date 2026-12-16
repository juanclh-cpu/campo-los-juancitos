/**
 * Arma la guía de una hoja para Nahuel: HTML con las capturas pegadas
 * adentro, y el PDF para imprimir o mandar por WhatsApp.
 *
 * Las capturas salen de docs/capturas, que las hace `npm test` con los datos
 * de la planilla de verdad. Por eso la guía y las capturas quedan afuera del
 * repo: acá sólo vive el molde.
 *
 *   node pruebas/armar-guia.mjs            en colores
 *   node pruebas/armar-guia.mjs --gris     en escala de grises, para imprimir
 */

import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const CAPTURAS = 'docs/capturas';
// Con --gris sale todo en escala de grises, para imprimir en blanco y negro.
const GRIS = process.argv.includes('--gris') || process.env.GRIS === '1';
const NOMBRE = 'docs/guia-nahuel' + (GRIS ? '-gris' : '');
const SALIDA = NOMBRE + '.html';
const PDF = NOMBRE + '.pdf';
const CHROME = process.env.CHROME ||
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

function foto(nombre) {
  const ruta = CAPTURAS + '/' + nombre + '.png';
  if (!fs.existsSync(ruta)) {
    throw new Error('falta la captura ' + ruta + '. Corré primero: npm test');
  }
  return 'data:image/png;base64,' + fs.readFileSync(ruta).toString('base64');
}

// El mapa en la app se ve en colores. Impreso en gris hay que decir cuál es cuál.
const DESCANSO = [
  {color: '#e53935', gris: '#5f5f5f', nombre: 'rojo', que: 'recién salió'},
  {color: '#f9a825', gris: '#b8b8b8', nombre: 'amarillo', que: 'descansando'},
  {color: '#43a047', gris: '#8d8d8d', nombre: 'verde', que: 'listo'},
  {color: '#1e88e5', gris: '#2b2b2b', nombre: 'azul', que: 'con hacienda'}
];

function colores() {
  return DESCANSO.map(function (d) {
    return '<span><i class="cuadro" style="background:' +
      (GRIS ? d.gris : d.color) + '"></i>' +
      (GRIS ? d.nombre + ' = ' : '') + d.que + '</span>';
  }).join('\n      ');
}

function chica(nombre, pie) {
  return '<figure><img src="' + foto(nombre) + '"><figcaption>' + pie +
    '</figcaption></figure>';
}

const html = `<!doctype html>
<html lang="es-AR"><head><meta charset="utf-8"><title>Guía de la app del campo</title>
<style>
  @page { size: A4; margin: 7mm; }
  :root { --verde: #1b5e20; --suave: #e8f5e9; --foto: none; }
  ${GRIS ? ':root { --verde: #000; --suave: #ececec;' +
    ' --foto: grayscale(100%) contrast(1.04); }' : ''}
  * { box-sizing: border-box; }
  body { font: 10pt/1.32 -apple-system, "Segoe UI", Roboto, sans-serif;
         color: #111; margin: 0; }
  h1 { font-size: 19pt; margin: 0 0 1mm; color: var(--verde); }
  .bajada { font-size: 10pt; color: #555; margin: 0 0 3mm; }
  h2 { font-size: 11.5pt; margin: 0 0 1.5mm; color: var(--verde);
        border-bottom: 1.5pt solid var(--verde); padding-bottom: 0.8mm; }
  .fila { display: flex; gap: 4mm; margin-bottom: 2.5mm; }
  .col { flex: 1; }
  img { border: 1pt solid #bbb; border-radius: 2mm; display: block; width: 100%;
        filter: var(--foto); }
  .pasos { margin: 0; padding-left: 5mm; }
  .pasos li { margin-bottom: 0.8mm; }
  .tarjetas { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2.5mm; }
  .t { border: 1pt solid #ccc; border-radius: 2mm; padding: 1.8mm 2.2mm; }
  .t b { color: var(--verde); font-size: 10pt; }
  .t p { margin: 0.6mm 0 0; font-size: 9pt; }
  .pies { display: flex; gap: 2.5mm; margin-top: 2mm; }
  .aviso { flex: 1; background: var(--suave); border-left: 2mm solid var(--verde);
            padding: 1.5mm 2.2mm; border-radius: 1mm; font-size: 8.4pt; }
  .aviso b.tit { display: block; color: var(--verde); font-size: 10pt; }
  .galeria { display: grid; grid-template-columns: repeat(5, 1fr); gap: 3mm; }
  .galeria figure { margin: 0; text-align: center; }
  .galeria figcaption { font-size: 7.6pt; color: #555; margin-top: 0.8mm;
        line-height: 1.2; }
  .colores { display: flex; gap: 2.5mm; font-size: 9pt; margin: 1.5mm 0 0;
        flex-wrap: wrap; }
  .colores span { display: flex; align-items: center; gap: 1.2mm; }
  .cuadro { width: 3.2mm; height: 3.2mm; border-radius: 0.8mm; display: inline-block; }
  .hoja2 { break-before: page; padding-top: 2mm; }
  .arreo { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm;
        margin-top: 1.5mm; }
  .arreo .n { color: var(--verde); font-weight: 700; font-size: 9.5pt; }
  .arreo p { margin: 0.5mm 0 0; font-size: 9pt; }
</style></head><body>

<h1>La app del campo</h1>
<p class="bajada">Para anotar la lluvia, la hacienda y las recorridas, y para ver el
campo en el plano. Anda sin señal: lo que cargás se guarda en el teléfono y se manda
solo cuando agarra. Esto mismo lo tenés adentro de la app, en <b>“¿Cómo se usa?”</b>,
abajo de todo en la pantalla principal.</p>

<div class="fila">
  <div class="col" style="flex:0 0 24mm"><img src="${foto('01-nombre')}"></div>
  <div class="col">
    <h2>1. Poner el ícono en el teléfono</h2>
    <ol class="pasos">
      <li>Abrí el enlace que te pasa Juan Cruz. Se abre una sola vez.</li>
      <li>En el menú del navegador, tocá <b>Agregar a la pantalla de inicio</b>.</li>
      <li>Te queda el ícono verde con el toro. Desde ahí se abre siempre.</li>
      <li>La primera vez te pregunta <b>cómo te llamás</b>. Poné tu nombre: va en
          todo lo que cargues. No hay ninguna clave que recordar.</li>
    </ol>
    <h2 style="margin-top:2.5mm">2. La pantalla principal</h2>
    <p style="margin:0">Arriba dice si está todo mandado. Abajo de los seis botones
    está <b>MAPA DEL CAMPO</b>, y después <b>STOCK</b>, que te dice cuántos animales
    tiene cada cliente y en qué potrero están.</p>
  </div>
</div>

<h2>3. Cómo se carga cada cosa</h2>
<div class="tarjetas">
  <div class="t"><b>🌧️ Lluvia</b><p>Los milímetros con los números grandes y el
    pluviómetro. Si ese día ya cargaste ese pluviómetro, te avisa: no se suma
    dos veces.</p></div>
  <div class="t"><b>🐄 Mover</b><p>Tres botones: <b>cambió de potrero</b>, <b>entró
    al campo</b> o <b>se fue del campo</b>. Todo se elige tocando el plano.</p></div>
  <div class="t"><b>🔢 Contar</b><p>Tocás el potrero y te muestra lo que está
    anotado. Confirmás <b>ESTÁN LAS 133</b> o ponés lo que contaste. Lo que no
    tocás queda igual.</p></div>
  <div class="t"><b>⚖️ Pesada</b><p>El potrero, cuáles pesaste, cuántas y los kilos.
    La cuenta la hace sola. Podés sacarle foto al ticket.</p></div>
  <div class="t"><b>🩺 Manejo</b><p>Nacimiento, muerte, enfermo, tratamiento,
    vacunación, capada, inseminación, tacto o servicio. En los nacimientos pregunta
    <b>cuántos machos y cuántas hembras</b>.</p></div>
  <div class="t"><b>👁️ Recorrida</b><p>Cómo está el agua, el alambre y el pasto.
    Ya vienen en “Bien”: si está todo bien, es un toque.</p></div>
</div>

<h2 style="margin-top:3mm">4. Mover hacienda, que es lo de todos los días</h2>
<div class="arreo">
  <div><span class="n">1.</span><p>Tocás en el plano <b>el potrero donde están</b>.
    No hace falta buscar nombres en una lista.</p></div>
  <div><span class="n">2.</span><p>Te muestra <b>lo que hay adentro</b>, con las
    cabezas de cada dueño. Tocás un lote, o varios, o <b>TODA LA HACIENDA DEL
    POTRERO</b>.</p></div>
  <div><span class="n">3.</span><p>Si es un lote solo te pregunta cuántas, con el
    botón <b>TODAS</b>. Si elegiste varios, van todas y no pregunta nada.</p></div>
  <div><span class="n">4.</span><p>Tocás <b>a qué potrero las llevaste</b>. Si
    pasaron por la manga, marcalo ahí abajo antes de elegir.</p></div>
</div>
<p style="margin:2mm 0 0">Al final te lo dice en castellano —<i>“Pasan 141 vacas
paridas de Tery Terra del 7 al 8f”</i>— y guardás. <b>Si algo está mal, tocá ese
dato y lo cambiás</b>, sin rehacer todo. Después te muestra cómo quedó el potrero.</p>

<div style="margin-top:3mm">
  <div>
    <h2>5. El mapa</h2>
    <p style="margin:0 0 1.5mm">El plano del campo entero, de pie: <b>los potreros
    del camino quedan abajo</b>, como cuando entrás. Arriba dice cuántas cabezas hay,
    cuánto llovió en la semana y cuántos potreros están listos para entrar.
    <b>Tocá un potrero</b> y te muestra lo que tiene, hace cuánto está ocupado o
    descansando, la última recorrida y el último manejo. Desde ahí mismo podés sacar
    hacienda o contarlo. Con dos dedos se agranda.</p>
    <p style="margin:1.5mm 0 0"><b>Descanso</b> es como abre:</p>
    <div class="colores">
      ${colores()}
    </div>
    <p style="margin:1.5mm 0 0"><b>Carga</b> muestra si un potrero está muy cargado.
    <b>Clientes</b> lo pinta según de quién es la hacienda. Los rayados grises son
    de agricultura: <b>ahí no se mete hacienda</b>.</p>
  </div>
</div>

<div class="pies">
  <div class="aviso"><b class="tit">Si no hay señal</b>
    Cargá igual. Arriba va a decir “3 registros esperando señal”. Cuando pases por un
    lugar con señal se mandan solos. No cargues de nuevo: no se pierde y no se
    duplica. El mapa se ve igual, con lo de la última vez.</div>
  <div class="aviso"><b class="tit">Si te equivocaste</b>
    <b>Mis últimos registros</b> te muestra lo de las últimas 24 horas.
    <b>Corregir</b> borra el anterior y te abre uno nuevo con los datos puestos.
    <b>Borrar</b> lo saca.</div>
  <div class="aviso"><b class="tit">La fecha</b>
    Siempre arranca en hoy. Si estás cargando algo de ayer, tocá el botón de la fecha
    arriba de todo y elegí <b>Ayer</b>. También podés elegir otro día.</div>
</div>

<div class="hoja2">
<h1>Así se ve</h1>
<p class="bajada">Las pantallas que vas a usar todos los días.</p>
<div class="galeria">
  ${chica('03-lluvia', 'Lluvia:<br>números grandes')}
  ${chica('05-elegir-potrero', 'Tocás el potrero<br>en el plano')}
  ${chica('08-confirmar-contar', 'Contar: lo anotado,<br>para confirmar')}
  ${chica('33-varios-lotes', 'Varios lotes o<br>todo el potrero')}
  ${chica('09-confirmar-mover', 'Te lo dice antes<br>de guardar')}
</div>
<div class="galeria" style="margin-top:3mm">
  ${chica('04-guardado', 'Verde:<br>quedó guardado')}
  ${chica('13-confirmar-sanidad', 'Nacimiento: machos<br>y hembras')}
  ${chica('23-ficha-potrero', 'Ficha de<br>un potrero')}
  ${chica('19-ultimos-registros', 'Corregir o borrar<br>lo de hoy')}
  ${chica('20-mapa-descanso', 'El mapa, pintado<br>por descanso')}
</div>
</div>

</body></html>
`;

fs.writeFileSync(SALIDA, html);
console.log('✓ ' + SALIDA + ' (' + Math.round(html.length / 1024) + ' KB)');

if (!fs.existsSync(CHROME)) {
  console.log('! no encontré Chrome en ' + CHROME + ': el PDF queda como estaba');
} else {
  const r = spawnSync(CHROME, ['--headless', '--disable-gpu',
    '--no-pdf-header-footer', '--print-to-pdf=' + PDF,
    'file://' + process.cwd() + '/' + SALIDA], { encoding: 'utf8' });
  if (r.status !== 0 || !fs.existsSync(PDF)) {
    console.log('✗ no pude armar el PDF: ' + (r.stderr || '').split('\n')[0]);
    process.exit(1);
  }
  console.log('✓ ' + PDF + ' (' + Math.round(fs.statSync(PDF).size / 1024) + ' KB)');
}
