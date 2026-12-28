import * as THREE from "three";
import { vestirGato } from "./gato";
import type { crearSombra } from "./sombra";

/** Los datos que trae cada parte en gato.glb y que cambian sus programas. */
const PARTES: Record<string, Record<string, number>> = {
  Cuerpo: { _pata: 1, _sentado: 3, _normal_sentado: 3, _luz_sentado: 3 },
  Cola: { _avance: 1, _peinado: 3, _sentado: 3 },
  Cabeza: {},
  Nariz: {},
};

/**
 * Manda a preparar los programas de la tarjeta gráfica mientras se descarga y se arma el
 * gato: viste uno de muestra, de un triángulo por parte, y con eso alcanza para compilarlos.
 */
export function adelantar(
  renderer: THREE.WebGLRenderer,
  escena: THREE.Scene,
  camara: THREE.Camera,
  sombra: ReturnType<typeof crearSombra>,
) {
  const gato = new THREE.Group();
  for (const [nombre, propios] of Object.entries(PARTES)) {
    const g = new THREE.BufferGeometry();
    const datos = { position: 3, _largo: 1, _piel: 1, _mancha: 1, _sombra: 1, ...propios };
    for (const [n, lado] of Object.entries(datos))
      g.setAttribute(
        n,
        new THREE.BufferAttribute(
          Float32Array.from({ length: 3 * lado }, (_, i) => (i % 4) / 4),
          lado,
        ),
      );
    g.setIndex([0, 1, 2]);
    const malla = new THREE.Mesh(g);
    malla.name = nombre;
    gato.add(malla);
  }
  for (const lado of [1, -1]) {
    const ojo = new THREE.Object3D();
    ojo.name = lado > 0 ? "OjoL" : "OjoR";
    ojo.position.x = lado;
    gato.add(ojo);
  }
  const siluetas = new THREE.Group();
  vestirGato(
    gato,
    {
      uniformes: sombra.uniformes,
      proyecta: (m, silueta) => siluetas.add(new THREE.Mesh(m.geometry, silueta)),
    },
    undefined,
    undefined,
    1e-4,
  );
  escena.add(gato);
  renderer.compile(escena, camara);
  escena.remove(gato);
  sombra.preparar(siluetas);
}
