import { toDrawing } from "@locus-forge/locus-draw/source";
import { buildScene, DrawSceneError } from "@locus-forge/locus-draw/scene";
import {
  inspectPresentation,
  reconcilePresentation,
} from "@locus-forge/locus-draw/geometry";
import { verifyNestedInputs, verifyActualGroups } from "./boundary-cases.mjs";
const api = {
  toDrawing,
  buildScene,
  DrawSceneError,
  inspectPresentation,
  reconcilePresentation,
};
console.log(
  JSON.stringify({
    node: process.version,
    ...verifyNestedInputs(api),
    ...verifyActualGroups(api),
  }),
);
