"use client";

import Image from "next/image";
import { motion, useReducedMotion, type Variants } from "motion/react";
import { FaGithub, FaLinkedin, FaArrowDown, FaArrowRight } from "react-icons/fa";
import { Segmento } from "./Segmentos";
import Boton from "./Boton";
import NombreFisico from "./NombreFisico";
import RotatingRole from "./RotatingRole";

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
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.2, ease: "easeOut" }}
            className="self-center md:absolute md:bottom-0 md:right-0"
          >
            <div className="flip-card size-[min(56vw,30svh)] md:size-[min(23vw,41svh)] cursor-pointer">
              <div className="flip-card-inner shadow-[0_0_0_3px_var(--color-accent-dim),var(--shadow-glow)]">
                <div className="flip-face">
                  <Image
                    src="/Foto_Perfil.jpg"
                    alt="Foto de perfil de Jaime Esteban Huertas Leguizamo"
                    fill
                    sizes="(min-width: 768px) 23vw, 56vw"
                    className="object-cover"
                    priority
                  />
                </div>
                <div className="flip-face flip-back">
                  <Image
                    src="/imagen.jpg"
                    alt="Easter egg: gato programador"
                    fill
                    sizes="(min-width: 768px) 23vw, 56vw"
                    className="object-cover"
                  />
                </div>
              </div>
            </div>
          </motion.div>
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
        className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5"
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
