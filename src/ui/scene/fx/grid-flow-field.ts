/**
 * Grobes Strömungsfeld auf der CPU: Funken lesen daraus, wohin die Luft gerade zieht.
 *
 * Die sichtbare Flüssigkeit rechnet auf der Grafikkarte; ein Rücklesen von dort würde die GPU ausbremsen.
 * Dieses Feld bekommt dieselben Impulse (über FlowBroadcast) und bildet die großen Bewegungen nach:
 * Impulse werden mit sich selbst mitgetragen (semi-lagrangesch), klingen ab und bekommen
 * divergenzfreie Wirbel (Curl Noise), deren Stärke der lokalen Bewegung folgt. Ruhige Bühne = ruhige Funken.
 */
import type { FlowField, FlowSink, Splat, Steppable, Vec2 } from './flow';

export interface GridFlowOptions {
  /** Kantenlänge einer Zelle in px */
  cell: number;
  /** Abklingrate der Strömung (1/s) */
  dissipation: number;
  /** Stärke der Wirbel relativ zur lokalen Geschwindigkeit */
  swirl: number;
}

const DEFAULTS: GridFlowOptions = { cell: 24, dissipation: 1.6, swirl: 0.55 };
/** Ab dieser Geschwindigkeit (px/s) wirbeln die Wirbel mit voller Stärke */
const SWIRL_REF = 260;

export class GridFlowField implements FlowSink, FlowField, Steppable {
  private readonly opt: GridFlowOptions;
  private cols = 0;
  private rows = 0;
  private width = 0;
  private height = 0;
  private vx = new Float32Array(0);
  private vy = new Float32Array(0);
  private tx = new Float32Array(0);
  private ty = new Float32Array(0);
  private time = 0;

  constructor(opt: Partial<GridFlowOptions> = {}) {
    this.opt = { ...DEFAULTS, ...opt };
  }

  /** Neue Fläche: Feld wird neu angelegt (die Strömung geht dabei verloren) */
  resize(width: number, height: number): void {
    const cols = Math.max(1, Math.ceil(width / this.opt.cell) + 1);
    const rows = Math.max(1, Math.ceil(height / this.opt.cell) + 1);
    this.width = width;
    this.height = height;
    if (cols === this.cols && rows === this.rows) return;
    this.cols = cols;
    this.rows = rows;
    const n = cols * rows;
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.tx = new Float32Array(n);
    this.ty = new Float32Array(n);
  }

  splat(s: Splat): void {
    if (this.width <= 0 || this.height <= 0) return;
    const c = this.opt.cell;
    const r = Math.max(1, s.radius);
    const reach = r * 2.2;
    const c0 = Math.max(0, Math.floor((s.x - reach) / c));
    const c1 = Math.min(this.cols - 1, Math.ceil((s.x + reach) / c));
    const r0 = Math.max(0, Math.floor((s.y - reach) / c));
    const r1 = Math.min(this.rows - 1, Math.ceil((s.y + reach) / c));
    const inv = 1 / (r * r);
    for (let j = r0; j <= r1; j++) {
      const dy = j * c - s.y;
      for (let i = c0; i <= c1; i++) {
        const dx = i * c - s.x;
        const w = Math.exp(-(dx * dx + dy * dy) * inv);
        if (w < 0.01) continue;
        const k = j * this.cols + i;
        this.vx[k] = this.vx[k]! + s.dx * w;
        this.vy[k] = this.vy[k]! + s.dy * w;
      }
    }
  }

  step(dtSec: number): void {
    const dt = Math.min(0.05, Math.max(0, dtSec));
    if (dt === 0 || this.cols * this.rows === 0) return;
    this.time += dt;
    const decay = Math.exp(-this.opt.dissipation * dt);
    const { cols, rows, vx, vy, tx, ty } = this;
    tx.fill(0);
    ty.fill(0);
    // Selbst-Advektion vorwärts: jede Zelle gibt ihre Strömung dorthin weiter, wohin sie fließt
    // (bilinear auf die vier Nachbarzellen verteilt). Rückwärts suchend käme eine ruhende Zelle
    // nie an die heranziehende Strömung, die Fontäne bliebe stehen.
    const maxX = cols - 1;
    const maxY = rows - 1;
    const inv = 1 / this.opt.cell;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        const ux = vx[k]!;
        const uy = vy[k]!;
        if (ux === 0 && uy === 0) continue;
        const gx = Math.min(maxX, Math.max(0, i + ux * dt * inv));
        const gy = Math.min(maxY, Math.max(0, j + uy * dt * inv));
        const i0 = Math.floor(gx);
        const j0 = Math.floor(gy);
        const i1 = Math.min(maxX, i0 + 1);
        const j1 = Math.min(maxY, j0 + 1);
        const fx = gx - i0;
        const fy = gy - j0;
        const wx = ux * decay;
        const wy = uy * decay;
        this.deposit(j0 * cols + i0, wx, wy, (1 - fx) * (1 - fy));
        this.deposit(j0 * cols + i1, wx, wy, fx * (1 - fy));
        this.deposit(j1 * cols + i0, wx, wy, (1 - fx) * fy);
        this.deposit(j1 * cols + i1, wx, wy, fx * fy);
      }
    }
    // winzige Reste löschen, damit ruhige Zellen übersprungen werden
    for (let k = 0; k < tx.length; k++) {
      if (Math.abs(tx[k]!) + Math.abs(ty[k]!) < 0.05) {
        tx[k] = 0;
        ty[k] = 0;
      }
    }
    [this.vx, this.tx] = [this.tx, this.vx];
    [this.vy, this.ty] = [this.ty, this.vy];
  }

  sample(x: number, y: number, out: Vec2): Vec2 {
    this.bilinear(x, y, out);
    const speed = Math.hypot(out.x, out.y);
    if (speed < 1) return out;
    // Curl Noise: Geschwindigkeit = Rotation eines glatten Potentials ψ → wirbelt, ohne zu verdichten
    const a = Math.min(1, speed / SWIRL_REF) * this.opt.swirl * speed;
    const t = this.time;
    const fx = 0.011;
    const fy = 0.017;
    const sx = Math.sin(x * fx + t * 0.9);
    const cxv = Math.cos(x * fx + t * 0.9);
    const sy = Math.sin(y * fy - t * 1.3);
    const cyv = Math.cos(y * fy - t * 1.3);
    // ψ = sin(fx·x) · sin(fy·y)  →  v = (∂ψ/∂y, −∂ψ/∂x), auf Länge ~1 normiert
    out.x += a * sx * cyv;
    out.y -= a * cxv * sy;
    return out;
  }

  private deposit(k: number, wx: number, wy: number, w: number): void {
    this.tx[k] = this.tx[k]! + wx * w;
    this.ty[k] = this.ty[k]! + wy * w;
  }

  private bilinear(x: number, y: number, out: Vec2): Vec2 {
    if (this.cols === 0) {
      out.x = 0;
      out.y = 0;
      return out;
    }
    const c = this.opt.cell;
    const gx = Math.min(this.cols - 1, Math.max(0, x / c));
    const gy = Math.min(this.rows - 1, Math.max(0, y / c));
    const i0 = Math.floor(gx);
    const j0 = Math.floor(gy);
    const i1 = Math.min(this.cols - 1, i0 + 1);
    const j1 = Math.min(this.rows - 1, j0 + 1);
    const fx = gx - i0;
    const fy = gy - j0;
    const k00 = j0 * this.cols + i0;
    const k10 = j0 * this.cols + i1;
    const k01 = j1 * this.cols + i0;
    const k11 = j1 * this.cols + i1;
    const w00 = (1 - fx) * (1 - fy);
    const w10 = fx * (1 - fy);
    const w01 = (1 - fx) * fy;
    const w11 = fx * fy;
    const { vx, vy } = this;
    out.x = vx[k00]! * w00 + vx[k10]! * w10 + vx[k01]! * w01 + vx[k11]! * w11;
    out.y = vy[k00]! * w00 + vy[k10]! * w10 + vy[k01]! * w01 + vy[k11]! * w11;
    return out;
  }
}
