import { it } from "vitest";
import { toDrawing } from "../../src/source/index.js";
import { buildScene, DrawSceneError } from "../../src/scene/index.js";
import {
  inspectPresentation,
  reconcilePresentation,
} from "../../src/geometry/index.js";
import {
  verifyNestedInputs,
  verifyActualGroups,
} from "../installed/presentation/boundary-cases.mjs";
const api = {
  toDrawing,
  buildScene,
  DrawSceneError,
  inspectPresentation,
  reconcilePresentation,
};
it("rejects undeclared nested visual fields at precise paths without mutating input", () =>
  verifyNestedInputs(api));
it("inspects actual node/edge group membership before any repair while retaining legacy groups", () =>
  verifyActualGroups(api));
