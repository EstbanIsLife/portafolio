"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MotionConfig, animate, useReducedMotion } from "motion/react";

type Navegar = (href: string, rotulo: string) => void;

const TransicionContext = createContext<Navegar>(() => {});

const CURVA = [0.76, 0, 0.24, 1] as const;
/** Si la página nueva no llega en este tiempo, el velo se levanta igual. */
const ESPERA_MAXIMA = 5000;

/** Velo que sube, tapa la página, muestra a dónde vas y sigue de largo. */
export function TransicionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const velo = useRef<HTMLDivElement>(null);
  const ocupado = useRef(false);
  const cubierto = useRef(false);
  const temporizador = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [rotulo, setRotulo] = useState("");

  const levantar = useCallback(async () => {
    if (!cubierto.current || !velo.current) return;
    cubierto.current = false;
    clearTimeout(temporizador.current);
    await animate(
      velo.current,
      { y: ["0%", "-100%"] },
      { duration: 0.7, ease: CURVA, delay: 0.15 },
    );
    if (velo.current) velo.current.style.visibility = "hidden";
    ocupado.current = false;
  }, []);

  useEffect(() => {
    void levantar();
  }, [pathname, levantar]);

  const navegar = useCallback<Navegar>(
    async (href, texto) => {
      if (ocupado.current) return;
      const mismaPagina = href.split("#")[0] === pathname;
      if (reduce || mismaPagina || !velo.current) {
        router.push(href);
        return;
      }
      ocupado.current = true;
      setRotulo(texto);
      velo.current.style.visibility = "visible";
      await animate(
        velo.current,
        { y: ["100%", "0%"] },
        { duration: 0.55, ease: CURVA },
      );
      cubierto.current = true;
      temporizador.current = setTimeout(levantar, ESPERA_MAXIMA);
      router.push(href);
    },
    [levantar, pathname, reduce, router],
  );

  return (
    <MotionConfig reducedMotion="user">
      <TransicionContext value={navegar}>
        {children}
        <div
          ref={velo}
          aria-hidden
          style={{ transform: "translateY(100%)", visibility: "hidden" }}
          className="fixed inset-0 z-[100] flex items-end bg-accent p-5 text-black sm:p-8"
        >
          {/* Los nombres largos se achican para caber en una línea */}
          <span
            className="titular whitespace-nowrap"
            style={{ fontSize: `min(max(3.5rem, 17vw), 17rem, ${150 / Math.max(1, rotulo.length)}vw)` }}
          >
            {rotulo}
          </span>
        </div>
      </TransicionContext>
    </MotionConfig>
  );
}

/** Navega con el velo desde código. */
export const useNavegar = () => useContext(TransicionContext);

type EnlaceProps = {
  href: string;
  /** Texto gigante que aparece en el velo. */
  rotulo: string;
  className?: string;
  children: ReactNode;
};

/** Enlace interno que navega con el velo (Ctrl+clic sigue abriendo pestaña). */
export function EnlaceTransicion({ href, rotulo, className, children }: EnlaceProps) {
  const navegar = useContext(TransicionContext);
  return (
    <Link
      href={href}
      className={className}
      onNavigate={(e) => {
        e.preventDefault();
        navegar(href, rotulo);
      }}
    >
      {children}
    </Link>
  );
}
