import { AdditiveBlending, Color, DoubleSide, FrontSide, NormalBlending, ShaderMaterial } from "three";

export const palette = {
  background: "#020805", deep: "#0a5a2c", green: "#16d65c", neon: "#4bff78", lime: "#b8ff4a", mint: "#d9ffec", amber: "#ffab2e",
};

/** Shared by every shader, and advanced once per frame. */
export const time = { value: 0 };

interface HoloOptions { base?: number; rim?: number; alpha?: number; glass?: boolean }

/** A dark surface with a bright rim, fine scan lines and a slow sweep of light. Supports instance colours. */
export function holo(colour: string, { base = 0.09, rim = 1, alpha = 1, glass = false }: HoloOptions = {}) {
  return new ShaderMaterial({
    uniforms: { uTime: time, uColour: { value: new Color(colour) }, uBase: { value: base }, uRim: { value: rim }, uAlpha: { value: alpha } },
    transparent: glass,
    depthWrite: !glass,
    side: glass ? DoubleSide : FrontSide,
    blending: glass ? AdditiveBlending : NormalBlending,
    vertexShader: /* glsl */ `
      uniform vec3 uColour;
      varying vec3 vNormal2; varying vec3 vView; varying vec3 vWorld; varying vec3 vTint;
      void main() {
        vec4 p = vec4(position, 1.0);
        vec3 n = normal;
        vTint = uColour;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          n = mat3(instanceMatrix) * n;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vTint *= instanceColor;
        #endif
        vec4 world = modelMatrix * p;
        vWorld = world.xyz;
        vNormal2 = mat3(modelMatrix) * n;
        vView = cameraPosition - world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uBase; uniform float uRim; uniform float uAlpha;
      varying vec3 vNormal2; varying vec3 vView; varying vec3 vWorld; varying vec3 vTint;
      void main() {
        vec3 n = normalize(vNormal2 + 1e-5);
        float edge = pow(1.0 - abs(dot(n, normalize(vView))), 2.0);
        float lines = 0.5 + 0.5 * sin(vWorld.y * 30.0 - uTime * 2.5);
        float sweep = smoothstep(0.93, 1.0, sin(vWorld.y * 1.1 - uTime * 1.3));
        float light = 0.5 + 0.5 * n.y;
        float power = uBase * (0.55 + light) + edge * uRim * 0.75 + lines * uBase * 0.7 + sweep * 0.3;
        gl_FragColor = vec4(vTint * power, uAlpha);
        #include <colorspace_fragment>
      }`,
  });
}

/** Hexagon floor with twinkling cells and a ring that spreads from the centre. */
export function floorMaterial() {
  return new ShaderMaterial({
    uniforms: { uTime: time, uAlarm: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vPos;
      void main() { vec4 world = modelMatrix * vec4(position, 1.0); vPos = world.xz; gl_Position = projectionMatrix * viewMatrix * world; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uAlarm; varying vec2 vPos;
      const vec2 S = vec2(1.0, 1.7320508);
      float random(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec2 p = vPos / 1.5;
        vec4 c = floor(vec4(p, p - vec2(0.5, 1.0)) / S.xyxy) + 0.5;
        vec4 h = vec4(p - c.xy * S, p - (c.zw + 0.5) * S);
        bool first = dot(h.xy, h.xy) < dot(h.zw, h.zw);
        vec2 q = abs(first ? h.xy : h.zw);
        vec2 id = first ? c.xy : c.zw + 17.5;
        float edge = 0.5 - max(dot(q, S * 0.5), q.x);
        float width = fwidth(p.x) + fwidth(p.y);
        float line = 1.0 - smoothstep(0.0, 0.018 + width, edge);
        float r = random(id);
        float cell = step(0.955, r) * (0.5 + 0.5 * sin(uTime * (0.5 + r) + r * 90.0));
        float d = length(vPos);
        float ring = exp(-pow((d - mod(uTime * 6.0, 62.0)) * 0.5, 2.0));
        float fade = 1.0 - smoothstep(16.0, 48.0, d);
        vec3 green = mix(vec3(0.03, 0.55, 0.26), vec3(0.75, 0.32, 0.02), uAlarm * 0.65);
        vec3 colour = green * (line * (0.035 + ring * 0.42) + cell * 0.05 * smoothstep(0.0, 0.12, edge) + ring * 0.012);
        gl_FragColor = vec4(colour * fade, 1.0);
        #include <colorspace_fragment>
      }`,
    blending: AdditiveBlending,
  });
}
