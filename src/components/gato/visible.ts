import * as THREE from "three";

/**
 * Del pelaje se dibuja solo lo que mira hacia la pantalla. En cada cuadro se lleva la piel
 * a la postura que tiene el gato (igual que el shader de pelaje.ts) y se descartan los
 * triángulos de espaldas y los que quedan fuera del lienzo. La sombra usa el gato entero.
 */

/** Cuánto puede dar la espalda un punto y dibujarse igual: el pelo asoma por el contorno. */
const HOLGURA = -0.4;
/** Alturas del pelo en las que se revisa si el triángulo da la cara. */
const ALTURAS = [0, 0.5, 1];
/** Los que quedan de canto se dibujan igual, por si la postura cambia un poco. */
const DE_CANTO = 0.08;
/** Lo que sobresale el pelo, para no cortarlo al borde del lienzo. */
const LARGO = 0.3;
/** Cambio de postura desde el que vale la pena recalcular. */
const CAMBIO = 0.02;

export type Piel = {
  malla: THREE.Mesh;
  /** La geometría entera, de donde salen los triángulos. */
  indice: ArrayLike<number>;
  huesos?: THREE.Matrix4[];
  uSentado?: { value: number };
  /** 1 = pelo pegado a la piel, como el de la cara. */
  acostado: number;
  /** Recibe qué vértices se ven y los triángulos que toca dibujar. */
  mostrar: (visto: Uint8Array, triangulos: Uint16Array, cuantos: number) => void;
};

export function crearVisible(pieles: Piel[]) {
  const partes = pieles.map((piel) => {
    const { position, normal, aHueso, aPeso, _sentado, _normal_sentado } =
      piel.malla.geometry.attributes;
    const { aPelo, aTrama, _luz_sentado, _peinado, aPeinadoSentado } =
      piel.malla.geometry.attributes;
    const datos = (a?: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
      if (!a) return undefined;
      const n = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++)
        for (let k = 0; k < a.itemSize; k++) n[i * a.itemSize + k] = a.getComponent(i, k);
      return n;
    };
    return {
      ...piel,
      total: position.count,
      pos: datos(position)!,
      nor: datos(normal)!,
      hueso: datos(aHueso),
      peso: datos(aPeso),
      // Solo el cuerpo se amolda a otra malla al sentarse
      posS: _normal_sentado && datos(_sentado),
      norS: datos(_normal_sentado),
      pei: datos(_peinado)!,
      peiS: datos(aPeinadoSentado),
      largo: Float32Array.from(
        { length: position.count },
        (_, i) =>
          Math.max(aPelo.getX(i), _luz_sentado ? _luz_sentado.getY(i) : 0) * aTrama.getW(i) * 0.13,
      ),
      pantalla: new Float32Array(position.count * ALTURAS.length * 2),
      visto: new Uint8Array(position.count),
      triangulos: new Uint16Array(piel.indice.length),
      antes: [] as number[],
    };
  });
  const encuadre = new THREE.Matrix4();
  const ojo = new THREE.Vector3();

  /** `cuales`: los números de las pieles que se revisan. */
  return (camara: THREE.PerspectiveCamera, quieto: boolean, cuales = pieles.map((_, i) => i)) => {
    camara.updateMatrixWorld();
    encuadre.multiplyMatrices(camara.projectionMatrix, camara.matrixWorldInverse);
    ojo.setFromMatrixPosition(camara.matrixWorld);
    const e = encuadre.elements;

    for (const p of cuales.map((i) => partes[i])) {
      p.malla.updateWorldMatrix(true, false);
      const m = p.malla.matrixWorld.elements;
      const s = p.uSentado?.value ?? 0;
      const ahora = [...m, ...e, s];
      if (quieto || !p.huesos) {
        const igual = p.antes.length && !ahora.some((v, i) => Math.abs(v - p.antes[i]) > CAMBIO);
        if (igual) continue;
      }
      // Andando se mueven los huesos: siempre toca recalcular, y también al volver a quedar quieto
      p.antes = quieto || !p.huesos ? ahora : [];

      const {
        pos,
        nor,
        hueso,
        peso,
        posS,
        norS,
        pei,
        peiS,
        largo,
        visto,
        pantalla,
        triangulos,
        indice,
      } = p;
      const conHuesos = !!p.huesos && (!posS || s < 1);
      const suelto = 1 - 0.5 * p.acostado;
      for (let i = 0; i < p.total; i++) {
        const k = i * 3;
        let [x, y, z] = [pos[k], pos[k + 1], pos[k + 2]];
        let [nx, ny, nz] = [nor[k], nor[k + 1], nor[k + 2]];
        let [qx, qy, qz] = [pei[k], pei[k + 1], pei[k + 2]];
        if (conHuesos) {
          let [bx, by, bz, cx, cy, cz, dx, dy, dz] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
          for (let h = 0; h < 4; h++) {
            const w = peso![i * 4 + h];
            if (!w) continue;
            const q = p.huesos![hueso![i * 4 + h]].elements;
            bx += w * (q[0] * x + q[4] * y + q[8] * z + q[12]);
            by += w * (q[1] * x + q[5] * y + q[9] * z + q[13]);
            bz += w * (q[2] * x + q[6] * y + q[10] * z + q[14]);
            cx += w * (q[0] * nx + q[4] * ny + q[8] * nz);
            cy += w * (q[1] * nx + q[5] * ny + q[9] * nz);
            cz += w * (q[2] * nx + q[6] * ny + q[10] * nz);
            dx += w * (q[0] * qx + q[4] * qy + q[8] * qz);
            dy += w * (q[1] * qx + q[5] * qy + q[9] * qz);
            dz += w * (q[2] * qx + q[6] * qy + q[10] * qz);
          }
          const l = Math.sqrt(cx * cx + cy * cy + cz * cz) || 1;
          [x, y, z, nx, ny, nz] = [bx, by, bz, cx / l, cy / l, cz / l];
          [qx, qy, qz] = [dx, dy, dz];
        }
        if (posS && s) {
          x += (posS[k] - x) * s;
          y += (posS[k + 1] - y) * s;
          z += (posS[k + 2] - z) * s;
          nx += (norS![k] - nx) * s;
          ny += (norS![k + 1] - ny) * s;
          nz += (norS![k + 2] - nz) * s;
          const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          [nx, ny, nz] = [nx / l, ny / l, nz / l];
          qx += (peiS![k] - qx) * s;
          qy += (peiS![k + 1] - qy) * s;
          qz += (peiS![k + 2] - qz) * s;
        }
        const X = m[0] * x + m[4] * y + m[8] * z + m[12];
        const Y = m[1] * x + m[5] * y + m[9] * z + m[13];
        const Z = m[2] * x + m[6] * y + m[10] * z + m[14];
        const A = m[0] * nx + m[4] * ny + m[8] * nz;
        const B = m[1] * nx + m[5] * ny + m[9] * nz;
        const C = m[2] * nx + m[6] * ny + m[10] * nz;
        const [vx, vy, vz] = [ojo.x - X, ojo.y - Y, ojo.z - Z];
        const mira = A * vx + B * vy + C * vz;
        const largos = (A * A + B * B + C * C) * (vx * vx + vy * vy + vz * vz);
        const w = e[3] * X + e[7] * Y + e[11] * Z + e[15];
        const cx = e[0] * X + e[4] * Y + e[8] * Z + e[12];
        const cabe = Math.abs(cx) < w + LARGO * Math.abs(e[0]);
        // Las hebras se guían por hacia dónde da la piel, como en el shader
        visto[i] = cabe && (mira >= 0 || mira * mira < HOLGURA * HOLGURA * largos) ? 1 : 0;
        // Las capas, por dónde cae el triángulo en la pantalla a cada altura del pelo
        const l = largo[i];
        for (let a = 0; a < ALTURAS.length; a++) {
          const h = ALTURAS[a];
          const sube = h * (0.85 - 0.45 * h) * suelto * l;
          const cae = h * h * (1.05 + 0.75 * p.acostado) * l;
          const [tx, ty, tz] = [
            x + nx * sube + qx * cae,
            y + ny * sube + qy * cae,
            z + nz * sube + qz * cae,
          ];
          const X2 = m[0] * tx + m[4] * ty + m[8] * tz + m[12];
          const Y2 = m[1] * tx + m[5] * ty + m[9] * tz + m[13];
          const Z2 = m[2] * tx + m[6] * ty + m[10] * tz + m[14];
          const w2 = e[3] * X2 + e[7] * Y2 + e[11] * Z2 + e[15];
          const o = (i * ALTURAS.length + a) * 2;
          pantalla[o] = (e[0] * X2 + e[4] * Y2 + e[8] * Z2 + e[12]) / w2;
          pantalla[o + 1] = (e[1] * X2 + e[5] * Y2 + e[9] * Z2 + e[13]) / w2;
        }
      }
      let n = 0;
      const paso = ALTURAS.length * 2;
      const orilla = 1 + LARGO;
      for (let i = 0; i < indice.length; i += 3) {
        const [a, b, c] = [indice[i], indice[i + 1], indice[i + 2]];
        let da = false;
        for (let h = 0; h < paso && !da; h += 2) {
          const [ax, ay] = [pantalla[a * paso + h], pantalla[a * paso + h + 1]];
          const [bx, by] = [pantalla[b * paso + h], pantalla[b * paso + h + 1]];
          const [cx, cy] = [pantalla[c * paso + h], pantalla[c * paso + h + 1]];
          const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
          da =
            area >
              -DE_CANTO *
                (Math.abs(bx - ax) + Math.abs(by - ay)) *
                (Math.abs(cx - ax) + Math.abs(cy - ay)) &&
            Math.min(ax, bx, cx) < orilla &&
            Math.max(ax, bx, cx) > -orilla;
        }
        if (!da) continue;
        triangulos[n++] = a;
        triangulos[n++] = b;
        triangulos[n++] = c;
      }
      p.mostrar(visto, triangulos, n);
    }
  };
}
