import { Scene, SCENE_EPOCH, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 714, now: SCENE_EPOCH, background: "#ffffff" });
const node = (id, title, ...children) => ({ id, title, children });

const root = node("ml-tests", "Statistical tests in ML",
  node("scope", "Scope and tool taxonomy",
    node("hypothesis", "Hypothesis tests"),
    node("detectors", "Drift detectors")),
  node("reporting", "Effect sizes and reporting",
    node("intervals", "Confidence intervals"),
    node("multiplicity", "Multiple comparisons")),
  node("numeric", "Numeric tests"),
  node("categorical", "Categorical and paired tests"),
  node("models", "Comparing ML models",
    node("cv-test", "Cross-validated t-test"),
    node("mcnemar", "McNemar test")),
  node("batch", "Batch drift monitoring"),
  node("online", "Online drift detectors"),
  node("calibration", "Calibration and deployment"));

layout.mindMap(scene, { root });
scene.write(process.argv[2] ?? "mind-map.excalidraw");
