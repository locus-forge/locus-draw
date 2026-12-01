import type { Box } from '../graph-layout/types.js';
import type { DrawLayoutInput, SceneElementView } from '../scene/types.js';

export type Area = NonNullable<DrawLayoutInput['areas']>[number];
export type SizedElement = SceneElementView & Box;
export type ElementReporter = (code: string, element: SceneElementView | null | undefined, message: string) => void;

export type LegendSample = Pick<Box, 'width' | 'height'> & Pick<SceneElementView,
  'type' | 'points' | 'roundness' | 'strokeColor' | 'backgroundColor' | 'strokeStyle'
  | 'fillStyle' | 'roughness' | 'opacity' | 'startArrowhead' | 'endArrowhead'> & { strokeWidth: number };

export type ProtectedPart = {
  area?: Area;
  role: string;
  type: string;
  text?: string;
  fontSize?: number;
  fontFamily?: number;
  lineHeight?: number;
  groupId: string;
  sample?: LegendSample;
  sampleNodeId?: string;
} & ({ mapped: true; subjectId: string } | { mapped: false; subjectId?: string });
