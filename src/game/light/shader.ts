import { SUN_RADIUS } from '../scenes/menu/island/Sky';

const float = (value: number) => value.toFixed(1);

/**
 * Draws only what the light adds, and a little shade where it is not, never the
 * picture itself. One pixel of it is one pixel of the art. What the colours of
 * its picture mean is in LightMask.ts.
 */
export const LIGHT_SHADER = `
precision highp float;

uniform sampler2D picture;
uniform vec2 size;
/** The upper left corner of what can be seen. All positions are in the scene. */
uniform vec2 origin;
uniform vec2 sun;
uniform float time;
uniform float horizon;
/** Left, top, right, bottom of the water in front */
uniform vec4 pool;
/** From 0, nothing at all, to 1 */
uniform float strength;

const vec3 SUN = vec3(1.0, 0.84, 0.52);
const vec3 SHADE = vec3(0.23, 0.16, 0.33);
/** Its edge is half a pixel further in */
const float RADIUS = ${float(SUN_RADIUS)};
/** How often it looks for clouds on the way to the sun */
const int STEPS = 14;

vec4 look(vec2 p) { return texture2D(picture, (p - origin) / size); }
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
/** The usual pattern to make steps between colours look finer, 0 to 1 */
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer(vec2 a) { return bayer2(a * 0.5) * 0.25 + bayer2(a); }
float steps(float value, float count, vec2 p) {
  return floor(value * count + bayer(p)) / count;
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

void main() {
  vec2 p = floor(vec2(gl_FragCoord.x, size.y - gl_FragCoord.y)) + 0.5 + origin;
  vec4 here = look(p);
  if (here.b > 0.5) { gl_FragColor = vec4(0.0); return; }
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
    light += SUN * edge * (isTag ? 0.22 : 0.4);
    if (!isTag) light += SUN * steps(reach, 14.0, p) * 0.08;
  } else {
    // Everything gets darker, so that there is room for the light
    bool isSun = far < RADIUS - 0.5 && here.r < 0.1;
    shade += isSun ? 0.0 : 0.13;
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
    light += SUN * steps(open * open * reach, 14.0, p) * 0.34;
    // Around the sun
    float glow = smoothstep(64.0, RADIUS, far) * step(RADIUS - 0.5, far)
      * (1.0 - here.r);
    light += SUN * steps(glow * glow, 5.0, p) * 0.34;
  }

  bool isPool = p.x > pool.x && p.x < pool.z && p.y > pool.y && p.y < pool.w;
  if (!isThing && !isPool && p.y > horizon && p.y < pool.w) {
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
    light += vec3(1.0, 0.92, 0.7) * step(1.0 - path * 0.62, glint)
      * (0.3 + 0.4 * path) * near;
    light += SUN * steps(path, 6.0, p) * 0.16;
    light += vec3(1.0, 0.94, 0.8) * slowGlint(vec2(p.x, down), 3.0 + down * 0.04)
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
  float deep = steps(smoothstep(8.0, 48.0, p.y - pool.w), 8.0, p);
  // Light is added, shade covers: both at once, as the page puts this on top
  gl_FragColor = vec4(SHADE * shade + light * (1.0 - shade), shade)
    * strength * (1.0 - min(deep, 1.0));
}
`;
