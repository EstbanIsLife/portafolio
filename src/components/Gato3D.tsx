"use client";

import { useEffect, useEffectEvent } from "react";
import { useReducedMotion } from "motion/react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import { cuenta, type Ajustes } from "./gato/ajustes";
import { crearCalidad } from "./gato/calidad";
import { crearDirecto } from "./gato/directo";
import { iluminar, vestirGato } from "./gato/gato";
import { giroDe, GRABANDO, VAIVEN, type Toma } from "./gato/grabado";
import { amanecer, crearNoche, type Noche } from "./gato/noche";
import { adelantar } from "./gato/muestra";
import { crearPaseo } from "./gato/paseo";
import {
  CAMPO,
  crearMirada,
  crearRelevo,
  crearSitio,
  crearToques,
  encuadrarEn,
  SE_VA,
  sobreElGato,
} from "./gato/sitio";
import { crearSala, crearSombra } from "./gato/sombra";
import { crearVelo, VELO } from "./gato/velo";
import { useNavegar } from "./Transicion";

/** Lo que ocupa el gato a cada lado cuando camina, con la cola. */
const LARGO_GATO = 1.5;
/** Milisegundos que manda una sección antes de que entre: si solo va de paso, no se asoma. */
const ESPERA = 130;
/** Tamaño de la mancha que descubre al ninja: con cursor, y al tocarlo con el dedo. */
const MANCHA = 0.13;
const SALPICA = 0.34;
/** Si nadie lo ha descubierto, a los tantos ms se asoma solo, una vez. */
const SE_ASOMA = 7000;
/** Parte de los pelos sueltos en cada nivel del menú de gráficos. */
const PELO = [0.45, 0.72, 1];

type Props = {
  ajustes: Ajustes;
  /** Se llama si este equipo no alcanza a dibujarlo con fluidez. Sin él, se dibuja igual. */
  alIrLento?: () => void;
  alFallar: () => void;
};

/**
 * El gato de la versión Máxima: con pelo de verdad, sigue el cursor y acompaña el recorrido. Al
 * cambiar de sección sale caminando por la derecha y vuelve a entrar en la nueva. Se sienta en
 * el [data-gato] de cada segmento. El modelo sale de gato-src/gato.py.
 */
export default function Gato3D({ ajustes, alIrLento, alFallar }: Props) {
  const reduce = useReducedMotion();
  const navegar = useNavegar();
  const abrirAltar = useEffectEvent(() => navegar("/altar", "Altar"));
  const fallar = useEffectEvent(alFallar);
  const irLento = useEffectEvent(() => alIrLento?.());
  const vigilar = !!alIrLento;
  const { nitidez, pelo, sombras, ninja, caminata } = ajustes;

  useEffect(() => {
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      amanecer();
      const id = setTimeout(() => fallar());
      return () => clearTimeout(id);
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const lienzo = renderer.domElement;
    // Fijo sobre las secciones (y debajo del menú): así puede cruzar de una a otra.
    lienzo.className =
      "pointer-events-none fixed left-0 top-0 z-40 opacity-0 transition-opacity duration-1000";
    lienzo.setAttribute("aria-hidden", "true");
    document.body.appendChild(lienzo);
    const calidad = crearCalidad(
      renderer,
      () => {
        amanecer();
        fallar();
      },
      { nitidez, fija: !vigilar, alIrLento: vigilar ? () => irLento() : undefined },
    );

    const escena = new THREE.Scene();
    const camara = new THREE.PerspectiveCamera(CAMPO, 1, 0.1, 50);
    const luz = iluminar(escena);
    const sombra = crearSombra(renderer, escena, 1.9);
    if (!sombras) sombra.apagar();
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
    const velo = ninja ? crearVelo() : undefined;
    const sitio = crearSitio();
    const { rincones, dominante, desvio, aLaVista } = sitio;

    let vivo = true;
    let noche: Noche = null;
    let cuadro = 0;
    /** Sección en la que está el gato. */
    let actual = 0;
    let bordeDerecho = 3;
    let margen = { x: 0, y: 0 };
    /** Tamaño del lienzo, en puntos de la página. */
    const medida = new THREE.Vector2();
    let pintar = () => {};
    const limpiezas: (() => void)[] = [];

    /**
     * Encuadra el gato en el rincón de la sección actual. El lienzo es más ancho que
     * el rincón: llega al borde de la pantalla, por donde el gato entra y sale.
     */
    const encuadrar = () => {
      const rincon = rincones[actual];
      const e = rincon && encuadrarEn(camara, rincon, LARGO_GATO, true);
      if (!e) return;
      margen = e.margen;
      medida.set(e.ancho, e.alto);
      renderer.setSize(e.ancho, e.alto);
      calidad.nitidez();
      velo?.medir(e.ancho, e.alto);
      bordeDerecho = e.borde + LARGO_GATO;
    };
    /** Pega el lienzo al rincón, que puede moverse si la sección es más alta que la pantalla. */
    const ubicar = () => {
      const r = rincones[actual]?.getBoundingClientRect();
      if (r) lienzo.style.transform = `translate(${r.left - margen.x}px, ${r.top - margen.y}px)`;
    };

    /** El cursor sobre el lienzo del gato, para la mancha que descubre al ninja. */
    const dedo = { x: 0, y: 0, antesX: 0, antesY: 0, dentro: false, salpica: false };
    let descubierto = false;
    const aLaMano = () => lienzo.style.visibility !== "hidden" && lienzo.style.opacity !== "0";
    const alPasar = (e: PointerEvent) => {
      const dentro = aLaMano() && sobreElGato(e, rincones[actual], 1.35);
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

    adelantar(renderer, escena, camara, sombra);
    new GLTFLoader().load(
      "/modelos/gato.glb",
      async ({ scene: gato }) => {
        if (!vivo) return;
        const cuerpo = vestirGato(gato, sombra, undefined, undefined, PELO[pelo]);
        escena.add(gato);
        const paseo = crearPaseo(cuerpo);
        const directo = crearDirecto({ renderer, escena, cuerpo, sala: sala.grupo });
        limpiezas.push(directo.soltar);
        pintar = () => {
          foco.x = gato.position.x;
          escena.updateMatrixWorld();
          cuerpo.poblar(calidad.pelos);
          cuerpo.visible(camara, paseo.estado === "quieto");
          if (sombras) sombra.pintar(luz.direccion, foco);
          VELO.uNinja.value = VELO.uActivo.value;
          const { densidad } = calidad;
          directo.dibujar(camara, Math.floor(medida.x * densidad), Math.floor(medida.y * densidad));
          cuenta.gato++;
        };
        // Mientras la tarjeta gráfica termina de prepararse, la página responde
        await renderer.compileAsync(escena, camara);
        if (!vivo) return;
        limpiezas.push(
          crearToques(
            (e) => aLaMano() && sobreElGato(e, rincones[actual]),
            cuerpo.parpadear,
            () => abrirAltar(),
          ),
        );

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

        if (GRABANDO) {
          llegar(0, false);
          lienzo.style.display = "none";
          const cuerpoSolo = gato.getObjectByName("Cuerpo")!;
          /** Lo llama gato-src/grabar.mjs: mirada (-1..1), punto del ciclo (0..1) y recuadro. */
          const tomar = (
            cual: number,
            x: number,
            y: number,
            fase: number,
            toma: Toma,
            px: number,
          ) => {
            // Con el ciclo en -1, el cuerpo sin la cola
            gato.getObjectByName("Cola")!.visible = fase >= 0;
            cuerpo.cabeza.rotation.copy(giroDe(x, y));
            cuerpoSolo.rotation.set(0, 0, 0);
            cuerpoSolo.scale.set(1, 1, 1);
            cuerpo.moldes[0].uTiempo.value = (Math.max(0, fase) * Math.PI * 2) / VAIVEN;
            luz.mover(x, y);
            escena.updateMatrixWorld();
            cuerpo.poblar(1);
            cuerpo.visible(camara, true);
            // A la cabeza solo le hace sombra ella misma
            sombra.pintar(luz.direccion, foco, cual, cual ? 2 : -1);
            return directo.fotografiar(cual, toma, px);
          };
          Object.assign(window, { tomar });
          return;
        }

        const alRedimensionar = () => {
          encuadrar();
          paseo.ponerBorde(bordeDerecho);
          if (paseo.estado !== "fuera") ubicar();
          pintar();
        };
        const observador = new ResizeObserver(alRedimensionar);
        window.addEventListener("resize", alRedimensionar);
        limpiezas.push(() => {
          observador.disconnect();
          window.removeEventListener("resize", alRedimensionar);
        });

        const inicio = dominante();
        // En la portada ya está sentado; si la página abre en otra sección, entra.
        if (inicio === 0) {
          llegar(0, false);
          if (reduce) amanecer();
          else noche = crearNoche();
        } else {
          amanecer();
          if (caminata) encuadrar();
          else llegar(inicio, false);
        }
        if (noche) {
          lienzo.style.transition = "none";
          luz.atenuar(0, 0);
          sala.uFuerza.value = 0;
        }
        // Se dibuja una vez, aún invisible: así no se traba al aparecer.
        pintar();
        lienzo.style.opacity = "1";
        rincones.forEach((r) => r && observador.observe(r));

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
          quieto();
          return;
        }

        const mirada = crearMirada(lienzo, camara, cuerpo.cabeza);
        limpiezas.push(mirada.soltar);
        const { mira } = mirada;
        const { damp } = THREE.MathUtils;
        const lampara = { x: 0, y: 0 };
        let antes = performance.now();
        let liquido = 0;
        let sentadoDesde = 0;

        /** La mancha que descubre al ninja. */
        const manchar = (ahora: number, dt: number) => {
          if (!velo) return;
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
          // El líquido se calcula cada dos cuadros: a la vista es igual
          liquido += dt;
          if (liquido > 0.03) {
            velo.avanzar(Math.min(liquido, 0.05), ahora / 1000);
            liquido = 0;
          }
        };

        const mover = () => {
          const ahora = performance.now();
          if (calidad.medir(ahora - antes)) encuadrar();
          const dt = Math.min(0.1, (ahora - antes) / 1000);
          antes = ahora;
          paseo.avanzar(dt);
          if (noche || paseo.estado !== "quieto") sentadoDesde = 0;
          else sentadoDesde ||= ahora;
          mirada.avanzar(ahora);
          if (noche) Object.assign(mira, noche.mira);
          cuerpo.animar(ahora, dt, mira, paseo.rumbo, paseo.correr, noche?.parpados);
          if (noche) luz.atenuar(noche.roja, noche.blanca);
          // La lámpara sigue un poco al cursor, y el gato camina dentro de su sombra.
          lampara.x = damp(lampara.x, mira.x, 2, dt);
          lampara.y = damp(lampara.y, mira.y, 2, dt);
          luz.mover(lampara.x, lampara.y);
          // La pared se enciende cuando llega a sentarse y se apaga cuando se va.
          sala.uFuerza.value = noche
            ? noche.roja * (0.35 + 0.65 * noche.blanca)
            : damp(
                sala.uFuerza.value,
                cuerpo.uSentado.value,
                cuerpo.uSentado.value > sala.uFuerza.value ? 5 : 14,
                dt,
              );
          if (!noche) manchar(ahora, dt);
          [dedo.antesX, dedo.antesY] = [dedo.x, dedo.y];
        };

        let vista = -1;
        let desde = 0;
        /** Si la sección ya llegó a quedar completa con el gato en ella. */
        let instalado = inicio === 0;
        /** Se va y entra caminando. Devuelve si hay algo que dibujar. */
        const caminar = (ahora: number) => {
          const i = dominante();
          const falta = desvio(i);
          if (i !== vista) {
            vista = i;
            desde = ahora;
          }
          if (i === actual && falta < 0.02) instalado = true;
          if (i !== actual || (instalado && falta > SE_VA)) paseo.salir();
          // No espera a que la sección termine de subir: llega con ella.
          if (paseo.estado === "fuera" && falta < 0.45 && ahora - desde > ESPERA && aLaVista(i)) {
            llegar(i, true);
            instalado = false;
          }
          if (paseo.estado !== "saliendo" && paseo.estado !== "fuera") ubicar();
          return paseo.estado !== "fuera" && (paseo.estado !== "quieto" || aLaVista(actual));
        };
        const relevar = caminata
          ? undefined
          : crearRelevo(lienzo, sitio, (i) => llegar(i, false), actual);
        if (caminata && inicio) paseo.esconder();

        let reloj = performance.now();
        const ciclo = () => {
          cuadro = requestAnimationFrame(ciclo);
          const ahora = performance.now();
          const r = noche && rincones[0]?.getBoundingClientRect();
          // La luz sale de donde está el gato
          if (
            r &&
            !noche!.avanzar((ahora - reloj) / 1000, r.left + r.width / 2, r.top + r.height / 2)
          ) {
            noche = null;
            luz.atenuar(1, 1);
          }
          reloj = ahora;
          const visible = relevar && !noche ? relevar(ahora) : caminata ? caminar(ahora) : true;
          if (!caminata) ubicar();
          lienzo.style.visibility = visible ? "visible" : "hidden";
          if (!visible) antes = ahora;
          else if (calidad.lista()) {
            mover();
            pintar();
            calidad.enviar();
          }
        };
        ciclo();
        if (!velo) return;
        const opciones = { passive: true };
        window.addEventListener("pointermove", alPasar, opciones);
        window.addEventListener("pointerdown", alPasar, opciones);
        window.addEventListener("pointerup", alSoltar);
        window.addEventListener("pointercancel", alSoltar);
        document.documentElement.addEventListener("pointerleave", alSoltar);
      },
      undefined,
      () => {
        amanecer();
        if (vivo) fallar();
      },
    );

    return () => {
      vivo = false;
      noche?.soltar();
      luz.atenuar(1, 1);
      cancelAnimationFrame(cuadro);
      limpiezas.forEach((f) => f());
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
      sombra.soltar();
      velo?.soltar();
      calidad.soltar();
      renderer.dispose();
      renderer.forceContextLoss();
      lienzo.remove();
    };
  }, [reduce, nitidez, pelo, sombras, ninja, caminata, vigilar]);

  return null;
}
