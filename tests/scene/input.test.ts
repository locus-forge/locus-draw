import { it } from "vitest";
import { toDrawing } from "../../src/source/index.js";
import { buildScene, DrawSceneError, presentation } from "../../src/scene/index.js";
import { createLayoutRuntime } from "../../src/graph-layout/engines-node.js";
import { verifyInputContract, verifyNeutralGrid } from "../installed/presentation/input-cases.mjs";
const api = {toDrawing, buildScene, DrawSceneError, presentation};
it("admits the complete declared visual contract before layout without mutation", () => verifyInputContract(api));
it("keeps neutral grid coordinates and gaps independent from source quotas", async () => verifyNeutralGrid(api, await createLayoutRuntime()));
