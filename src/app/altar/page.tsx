import type { Metadata } from "next";
import Altar from "@/components/Altar";
import Navbar from "@/components/Navbar";

export const metadata: Metadata = {
  title: "El altar | Esteban Huertas",
  description: "Aquí el gato se encarga de los bugs.",
  // Es un secreto: se llega tocando al gato.
  robots: { index: false },
};

export default function PaginaAltar() {
  return (
    <>
      <Navbar />
      <Altar />
    </>
  );
}
