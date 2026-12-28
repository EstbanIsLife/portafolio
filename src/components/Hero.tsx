"use client";

import dynamic from "next/dynamic";
import { motion, useReducedMotion, type Variants } from "motion/react";
import { FaGithub, FaLinkedin, FaArrowDown, FaArrowRight } from "react-icons/fa";
import { Segmento } from "./Segmentos";
import Boton from "./Boton";
import NombreFisico from "./NombreFisico";
import RotatingRole from "./RotatingRole";

// Three.js pesa: se descarga aparte, sin frenar la portada.
const traerGato = () => import("./Gato3D");
const Gato3D = dynamic(traerGato, { ssr: false });
// En el navegador se pide de una vez, sin esperar a que React arme la página.
if (typeof window !== "undefined") void traerGato();

const container: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.12 } },
};

const item: Variants = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" } },
};

export default function Hero() {
  const reduce = useReducedMotion();

  return (
    <Segmento id="inicio" fondo="bg-black" className="justify-between gap-6">
      {/* En escritorio se sienta en la esquina; en celular va arriba del nombre. */}
      <div className="pointer-events-none -mx-5 h-[30svh] sm:-mx-8 md:landscape:mx-0 md:landscape:absolute md:landscape:bottom-0 md:landscape:right-0 md:landscape:h-[min(63svh,40vw)] md:landscape:w-[42vw]">
        <Gato3D />
      </div>

      <motion.div
        variants={container}
        initial="hidden"
        animate="show"
        className="relative flex flex-1 flex-col items-start justify-center gap-6"
      >
        {/* Brillo rojo pulsante detrás del nombre */}
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-1/4 h-1/2 rounded-full bg-accent/20 opacity-25 blur-3xl"
          animate={
            reduce ? undefined : { opacity: [0.25, 0.55, 0.25], scale: [1, 1.08, 1] }
          }
          transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
        />
        <div className="relative flex w-full flex-col gap-6">
          <motion.div
            variants={item}
            className="pointer-events-none relative flex flex-col gap-[2svh]"
          >
            <p className="apoyo">
              <RotatingRole />
            </p>
            <NombreFisico
              lineas={["Jaime Esteban", "Huertas", "Leguizamo"]}
              className="text-[min(12.6vw,22svh)]"
            />
          </motion.div>
        </div>
      </motion.div>

      <motion.div
        variants={container}
        initial="hidden"
        animate="show"
        className="relative flex flex-wrap items-center gap-x-10 gap-y-5 md:landscape:max-w-[58vw]"
      >
        <motion.div variants={item} className="flex flex-wrap gap-3 sm:gap-4">
          <Boton href="#contacto" icono={<FaArrowRight />}>
            Contáctame
          </Boton>
          <Boton href="/cv.pdf" download variante="borde" icono={<FaArrowDown />}>
            Descargar CV
          </Boton>
        </motion.div>
        <motion.div variants={item} className="flex gap-5 text-2xl text-muted">
          <a
            href="https://github.com/estbanislife"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Perfil de GitHub"
            className="transition-transform hover:-translate-y-0.5 hover:text-accent"
          >
            <FaGithub />
          </a>
          <a
            href="https://linkedin.com/in/esteban-huertas-dev"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Perfil de LinkedIn"
            className="transition-transform hover:-translate-y-0.5 hover:text-accent"
          >
            <FaLinkedin />
          </a>
        </motion.div>
      </motion.div>
    </Segmento>
  );
}
