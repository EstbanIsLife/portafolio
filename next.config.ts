import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Oculta el logo de Next que tapaba contenido al desarrollar (los errores sí se ven).
  devIndicators: false,
  // Sirve la versión clásica (vanilla) alojada en public/classic bajo /classic.
  async rewrites() {
    return [{ source: "/classic", destination: "/classic/index.html" }];
  },
};

export default nextConfig;
