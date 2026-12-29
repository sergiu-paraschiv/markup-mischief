import { SHADER_START, type Uniforms } from './shaderParts';
import type { LampLight } from './types';

/** No place can have more. A shader needs to know. */
export const MAX_LAMPS = 8;
export const MAX_PORTHOLES = 4;

const NO_LAMP = { x: 0, y: 0, reach: 1, brightness: 0 };
/** Too far away to be seen */
const NO_PORTHOLE = { x: -9999, y: -9999 };

/** A dark room that is lit around its lamps. Nothing casts a shadow. */
export const LAMP_SHADER = `
${SHADER_START}
/** Where, how far it reaches, how bright */
uniform vec4 lamps[${MAX_LAMPS}];
/** Their middles */
uniform vec2 portholes[${MAX_PORTHOLES}];
/** Left, top, right, bottom of what gets dark */
uniform vec4 room;
uniform float darkness;
uniform float warmth;

const vec3 WARM = vec3(1.0, 0.62, 0.22);
const vec3 DAY = vec3(0.86, 0.93, 1.0);
const vec3 DARK = vec3(0.07, 0.05, 0.15);

/** The light that falls through a porthole. The art has a faint one there. */
float beam(vec2 p, vec2 from) {
  vec2 way = p - from;
  float along = dot(way, vec2(-0.69, 0.72));
  float across = abs(dot(way, vec2(0.72, 0.69)));
  float wide = 12.0 + along * 0.28;
  return step(13.5, length(way)) * step(0.0, along)
    * smoothstep(wide + 1.0, wide - 9.0, across) * smoothstep(92.0, 20.0, along);
}

void main() {
  vec2 p = getPlace();
  vec4 here = look(p);
  if (here.b > 0.1) { gl_FragColor = vec4(0.0); return; }
  bool isTag = here.g > 0.5;
  bool isThing = here.r > 0.7;

  float lit = 0.0;
  float glow = 0.0;
  vec2 toLight = vec2(0.0);
  for (int i = 0; i < ${MAX_LAMPS}; i++) {
    vec4 lamp = lamps[i];
    vec2 way = lamp.xy - p;
    float far = length(way);
    float near = max(0.0, 1.0 - far / lamp.z);
    float bright = near * near * lamp.w;
    lit += bright;
    toLight += way / max(far, 1.0) * bright;
    glow += smoothstep(8.0 + lamp.z * 0.15, 4.0, far) * step(0.1, lamp.w);
  }
  float day = 0.0;
  // It is day outside
  float outside = 0.0;
  for (int i = 0; i < ${MAX_PORTHOLES}; i++) {
    day = max(day, beam(p, portholes[i]));
    outside = max(outside, step(distance(p, portholes[i]), 9.5));
  }
  float all = clamp(lit * 1.3 + day * 0.6 + outside, 0.0, 1.0);

  float shade = darkness * (1.0 - steps(all, 20.0, p));
  vec3 light = WARM * steps(min(lit, 1.0), 20.0, p) * warmth;
  if (isTag) {
    // They have to be easy to read everywhere
    shade *= 0.3;
    light *= 0.3;
  } else if (isThing) {
    shade *= 0.35;
  } else {
    // On the shelves of the menus: only the shadow of what is missing
    if (here.g > 0.2) shade += 0.16;
    light += WARM * steps(glow * glow, 6.0, p) * 0.3 + DAY * day * 0.07;
  }
  if (isThing) {
    // The edge that looks at the light, right behind the dark outline
    vec2 dir = toLight / max(length(toLight), 0.001);
    float solid = min(look(p + vec2(sign(dir.x), 0.0)).r,
                       look(p + vec2(0.0, sign(dir.y))).r);
    vec4 aside = look(p + vec2(sign(dir.x) * 2.0, 0.0));
    vec4 up = look(p + vec2(0.0, sign(dir.y) * 2.0));
    float edge = step(0.7, solid)
      * max(step(max(aside.r, aside.b), 0.5) * abs(dir.x),
            step(max(up.r, up.b), 0.5) * abs(dir.y));
    light += WARM * edge * min(1.0, length(toLight) * 1.6) * (isTag ? 0.16 : 0.4);
  }

  // Nothing changes around the room, where the page goes on
  vec2 over = max(room.xy - p, p - room.zw);
  float outer = max(over.x, over.y);
  float inside = 1.0 - steps(smoothstep(0.0, 26.0, outer), 8.0, p);
  gl_FragColor = mixed(light, DARK, shade) * max(inside, 0.0);
}
`;

export function getLampUniforms(light: LampLight): Uniforms {
  const { portholes = [], room, darkness = 0.48, warmth = 0.15 } = light;
  const uniforms: Uniforms = {
    room: [room.x, room.y, room.x + room.width, room.y + room.height],
    darkness,
    warmth,
  };
  for (let i = 0; i < MAX_PORTHOLES; i += 1) {
    const { x, y } = portholes[i] ?? NO_PORTHOLE;
    uniforms[`portholes[${i}]`] = [x, y];
  }
  for (let i = 0; i < MAX_LAMPS; i += 1) {
    const { x, y, reach, brightness } = light.lamps[i] ?? NO_LAMP;
    uniforms[`lamps[${i}]`] = [x, y, reach, brightness];
  }
  return uniforms;
}
