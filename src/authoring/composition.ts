import { monotonePositions } from "../geometry/monotonePositions.js";
import {
  Bounds, PlacedBlock, boundsFor, elementBounds, inflateBounds, polylineIntersectsBounds, type ElementLike,
} from "./bounds.js";
import { containment } from "./containment.js";
import {
  boundsForObstacle, connectionPorts, connectRouted, type ConnectionPort, type ConnectOptions, type RoutedConnection,
} from "./layout.js";
import { ModuleBlock, resolveLink, type ConnectionTarget } from "./module.js";
import type { Scene } from "./scene.js";

export interface CompositionIssue {
  code: "sibling-overlap" | "child-outside-parent" | "arrow-through-block";
  severity: "error";
  ids: string[];
  message: string;
}

export interface CompositionReport {
  ok: boolean;
  issues: CompositionIssue[];
  errors: CompositionIssue[];
  warnings: never[];
}

interface Link {
  source: PlacedBlock;
  target: PlacedBlock;
  options: ConnectOptions;
}

function box(block: PlacedBlock): Bounds {
  if (block.bindingTarget) return elementBounds(block.bindingTarget);
  return containment.has(block) ? boundsFor(block.elements) : block.bounds;
}

function name(block: PlacedBlock): string {
  return block instanceof ModuleBlock ? block.id : String(block.elements.find(e => e.type === "text")?.text
    ?? block.bindingTarget?.id ?? block.elements[0]?.id ?? "group");
}

function overlaps(a: Bounds, b: Bounds, gap: number): boolean {
  return Math.min(a.right - b.left, b.right - a.left, a.bottom - b.top, b.bottom - a.top) + gap > 1e-6;
}

function includes(outer: PlacedBlock, inner: PlacedBlock): boolean {
  return outer === inner || (inner.elements.length > 0 && inner.elements.every(e => outer.elements.includes(e)));
}

function inspect(roots: PlacedBlock[], gap: number, issues: CompositionIssue[], aligned?: Set<PlacedBlock>): PlacedBlock[] {
  const measured: PlacedBlock[] = [];
  function visit(block: PlacedBlock, parent?: PlacedBlock): void {
    const bounds = box(block);
    const inset = parent && containment.get(parent)?.insets;
    if (parent && inset) {
      const frame = box(parent);
      if (bounds.left < frame.left + inset.x - 1e-6 || bounds.right > frame.right - inset.x + 1e-6
        || bounds.top < frame.top + inset.y + inset.header - 1e-6 || bounds.bottom > frame.bottom - inset.y + 1e-6) {
        issues.push({ code: "child-outside-parent", severity: "error", ids: [name(parent), name(block)],
          message: `"${name(block)}" lies outside the content area of "${name(parent)}".` });
      }
    }
    if (block instanceof ModuleBlock && block.overlay) return;
    const relation = containment.get(block);
    if (block.bindingTarget || !relation?.children.length) measured.push(block);
    if (!relation) return;
    const siblings: PlacedBlock[] = [];
    for (const child of relation.children) {
      visit(child, block);
      if (aligned?.has(child) && !relation.insets) aligned.add(block);
      if (child instanceof ModuleBlock && child.overlay) continue;
      for (const other of siblings) {
        if (overlaps(box(child), box(other), gap)) {
          issues.push({ code: "sibling-overlap", severity: "error", ids: [name(other), name(child)],
            message: `Sibling overlap or insufficient clearance between "${name(other)}" and "${name(child)}".` });
        }
      }
      siblings.push(child);
    }
    // Rails moved before inspection. Reuse the measured geometry along their active group paths.
    if (aligned?.has(block) && !relation.insets) {
      block.bounds = block instanceof ModuleBlock ? block.block.bounds : block.bindingTarget ? boundsFor(block.elements) : bounds;
    }
  }
  for (const root of roots) visit(root);
  return measured;
}

// Only descend through frames containing an endpoint. An unrelated frame
// protects its title, padding and children as a single obstacle.
function routeObstacles(blocks: PlacedBlock[], { source, target, options }: Link) {
  const relevant = (b: PlacedBlock) => includes(b, source) || includes(b, target)
    || includes(source, b) || includes(target, b);
  const obstacles: { id: string; bounds: Bounds }[] = [];
  for (const block of blocks) {
    if (relevant(block)) continue;
    const bounds = box(block);
    if (!obstacles.some(({ bounds: b }) => b.left <= bounds.left && b.right >= bounds.right
      && b.top <= bounds.top && b.bottom >= bounds.bottom)) obstacles.push({ id: name(block), bounds });
  }
  for (const extra of options.obstacles ?? []) {
    if (extra instanceof PlacedBlock && relevant(extra)) continue;
    const bounds = boundsForObstacle(extra);
    if (![source, target].some(({ bounds: b }) => b.x === bounds.x && b.y === bounds.y
      && b.width === bounds.width && b.height === bounds.height)) {
      obstacles.push({ id: extra instanceof PlacedBlock ? name(extra) : "explicit obstacle", bounds });
    }
  }
  return obstacles;
}

// Sort both incoming and outgoing ends by their partners on the opposite side.
// An explicit slot is an author's decision. Never move it to make room.
function placePorts(links: Link[]): void {
  type Pin = { port: ConnectionPort; partner: number; length: number };
  const sides = new Map<string, Pin[]>();
  function add(block: PlacedBlock, port: ConnectionPort, opposite: Bounds) {
    const horizontal = port.side === "top" || port.side === "bottom";
    const key = `${block.bindingTarget?.id}:${port.side}`;
    const pins = sides.get(key) ?? [];
    pins.push({ port, partner: horizontal ? opposite.centerX : opposite.centerY,
      length: horizontal ? block.bounds.width : block.bounds.height });
    sides.set(key, pins);
  }
  for (const { source, target, options } of links) {
    const a = source.bounds, b = target.bounds;
    const dx = b.centerX - a.centerX, dy = b.centerY - a.centerY;
    options.direction ??= Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "lr" : "rl") : (dy > 0 ? "td" : "bt");
    const { from, to } = connectionPorts(options);
    add(source, options.from = { ...from }, b);
    add(target, options.to = { ...to }, a);
  }
  for (const pins of sides.values()) {
    if (pins.length < 2) continue;
    const length = pins[0].length;
    const reserved = pins.flatMap(p => p.port.slot === undefined ? [] : [p.port.slot]);
    const free = pins.filter(p => p.port.slot === undefined).sort((a, b) => a.partner - b.partner);
    if (!free.length) continue;
    const spacing = Math.min(18 / length, 0.9 / (pins.length - 1));
    const positions = monotonePositions(free.map(() => 0.5), free.slice(1).map(() => spacing), 0.05, 0.95)!;
    if (!reserved.length) {
      free.forEach((pin, i) => { pin.port.slot = positions[i]; });
      continue;
    }
    for (const [index, pin] of free.entries()) {
      const preferred = positions[index];
      const candidates = [preferred, ...reserved.flatMap(x => [x - spacing, x + spacing]), 0.05, 0.95]
        .filter(x => x >= 0.05 && x <= 0.95);
      const score = (x: number) => Math.min(spacing, ...reserved.map(y => Math.abs(y - x)));
      candidates.sort((a, b) => score(b) - score(a) || Math.abs(a - preferred) - Math.abs(b - preferred));
      pin.port.slot = candidates[0];
      reserved.push(pin.port.slot);
    }
  }
}

export class Composition {
  root?: PlacedBlock;
  minGap = 0;
  readonly modules: ModuleBlock[] = [];
  readonly alignRails: Array<() => PlacedBlock> = [];
  private readonly links: Link[] = [];
  private routes: RoutedConnection[] = [];
  private geometry: unknown[] = [];
  private routeGroups: string[][] = [];

  connect(start: ConnectionTarget, end: ConnectionTarget, options: ConnectOptions): void {
    this.links.push(resolveLink(start, end, { bindings: true, ...options }));
  }

  validate(scene: Scene): CompositionReport {
    const aligned = this.alignRails.length ? new Set(this.alignRails.map(align => align())) : undefined;
    const endpoints = this.links.flatMap(link => [link.source, link.target]);
    const candidates = [...new Set([...this.modules, ...endpoints])];
    const roots = this.root ? [this.root] : candidates.filter((block, index) =>
      !candidates.some((parent, i) => i !== index && includes(parent, block)
        && (parent.elements.length > block.elements.length || i < index)));
    const issues: CompositionIssue[] = [];
    const measured = inspect(roots, this.minGap, issues, aligned);
    if (!issues.length) {
      const boxes = [...measured, ...endpoints].map(box);
      for (const { options } of this.links) {
        for (const extra of options.obstacles ?? []) boxes.push(boundsForObstacle(extra));
      }
      const geometry: unknown[] = boxes.flatMap(b => [b.x, b.y, b.width, b.height]);
      for (const { bindingTarget: target } of endpoints) {
        geometry.push(target, target?.id, target?.angle, target?.isDeleted);
      }
      if (this.routes.length !== this.links.length || geometry.length !== this.geometry.length
        || geometry.some((v, i) => v !== this.geometry[i])) {
        this.draw(scene, measured, issues);
        if (!issues.length) this.geometry = geometry;
      } else {
        this.syncRouteGroups();
      }
    }
    return { ok: !issues.length, issues, errors: issues, warnings: [] };
  }

  private syncRouteGroups(): void {
    const updates: Array<{ index: number; arrow: string[]; label?: string[]; common: string[] }> = [];
    for (let index = 0; index < this.links.length; index++) {
      const common = commonGroups(this.links[index]);
      const prevCommon = this.routeGroups[index] ?? [];
      const route = this.routes[index];
      const arrow = syncGroupIds(route.arrow.groupIds, prevCommon, common);
      const label = route.label ? syncGroupIds(route.label.groupIds, prevCommon, common) : undefined;
      if (sameIds(prevCommon, common) && sameGroupIds(route.arrow.groupIds, arrow)
        && (!route.label || sameGroupIds(route.label.groupIds, label!))) {
        continue;
      }
      updates.push({ index, arrow, label, common });
    }
    const rollback: Array<[ElementLike, unknown]> = [];
    try {
      for (const update of updates) {
        const route = this.routes[update.index];
        const prevArrow = route.arrow.groupIds;
        route.arrow.groupIds = update.arrow;
        rollback.push([route.arrow, prevArrow]);
        if (route.label && update.label) {
          const prevLabel = route.label.groupIds;
          route.label.groupIds = update.label;
          rollback.push([route.label, prevLabel]);
        }
      }
      for (const update of updates) this.routeGroups[update.index] = update.common;
    } catch (error) {
      for (let i = rollback.length - 1; i >= 0; i--) {
        const [element, prev] = rollback[i];
        element.groupIds = prev;
      }
      throw error;
    }
  }

  private draw(scene: Scene, measured: PlacedBlock[], issues: CompositionIssue[]): void {
    const links = this.links.map(link => ({ ...link, options: { ...link.options } }));
    placePorts(links);
    const removed = new Set(this.routes.flatMap(route => route.label ? [route.arrow, route.label] : [route.arrow]));
    const arrowIds = new Set(this.routes.map(route => route.arrow.id));
    const original = scene.elements.slice();
    const previous = new Map<ElementLike, unknown>();
    const next: RoutedConnection[] = [];
    const nextGroups: string[][] = [];
    try {
      for (const { source, target } of links) {
        for (const { bindingTarget } of [source, target]) {
          if (!bindingTarget || previous.has(bindingTarget)) continue;
          previous.set(bindingTarget, bindingTarget.boundElements);
          if (arrowIds.size && Array.isArray(bindingTarget.boundElements)) {
            bindingTarget.boundElements = bindingTarget.boundElements.filter(ref => !arrowIds.has(ref.id));
          }
        }
      }
      if (removed.size) scene.elements.splice(0, scene.elements.length, ...original.filter(e => !removed.has(e)));
      for (const [index, link] of links.entries()) {
        const { source, target, options } = link;
        const obstacles = routeObstacles(measured, link);
        const route = connectRouted(scene, source, target, {
          ...options, obstacles: obstacles.map(obstacle => obstacle.bounds),
        });
        // A connection internal to a frame belongs to that same Excalidraw group.
        const common = commonGroups(link);
        const prevRoute = this.routes[index];
        const prevCommon = this.routeGroups[index] ?? [];
        route.arrow.groupIds = prevRoute ? syncGroupIds(prevRoute.arrow.groupIds, prevCommon, common) : [...common];
        if (route.label) {
          route.label.groupIds = prevRoute?.label
            ? syncGroupIds(prevRoute.label.groupIds, prevCommon, common)
            : [...common];
        }
        next.push(route);
        nextGroups.push(common);
        for (const { id, bounds } of obstacles) {
          if (polylineIntersectsBounds(route.points, inflateBounds(bounds, -1e-6))) {
            issues.push({ code: "arrow-through-block", severity: "error", ids: [String(route.arrow.id), id],
              message: `Arrow from "${name(source)}" to "${name(target)}" crosses "${id}".` });
          }
        }
      }
      if (!issues.length) {
        this.routes = next;
        this.routeGroups = nextGroups;
      }
    } finally {
      if (this.routes !== next) {
        scene.elements.splice(0, scene.elements.length, ...original);
        for (const [target, refs] of previous) if (target.boundElements !== refs) target.boundElements = refs;
      }
    }
  }
}

function asGroupIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const id of value) {
    if (typeof id === "string" && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

function commonGroups(link: Link): string[] {
  const from = asGroupIds(link.source.bindingTarget?.groupIds);
  const to = new Set(asGroupIds(link.target.bindingTarget?.groupIds));
  return from.filter(id => to.has(id));
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

function sameGroupIds(value: unknown, expected: readonly string[]): boolean {
  return Array.isArray(value) && value.length === expected.length && value.every((id, index) => id === expected[index]);
}

function syncGroupIds(current: unknown, prevCommon: readonly string[], nextCommon: readonly string[]): string[] {
  const existing = asGroupIds(current);
  const prevSet = new Set(prevCommon);
  const nextSet = new Set(nextCommon);
  const manual = existing.filter(id => !prevSet.has(id) && !nextSet.has(id));
  if (!manual.length) return [...nextCommon];
  const kept = existing.filter(id => !prevSet.has(id) || nextSet.has(id));
  let lastOrder = -1;
  for (const id of kept) {
    if (!nextSet.has(id)) continue;
    const order = nextCommon.indexOf(id);
    if (order < lastOrder) return [...nextCommon, ...manual];
    lastOrder = order;
  }
  const merged: string[] = [];
  let cursor = 0;
  for (const id of kept) {
    if (nextSet.has(id)) {
      while (nextCommon[cursor] !== id) merged.push(nextCommon[cursor++]);
      merged.push(nextCommon[cursor++]);
    } else {
      merged.push(id);
    }
  }
  while (cursor < nextCommon.length) merged.push(nextCommon[cursor++]);
  return merged;
}
