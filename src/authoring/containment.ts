import type { PlacedBlock } from "./bounds.js";

// Named GroupBlock children may shadow ordinary instance properties.
interface Insets {
  x: number;
  y: number;
  header: number;
}

interface Containment {
  children: readonly PlacedBlock[];
  insets?: Insets;
}

export const containment = new WeakMap<PlacedBlock, Containment>();

export function contain(parent: PlacedBlock, children: readonly PlacedBlock[], insets?: Insets): void {
  containment.set(parent, { children, insets });
}
