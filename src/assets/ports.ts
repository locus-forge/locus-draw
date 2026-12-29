export interface AssetPort {
  u: number;
  v: number;
  side: "left" | "right" | "top" | "bottom";
}

export type AssetPorts = Record<string, AssetPort>;

/** Edge pins use the image itself as the native Excalidraw binding target. */
export function checkAssetPorts(value: unknown, context: string): asserts value is AssetPorts {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Expected a port map for ${context}.`);
  }
  for (const [name, port] of Object.entries(value)) {
    const { u, v, side } = port ?? {};
    if (!name.trim() || name === "self" || !Number.isFinite(u) || !Number.isFinite(v)
      || u < 0 || u > 1 || v < 0 || v > 1
      || !(side === "left" && u === 0 || side === "right" && u === 1
        || side === "top" && v === 0 || side === "bottom" && v === 1)) {
      throw new Error(`Invalid port "${name}" on ${context}. Use a normalized point on the specified side.`);
    }
  }
}
