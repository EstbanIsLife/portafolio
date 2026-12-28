import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { crearCalidad } from "../gato/calidad";
import { crearPuntos, iluminar, vestirGato } from "../gato/gato";
import { crearPaseo } from "../gato/paseo";
import { crearSala, crearSombra } from "../gato/sombra";
import { crearEscarabajo } from "./escarabajo";
import { crearChispas, crearHumo, crearLlamas } from "./fuego";
import { crearCera, crearPiedra } from "./piedra";
import { crearVelas } from "./velas";
import { BLANCO, crearZarpazo } from "./zarpazo";

const CAMPO = 24;
/** Lo que debe caber, en unidades del modelo. */
const ALTO = 3.95;
const ANCHO = 3.75;
const CENTRO = new THREE.Vector3(0, 0.62, 0);
const LARGO_BICHO = 0.3;
/** Segundos que tarda el siguiente bug en subir a la losa. */
const LLEGADA = 0.6;
const ENTRA = new THREE.Vector3(-1.42, 0, 0.74);

type Opciones = {
  caja: HTMLElement;
  quieto: boolean;
  /** La zarpa acaba de tocar la losa. */
  alGolpear: () => void;
  alCargar: () => void;
  alFallar: () => void;
};

/** El gato sobre su altar. Lanza un error si no hay WebGL. */
export function crearEscena({ caja, quieto, alGolpear, alCargar, alFallar }: Opciones) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  const calidad = crearCalidad(renderer, alFallar);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const lienzo = renderer.domElement;
  lienzo.className =
    "pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-700";
  lienzo.setAttribute("aria-hidden", "true");
  caja.appendChild(lienzo);

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(CAMPO, 1, 0.1, 50);
  // La piedra plana se tiñe entera con las luces rojas: aquí apenas rozan.
  const luz = iluminar(escena, 0.16);
  const sombra = crearSombra(renderer, escena, 2.5);
  const puntos = crearPuntos();
  const sala = crearSala({
    sombra: sombra.uniformes,
    color: 0x8a3216,
    centro: new THREE.Vector2(0, 0.95),
    radio: new THREE.Vector2(2.15, 2.0),
    pared: 1.7,
    conPiso: false,
  });
  escena.add(sala.grupo);
  const foco = new THREE.Vector3(0, 0.7, 0);

  const zarpazo = crearZarpazo();
  const escarabajo = crearEscarabajo();
  const chispas = crearChispas(BLANCO);
  const soporte = new THREE.Group();
  soporte.scale.setScalar(LARGO_BICHO);
  soporte.add(escarabajo.bicho);
  escena.add(soporte, chispas.puntos);
  soporte.traverse((o) => o instanceof THREE.Mesh && sombra.proyecta(o));
  const uBrasa = { value: 0.3 };
  /** Dónde está el bug y cuánto oscurece la piedra debajo. */
  const uBicho = { value: new THREE.Vector4() };
  const fogonazo = new THREE.PointLight(0xff3a10, 0, 4, 1.6);
  fogonazo.position.copy(BLANCO).add(new THREE.Vector3(0, 0.35, 0.25));
  const vela = new THREE.PointLight(0xff8a3c, 3, 5, 1.7);
  vela.position.set(-1.25, 0.95, 0.35);
  const vela2 = new THREE.PointLight(0xff8a3c, 2.4, 5, 1.7);
  vela2.position.set(1.4, 0.8, 0.35);
  escena.add(fogonazo, vela, vela2);

  let vivo = true;
  let cuadro = 0;
  let pintar = () => {};

  const encuadrar = () => {
    const w = caja.clientWidth;
    const h = caja.clientHeight;
    if (!w || !h) return;
    const tan = Math.tan(THREE.MathUtils.degToRad(CAMPO / 2));
    const distancia = Math.max(ALTO, (ANCHO * h) / w) / 2 / tan + 0.6;
    renderer.setSize(w, h);
    calidad.nitidez();
    camara.aspect = w / h;
    camara.position.set(0, CENTRO.y + distancia * 0.17, distancia);
    camara.lookAt(CENTRO);
    camara.updateProjectionMatrix();
    chispas.uEscala.value = (h * renderer.getPixelRatio()) / 2 / tan;
    pintar();
  };
  const observador = new ResizeObserver(encuadrar);
  observador.observe(caja);

  const cursor = { x: 0, y: 0, cuando: -Infinity };
  let fuego: ReturnType<typeof crearVelas> | undefined;
  const rastro = { x: 0, y: 0, cuando: -Infinity };
  /** El aire que mueve el cursor o el dedo al pasar junto a las velas. */
  const airear = (e: PointerEvent, r: DOMRect) => {
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const toca = e.type === "pointerdown";
    // Tras una pausa larga no se sabe por dónde pasó: empieza un trazo nuevo
    const sigue = !toca && e.timeStamp - rastro.cuando < 150;
    fuego?.soplar([sigue ? rastro.x : x, sigue ? rastro.y : y, x, y], camara, r.width, r.height, toca ? 0.4 : 0);
    Object.assign(rastro, { x, y, cuando: e.timeStamp });
  };
  const alMover = (e: PointerEvent) => {
    const r = caja.getBoundingClientRect();
    airear(e, r);
    const alcance = Math.max(320, window.innerWidth * 0.4);
    const c = THREE.MathUtils.clamp;
    cursor.x = c((e.clientX - r.left - r.width / 2) / alcance, -1, 1);
    cursor.y = c((e.clientY - r.top - r.height * 0.25) / (alcance * 0.75), -1, 1);
    cursor.cuando = performance.now();
  };

  /** Tiempo que lleva en escena el bug actual. */
  let edadBicho = 0;
  let muerto = -1;
  let golpeando = false;
  let pendiente = false;

  const { damp, smoothstep, clamp } = THREE.MathUtils;
  const sitio = new THREE.Vector3();
  const colocarBicho = (dt: number, t: number) => {
    if (muerto >= 0) {
      muerto += dt;
      escarabajo.aplastar(1);
      soporte.visible = muerto < 0.16;
      // El siguiente sale en cuanto la zarpa empieza a recogerse
      if (muerto > 0.3) {
        muerto = -1;
        edadBicho = 0;
        escarabajo.aplastar(0);
      } else return;
    }
    edadBicho += dt;
    const u = clamp(edadBicho / LLEGADA, 0, 1);
    const v = 1 - (1 - u) ** 2;
    sitio.lerpVectors(ENTRA, BLANCO, v);
    sitio.z += Math.sin(v * Math.PI) * 0.12;
    soporte.position.copy(sitio);
    const curva = Math.cos(v * Math.PI) * 0.12 * Math.PI - 0.08;
    soporte.rotation.y = Math.atan2(BLANCO.x - ENTRA.x, curva) - smoothstep(v, 0.8, 1) * 0.5;
    soporte.scale.setScalar(LARGO_BICHO * smoothstep(edadBicho, 0, 0.1));
    soporte.visible = true;
    escarabajo.mover(v * 34, 1 - smoothstep(u, 0.75, 1), t);
  };

  const cargador = new GLTFLoader();
  Promise.all([
    cargador.loadAsync("/modelos/gato.glb"),
    cargador.loadAsync("/modelos/altar.glb"),
  ]).then(
    ([{ scene: gato }, { scene: altar }]) => {
      if (!vivo) return;
      const piedra = altar.getObjectByName("Altar") as THREE.Mesh;
      const velas = altar.getObjectByName("Velas") as THREE.Mesh;
      piedra.geometry.computeVertexNormals();
      velas.geometry.computeVertexNormals();
      const puntas: THREE.Vector3[] = [];
      altar.traverse((o) => {
        if (o.name.startsWith("Llama")) puntas.push(o.position.clone());
      });
      const fuegos = crearVelas(puntas);
      fuego = fuegos;
      const llamas = crearLlamas(puntas, fuegos.estado);
      piedra.material = crearPiedra(uBrasa, { ...sombra.uniformes, uBicho });
      velas.material = crearCera(llamas.uFuria, fuegos.uVelas);
      sombra.proyecta(piedra);
      sombra.proyecta(velas);

      const cuerpo = vestirGato(gato, sombra, puntos, zarpazo.uniformes);
      crearPaseo({ gato, ...cuerpo }).sentar();
      const cuello = cuerpo.cabeza.position.clone();
      escena.add(gato, altar, llamas.malla, crearHumo(puntas, fuegos.estado));

      const mira = { x: 0, y: 0 };
      const lampara = { x: 0 };
      let antes = performance.now();
      const avanzar = (dt: number, ahora: number) => {
        const t = ahora / 1000;
        if (pendiente && !golpeando && muerto < 0 && edadBicho > LLEGADA * 0.8) {
          pendiente = false;
          golpeando = true;
          zarpazo.empezar();
        }
        if (zarpazo.avanzar(dt)) {
          golpeando = false;
          muerto = 0;
          llamas.uFuria.value = 1;
          uBrasa.value = 2.6;
          fogonazo.intensity = 9;
          chispas.uEdad.value = 0;
          alGolpear();
        }
        colocarBicho(dt, t);
        const { x, y, z } = soporte.position;
        uBicho.value.set(x, y, z, soporte.visible ? 1 : 0);
        chispas.uEdad.value += dt;
        llamas.uTiempo.value = t % 1000;
        llamas.uFuria.value = damp(llamas.uFuria.value, 0, 3.2, dt);
        uBrasa.value = damp(uBrasa.value, 0.3 + 0.08 * Math.sin(t * 2.2), 2.4, dt);
        fogonazo.intensity = damp(fogonazo.intensity, 0, 7, dt);
        const titila = Math.sin(t * 9) * 0.1 + Math.sin(t * 23) * 0.06;
        fuegos.avanzar(dt);
        const izquierda = fuegos.brillo(-1);
        const derecha = fuegos.brillo(1);
        vela.intensity = 3 * (1 + titila + llamas.uFuria.value * 0.8) * izquierda;
        vela2.intensity = 2.4 * (1 - titila + llamas.uFuria.value * 0.8) * derecha;

        // Las mismas luces tiñen el pelo del gato
        [vela, vela2, fogonazo].forEach((l, i) => {
          puntos.uPuntoSitio.value[i].copy(l.position);
          puntos.uPuntoColor.value[i].copy(l.color).multiplyScalar(l.intensity * 0.16);
        });
        sala.uFuerza.value = 0.55 + (0.35 + titila * 0.5) * (izquierda + derecha) * 0.5 + llamas.uFuria.value * 0.7;
        lampara.x = damp(lampara.x, cursor.x, 2, dt);
        luz.mover(lampara.x * 0.7, 0);

        // Vigila al bug; si mueves el cursor te mira a ti, salvo cuando va a golpear.
        const cazando = golpeando || muerto >= 0 || ahora - cursor.cuando > 900;
        mira.x = cazando ? clamp(soporte.position.x * 0.9, -1, 1) : cursor.x;
        mira.y = cazando ? 0.95 : cursor.y;
        cuerpo.animar(ahora, dt, mira);
        cuerpo.cabeza.position
          .copy(cuello)
          .add(sitio.set(0, -0.3 * zarpazo.inclina, zarpazo.inclina));
      };

      pintar = () => {
        sombra.pintar(luz.direccion, foco);
        renderer.render(escena, camara);
      };
      if (quieto) edadBicho = LLEGADA;
      avanzar(quieto ? 0.4 : 0, antes);
      encuadrar();
      lienzo.style.opacity = "1";
      alCargar();

      if (quieto) return;
      window.addEventListener("pointermove", alMover, { passive: true });
      window.addEventListener("pointerdown", alMover, { passive: true });
      const ciclo = () => {
        cuadro = requestAnimationFrame(ciclo);
        if (!calidad.lista()) return;
        const ahora = performance.now();
        if (calidad.medir(ahora - antes)) encuadrar();
        cuerpo.poblar(calidad.pelos);
        const dt = Math.min(0.1, (ahora - antes) / 1000);
        antes = ahora;
        avanzar(dt, ahora);
        pintar();
        calidad.enviar();
      };
      ciclo();
    },
    () => vivo && alFallar(),
  );

  return {
    /** Pide un zarpazo; si el gato está ocupado, queda uno en espera. */
    golpear() {
      pendiente = true;
    },
    destruir() {
      vivo = false;
      cancelAnimationFrame(cuadro);
      observador.disconnect();
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerdown", alMover);
      escena.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      sombra.soltar();
      calidad.soltar();
      renderer.dispose();
      renderer.forceContextLoss();
      lienzo.remove();
    },
  };
}
