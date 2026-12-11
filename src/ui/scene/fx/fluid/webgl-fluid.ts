/**
 * Leuchtender Rauch auf der Grafikkarte: Flüssigkeitssimulation in WebGL2 auf einem eigenen Canvas.
 *
 * Bewusst ein eigener Kontext statt PixiJS: Die Simulation braucht viele Rechenschritte mit Gleitkomma-
 * Texturen im Wechsel (Ping-Pong); in Pixis Zustand hineinzuschreiben wäre zerbrechlich. Der Canvas liegt
 * im Notenbereich über der Pixi-Ebene und wird per CSS mit „screen“ aufgehellt eingeblendet.
 *
 * Erzeugung über die Fabrik `WebGLFluid.create`: liefert null, wenn WebGL2 oder Gleitkomma-Renderziele
 * fehlen – der Aufrufer fällt dann still auf „kein Rauch“ zurück.
 */
import type { FlowSink, Splat, Steppable } from '../flow';
import * as S from './shaders';

export interface FluidConfig {
  /** Auflösung der Strömung an der kürzeren Seite (Texel) */
  simRes: number;
  /** Auflösung des Rauchs an der kürzeren Seite (Texel) */
  dyeRes: number;
  /** Jacobi-Schritte für den Druck: mehr = sauberere Wirbel, teurer */
  pressureIterations: number;
  /** Wirbelverstärkung */
  vorticity: number;
  /** Abklingen der Strömung bzw. des Rauchs (1/s) */
  velocityDissipation: number;
  dyeDissipation: number;
  /** Auftrieb in Bildhöhen pro s² bei voller Dichte */
  buoyancy: number;
  /** Druck vom letzten Frame bleibt anteilig erhalten (schnellere Konvergenz) */
  pressureDecay: number;
  /** Helligkeit der Anzeige */
  intensity: number;
  /** Höhe/Breite-Streckung der Impulse (< 1 = schlanke Fontäne) */
  stretch: number;
  /** Radius des Rauchs relativ zum Radius des Impulses (< 1 = feine Fäden in breiter Strömung) */
  dyeRadius: number;
}

export const DEFAULT_FLUID: FluidConfig = {
  simRes: 128,
  dyeRes: 512,
  pressureIterations: 20,
  vorticity: 22,
  velocityDissipation: 0.35,
  dyeDissipation: 1.1,
  buoyancy: 1,
  pressureDecay: 0.8,
  intensity: 1,
  stretch: 0.45,
  dyeRadius: 0.5,
};

/** Mehr Impulse pro Frame werden verworfen (z. B. nach einem versteckten Tab) */
const MAX_SPLATS = 160;

class Program {
  readonly program: WebGLProgram;
  readonly u: Record<string, WebGLUniformLocation> = {};

  constructor(
    private readonly gl: WebGL2RenderingContext,
    vertex: WebGLShader,
    fragmentSrc: string,
  ) {
    const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSrc);
    const p = gl.createProgram();
    gl.attachShader(p, vertex);
    gl.attachShader(p, fragment);
    gl.bindAttribLocation(p, 0, 'aPosition');
    gl.linkProgram(p);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    this.program = p;
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      const loc = info && gl.getUniformLocation(p, info.name);
      if (info && loc) this.u[info.name] = loc;
    }
  }

  bind(): this {
    this.gl.useProgram(this.program);
    return this;
  }

  destroy(): void {
    this.gl.deleteProgram(this.program);
  }
}

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(log ?? 'compile');
  }
  return sh;
}

/** Renderziel: Gleitkomma-Textur mit Framebuffer */
class Target {
  readonly texture: WebGLTexture;
  readonly fbo: WebGLFramebuffer;
  readonly texelX: number;
  readonly texelY: number;

  constructor(
    private readonly gl: WebGL2RenderingContext,
    readonly width: number,
    readonly height: number,
  ) {
    this.texelX = 1 / width;
    this.texelY = 1 / height;
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      this.destroy();
      throw new Error('Gleitkomma-Renderziel nicht unterstützt');
    }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  /** Bindet die Textur an eine Einheit und gibt die Einheit zurück (für uniform1i) */
  attach(unit: number): number {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, this.texture);
    return unit;
  }

  destroy(): void {
    this.gl.deleteTexture(this.texture);
    this.gl.deleteFramebuffer(this.fbo);
  }
}

/** Ping-Pong: lesen aus `read`, schreiben nach `write`, dann tauschen */
class DoubleTarget {
  read: Target;
  write: Target;
  constructor(gl: WebGL2RenderingContext, w: number, h: number) {
    this.read = new Target(gl, w, h);
    this.write = new Target(gl, w, h);
  }
  get width(): number {
    return this.read.width;
  }
  get height(): number {
    return this.read.height;
  }
  swap(): void {
    [this.read, this.write] = [this.write, this.read];
  }
  destroy(): void {
    this.read.destroy();
    this.write.destroy();
  }
}

/** Gittergröße mit `res` Texeln an der kürzeren Seite, Seitenverhältnis wie die Fläche */
export function gridSize(res: number, width: number, height: number): [number, number] {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const aspect = w / h;
  return aspect >= 1
    ? [Math.max(1, Math.round(res * aspect)), res]
    : [res, Math.max(1, Math.round(res / aspect))];
}

interface Programs {
  splat: Program;
  advect: Program;
  buoyancy: Program;
  curl: Program;
  vorticity: Program;
  divergence: Program;
  scale: Program;
  pressure: Program;
  gradient: Program;
  display: Program;
}

interface Fields {
  velocity: DoubleTarget;
  dye: DoubleTarget;
  pressure: DoubleTarget;
  divergence: Target;
  curl: Target;
}

export class WebGLFluid implements FlowSink, Steppable {
  /** Fabrik: null, wenn der Browser die Simulation nicht tragen kann */
  static create(canvas: HTMLCanvasElement, config: Partial<FluidConfig> = {}): WebGLFluid | null {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;
    try {
      return new WebGLFluid(canvas, gl, { ...DEFAULT_FLUID, ...config });
    } catch (err) {
      console.warn('Flüssigkeitssimulation nicht verfügbar', err);
      return null;
    }
  }

  private readonly programs: Programs;
  private readonly quad: WebGLVertexArrayObject;
  private readonly buffer: WebGLBuffer;
  private fields: Fields | null = null;
  private width = 0;
  private height = 0;
  private readonly queue: Splat[] = [];
  private lost = false;
  private dirty = false;

  private constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly gl: WebGL2RenderingContext,
    private readonly config: FluidConfig,
  ) {
    const vertex = compile(gl, gl.VERTEX_SHADER, S.VERTEX);
    const p = (src: string) => new Program(gl, vertex, src);
    this.programs = {
      splat: p(S.SPLAT),
      advect: p(S.ADVECT),
      buoyancy: p(S.BUOYANCY),
      curl: p(S.CURL),
      vorticity: p(S.VORTICITY),
      divergence: p(S.DIVERGENCE),
      scale: p(S.SCALE),
      pressure: p(S.PRESSURE),
      gradient: p(S.GRADIENT_SUBTRACT),
      display: p(S.DISPLAY),
    };
    gl.deleteShader(vertex);

    this.quad = gl.createVertexArray();
    gl.bindVertexArray(this.quad);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.BLEND);

    canvas.addEventListener('webglcontextlost', this.onLost);
  }

  private readonly onLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
  };

  /** Fläche in CSS-Pixeln; `scale` = Pixel des Canvas je CSS-Pixel (Rauch ist weich, 1 reicht) */
  resize(width: number, height: number, scale = 1): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.canvas.width = Math.max(1, Math.round(this.width * scale));
    this.canvas.height = Math.max(1, Math.round(this.height * scale));
    if (this.lost) return;
    const [sw, sh] = gridSize(this.config.simRes, this.width, this.height);
    const [dw, dh] = gridSize(this.config.dyeRes, this.width, this.height);
    const f = this.fields;
    if (f && f.velocity.width === sw && f.velocity.height === sh && f.dye.width === dw && f.dye.height === dh)
      return;
    this.destroyFields();
    const gl = this.gl;
    this.fields = {
      velocity: new DoubleTarget(gl, sw, sh),
      dye: new DoubleTarget(gl, dw, dh),
      pressure: new DoubleTarget(gl, sw, sh),
      divergence: new Target(gl, sw, sh),
      curl: new Target(gl, sw, sh),
    };
  }

  splat(s: Splat): void {
    if (this.queue.length >= MAX_SPLATS) return;
    // Kopie: der Absender verwendet sein Objekt wieder
    this.queue.push({ ...s });
  }

  step(dtSec: number): void {
    const f = this.fields;
    if (!f || this.lost) return;
    const dt = Math.min(1 / 30, Math.max(0, dtSec));
    const gl = this.gl;
    const P = this.programs;
    const c = this.config;
    gl.bindVertexArray(this.quad);

    for (const s of this.queue) this.applySplat(f, s);
    this.queue.length = 0;
    if (dt === 0) return;
    this.dirty = true;

    const vt = [f.velocity.read.texelX, f.velocity.read.texelY] as const;

    P.buoyancy.bind();
    gl.uniform2f(P.buoyancy.u.uTexel!, vt[0], vt[1]);
    gl.uniform1i(P.buoyancy.u.uVelocity!, f.velocity.read.attach(0));
    gl.uniform1i(P.buoyancy.u.uDye!, f.dye.read.attach(1));
    gl.uniform1f(P.buoyancy.u.uDt!, dt);
    gl.uniform1f(P.buoyancy.u.uBuoyancy!, c.buoyancy * f.velocity.height);
    this.blit(f.velocity.write);
    f.velocity.swap();

    P.curl.bind();
    gl.uniform2f(P.curl.u.uTexel!, vt[0], vt[1]);
    gl.uniform1i(P.curl.u.uVelocity!, f.velocity.read.attach(0));
    this.blit(f.curl);

    P.vorticity.bind();
    gl.uniform2f(P.vorticity.u.uTexel!, vt[0], vt[1]);
    gl.uniform1i(P.vorticity.u.uVelocity!, f.velocity.read.attach(0));
    gl.uniform1i(P.vorticity.u.uCurl!, f.curl.attach(1));
    gl.uniform1f(P.vorticity.u.uCurlStrength!, c.vorticity);
    gl.uniform1f(P.vorticity.u.uDt!, dt);
    this.blit(f.velocity.write);
    f.velocity.swap();

    P.divergence.bind();
    gl.uniform2f(P.divergence.u.uTexel!, vt[0], vt[1]);
    gl.uniform1i(P.divergence.u.uVelocity!, f.velocity.read.attach(0));
    this.blit(f.divergence);

    P.scale.bind();
    gl.uniform2f(P.scale.u.uTexel!, vt[0], vt[1]);
    gl.uniform1i(P.scale.u.uTexture!, f.pressure.read.attach(0));
    gl.uniform1f(P.scale.u.uValue!, c.pressureDecay);
    this.blit(f.pressure.write);
    f.pressure.swap();

    P.pressure.bind();
    gl.uniform2f(P.pressure.u.uTexel!, vt[0], vt[1]);
    gl.uniform1i(P.pressure.u.uDivergence!, f.divergence.attach(0));
    for (let i = 0; i < c.pressureIterations; i++) {
      gl.uniform1i(P.pressure.u.uPressure!, f.pressure.read.attach(1));
      this.blit(f.pressure.write);
      f.pressure.swap();
    }

    P.gradient.bind();
    gl.uniform2f(P.gradient.u.uTexel!, vt[0], vt[1]);
    gl.uniform1i(P.gradient.u.uPressure!, f.pressure.read.attach(0));
    gl.uniform1i(P.gradient.u.uVelocity!, f.velocity.read.attach(1));
    this.blit(f.velocity.write);
    f.velocity.swap();

    P.advect.bind();
    gl.uniform2f(P.advect.u.uTexel!, vt[0], vt[1]);
    gl.uniform2f(P.advect.u.uVelocityTexel!, vt[0], vt[1]);
    gl.uniform1f(P.advect.u.uDt!, dt);
    gl.uniform1i(P.advect.u.uVelocity!, f.velocity.read.attach(0));
    gl.uniform1i(P.advect.u.uSource!, f.velocity.read.attach(0));
    gl.uniform1f(P.advect.u.uDissipation!, c.velocityDissipation);
    this.blit(f.velocity.write);
    f.velocity.swap();

    gl.uniform2f(P.advect.u.uTexel!, f.dye.read.texelX, f.dye.read.texelY);
    gl.uniform1i(P.advect.u.uVelocity!, f.velocity.read.attach(0));
    gl.uniform1i(P.advect.u.uSource!, f.dye.read.attach(1));
    gl.uniform1f(P.advect.u.uDissipation!, c.dyeDissipation);
    this.blit(f.dye.write);
    f.dye.swap();
  }

  /** Zeichnet den Rauch in den Canvas */
  render(): void {
    const f = this.fields;
    if (!f || this.lost || !this.dirty) return;
    const gl = this.gl;
    const P = this.programs;
    gl.bindVertexArray(this.quad);
    P.display.bind();
    gl.uniform2f(P.display.u.uTexel!, f.dye.read.texelX, f.dye.read.texelY);
    gl.uniform1i(P.display.u.uTexture!, f.dye.read.attach(0));
    gl.uniform1f(P.display.u.uIntensity!, this.config.intensity);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Rauch und Strömung verwerfen (z. B. beim Abschalten) */
  clear(): void {
    this.queue.length = 0;
    const f = this.fields;
    if (!f || this.lost) return;
    const gl = this.gl;
    gl.clearColor(0, 0, 0, 0);
    for (const t of [
      f.velocity.read,
      f.velocity.write,
      f.dye.read,
      f.dye.write,
      f.pressure.read,
      f.pressure.write,
    ]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.dirty = false;
  }

  destroy(): void {
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    if (!this.lost) {
      this.destroyFields();
      for (const p of Object.values(this.programs)) p.destroy();
      this.gl.deleteBuffer(this.buffer);
      this.gl.deleteVertexArray(this.quad);
    }
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private applySplat(f: Fields, s: Splat): void {
    const gl = this.gl;
    const P = this.programs.splat;
    const W = this.width;
    const H = this.height;
    P.bind();
    gl.uniform1f(P.u.uAspect!, W / H);
    gl.uniform2f(P.u.uPoint!, s.x / W, 1 - s.y / H);
    gl.uniform1f(P.u.uRadius!, (s.radius / H) ** 2);
    gl.uniform1f(P.u.uStretch!, this.config.stretch);

    // Strömung in Texel/s (y im Bild nach unten, in der Textur nach oben)
    gl.uniform2f(P.u.uTexel!, f.velocity.read.texelX, f.velocity.read.texelY);
    gl.uniform1i(P.u.uTarget!, f.velocity.read.attach(0));
    gl.uniform3f(P.u.uValue!, (s.dx * f.velocity.width) / W, (-s.dy * f.velocity.height) / H, 0);
    this.blit(f.velocity.write);
    f.velocity.swap();

    if (s.amount <= 0) return;
    const a = s.amount / 255;
    gl.uniform1f(P.u.uRadius!, ((s.radius * this.config.dyeRadius) / H) ** 2);
    gl.uniform2f(P.u.uTexel!, f.dye.read.texelX, f.dye.read.texelY);
    gl.uniform1i(P.u.uTarget!, f.dye.read.attach(0));
    gl.uniform3f(P.u.uValue!, ((s.color >> 16) & 255) * a, ((s.color >> 8) & 255) * a, (s.color & 255) * a);
    this.blit(f.dye.write);
    f.dye.swap();
    this.dirty = true;
  }

  private blit(target: Target): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    gl.viewport(0, 0, target.width, target.height);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private destroyFields(): void {
    const f = this.fields;
    if (!f) return;
    f.velocity.destroy();
    f.dye.destroy();
    f.pressure.destroy();
    f.divergence.destroy();
    f.curl.destroy();
    this.fields = null;
  }
}
