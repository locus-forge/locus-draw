import { buildDiagramSpec } from "@locus-forge/locus-draw";

const result = buildDiagramSpec({
  template: "sequence.interaction",
  title: "Rename a document",
  participants: [
    { id: "editor", name: "Editor" },
    { id: "handler", name: "Command handler" },
    { id: "journal", name: "Event journal" },
    { id: "view", name: "Read model" },
  ],

messages: [
    { id: "rename", from: "editor", to: "handler", label: "Rename document", kind: "call" },
    { id: "store", from: "handler", to: "journal", label: "DocumentRenamed", kind: "call" },
    { id: "project", from: "journal", to: "view", label: "project DocumentRenamed", kind: "call" },
    { id: "read", from: "view", to: "editor", label: "updated document title", kind: "return" },
  ],
}, { seed: 73 });

if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
result.scene.write(process.argv[2] ?? "draw-code.excalidraw");
