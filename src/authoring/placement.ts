/** A primitive can take either its content alone or a complete leading x, y pair.
 * Only the final options object can be optional, so the lengths never overlap.
 */
export type Placement<T extends unknown[]> = T | [x: number, y: number, ...T];

export function withOrigin<T extends unknown[]>(args: Placement<T>, maxLocalArgs: number): [number, number, ...T] {
  return (args.length > maxLocalArgs ? args : [0, 0, ...args]) as [number, number, ...T];
}
