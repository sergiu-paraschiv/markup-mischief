export type Uniform = number | readonly number[];

const VERTEX = `
attribute vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }
`;

function createProgram(
  gl: WebGLRenderingContext,
  fragment: string
): WebGLProgram | undefined {
  const program = gl.createProgram();
  if (!program) return undefined;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return undefined;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    // Some old graphics cards cannot do everything
    console.warn('No shader:', gl.getProgramInfoLog(program));
    return undefined;
  }
  return program;
}

/**
 * A see-through canvas that the graphics card draws, over another canvas but
 * below all other elements of the page. WebGL 1, because Safari 14 has no
 * other.
 */
export default class ShaderOverlay {
  /**
   * @param fragment The shader. It gets one picture as `picture`.
   * @param options.isForced Also where the processor would have to draw it
   * @returns Nothing where that is not possible, or slow
   */
  static create(
    fragment: string,
    { isForced = false } = {}
  ): ShaderOverlay | undefined {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      failIfMajorPerformanceCaveat: !isForced,
    });
    const program = gl && createProgram(gl, fragment);
    return program ? new ShaderOverlay(canvas, gl, program) : undefined;
  }

  private readonly places = new Map<string, WebGLUniformLocation | null>();
  private _isLost = false;

  private constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly gl: WebGLRenderingContext,
    private readonly program: WebGLProgram
  ) {
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.position = 'absolute';
    canvas.style.pointerEvents = 'none';
    canvas.style.imageRendering = 'pixelated';
    canvas.addEventListener('webglcontextlost', () => {
      this._isLost = true;
      this.hide();
    });

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    // One triangle that is bigger than the canvas
    const corners = new Float32Array([-1, -1, 3, -1, -1, 3]);
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'corner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [name, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
      [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ]) {
      gl.texParameteri(gl.TEXTURE_2D, name, value);
    }
  }

  /** The graphics card was taken away. This one stays empty from then on. */
  get isLost(): boolean {
    return this._isLost;
  }

  /** Draws one frame, exactly over the other canvas */
  draw(
    below: HTMLCanvasElement,
    picture: HTMLCanvasElement,
    uniforms: Record<string, Uniform>
  ): void {
    if (this._isLost) return;
    const { canvas, gl } = this;
    const { width, height } = picture;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      picture
    );
    for (const name of Object.keys(uniforms)) {
      this.setUniform(name, uniforms[name]);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.cover(below);
  }

  hide(): void {
    this.canvas.remove();
  }

  private setUniform(name: string, value: Uniform): void {
    const { gl, places } = this;
    if (!places.has(name)) {
      places.set(name, gl.getUniformLocation(this.program, name));
    }
    const place = places.get(name)!;
    if (typeof value === 'number') {
      gl.uniform1f(place, value);
    } else if (value.length === 2) {
      gl.uniform2f(place, value[0], value[1]);
    } else {
      gl.uniform4f(place, value[0], value[1], value[2], value[3]);
    }
  }

  private cover(below: HTMLCanvasElement): void {
    const { canvas } = this;
    // Several of them can be over the same one
    if (canvas.parentNode !== below.parentNode) {
      below.after(canvas);
    }
    for (const side of ['left', 'top', 'width', 'height'] as const) {
      const value = below.style[side] || '0px';
      if (canvas.style[side] !== value) {
        canvas.style[side] = value;
      }
    }
  }
}
