import { it } from "vitest";
import { toDrawing } from "../../src/source/index.js";
import { buildScene, DrawSceneError } from "../../src/scene/index.js";
import { createLayoutRuntime } from "../../src/graph-layout/engines-node.js";
import { verifyVisualReferences } from "../installed/presentation/reference-cases.mjs";
it("checks every visual reference and identity namespace before rendering", async () =>
  verifyVisualReferences({toDrawing, buildScene, DrawSceneError}, await createLayoutRuntime()));
