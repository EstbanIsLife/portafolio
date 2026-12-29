// Graba el gato sentado para los equipos que no alcanzan a dibujarlo en vivo (ver grabado.ts).
//   1. NEXT_PUBLIC_GRABAR=1 npx next dev -p 3114
//   2. node gato-src/grabar.mjs tomas <carpeta> [parte] [desde] [hasta]   (se puede repetir: sigue donde iba)
//   3. node gato-src/grabar.mjs armar <carpeta>   -> public/modelos/gato-sentado.bin y gato-sentado-chico.bin
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import sharp from "sharp";

const [, , orden, carpeta, soloParte, desde = 0, hasta = 1e9] = process.argv;
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
/** Píxeles por unidad. */
const DIBUJO = 403;
const CALIDAD = +(process.env.CALIDAD ?? 72);
const COLUMNAS = +(process.env.COLUMNAS ?? 21);
const FILAS = +(process.env.FILAS ?? 11);
/** El ciclo de la cola, a 30 por segundo. */
const COLA = 145;
const CUERPO = [-1.7, -1.48, 3.4, 2.96];
/** Lo que recorre la cola, en píxeles de esa toma. */
const COLA_ZONA = { left: 860, top: 670, width: 334, height: 412 };
const CABEZA = [-0.95, 0.2, 1.7, 1.45];

const partes = {
  tronco: [[0, 0, 0, -1, CUERPO]],
  // Cada cuadro de la cola trae el cuerpo completo; al armar se recorta lo que se mueve
  cola: Array.from({ length: COLA }, (_, i) => [0, 0, 0, i / COLA, CUERPO]),
  cabeza: Array.from({ length: COLUMNAS * FILAS }, (_, i) => [
    1,
    ((i % COLUMNAS) / (COLUMNAS - 1)) * 2 - 1,
    (Math.floor(i / COLUMNAS) / (FILAS - 1)) * 2 - 1,
    0,
    CABEZA,
  ]),
};
const ruta = (parte, i) => `${carpeta}/${parte}-${String(i).padStart(3, "0")}.png`;

async function tomas() {
  mkdirSync(carpeta, { recursive: true });
  const puerto = 9700 + Math.floor(Math.random() * 200);
  const chrome = spawn(CHROME, [
    "--headless=new", `--remote-debugging-port=${puerto}`, `--user-data-dir=${carpeta}/perfil`,
    "--no-first-run", "--use-angle=d3d11", "--enable-gpu", "about:blank",
  ]);
  const fin = (codigo) => (chrome.kill(), process.exit(codigo));
  const tope = Date.now() + 55000; // sigue en la próxima
  setTimeout(() => (console.log("TOPE"), fin(1)), 100000);
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  let pagina;
  while (!pagina) {
    await espera(250);
    pagina = await fetch(`http://127.0.0.1:${puerto}/json`)
      .then((r) => r.json()).then((l) => l.find((x) => x.type === "page")).catch(() => {});
  }
  const canal = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise((r) => (canal.onopen = r));
  canal.onclose = () => (console.log("se cerró"), fin(1));
  const pendientes = {};
  let n = 0;
  canal.onmessage = ({ data }) => {
    const d = JSON.parse(data);
    if (d.id) pendientes[d.id](d.result);
    if (d.method === "Runtime.exceptionThrown") console.log(d.params.exceptionDetails.exception?.description);
  };
  const pedir = (method, params = {}) =>
    new Promise((r) => ((pendientes[++n] = r), canal.send(JSON.stringify({ id: n, method, params }))));
  const evaluar = async (expression) =>
    (await pedir("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.value;
  await pedir("Runtime.enable");
  await pedir("Emulation.setDeviceMetricsOverride", { width: 2560, height: 1310, deviceScaleFactor: 1, mobile: false });
  await pedir("Page.navigate", { url: "http://localhost:3114/" });
  while (!(await evaluar("!!window.tomar"))) await espera(300);
  await espera(500);
  let hechas = 0;
  for (const [parte, lista] of Object.entries(partes)) {
    if (soloParte && parte !== soloParte) continue;
    for (const [i, args] of lista.entries()) {
      if (i < desde || i > hasta || existsSync(ruta(parte, i))) continue;
      if (Date.now() > tope) return console.log("sigue", parte, i), fin(0);
      const r = await evaluar(`(async()=>{const {w,h,pixeles}=tomar(...${JSON.stringify([...args, DIBUJO])});
        const b=await new Promise(s=>{const f=new FileReader();f.onload=()=>s(f.result.split(',')[1]);new Response(new Blob([pixeles]).stream().pipeThrough(new CompressionStream('gzip'))).blob().then(x=>f.readAsDataURL(x))});
        return JSON.stringify({w,h,b})})()`);
      const { w, h, b } = JSON.parse(r);
      const p = gunzipSync(Buffer.from(b, "base64"));
      // Los colores vienen multiplicados por la transparencia. El resplandor de la pared es
      // luz que se suma sin tapar: se guarda con la transparencia justa para que se vea igual
      for (let k = 0; k < p.length; k += 4) {
        const a = (p[k + 3] = Math.max(p[k], p[k + 1], p[k + 2], p[k + 3]));
        if (a && a < 255) for (let c = 0; c < 3; c++) p[k + c] = Math.min(255, Math.round((p[k + c] * 255) / a));
      }
      await sharp(p, { raw: { width: w, height: h, channels: 4 } }).flip().png({ compressionLevel: 3 }).toFile(ruta(parte, i));
      hechas++;
      await espera(20); // respira la tarjeta gráfica
    }
  }
  console.log("listo", hechas);
  fin(0);
}

const abrir = async (r) => {
  const { data, info } = await sharp(r).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};
/** Recuadro de los píxeles que cumplen, con un margen. */
function caja(w, h, cumple, margen = 2) {
  let [x0, y0, x1, y1] = [w, h, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (cumple((y * w + x) * 4)) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x);
        y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
  x0 = Math.max(0, x0 - margen); y0 = Math.max(0, y0 - margen);
  x1 = Math.min(w - 1, x1 + margen); y1 = Math.min(h - 1, y1 + margen);
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}
/** Comprime la zona `c` de una toma. */
async function comprimir(r, c, w, h, k = 1, quality = CALIDAD, alphaQuality = 60) {
  const imagen = await sharp(r).extract(c).resize(Math.round(c.width * k), Math.round(c.height * k))
    .webp({ quality, alphaQuality, effort: 5 }).toBuffer();
  const marco = [c.left / w, 1 - (c.top + c.height) / h, c.width / w, c.height / h];
  return { imagen, marco: marco.map((v) => +v.toFixed(6)) };
}
/** De a varias a la vez, en orden. */
async function todas(n, hacer) {
  const salen = [];
  for (let i = 0; i < n; i += 6)
    salen.push(...(await Promise.all(Array.from({ length: Math.min(6, n - i) }, (_, j) => hacer(i + j)))));
  return salen;
}

/** `k`: tamaño, 1 = como se dibujó. */
async function armar(archivo, k, calidad) {
  const { w, h } = await abrir(ruta("cola", 0));
  const [x, y, a, b] = CUERPO;
  const z = COLA_ZONA;
  const deCola = [x + (z.left / w) * a, y + (1 - (z.top + z.height) / h) * b, (z.width / w) * a, (z.height / h) * b];
  const cuerpo = [await comprimir(ruta("tronco", 0), { left: 0, top: 0, width: w, height: h }, w, h, k, 86, 90)];
  const { data: fondo } = await abrir(ruta("tronco", 0));
  const cola = await todas(COLA, async (i) => {
    // Le quita lo que hay detrás: queda la cola sola, con los pelos del borde transparentes
    const { data } = await abrir(ruta("cola", i));
    for (let k = 0; k < data.length; k += 4) {
      const [a, f] = [data[k + 3] / 255, fondo[k + 3] / 255];
      const c = f > 0.97 ? 0 : Math.max(0, ((a - f) / (1 - f) - 0.08) / 0.92);
      for (let j = 0; j < 3; j++)
        data[k + j] = c ? Math.max(0, Math.min(255, (data[k + j] * a - fondo[k + j] * f * (1 - c)) / c)) : 0;
      data[k + 3] = Math.round(c * 255);
    }
    const sola = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer();
    return comprimir(sola, z, w, h, k, calidad);
  });
  const cabeza = await todas(COLUMNAS * FILAS, async (i) => {
    const c = await abrir(ruta("cabeza", i));
    return comprimir(ruta("cabeza", i), caja(c.w, c.h, (k) => c.data[k + 3] > 3), c.w, c.h, k, calidad);
  });
  // En el orden en que hacen falta: con las tres primeras el gato ya se ve (ver grabado.ts)
  const frente = (FILAS >> 1) * COLUMNAS + (COLUMNAS >> 1);
  const lejos = (i) =>
    Math.hypot((i % COLUMNAS) - (COLUMNAS >> 1), Math.floor(i / COLUMNAS) - (FILAS >> 1));
  const orden = [
    cuerpo[0],
    cola[0],
    cabeza[frente],
    ...cola.slice(1),
    ...cabeza
      .map((c, i) => ({ c, i }))
      .filter(({ i }) => i !== frente)
      .sort((a, b) => lejos(a.i) - lejos(b.i))
      .map(({ c }) => c),
  ];
  let total = 0;
  for (const c of orden) {
    c.desde = total;
    total += c.imagen.length;
  }
  const poner = (lista) => lista.map(({ imagen, marco, desde }) => ({ desde, largo: imagen.length, marco }));
  const indice = {
    cuerpo: { toma: CUERPO, cuadros: poner(cuerpo) },
    cola: { toma: deCola, cuadros: poner(cola) },
    cabeza: { toma: CABEZA, columnas: COLUMNAS, filas: FILAS, cuadros: poner(cabeza) },
  };
  const letras = Buffer.from(JSON.stringify(indice));
  const largo = Buffer.alloc(4);
  largo.writeUInt32LE(letras.length);
  writeFileSync(`public/modelos/${archivo}.bin`, Buffer.concat([largo, letras, ...orden.map((c) => c.imagen)]));
  console.log(archivo, (total / 1e6).toFixed(2), "MB");
}

if (orden === "armar") {
  await armar("gato-sentado", 1, 72);
  await armar("gato-sentado-chico", 0.6, 66);
} else await tomas();
