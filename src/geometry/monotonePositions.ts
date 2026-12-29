/**
 * Non-decreasing positions with the given gaps, closest to `desired` in squared distance
 * (pool-adjacent-violators on t_i - offset_i), clamped into [low, high]; null when the side is too short.
 */
export function monotonePositions(desired: number[], gaps: number[], low: number, high: number) {
  const offsets = [0];
  for (const gap of gaps) offsets.push(offsets.at(-1)! + gap);
  if (offsets.at(-1)! > high - low + 1e-9) return null;
  const blocks: { sum: number; count: number }[] = [];
  desired.forEach((value, index) => {
    blocks.push({ sum: value - offsets[index], count: 1 });
    while (blocks.length > 1 && blocks.at(-2)!.sum / blocks.at(-2)!.count > blocks.at(-1)!.sum / blocks.at(-1)!.count) {
      const last = blocks.pop()!;
      blocks.at(-1)!.sum += last.sum;
      blocks.at(-1)!.count += last.count;
    }
  });
  const positions = blocks.flatMap(block => Array.from({ length: block.count }, () => block.sum / block.count))
    .map((level, index) => level + offsets[index]);
  for (let index = 0; index < positions.length; index += 1) {
    positions[index] = Math.max(positions[index], index ? positions[index - 1] + gaps[index - 1] : low);
  }
  for (let index = positions.length - 1; index >= 0; index -= 1) {
    positions[index] = Math.min(positions[index], index < positions.length - 1 ? positions[index + 1] - gaps[index] : high);
  }
  return positions;
}
