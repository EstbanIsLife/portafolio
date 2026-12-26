import Lineas from "./Lineas";
import Reveal from "./Reveal";
import { Rincon, Segmento } from "./Segmentos";
import {
  FaHtml5,
  FaCss3Alt,
  FaJs,
  FaReact,
  FaPython,
  FaGitAlt,
  FaDatabase,
} from "react-icons/fa";
import { SiTypescript, SiNextdotjs, SiTailwindcss } from "react-icons/si";
import type { IconType } from "react-icons";

const skills: { name: string; Icon: IconType }[] = [
  { name: "HTML5", Icon: FaHtml5 },
  { name: "CSS3", Icon: FaCss3Alt },
  { name: "JavaScript", Icon: FaJs },
  { name: "TypeScript", Icon: SiTypescript },
  { name: "React", Icon: FaReact },
  { name: "Next.js", Icon: SiNextdotjs },
  { name: "Tailwind CSS", Icon: SiTailwindcss },
  { name: "Python", Icon: FaPython },
  { name: "Git", Icon: FaGitAlt },
  { name: "SQL", Icon: FaDatabase },
];

export default function Skills() {
  return (
    <Segmento id="habilidades" className="justify-center">
      <p className="apoyo mb-5 text-accent-text">(Con qué trabajo)</p>
      <Lineas as="h2" className="titular text-[min(12.6vw,20svh)]" lineas={["Habilidades"]} />
      <Reveal className="mt-[5svh]">
        <ul className="flex flex-wrap gap-x-[4vw] md:landscape:max-w-[60vw] gap-y-[2svh]">
          {skills.map(({ name, Icon }) => (
            <li
              key={name}
              className="flex items-center gap-[0.35em] text-[clamp(1.35rem,min(4.2vw,7svh),4.5rem)] font-semibold leading-tight tracking-tight text-muted transition-colors hover:text-foreground"
            >
              <Icon className="text-[0.7em] text-accent" aria-hidden />
              {name}
            </li>
          ))}
        </ul>
      </Reveal>
      <Rincon className="bottom-0 right-0 h-[24svh] w-[60vw] md:landscape:h-[56svh] md:landscape:w-[36vw]" />
    </Segmento>
  );
}
