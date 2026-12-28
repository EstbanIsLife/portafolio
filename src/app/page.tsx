import ScrollProgress from "@/components/ScrollProgress";
import Navbar from "@/components/Navbar";
import { Segmentos } from "@/components/Segmentos";
import Hero from "@/components/Hero";
import About from "@/components/About";
import Skills from "@/components/Skills";
import Projects from "@/components/Projects";
import Contact from "@/components/Contact";
import InlineScript from "@/components/InlineScript";
import { guionNoche } from "@/components/gato/noche";

export default function Home() {
  return (
    <>
      <InlineScript html={guionNoche} />
      {/* El gato es lo primero que se ve: su modelo se pide de una vez */}
      <link rel="preload" href="/modelos/gato.glb" as="fetch" crossOrigin="anonymous" />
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
