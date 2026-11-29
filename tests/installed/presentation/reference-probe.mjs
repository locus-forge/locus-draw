import { toDrawing } from "@locus-forge/locus-draw/source";
import { buildScene, DrawSceneError } from "@locus-forge/locus-draw/scene";
import { createLayoutRuntime } from "@locus-forge/locus-draw/graph-layout/engines";
import { verifyVisualReferences } from "./reference-cases.mjs";
console.log(JSON.stringify({node: process.version,
  ...verifyVisualReferences({toDrawing, buildScene, DrawSceneError}, await createLayoutRuntime())}));
