"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { FaSlidersH, FaTimes } from "react-icons/fa";
import {
  cambiar,
  cuenta,
  DE_FABRICA,
  useAjustes,
  useSinGrafica,
  useVersion,
  type Ajustes,
  type Modo,
  type Nivel,
} from "./gato/ajustes";

const MODOS: [Modo, string][] = [
  ["auto", "Automático"],
  ["lite", "Lite"],
  ["maxima", "Máxima"],
];
const NIVELES = (nombres: [string, string, string]) =>
  nombres.map((n, i) => [i as Nivel, n] as [Nivel, string]);

/** Opciones en fila de las que se escoge una. */
function Opciones<T extends string | number>({
  nombre,
  valor,
  opciones,
  alElegir,
}: {
  nombre: string;
  valor: T;
  opciones: [T, string][];
  alElegir: (v: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={nombre}
      className="flex rounded-full bg-surface p-1 ring-1 ring-accent-dim"
    >
      {opciones.map(([v, texto]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={v === valor}
          onClick={() => alElegir(v)}
          className={`min-h-9 flex-1 cursor-pointer rounded-full px-3 uppercase transition-colors focus-visible:outline-2 focus-visible:outline-foreground ${
            v === valor ? "bg-accent text-white" : "text-muted hover:text-foreground"
          }`}
        >
          {texto}
        </button>
      ))}
    </div>
  );
}

function Interruptor({ clave, children }: { clave: keyof Ajustes; children: ReactNode }) {
  const si = !!useAjustes()[clave];
  return (
    <button
      type="button"
      role="switch"
      aria-checked={si}
      onClick={() => cambiar({ [clave]: !si })}
      className="flex min-h-10 w-full cursor-pointer items-center justify-between gap-4 text-left uppercase transition-colors hover:text-accent-text focus-visible:outline-2 focus-visible:outline-foreground"
    >
      {children}
      <span
        aria-hidden
        className={`h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors ${si ? "bg-accent" : "bg-line"}`}
      >
        <span
          className={`block size-5 rounded-full bg-foreground transition-transform ${si ? "translate-x-5" : ""}`}
        />
      </span>
    </button>
  );
}

/** Cuadros por segundo de la página y del gato, en la orilla de abajo. */
export function Contador() {
  const { contador } = useAjustes();
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!contador) return;
    let id = 0;
    let pagina = 0;
    let desde = performance.now();
    let gato = cuenta.gato;
    const contar = () => {
      id = requestAnimationFrame(contar);
      pagina++;
      const pasaron = performance.now() - desde;
      if (pasaron < 1000) return;
      const por = (n: number) => Math.round((n * 1000) / pasaron);
      if (ref.current)
        ref.current.textContent = `Página ${por(pagina)} · Gato ${por(cuenta.gato - gato)} fps`;
      pagina = 0;
      gato = cuenta.gato;
      desde = performance.now();
    };
    contar();
    return () => cancelAnimationFrame(id);
  }, [contador]);
  if (!contador) return null;
  return (
    <p
      ref={ref}
      className="pointer-events-none fixed bottom-1 left-5 z-50 text-xs font-bold uppercase tabular-nums tracking-tight text-accent-text sm:left-8"
    >
      Midiendo
    </p>
  );
}

/** Botón de la barra que abre el menú de gráficos. */
export default function Graficos({
  abierto,
  abrir,
}: {
  abierto: boolean;
  abrir: (si: boolean) => void;
}) {
  const ajustes = useAjustes();
  const version = useVersion();
  const sinGrafica = useSinGrafica();
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const alTocar = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) abrir(false);
    };
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      abrir(false);
      boton.current?.focus();
    };
    window.addEventListener("pointerdown", alTocar);
    window.addEventListener("keydown", alTeclear);
    return () => {
      window.removeEventListener("pointerdown", alTocar);
      window.removeEventListener("keydown", alTeclear);
    };
  }, [abierto, abrir]);

  const { modo } = ajustes;
  const explica = sinGrafica
    ? "Este navegador tiene apagada la aceleración gráfica: el gato va en su versión más sencilla. Se activa en la configuración del navegador, en Sistema."
    : modo === "auto"
      ? `Para este equipo escogió ${version === "lite" ? "Lite" : "Máxima"}.`
      : modo === "lite"
        ? "El gato va grabado: fluido en cualquier equipo."
        : "El gato se dibuja en vivo, pelo por pelo. Pide una buena tarjeta gráfica.";

  return (
    <div ref={caja} className="flex">
      <button
        ref={boton}
        type="button"
        aria-label="Gráficos"
        aria-expanded={abierto}
        aria-controls="graficos"
        onClick={() => abrir(!abierto)}
        className={`-m-3 cursor-pointer p-3 transition-colors hover:text-accent-text focus-visible:outline-2 focus-visible:outline-foreground ${
          abierto ? "text-accent-text" : "text-muted"
        }`}
      >
        {abierto ? <FaTimes aria-hidden /> : <FaSlidersH aria-hidden />}
      </button>
      <AnimatePresence>
        {abierto && (
          <motion.div
            id="graficos"
            role="dialog"
            aria-label="Gráficos"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="absolute inset-x-3 top-full mt-3 flex max-h-[calc(100svh-6rem)] flex-col gap-4 overflow-y-auto overscroll-contain rounded-3xl bg-black p-5 ring-1 ring-accent-dim sm:left-auto sm:right-8 sm:w-[25rem] sm:p-6"
          >
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-foreground">Gráficos</h2>
              <button
                type="button"
                onClick={() => cambiar(DE_FABRICA)}
                className="cursor-pointer uppercase text-muted transition-colors hover:text-accent-text"
              >
                Restablecer
              </button>
            </div>
            <Opciones
              nombre="Versión"
              valor={modo}
              opciones={MODOS}
              alElegir={(v) => cambiar({ modo: v })}
            />
            <p className="normal-case text-muted">{explica}</p>
            {version === "maxima" && (
              <>
                <div className="flex flex-col gap-2">
                  <span>Nitidez</span>
                  <Opciones
                    nombre="Nitidez"
                    valor={ajustes.nitidez}
                    opciones={NIVELES(["Normal", "Alta", "Ultra"])}
                    alElegir={(nitidez) => cambiar({ nitidez })}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <span>Pelo</span>
                  <Opciones
                    nombre="Pelo"
                    valor={ajustes.pelo}
                    opciones={NIVELES(["Medio", "Alto", "Completo"])}
                    alElegir={(pelo) => cambiar({ pelo })}
                  />
                </div>
                <div>
                  <Interruptor clave="sombras">Sombras</Interruptor>
                  <Interruptor clave="ninja">Gato ninja</Interruptor>
                  <Interruptor clave="caminata">Caminar entre secciones</Interruptor>
                  <Interruptor clave="entrada">Entrada a oscuras</Interruptor>
                </div>
              </>
            )}
            <div className="border-t border-line pt-2">
              <Interruptor clave="contador">Cuadros por segundo</Interruptor>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
