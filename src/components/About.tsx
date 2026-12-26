import Lineas from "./Lineas";
import Reveal from "./Reveal";
import { Rincon, Segmento } from "./Segmentos";
import { EnlaceTransicion } from "./Transicion";

export default function About() {
  return (
    <Segmento id="sobre-mi" fondo="bg-surface" className="justify-center">
      <p className="apoyo mb-5 text-accent-text">(Sobre mí)</p>
      <Lineas
        as="h2"
        className="titular text-[min(9.6vw,17svh)]"
        lineas={["Me apasiona", "el desarrollo y", "la programación."]}
      />
      <Reveal className="mt-[5svh] flex flex-col gap-6 md:portrait:ml-[33%]">
        <p className="apoyo max-w-[34em]">
          Soy un desarrollador comprometido con crear soluciones tecnológicas
          innovadoras y de calidad, siempre aprendiendo las herramientas que mueven
          la industria hoy.
        </p>
        <EnlaceTransicion
          href="/perfil"
          rotulo="Perfil"
          className="apoyo self-start border-b border-accent pb-1 transition-colors hover:text-accent-text"
        >
          Conocer más →
        </EnlaceTransicion>
      </Reveal>
      <Rincon className="bottom-0 right-0 h-[19svh] w-[46vw] md:landscape:h-[29svh] md:landscape:w-[32vw]" />
    </Segmento>
  );
}
