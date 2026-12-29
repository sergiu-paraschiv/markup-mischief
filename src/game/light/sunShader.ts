import type { Rect } from '@game/screen';
import { HORIZON, SUN_RADIUS } from '../scenes/menu/island/Sky';
import { SHADER_START, type Uniforms } from './shaderParts';
import type { SunLight } from './types';

const float = (value: number) => value.toFixed(1);

/** A sun over the sea, and a little shade where its light is not */
export const SUN_SHADER = `
${SHADER_START}
uniform vec2 sun;
uniform float horizon;
/** Where the sea ends */
uniform float bottom;
/** Left, top, right, bottom of the water in front */
uniform vec4 pool;
/** Nothing changes in there */
uniform vec4 indoors[2];
/** The colour of its light, and how dark the rest is */
uniform vec4 mood;

const vec3 SHADE = vec3(0.23, 0.16, 0.33);
/** Its edge is half a pixel further in */
const float RADIUS = ${float(SUN_RADIUS)};
/** How often it looks for clouds on the way to the sun */
const int STEPS = 14;

/** Only clouds stop light. Things have no shadows, see docs/level-layouts.md. */
float cloud(vec2 p) {
  float red = look(p).r;
  return red < 0.7 ? red : 0.0;
}
float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1130));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x * 7.13);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

/**
 * In each field of the sea one glint comes and goes in its place, and the next
 * time it is somewhere else in there.
 *
 * @param size Half of how long it gets
 */
float slowGlint(vec2 p, float size) {
  const vec2 FIELD = vec2(46.0, 11.0);
  vec2 field = floor(p / FIELD);
  // Once in 22 seconds, for 5 seconds
  float turns = time * 0.045 + hash(field + 5.0);
  float life = fract(turns) / 0.22;
  if (life > 1.0) return 0.0;
  float turn = floor(turns);
  vec2 place = vec2(hash(field + turn * 7.0), hash(field.yx + turn * 3.0 + 11.0));
  place = floor(vec2(10.0, 1.0) + place * (FIELD - vec2(20.0, 2.0))) + 0.5;
  float bright = sin(life * 3.14159);
  vec2 away = abs(p - field * FIELD - place);
  return bright * step(away.y, 0.4) * step(away.x, size * (0.3 + 0.7 * bright));
}

bool isIn(vec2 p, vec4 rect) {
  return p.x > rect.x && p.x < rect.z && p.y > rect.y && p.y < rect.w;
}

void main() {
  vec3 sunlight = mood.rgb;
  vec2 p = getPlace();
  vec4 here = look(p);
  if (isIn(p, indoors[0]) || isIn(p, indoors[1]) || here.b > 0.1) { gl_FragColor = vec4(0.0); return; }
  bool isTag = here.g > 0.5;
  bool isThing = here.r > 0.7;
  vec2 way = sun - p;
  float far = length(way);
  vec2 dir = way / max(far, 1.0);

  vec3 light = vec3(0.0);
  float shade = 0.0;

  float reach = 1.0 / (1.0 + far / 150.0);
  if (isThing) {
    // The edge that looks at the sun, right behind the dark outline
    float inside = min(look(p + vec2(sign(dir.x), 0.0)).r,
                       look(p + vec2(0.0, sign(dir.y))).r);
    vec4 next = look(p + dir * 2.0 / max(abs(dir.x), abs(dir.y)));
    float edge = step(0.7, inside) * (1.0 - step(0.5, max(next.r, next.b)));
    light += sunlight * edge * (isTag ? 0.22 : 0.4);
    if (!isTag) light += sunlight * steps(reach, 14.0, p) * 0.08;
  } else {
    // Everything gets darker, so that there is room for the light
    bool isSun = far < RADIUS - 0.5 && here.r < 0.1;
    shade += isSun ? 0.0 : mood.a;
    float open = 0.75;
    if (p.y < horizon) {
      // Beams between the clouds. On the sea they would only be stripes.
      open = 0.0;
      for (int i = 0; i < STEPS; i++) {
        float t = (float(i) + bayer(p)) / float(STEPS);
        open += 1.0 - cloud(p + way * t);
      }
      open /= float(STEPS);
    }
    light += sunlight * steps(open * open * reach, 14.0, p) * 0.34;
    // Around the sun, and on a cloud in front of it
    float glow = isSun ? 0.0 : smoothstep(64.0, RADIUS, far) * (1.0 - here.r);
    light += sunlight * steps(glow * glow, 5.0, p) * 0.34;
  }

  bool isPool = isIn(p, pool);
  if (!isThing && !isPool && p.y > horizon && p.y < bottom) {
    float down = p.y - horizon;
    // Waves are longer and slower to pass the nearer they are
    float row = floor(down / (1.0 + step(20.0, down) + step(70.0, down)));
    float stretch = 3.0 + down * 0.13;
    float drift = sin(time * 0.5 + row * 1.7) * (2.0 + down * 0.05);
    float cell = floor((p.x + hash(vec2(row, 3.0)) * 97.0 + drift) / stretch);
    float turn = fract(hash(vec2(cell, row))
      + time * (0.16 + 0.2 * hash(vec2(row, cell))));
    float glint = 1.0 - abs(turn * 2.0 - 1.0);
    // A path of light below the sun
    float middle = abs(p.x - sun.x) / (16.0 + down * 0.48);
    float path = exp(-middle * middle);
    // Beside it there are only a few slow glints: more would distract
    float near = smoothstep(0.04, 0.25, path);
    light += mix(vec3(1.0), sunlight, 0.5) * step(1.0 - path * 0.62, glint)
      * (0.3 + 0.4 * path) * near;
    light += sunlight * steps(path, 6.0, p) * 0.16;
    light += mix(vec3(1.0), sunlight, 0.4) * slowGlint(vec2(p.x, down), 3.0 + down * 0.04)
      * 0.42 * (1.0 - near);
    float swell = noise(vec2(p.x / (24.0 + down), row * 0.35 - time * 0.35));
    shade += step(0.62, swell) * 0.07 * near;
  }
  if (!isThing && isPool) {
    vec2 q = (p - pool.xy) / vec2(13.0, 7.0);
    float a = noise(q + vec2(time * 0.32, time * 0.2));
    float b = noise(q * 1.3 - vec2(time * 0.27, -time * 0.13) + 9.0);
    float net = 1.0 - abs(a - b) * 5.0;
    float depth = (p.y - pool.y) / (pool.w - pool.y);
    light += vec3(0.75, 0.95, 0.9) * step(0.8, net) * (0.06 + 0.3 * reach);
    shade += steps(depth, 5.0, p) * 0.22;
  }

  shade = clamp(shade, 0.0, 0.6);
  // None gets deep into the ground, which goes on below the scenery
  float deep = steps(smoothstep(8.0, 48.0, p.y - bottom), 8.0, p);
  gl_FragColor = mixed(light, SHADE, shade) * (1.0 - min(deep, 1.0));
}
`;

const MOODS = {
  day: [1, 0.84, 0.52, 0.13],
  dusk: [1, 0.55, 0.36, 0.2],
};
const NOWHERE = { x: 0, y: 0, width: 0, height: 0 };
const toCorners = ({ x, y, width, height }: Rect) => [
  x,
  y,
  x + width,
  y + height,
];

export function getSunUniforms(light: SunLight): Uniforms {
  const { sun, bottom, time = 'day', pool, indoors = [] } = light;
  return {
    sun: [sun.x, sun.y],
    horizon: HORIZON,
    bottom,
    pool: toCorners(pool ?? NOWHERE),
    'indoors[0]': toCorners(indoors[0] ?? NOWHERE),
    'indoors[1]': toCorners(indoors[1] ?? NOWHERE),
    mood: MOODS[time],
  };
}
