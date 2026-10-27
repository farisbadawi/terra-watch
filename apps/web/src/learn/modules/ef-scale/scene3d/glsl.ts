/** Shared shader snippets: lookups into the baked noise texture, and three's fog formula. */

export const NOISE = /* glsl */ `
uniform sampler2D uNoise;
/** Three independent tileable fractal noise fields in r, g, and b, each 0 to 1. */
vec3 noise3(vec2 p) {
  return texture2D(uNoise, p).rgb;
}
`;

/** FogExp2, matching the scene's fog so custom shaders sit in the same air. */
export const FOG = /* glsl */ `
uniform vec3 uFogColor;
uniform float uFogDensity;
vec3 applyFog(vec3 col, vec3 world) {
  float d = length(cameraPosition - world);
  float f = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
  return mix(col, uFogColor, clamp(f, 0.0, 1.0));
}
`;
