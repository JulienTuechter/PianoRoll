/**
 * Facade für die Strömungseffekte der Bühne. Der Renderer spricht nur mit dieser Klasse:
 * einrichten, Größe, pro Frame füttern, zeichnen, abbauen.
 *
 * Innen:
 *   FlowDriver ──Impulse──▶ FlowBroadcast ──▶ GridFlowField (CPU, für mitwirbelnde Funken)
 *                                         └─▶ WebGLFluid    (GPU, sichtbarer Rauch; optional)
 * Ohne Rauch (Qualität „Niedrig“ oder kein WebGL2) läuft nur das CPU-Feld weiter.
 */
import type { FlowField, FlowSink, Steppable } from './flow';
import { FlowBroadcast, NullFlow } from './flow';
import { FlowDriver, type FlowInput } from './flow-driver';
import { WebGLFluid, type FluidConfig } from './fluid/webgl-fluid';
import { GridFlowField } from './grid-flow-field';

export interface FlowProfile {
  /** Strömungseffekte überhaupt an (aus bei reduzierter Bewegung) */
  enabled: boolean;
  /** Sichtbarer Rauch auf der GPU; false = nur Strömung für die Funken */
  fluid: false | Partial<FluidConfig>;
}

/** Sichtbare Flüssigkeit, unabhängig von der Technik dahinter (WebGL2 heute, WebGPU denkbar) */
export interface FluidSurface extends FlowSink, Steppable {
  readonly canvas: HTMLCanvasElement;
  resize(width: number, height: number): void;
  render(): void;
  destroy(): void;
}

/** Erzeugt die Flüssigkeit oder null, wenn nicht möglich; austauschbar für Tests */
export type FluidFactory = (canvas: HTMLCanvasElement, config: Partial<FluidConfig>) => FluidSurface | null;

export class FlowSystem {
  private readonly grid = new GridFlowField();
  private readonly broadcast = new FlowBroadcast();
  private readonly driver = new FlowDriver(this.broadcast);
  private fluid: FluidSurface | null = null;
  private fluidKey = '';
  private enabled = false;
  private host: HTMLElement | null = null;
  private before: Element | null = null;
  private width = 0;
  private height = 0;

  constructor(private readonly createFluid: FluidFactory = (c, cfg) => WebGLFluid.create(c, cfg)) {}

  /** Strömung für die Funken (Null Object, solange aus) */
  get field(): FlowField {
    return this.enabled ? this.grid : NullFlow;
  }

  get hasFluid(): boolean {
    return this.fluid !== null;
  }

  /** Der Rauch-Canvas wird im Host vor `before` eingehängt (also unter Text und Zeichen) */
  mount(host: HTMLElement, before: Element | null): void {
    this.host = host;
    this.before = before;
  }

  configure(profile: FlowProfile): void {
    if (profile.enabled !== this.enabled) {
      this.enabled = profile.enabled;
      if (this.enabled) this.broadcast.add(this.grid);
      else this.broadcast.remove(this.grid);
      this.grid.resize(this.width, this.height);
    }
    const wanted = profile.enabled && profile.fluid ? profile.fluid : null;
    const key = wanted ? JSON.stringify(wanted) : '';
    // Ohne Host (vor mount) später erneut versuchen
    if (key === this.fluidKey || (wanted && !this.host)) return;
    this.fluidKey = key;
    this.dropFluid();
    if (wanted && this.host) this.fluid = this.spawnFluid(this.host, wanted);
  }

  resize(width: number, fallHeight: number): void {
    this.width = width;
    this.height = fallHeight;
    this.grid.resize(width, fallHeight);
    const fluid = this.fluid;
    if (!fluid) return;
    fluid.canvas.style.width = `${width}px`;
    fluid.canvas.style.height = `${fallHeight}px`;
    fluid.canvas.style.display = fallHeight > 0 ? '' : 'none';
    if (fallHeight > 0) fluid.resize(width, fallHeight);
  }

  /** Pro Frame: Impulse aus Anschlägen und gehaltenen Noten, dann einen Zeitschritt rechnen */
  update(input: FlowInput): void {
    if (!this.enabled || this.height <= 0) return;
    this.driver.drive(input, this.height);
    this.grid.step(input.dt);
    this.fluid?.step(input.dt);
  }

  render(): void {
    if (this.enabled && this.height > 0) this.fluid?.render();
  }

  destroy(): void {
    this.dropFluid();
    this.broadcast.remove(this.grid);
    this.host = null;
    this.before = null;
  }

  private spawnFluid(host: HTMLElement, config: Partial<FluidConfig>): FluidSurface | null {
    const canvas = document.createElement('canvas');
    canvas.className = 'scene-fluid';
    canvas.setAttribute('aria-hidden', 'true');
    host.insertBefore(canvas, this.before && this.before.parentNode === host ? this.before : null);
    const fluid = this.createFluid(canvas, config);
    if (!fluid) {
      canvas.remove();
      return null;
    }
    this.broadcast.add(fluid);
    this.fluid = fluid;
    this.resize(this.width, this.height);
    return fluid;
  }

  private dropFluid(): void {
    const fluid = this.fluid;
    if (!fluid) return;
    this.fluid = null;
    this.broadcast.remove(fluid);
    fluid.destroy();
    fluid.canvas.remove();
  }
}
