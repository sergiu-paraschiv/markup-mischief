import { GROUND, HATCH_X, HILL_X, PLANKS } from './scenery';

export type Ground = keyof typeof HEIGHTS;

/** Where someone stands: the middle of the feet */
export interface Spot {
  ground: Ground;
  x: number;
}

export interface Step {
  to: Spot;
  stance: 'Run' | 'Jump' | 'Fall';
  /** In milliseconds */
  duration: number;
}

export const HEIGHTS = {
  ...GROUND,
  lowerPlank: PLANKS[0],
  upperPlank: PLANKS[1],
};
/** The way out of the ship, from below */
const CLIMB: Ground[] = ['hold', 'lowerPlank', 'upperPlank', 'beach'];

/** In pixels per second. In the levels it is about 100. */
export const RUN_SPEED = 480;
const JUMP_MS = 280;
/** So strong that he stays in view when he drops into the ship */
const FALL_GRAVITY = 5200;

/** Where he jumps up the hill and lands, without going through the rock */
const HILL_JUMP = { from: HILL_X - 26, to: HILL_X + 6 };
/** Where he steps off the hill, and lands if he stays on the beach */
const HILL_DROP = { from: HILL_X - 11, to: HILL_X - 20 };

/**
 * All steps from one place to another. The way is always the same, because there
 * is only one: over the beach, up the hill, and through the hatch into the ship.
 */
export function findRoute(from: Spot, to: Spot): Step[] {
  const steps: Step[] = [];
  let at = from;
  const add = (stance: Step['stance'], next: Spot, duration: number) => {
    steps.push({ to: next, stance, duration });
    at = next;
  };
  const run = (x: number) => {
    if (x !== at.x) {
      const duration = (Math.abs(x - at.x) / RUN_SPEED) * 1000;
      add('Run', { ground: at.ground, x }, duration);
    }
  };
  const jump = (ground: Ground, x = at.x) =>
    add('Jump', { ground, x }, JUMP_MS);
  const fall = (ground: Ground, x = at.x) => {
    const height = HEIGHTS[ground] - HEIGHTS[at.ground];
    add('Fall', { ground, x }, Math.sqrt((2 * height) / FALL_GRAVITY) * 1000);
  };

  if (at.ground === 'hill' && to.ground !== 'hill') {
    run(HILL_DROP.from);
    fall('beach', to.ground === 'hold' ? HATCH_X : HILL_DROP.to);
  }
  if (to.ground === 'hold' && at.ground !== 'hold') {
    run(HATCH_X);
    fall('hold');
  }
  if (to.ground !== 'hold' && CLIMB.includes(at.ground)) {
    const above = CLIMB.slice(CLIMB.indexOf(at.ground) + 1);
    if (above.length > 0) {
      run(HATCH_X);
      above.forEach(ground => jump(ground));
    }
  }
  if (to.ground === 'hill' && at.ground === 'beach') {
    run(HILL_JUMP.from);
    jump('hill', HILL_JUMP.to);
  }
  run(to.x);
  return steps;
}

/** Makes all steps faster, if together they take too long */
export function limitDuration(steps: Step[], longest: number): Step[] {
  const total = steps.reduce((sum, { duration }) => sum + duration, 0);
  const factor = Math.min(1, longest / total);
  return steps.map(step => ({ ...step, duration: step.duration * factor }));
}
