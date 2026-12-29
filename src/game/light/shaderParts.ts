/**
 * What all shaders of the light start with. They draw only what the light adds,
 * and some shade, never the picture itself. One pixel of it is one pixel of the
 * art. What the colours of the picture they get mean is in LightMask.ts.
 */
export const SHADER_START = `
precision highp float;

uniform sampler2D picture;
uniform vec2 size;
/** The upper left corner of what can be seen. All positions are in the scene. */
uniform vec2 origin;
uniform float time;
/** From 0, nothing at all, to 1 */
uniform float strength;

vec4 look(vec2 p) { return texture2D(picture, (p - origin) / size); }
/** Where this pixel is */
vec2 getPlace() {
  return floor(vec2(gl_FragCoord.x, size.y - gl_FragCoord.y)) + 0.5 + origin;
}
/** The usual pattern to make steps between colours look finer, 0 to 1 */
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer(vec2 a) { return bayer2(a * 0.5) * 0.25 + bayer2(a); }
float steps(float value, float count, vec2 p) {
  return floor(value * count + bayer(p)) / count;
}
/** Light is added, shade covers: both at once, as the page puts this on top */
vec4 mixed(vec3 light, vec3 dark, float shade) {
  return vec4(dark * shade + light * (1.0 - shade), shade) * strength;
}
`;

export type Uniforms = Record<string, number | readonly number[]>;
