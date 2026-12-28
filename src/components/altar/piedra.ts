import * as THREE from "three";
import { glslSombra } from "../gato/sombra";

const ruido = /* glsl */ `
  float azar3(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float ruido3(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(azar3(i), azar3(i + vec3(1,0,0)), f.x), mix(azar3(i + vec3(0,1,0)), azar3(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(azar3(i + vec3(0,0,1)), azar3(i + vec3(1,0,1)), f.x), mix(azar3(i + vec3(0,1,1)), azar3(i + vec3(1,1,1)), f.x), f.y),
      f.z);
  }
`;

/** Piedra oscura: el grano sale de la posición, sin texturas. La huella tallada arde. */
export function crearPiedra(uBrasa: { value: number }, sombra: Record<string, { value: unknown }>) {
  const m = new THREE.MeshStandardMaterial({ color: 0x6f6663, roughness: 0.82 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, sombra, { uBrasa });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float _sombra;\nattribute float _marca;\nvarying vec3 vSitio;\nvarying float vSombra2;\nvarying float vMarca;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSitio = position;\nvSombra2 = _sombra;\nvMarca = _marca;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float uBrasa;\nvarying vec3 vSitio;\nvarying float vSombra2;\nvarying float vMarca;\nuniform vec4 uBicho;\n${glslSombra}\n${ruido}`)
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        // La luz principal no llega donde el gato, el bug o la losa la tapan
        float enSombra = tapada(vSitio + vec3(0.0, 0.012, 0.012), 0.009, 0.003, azar3(vSitio * 900.0) * 6.283);
        reflectedLight.directDiffuse *= 1.0 - 0.8 * enSombra;
        // Bajo el gato y bajo el bug casi no entra ninguna luz
        float encima = smoothstep(-0.06, 0.0, vSitio.y);
        float junto = smoothstep(1.0, 0.35, length((vSitio.xz - vec2(0.0, 0.02)) / vec2(0.78, 0.7)));
        vec3 alBicho = vSitio - uBicho.xyz;
        junto = max(junto, uBicho.w * smoothstep(1.0, 0.3, length(alBicho.xz / vec2(0.2, 0.13))));
        float hueco = 1.0 - 0.72 * junto * encima;
        reflectedLight.directDiffuse *= hueco;
        reflectedLight.indirectDiffuse *= hueco;
        reflectedLight.directSpecular *= 1.0 - 0.9 * enSombra;`,
      )
      .replace(
        "#include <color_fragment>",
        `float grueso = ruido3(vSitio * 5.0);
        float fino = ruido3(vSitio * 38.0);
        float grano = ruido3(vSitio * 120.0);
        float relieve = grueso * 0.3 + fino * 0.5 + grano * 0.35;
        diffuseColor.rgb *= (0.5 + 0.75 * relieve) * mix(0.16, 1.0, vSombra2);
        // El pie se pierde en la oscuridad
        diffuseColor.rgb *= smoothstep(-1.36, -0.75, vSitio.y);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
        vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
        float det = dot(dx, r1);
        vec3 pendiente = sign(det) * (dFdx(relieve) * r1 + dFdy(relieve) * r2) * 0.016;
        normal = normalize(max(abs(det), 1e-9) * normal - pendiente);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `float brasas = 0.6 + 0.8 * ruido3(vSitio * 16.0);
        totalEmissiveRadiance += vec3(1.0, 0.07, 0.015) * vMarca * brasas * uBrasa * smoothstep(-1.2, -1.0, vSitio.y);`,
      );
  };
  return m;
}

/** Cera: cerca de la llama la luz la atraviesa, y sin llama se apaga con ella. */
export function crearCera(uFuria: { value: number }, uVelas: { value: THREE.Vector4[] }) {
  const m = new THREE.MeshStandardMaterial({ color: 0xb8a48c, roughness: 0.48 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uFuria, uVelas });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float _calor;\nvarying float vCalor;\nvarying float vVida;\nuniform vec4 uVelas[${uVelas.value.length}];`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vCalor = _calor;
        // Todas las velas son una sola malla: cada punto sigue a la mecha más cercana
        float menor = 1e9;
        vVida = 1.0;
        for (int i = 0; i < ${uVelas.value.length}; i++) {
          float d = distance(position.xz, uVelas[i].xz);
          if (d < menor) { menor = d; vVida = uVelas[i].w; }
        }`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uFuria;\nvarying float vCalor;\nvarying float vVida;")
      .replace("#include <color_fragment>", "diffuseColor.rgb *= 0.35 + 0.65 * vCalor;")
      .replace(
        "#include <emissivemap_fragment>",
        "totalEmissiveRadiance += mix(vec3(0.5, 0.05, 0.01), vec3(1.0, 0.42, 0.14), vCalor) * vCalor * vCalor * (0.85 + uFuria * 0.6) * vVida;",
      );
  };
  return m;
}
