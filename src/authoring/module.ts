import type { AssetPorts } from "../assets/ports.js";
import { PlacedBlock, REFRESH_BLOCK_BOUNDS, TRANSLATE_BLOCK } from "./bounds.js";
import { contain } from "./containment.js";
import type { ConnectionPort, ConnectOptions, FitPanelOptions } from "./layout.js";
import type { AssetPlacementOptions, Scene } from "./scene.js";

/** A pin retains the block, never a copy of its coordinates. */
export class PortRef {
  constructor(readonly block: PlacedBlock, readonly endpoint: ConnectionPort) {}
  get bounds() { return this.block.bounds; }
  get bindingTarget() { return this.block.bindingTarget; }
}

export type ConnectionTarget = PlacedBlock | PortRef;
export type ModulePorts = Record<string, ConnectionTarget>;

export function resolveLink(start: ConnectionTarget, end: ConnectionTarget, options: ConnectOptions) {
  return {
    source: start instanceof PortRef ? start.block : start,
    target: end instanceof PortRef ? end.block : end,
    options: {
      ...options,
      from: options.from ?? (start instanceof PortRef ? start.endpoint : undefined),
      to: options.to ?? (end instanceof PortRef ? end.endpoint : undefined),
    },
  };
}

export interface ModuleOptions<P extends ModulePorts> {
  frame?: FitPanelOptions;
  ports?: P;
  overlay?: boolean;
}

export interface SvgComponentOptions extends AssetPlacementOptions {
  size?: number;
  ports?: AssetPorts;
}

export class ModuleBlock<P extends ModulePorts = ModulePorts> extends PlacedBlock {
  constructor(
    readonly id: string,
    readonly block: PlacedBlock,
    readonly ports: P,
    readonly overlay = false,
  ) {
    super(block.elements, block.bounds);
    this.bindingTarget = block.bindingTarget;
    contain(this, [block]);
  }

  port(name: "self"): PlacedBlock;
  port<K extends keyof P & string>(name: K): P[K];
  port(name: string): ConnectionTarget {
    if (name === "self") return this.block;
    if (!Object.hasOwn(this.ports, name)) throw new Error(`No port "${name}" on "${this.id}".`);
    return this.ports[name];
  }

  override translated(dx: number, dy: number): this {
    this.block[TRANSLATE_BLOCK](dx, dy);
    this.elements = this.block.elements;
    this.bounds = this.block.bounds;
    return this;
  }

  override [REFRESH_BLOCK_BOUNDS](): void {
    this.block[REFRESH_BLOCK_BOUNDS]();
    this.elements = this.block.elements;
    this.bounds = this.block.bounds;
  }
}

export function defineComponent<Props, P extends ModulePorts>(
  name: string, build: (scene: Scene, props: Props) => ModuleBlock<P>,
): (scene: Scene, props: Props) => ModuleBlock<P> {
  return (scene, props) => {
    const result = build(scene, props);
    if (!(result instanceof ModuleBlock)) throw new Error(`Component "${name}" must return a scene module.`);
    return result;
  };
}
