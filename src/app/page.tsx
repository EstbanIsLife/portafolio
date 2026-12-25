import ScrollProgress from "@/components/ScrollProgress";
import Navbar from "@/components/Navbar";
import { Segmentos } from "@/components/Segmentos";
import Hero from "@/components/Hero";
import About from "@/components/About";
import Skills from "@/components/Skills";
import Projects from "@/components/Projects";
import Contact from "@/components/Contact";

export default function Home() {
  return (
    <>
      <ScrollProgress />
      <Navbar />
      <Segmentos>
        <Hero />
        <About />
        <Skills />
        <Projects />
        <Contact />
      </Segmentos>
    </>
  );
}
