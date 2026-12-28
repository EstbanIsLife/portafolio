"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import Image from "next/image";
import { useReducedMotion } from "motion/react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import { crearCalidad } from "./gato/calidad";
import { iluminar, vestirGato } from "./gato/gato";
import { amanecer, crearNoche, type Noche } from "./gato/noche";
import { adelantar } from "./gato/muestra";
import { crearPartes } from "./gato/partes";
import { crearPaseo } from "./gato/paseo";
import { crearSala, crearSombra } from "./gato/sombra";
import { crearVelo, VELO } from "./gato/velo";
import { useNavegar } from "./Transicion";

// Encuadre, en unidades del modelo (el gato mide unos 2,6 de alto).
const ALTO_VISTA = 2.56;
const ANCHO_VISTA = 2.35;
const CENTRO = new THREE.Vector3(0.1, 1.11, 0);
const CAMPO = 22;

/** Lo que ocupa el gato a cada lado cuando camina, con la cola. */
const LARGO_GATO = 1.5;
/** Avance de otra sección a partir del cual el gato se va. */
const SE_VA = 0.08;
/** Milisegundos que manda una sección antes de que entre: si solo va de paso, no se asoma. */
const ESPERA = 130;
/** Milisegundos por cuadro que se le aceptan a la página: sentado manda ella; andando, el gato. */
const FLUIDA = 24;
const FLUIDA_ANDANDO = 38;
/** Mientras se desplaza la página, el gato sentado cede la tarjeta gráfica: ms entre cuadros. */
const CEDE = 160;
/** Milisegundos sin moverse para dar por terminado el desplazamiento. */
const REPOSO = 140;
/** Parte de las capas de pelo con la que camina: en movimiento no se distinguen. */
const CAPAS_ANDANDO = 0.58;
/** Tamaño de la mancha que descubre al ninja: con cursor, y al tocarlo con el dedo. */
const MANCHA = 0.13;
const SALPICA = 0.34;
/** Si nadie lo ha descubierto, a los tantos ms se asoma solo, una vez. */
const SE_ASOMA = 7000;
/** Toques seguidos al gato que abren el altar, y pausa máxima entre ellos. */
const TOQUES = 3;
const PAUSA_TOQUES = 1200;

/**
 * Gato con pelo que sigue el cursor y acompaña el recorrido: al cambiar de sección
 * sale caminando por la derecha y vuelve a entrar en la nueva. Se sienta en el
 * [data-gato] de cada segmento. El modelo sale de gato-src/gato.py.
 */
export default function Gato3D() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [fallo, setFallo] = useState(false);
  const navegar = useNavegar();
  const abrirAltar = useEffectEvent(() => navegar("/altar", "Altar"));

  useEffect(() => {
    const caja = ref.current;
    if (!caja) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false });
    } catch {
      amanecer();
      const id = setTimeout(() => setFallo(true));
      return () => clearTimeout(id);
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const lienzo = renderer.domElement;
    // Fijo sobre las secciones (y debajo del menú): así puede cruzar de una a otra.
    lienzo.className =
      "pointer-events-none fixed left-0 top-0 z-40 opacity-0 transition-opacity duration-1000";
    lienzo.setAttribute("aria-hidden", "true");
    document.body.appendChild(lienzo);
    // Se dibuja más grande y se reduce: los pelos finos quedan suaves.
    const calidad = crearCalidad(renderer, () => {
      amanecer();
      setFallo(true);
    });

    const escena = new THREE.Scene();
    const camara = new THREE.PerspectiveCamera(CAMPO, 1, 0.1, 50);
    const luz = iluminar(escena);
    const sombra = crearSombra(renderer, escena, 1.9);
    const sala = crearSala({
      sombra: sombra.uniformes,
      color: 0xb0452f,
      centro: new THREE.Vector2(0.1, 1.12),
      radio: new THREE.Vector2(1.62, 1.62),
      pared: 0.95,
      conPiso: true,
    });
    escena.add(sala.grupo);
    const foco = new THREE.Vector3(0, 1.05, 0);
    let recortar = () => {};
    const partes = crearPartes(renderer, escena, camara);
    /** Lo que se hace una vez por gato, antes de dibujar sus tajadas. */
    const preparar = () => {
      recortar();
      sombra.pintar(luz.direccion, foco);
      renderer.getDrawingBufferSize(VELO.uLienzo.value);
    };
    const pintar = () => {
      preparar();
      partes.completo();
    };
    const velo = crearVelo();
    const segmentos = [...document.querySelectorAll<HTMLElement>("[data-segmento]")];
    const rincones = segmentos.map((s) => s.querySelector<HTMLElement>("[data-gato]"));

    let vivo = true;
    let noche: Noche = null;
    let cuadro = 0;
    /** Sección en la que está el gato. */
    let actual = 0;
    let bordeDerecho = 3;
    const margen = { x: 0, y: 0 };

    /**
     * Encuadra el gato en el rincón de la sección actual. El lienzo es más ancho que
     * el rincón: llega al borde de la pantalla, por donde el gato entra y sale.
     */
    const encuadrar = () => {
      const rincon = rincones[actual];
      const w = rincon?.offsetWidth;
      const h = rincon?.offsetHeight;
      if (!rincon || !w || !h) return;
      const tan = Math.tan(THREE.MathUtils.degToRad(CAMPO / 2));
      const distancia = Math.max(ALTO_VISTA, (ANCHO_VISTA * h) / w) / 2 / tan;
      const unidad = h / (2 * tan * distancia); // píxeles por unidad del modelo
      const { left } = rincon.getBoundingClientRect();
      const derecha = Math.max(w, document.documentElement.clientWidth - left);
      margen.x = Math.ceil(Math.max(0, LARGO_GATO * unidad - w / 2));
      margen.y = Math.ceil(h * 0.08);
      const ancho = Math.ceil(derecha + margen.x);
      const alto = h + margen.y * 2;
      renderer.setSize(ancho, alto);
      calidad.nitidez();
      velo.medir(ancho, alto);
      partes.reiniciar();
      camara.aspect = w / h;
      camara.position.set(CENTRO.x, CENTRO.y + 0.35, distancia);
      camara.lookAt(CENTRO);
      camara.setViewOffset(w, h, -margen.x, -margen.y, ancho, alto);
      bordeDerecho = CENTRO.x + (derecha - w / 2) / unidad + LARGO_GATO;
    };

    /** Pega el lienzo al rincón, que puede moverse si la sección es más alta que la pantalla. */
    const ubicar = () => {
      const r = rincones[actual]?.getBoundingClientRect();
      if (r)
        lienzo.style.transform = `translate(${r.left - margen.x}px, ${r.top - margen.y}px)`;
    };

    const avanceDe = (i: number, nombre: string) =>
      Number(segmentos[i]?.style.getPropertyValue(nombre) || 0);
    /** La sección que ocupa más pantalla. */
    const dominante = () => {
      for (let i = segmentos.length - 1; i > 0; i--)
        if (avanceDe(i, "--llegada") > 0.5) return i;
      return 0;
    };
    /** Cuánto le falta (o ya le quitaron) a una sección para ocupar toda la pantalla. */
    const desvio = (i: number) =>
      Math.max(avanceDe(i, "--cubierta"), i ? 1 - avanceDe(i, "--llegada") : 0);
    const aLaVista = (i: number) => {
      const r = rincones[i]?.getBoundingClientRect();
      return !!r && r.top > -r.height && r.bottom < window.innerHeight + r.height * 0.3;
    };

    /** Si el puntero está sobre el gato y no sobre algo que ya se puede usar. */
    const sobreElGato = (e: MouseEvent, holgura = 1) => {
      if (!cabeza || lienzo.style.visibility === "hidden") return false;
      if ((e.target as Element).closest?.("a, button, input, textarea, label, nav")) return false;
      const r = rincones[actual]?.getBoundingClientRect();
      if (!r) return false;
      const alto = Math.min(r.height, (r.width * ALTO_VISTA) / ANCHO_VISTA);
      const x = (e.clientX - (r.left + r.width / 2)) / (alto * 0.26);
      const y = (e.clientY - (r.top + r.height / 2)) / (alto * 0.5);
      return x * x + y * y < holgura * holgura;
    };

    let ultimoScroll = -Infinity;
    const alDesplazar = () => {
      ultimoScroll = performance.now();
    };
    const desplazando = (ahora: number) => ahora - ultimoScroll < REPOSO;

    let alRedimensionar = () => {};
    const observador = new ResizeObserver(() => alRedimensionar());

    // A dónde mira, en el rango -1..1 desde la cabeza.
    const mira = { x: 0, y: 0 };
    let ultimoGesto = -Infinity;
    let cabeza: THREE.Object3D | undefined;
    const enPantalla = new THREE.Vector3();

    const alMover = (e: PointerEvent) => {
      if (!cabeza) return;
      const r = lienzo.getBoundingClientRect();
      cabeza.getWorldPosition(enPantalla).project(camara);
      const cx = r.left + ((enPantalla.x + 1) / 2) * r.width;
      const cy = r.top + ((1 - enPantalla.y) / 2) * r.height - r.height * 0.12;
      const alcance = Math.max(320, window.innerWidth * 0.4);
      mira.x = THREE.MathUtils.clamp((e.clientX - cx) / alcance, -1, 1);
      mira.y = THREE.MathUtils.clamp((e.clientY - cy) / (alcance * 0.75), -1, 1);
      ultimoGesto = performance.now();
    };

    /** El cursor sobre el lienzo del gato, para la mancha que descubre al ninja. */
    const dedo = { x: 0, y: 0, antesX: 0, antesY: 0, dentro: false, salpica: false };
    let descubierto = false;
    const alPasar = (e: PointerEvent) => {
      const dentro = sobreElGato(e, 1.35);
      const r = lienzo.getBoundingClientRect();
      dedo.x = e.clientX - r.left;
      dedo.y = e.clientY - r.top;
      // Al entrar no viene arrastrando la mancha desde donde salió
      if (!dedo.dentro) [dedo.antesX, dedo.antesY] = [dedo.x, dedo.y];
      if (dentro && e.type === "pointerdown") dedo.salpica = true;
      dedo.dentro = dentro;
      descubierto ||= dentro;
    };
    const alSoltar = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.type === "pointerleave") dedo.dentro = false;
    };

    let alTocar: (e: MouseEvent) => void = () => {};
    let senalado = false;
    const senalar = (e: MouseEvent) => {
      const sobre = sobreElGato(e);
      if (sobre === senalado) return;
      senalado = sobre;
      document.body.style.cursor = sobre ? "pointer" : "";
    };

    adelantar(renderer, escena, camara, sombra);
    new GLTFLoader().load(
      "/modelos/gato.glb",
      async ({ scene: gato }) => {
        if (!vivo) return;
        const cuerpo = vestirGato(gato, sombra);
        cabeza = cuerpo.cabeza;
        escena.add(gato);
        // Mientras la tarjeta gráfica termina de prepararse, la página responde
        await renderer.compileAsync(escena, camara);
        if (!vivo) return;
        const paseo = crearPaseo({ gato, ...cuerpo });
        partes.repartir(cuerpo.tajadas());
        recortar = () => cuerpo.visible(camara, paseo.estado === "quieto");
        let toques = 0;
        let ultimoToque = 0;
        alTocar = (e) => {
          if (!sobreElGato(e)) return;
          const ahora = performance.now();
          toques = ahora - ultimoToque < PAUSA_TOQUES ? toques + 1 : 1;
          ultimoToque = ahora;
          cuerpo.parpadear();
          if (toques < TOQUES) return;
          toques = 0;
          abrirAltar();
        };
        window.addEventListener("click", alTocar);
        window.addEventListener("mousemove", senalar, { passive: true });
        // Se dibuja una vez, aún invisible: así no se traba al aparecer.
        encuadrar();
        pintar();

        const llegar = (i: number, caminando: boolean) => {
          actual = i;
          encuadrar();
          ubicar();
          if (caminando) paseo.entrar(bordeDerecho);
          else {
            paseo.sentar();
            sala.uFuerza.value = 1;
          }
        };
        alRedimensionar = () => {
          encuadrar();
          paseo.ponerBorde(bordeDerecho);
          if (paseo.estado !== "fuera") ubicar();
          pintar();
        };
        rincones.forEach((r) => r && observador.observe(r));
        window.addEventListener("resize", alRedimensionar);
        const inicio = dominante();
        // En la portada ya está sentado; si la página abre en otra sección, entra.
        if (inicio === 0) {
          llegar(0, false);
          noche = crearNoche();
        } else amanecer();
        if (noche) {
          lienzo.style.transition = "none";
          luz.atenuar(0, 0);
          sala.uFuerza.value = 0;
        }
        lienzo.style.opacity = "1";

        if (reduce) {
          // Sin caminatas: aparece sentado en la sección que se está viendo.
          const quieto = () => {
            cuadro = requestAnimationFrame(quieto);
            const i = dominante();
            const visible = desvio(i) < 0.01 && !!rincones[i];
            lienzo.style.visibility = visible ? "visible" : "hidden";
            if (!visible) return;
            if (i !== actual || paseo.estado === "fuera") {
              llegar(i, false);
              pintar();
            }
            ubicar();
          };
          pintar();
          quieto();
          return;
        }

        const { damp } = THREE.MathUtils;
        const lampara = { x: 0, y: 0 };
        let antes = performance.now();
        let distraccion = 0;
        let poblado = 1;
        let frondoso = 1;
        let sentadoDesde = 0;
        const mover = () => {
          const ahora = performance.now();
          // Al ceder el turno va lento a propósito: eso no cuenta para la calidad
          if (!desplazando(ahora)) calidad.medir(ahora - antes);
          const dt = Math.min(0.1, (ahora - antes) / 1000);
          antes = ahora;
          paseo.avanzar(dt);
          if (noche || paseo.estado !== "quieto") sentadoDesde = 0;
          else sentadoDesde ||= ahora;
          // Caminando no se alcanza a ver cada pelo: lleva menos, y al sentarse los recupera.
          poblado = damp(poblado, calidad.pelos * (paseo.estado === "quieto" ? 1 : 0.6), 5, dt);
          frondoso = damp(frondoso, paseo.estado === "quieto" ? 1 : CAPAS_ANDANDO, 5, dt);
          cuerpo.poblar(poblado, frondoso);

          // Sin cursor (celular) o tras un rato quieto, mira alrededor.
          if (ahora - ultimoGesto > 5000 && ahora > distraccion) {
            mira.x = Math.random() * 1.6 - 0.9;
            mira.y = Math.random() * 0.8 - 0.3;
            distraccion = ahora + 1800 + Math.random() * 2600;
          }

          if (noche) Object.assign(mira, noche.mira);
          cuerpo.animar(ahora, dt, mira, paseo.rumbo, paseo.correr, noche?.parpados);
          if (noche) luz.atenuar(noche.roja, noche.blanca);
          // La lámpara sigue un poco al cursor, y el gato camina dentro de su sombra.
          lampara.x = damp(lampara.x, mira.x, 2, dt);
          lampara.y = damp(lampara.y, mira.y, 2, dt);
          luz.mover(lampara.x, lampara.y);
          foco.x = gato.position.x;
          // La pared se enciende cuando llega a sentarse y se apaga cuando se va.
          sala.uFuerza.value = damp(
            sala.uFuerza.value,
            cuerpo.uSentado.value,
            cuerpo.uSentado.value > sala.uFuerza.value ? 5 : 14,
            dt,
          );
          if (noche) sala.uFuerza.value = noche.roja * (0.35 + 0.65 * noche.blanca);
          if (!noche) {
            if (!descubierto && sentadoDesde && ahora - sentadoDesde > SE_ASOMA) {
              // Una gota en el pecho, para que se sepa que hay algo debajo
              descubierto = true;
              const r = rincones[actual]!;
              const [gx, gy] = [margen.x + r.offsetWidth * 0.5, margen.y + r.offsetHeight * 0.58];
              velo.verter(gx - 6, gy - 14, gx, gy, SALPICA * 0.5, 0.05);
            }
            if (dedo.dentro || dedo.salpica) {
              const radio = dedo.salpica ? SALPICA : MANCHA;
              velo.verter(dedo.antesX, dedo.antesY, dedo.x, dedo.y, radio, Math.max(dt, 0.016));
              dedo.salpica = false;
            }
            velo.avanzar(Math.min(dt, 0.05), ahora / 1000);
          }
          [dedo.antesX, dedo.antesY] = [dedo.x, dedo.y];
          preparar();
        };

        let vista = -1;
        let desde = 0;
        /** Si la sección ya llegó a quedar completa con el gato en ella. */
        let instalado = inicio === 0;
        let reloj = performance.now();
        const ciclo = () => {
          cuadro = requestAnimationFrame(ciclo);
          const ahora = performance.now();
          const r = noche && rincones[0]?.getBoundingClientRect();
          // La luz sale de donde está el gato
          if (r && !noche!.avanzar((ahora - reloj) / 1000, r.left + r.width / 2, r.top + r.height / 2)) {
            noche = null;
            luz.atenuar(1, 1);
          }
          const cuadroPrevio = reloj;
          reloj = ahora;
          const i = dominante();
          const falta = desvio(i);
          if (i !== vista) {
            vista = i;
            desde = performance.now();
          }
          if (i === actual && falta < 0.02) instalado = true;
          if (i !== actual || (instalado && falta > SE_VA)) paseo.salir();
          // No espera a que la sección termine de subir: llega con ella.
          if (
            paseo.estado === "fuera" &&
            falta < 0.45 &&
            performance.now() - desde > ESPERA &&
            aLaVista(i)
          ) {
            llegar(i, true);
            instalado = false;
          }
          if (paseo.estado !== "saliendo" && paseo.estado !== "fuera") ubicar();
          const visible =
            paseo.estado !== "fuera" && (paseo.estado !== "quieto" || aLaVista(actual));
          lienzo.style.visibility = visible ? "visible" : "hidden";
          if (visible) {
            const cede = desplazando(ahora);
            const toca = !cede || paseo.estado !== "quieto" || ahora - antes > CEDE;
            if (!partes.nuevo || toca) {
              const limite = paseo.estado === "quieto" ? FLUIDA : FLUIDA_ANDANDO;
              const van = partes.turno(ahora - cuadroPrevio, limite);
              if (van && calidad.lista()) {
                if (partes.nuevo) mover();
                partes.avanzar(van);
                calidad.enviar();
              }
            }
          } else antes = performance.now();
        };
        ciclo();
        window.addEventListener("pointermove", alMover, { passive: true });
        window.addEventListener("pointerdown", alMover, { passive: true });
        window.addEventListener("scroll", alDesplazar, { passive: true });
        window.addEventListener("pointermove", alPasar, { passive: true });
        window.addEventListener("pointerdown", alPasar, { passive: true });
        window.addEventListener("pointerup", alSoltar);
        window.addEventListener("pointercancel", alSoltar);
        document.documentElement.addEventListener("pointerleave", alSoltar);
      },
      undefined,
      () => {
        amanecer();
        if (vivo) setFallo(true);
      },
    );

    return () => {
      vivo = false;
      noche?.soltar();
      luz.atenuar(1, 1);
      cancelAnimationFrame(cuadro);
      observador.disconnect();
      window.removeEventListener("click", alTocar);
      window.removeEventListener("mousemove", senalar);
      document.body.style.cursor = "";
      window.removeEventListener("resize", alRedimensionar);
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerdown", alMover);
      window.removeEventListener("scroll", alDesplazar);
      window.removeEventListener("pointermove", alPasar);
      window.removeEventListener("pointerdown", alPasar);
      window.removeEventListener("pointerup", alSoltar);
      window.removeEventListener("pointercancel", alSoltar);
      document.documentElement.removeEventListener("pointerleave", alSoltar);
      escena.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      partes.soltar();
      sombra.soltar();
      velo.soltar();
      calidad.soltar();
      renderer.dispose();
      renderer.forceContextLoss();
      lienzo.remove();
    };
  }, [reduce]);

  if (fallo) {
    // Sin WebGL queda la foto de siempre.
    return (
      <div className="relative mx-auto aspect-square h-full overflow-hidden rounded-full md:landscape:mt-[12%] md:landscape:h-3/4">
        <Image
          src="/Foto_Perfil.jpg"
          alt="Foto de perfil de Jaime Esteban Huertas Leguizamo"
          fill
          sizes="40vw"
          className="object-cover"
        />
      </div>
    );
  }

  return (
    <div
      ref={ref}
      data-gato
      role="img"
      aria-label="Gato blanco y naranja que sigue el cursor con la mirada y te acompaña por la página"
      className="relative h-full w-full"
    />
  );
}
