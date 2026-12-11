import { Particle, ParticleContainer, type Texture } from 'pixi.js';
import { NullFlow, type FlowField, type Vec2 } from './flow';

/** Funken als Struktur aus Arrays (keine Objekte pro Funke im Takt) */
export class Sparks {
  readonly container: ParticleContainer;
  private readonly sprites: Particle[] = [];
  private x: Float32Array;
  private y: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private size: Float32Array;
  private color: Uint32Array;
  private count = 0;
  private readonly flowAt: Vec2 = { x: 0, y: 0 };

  constructor(
    readonly max: number,
    texture: Texture,
  ) {
    this.container = new ParticleContainer({
      texture,
      dynamicProperties: { position: true, color: true, vertex: true, rotation: false, uvs: false },
    });
    this.container.blendMode = 'add';
    for (let i = 0; i < max; i++) {
      const p = new Particle({ texture, anchorX: 0.5, anchorY: 0.5, alpha: 0 });
      this.sprites.push(p);
      this.container.addParticle(p);
    }
    this.x = new Float32Array(max);
    this.y = new Float32Array(max);
    this.vx = new Float32Array(max);
    this.vy = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.size = new Float32Array(max);
    this.color = new Uint32Array(max);
  }

  spawn(x: number, y: number, vx: number, vy: number, life: number, size: number, color: number): void {
    if (this.count >= this.max) return;
    const i = this.count++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.size[i] = size;
    this.color[i] = color;
  }

  /**
   * Aufsteigende Funken: Startimpuls nach oben, Luftwiderstand, leichter Fall am Ende.
   * `coupling` (1/s): wie schnell sich ein Funke der Strömung anpasst (0 = ballistisch).
   */
  update(dt: number, flow: FlowField = NullFlow, coupling = 0): void {
    const drag = Math.max(0, 1 - 2.2 * dt);
    const pull = Math.min(1, coupling * dt);
    const v = this.flowAt;
    let w = 0;
    for (let i = 0; i < this.count; i++) {
      const life = this.life[i]! - dt;
      if (life <= 0) continue;
      let vx = this.vx[i]! * drag;
      let vy = this.vy[i]! * drag + 160 * dt;
      if (pull > 0) {
        flow.sample(this.x[i]!, this.y[i]!, v);
        vx += (v.x - vx) * pull;
        vy += (v.y - vy) * pull;
      }
      this.x[w] = this.x[i]! + vx * dt;
      this.y[w] = this.y[i]! + vy * dt;
      this.vx[w] = vx;
      this.vy[w] = vy;
      this.life[w] = life;
      this.maxLife[w] = this.maxLife[i]!;
      this.size[w] = this.size[i]!;
      this.color[w] = this.color[i]!;
      w++;
    }
    this.count = w;
    for (let i = 0; i < this.max; i++) {
      const p = this.sprites[i]!;
      if (i >= this.count) {
        if (p.alpha !== 0) p.alpha = 0;
        continue;
      }
      const t = this.life[i]! / this.maxLife[i]!;
      p.x = this.x[i]!;
      p.y = this.y[i]!;
      p.alpha = Math.min(1, t * 1.4);
      const s = this.size[i]! * (0.55 + 0.45 * t);
      p.scaleX = s;
      p.scaleY = s;
      p.tint = this.color[i]!;
    }
  }

  clear(): void {
    this.count = 0;
  }
}
