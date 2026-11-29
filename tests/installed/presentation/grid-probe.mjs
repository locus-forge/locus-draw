import { toDrawing } from "@locus-forge/locus-draw/source";
import { buildScene, DrawSceneError } from "@locus-forge/locus-draw/scene";
import { createLayoutRuntime } from "@locus-forge/locus-draw/graph-layout/engines";
import { verifyNeutralGrid } from "./input-cases.mjs";
console.log(JSON.stringify({node: process.version, ...verifyNeutralGrid({toDrawing, buildScene, DrawSceneError}, await createLayoutRuntime())}));
