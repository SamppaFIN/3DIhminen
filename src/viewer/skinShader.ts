import { ShaderChunk } from 'three'

// What makes skin look like skin and not plastic. Light goes a little under the surface, red the
// furthest, so the edge of a shadow is soft and reddish instead of hard and grey. The colour varies
// over the body, and up close the surface has a fine grain. All of it is computed from the place on
// the body: there is no texture to download. A real subsurface scattering pass would be too heavy
// for phones.

// How far past the edge of a shadow each colour still gets light (0: a hard edge).
const SCATTER = 'vec3(0.42, 0.19, 0.12)'
// How much the colour varies, and the height of the grain (metres).
const MOTTLE = '0.16'
const GRAIN = '0.00006'

// The line of three.js that lights a surface with one light, and the same with scattering.
export const DIRECT_DIFFUSE = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert'
const SCATTERED_DIFFUSE =
  'reflectedLight.directDiffuse += scatteredLight( dot( geometryNormal, directLight.direction ) ) * directLight.color * BRDF_Lambert'

const FUNCTIONS = `
// 0 where the surface is not skin (the shorts).
float skinAmount = 1.0;

vec3 scatteredLight(float facing) {
  vec3 reach = ${SCATTER} * skinAmount;
  vec3 light = clamp((facing + reach) / (1.0 + reach), 0.0, 1.0);
  return light * mix(vec3(1.0), light, reach);
}

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

// Smooth noise from 0 to 1, one bump per unit.
float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
`

const COLOUR = `
float mottle = noise(bodyPoint * 45.0) * 0.6 + noise(bodyPoint * 170.0) * 0.4 - 0.5;
diffuseColor.rgb *= 1.0 + mottle * ${MOTTLE} * skinAmount * vec3(0.4, 1.3, 1.5);
`

// Bends the normal by the slope of the grain. It fades out where a grain is smaller than a pixel.
const NORMAL = `
float pixel = length(fwidth(bodyPoint));
float grain = (noise(bodyPoint * 1100.0) + 0.5 * noise(bodyPoint * 2300.0)) * ${GRAIN} * skinAmount * (1.0 - smoothstep(0.0003, 0.0009, pixel));
vec3 across = dFdx(-vViewPosition);
vec3 up = dFdy(-vViewPosition);
vec3 r1 = cross(up, normal);
vec3 r2 = cross(normal, across);
float area = dot(across, r1);
normal = normalize(abs(area) * normal - sign(area) * (dFdx(grain) * r1 + dFdy(grain) * r2));
`

// The fragment shader of a MeshStandardMaterial, with skin in place of its plain surface. Needs the
// varying bodyPoint: the place on the body in metres.
export function withSkin(fragmentShader: string): string {
  return `${FUNCTIONS}\n${fragmentShader}`
    .replace('#include <lights_physical_pars_fragment>', ShaderChunk.lights_physical_pars_fragment.replace(DIRECT_DIFFUSE, SCATTERED_DIFFUSE))
    .replace('#include <color_fragment>', `#include <color_fragment>${COLOUR}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${NORMAL}`)
}
