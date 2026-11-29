import { toDrawing } from "@locus-forge/locus-draw/source";
import { buildScene, DrawSceneError, presentation } from "@locus-forge/locus-draw/scene";
import { verifyInputContract } from "./input-cases.mjs";
console.log(JSON.stringify({node: process.version, ...verifyInputContract({toDrawing, buildScene, DrawSceneError, presentation})}));
