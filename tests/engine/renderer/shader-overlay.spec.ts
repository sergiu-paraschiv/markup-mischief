import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShaderOverlay } from '@engine/renderer';
import { copyCanvas } from '@tests/helpers/golden';
import { canvasFrom, readPixels } from '@tests/helpers/pixels';

/** The picture as it is, or one colour */
const PICTURE = `
precision highp float;
uniform sampler2D picture;
uniform vec2 size;
uniform vec4 color;
uniform float share;
void main() {
  vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size;
  gl_FragColor = mix(texture2D(picture, at), color, share);
}`;

function createBelow() {
  const below = document.createElement('canvas');
  below.style.cssText = 'left: 3px; top: 5px; width: 40px; height: 30px';
  document.body.append(below, document.createElement('p'));
  return below;
}

/** What the page gets as the picture */
function createPicture(rows: string[]) {
  const picture = document.createElement('canvas');
  picture.width = rows[0].length;
  picture.height = rows.length;
  picture.getContext('2d')!.drawImage(canvasFrom(rows), 0, 0);
  return picture;
}
const ROWS = ['R.G', '.WB'];
const draw = (
  overlay: ShaderOverlay,
  below: HTMLCanvasElement,
  { rows = ROWS, share = 0 } = {}
) => {
  overlay.draw(below, createPicture(rows), {
    size: [rows[0].length, rows.length],
    color: [0, 1, 1, 1],
    share,
  });
  return readPixels(copyCanvas(overlay.canvas));
};
const create = () => ShaderOverlay.create(PICTURE, { isForced: true })!;

afterEach(() => vi.restoreAllMocks());

describe('ShaderOverlay', () => {
  it('draws with its picture and its values', () => {
    const overlay = create();
    const below = createBelow();
    expect(draw(overlay, below)).toEqual(ROWS);
    expect(draw(overlay, below, { share: 1 })).toEqual(['CCC', 'CCC']);
    // Another size
    const rows = ['Y', '.', 'M'];
    expect(draw(overlay, below, { rows })).toEqual(rows);
  });

  it('is exactly over the other canvas, but below everything else', () => {
    const overlay = create();
    const below = createBelow();
    draw(overlay, below);
    const { canvas } = overlay;
    expect(below.nextSibling).toBe(canvas);
    const { left, top, width, height, pointerEvents } = canvas.style;
    expect([left, top, width, height]).toEqual(['3px', '5px', '40px', '30px']);
    expect(pointerEvents).toBe('none');

    below.style.left = '';
    draw(overlay, below);
    expect(canvas.style.left).toBe('0px');
    overlay.hide();
    expect(canvas.isConnected).toBe(false);
    draw(overlay, below);
    expect(below.nextSibling).toBe(canvas);
  });

  it('is not there where the processor would have to draw it', () => {
    // As in the browser of these tests
    expect(ShaderOverlay.create(PICTURE)).toBeUndefined();
  });

  it('is not there where the shader does not work', () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue();
    const broken = ShaderOverlay.create('nonsense', { isForced: true });
    expect(broken).toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
  });

  it('disappears when the graphics card is taken away', async () => {
    const overlay = create();
    const below = createBelow();
    draw(overlay, below);
    expect(overlay.isLost).toBe(false);
    const gl = overlay.canvas.getContext('webgl')!;
    gl.getExtension('WEBGL_lose_context')!.loseContext();
    await vi.waitFor(() => expect(overlay.isLost).toBe(true));
    expect(overlay.canvas.isConnected).toBe(false);
    draw(overlay, below);
    expect(overlay.canvas.isConnected).toBe(false);
  });
});
