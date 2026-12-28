import type { ReactNode } from "react";
import Magnetic from "./Magnetic";
import { EnlaceTransicion } from "./Transicion";

type BotonProps = {
  /** Sin href se comporta como botón de enviar formulario. */
  href?: string;
  /** Con onClick es un botón normal. */
  onClick?: () => void;
  /** Página interna: navega con el velo, que muestra este texto. */
  rotulo?: string;
  icono: ReactNode;
  variante?: "lleno" | "borde";
  download?: boolean;
  /** Abre en otra pestaña. */
  externo?: boolean;
  children: string;
};

const variantes = {
  lleno: {
    base: "bg-accent hover:text-black",
    relleno: "bg-foreground",
    icono: "bg-black text-white",
  },
  borde: {
    base: "ring-2 ring-inset ring-foreground/30 hover:ring-accent",
    relleno: "bg-accent",
    icono: "bg-foreground text-black",
  },
};

/** Botón píldora: el color sube desde abajo y el ícono entra rodando. */
export default function Boton({
  href,
  onClick,
  rotulo,
  icono,
  variante = "lleno",
  download,
  externo,
  children,
}: BotonProps) {
  const v = variantes[variante];
  const clases = `group relative cursor-pointer inline-flex items-center gap-3 overflow-hidden rounded-full py-1.5 pl-5 pr-1.5 text-sm font-bold uppercase tracking-tight text-white outline-offset-4 transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-foreground sm:gap-5 sm:py-2 sm:pl-7 sm:pr-2 sm:text-lg ${v.base}`;
  const contenido = (
    <>
      <span
        aria-hidden
        className={`absolute inset-x-0 -bottom-px top-0 origin-bottom scale-y-0 rounded-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-y-100 ${v.relleno}`}
      />
      <span className="relative">{children}</span>
      <span
        aria-hidden
        className={`relative size-8 overflow-hidden rounded-full text-xs sm:size-11 sm:text-base ${v.icono}`}
      >
        <span className="absolute inset-0 grid place-items-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-y-full">
          {icono}
        </span>
        <span className="absolute inset-0 grid -translate-y-full place-items-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-y-0">
          {icono}
        </span>
      </span>
    </>
  );

  return (
    <Magnetic>
      {href && rotulo ? (
        <EnlaceTransicion href={href} rotulo={rotulo} className={clases}>
          {contenido}
        </EnlaceTransicion>
      ) : href ? (
        <a
          href={href}
          download={download}
          className={clases}
          {...(externo && { target: "_blank", rel: "noopener noreferrer" })}
        >
          {contenido}
        </a>
      ) : (
        <button type={onClick ? "button" : "submit"} onClick={onClick} className={clases}>
          {contenido}
        </button>
      )}
    </Magnetic>
  );
}
