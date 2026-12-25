"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

type LineasProps = {
  lineas: ReactNode[];
  as?: "h1" | "h2" | "p";
  className?: string;
  delay?: number;
};

/** Texto que entra línea por línea, subiendo desde detrás de una máscara. */
export default function Lineas({ lineas, as = "p", className, delay = 0 }: LineasProps) {
  const Etiqueta = motion[as];
  return (
    <Etiqueta
      className={className}
      initial="oculto"
      whileInView="visible"
      viewport={{ once: true, amount: 0.2 }}
      transition={{ staggerChildren: 0.09, delayChildren: delay }}
      variants={{ oculto: {}, visible: {} }}
    >
      {lineas.map((linea, i) => (
        // El padding deja sitio a tildes y descendentes dentro de la máscara.
        <span key={i} className="-my-[0.12em] block overflow-hidden py-[0.12em]">
          <motion.span
            className="block"
            variants={{
              oculto: { y: "125%" },
              visible: { y: "0%", transition: { duration: 1.1, ease: [0.16, 1, 0.3, 1] } },
            }}
          >
            {linea}
          </motion.span>{" "}
        </span>
      ))}
    </Etiqueta>
  );
}
