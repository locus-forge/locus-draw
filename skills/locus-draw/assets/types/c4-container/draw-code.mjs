import { buildDiagramSpec } from "@locus-forge/locus-draw";

const output = process.argv[2] ?? "draw-code.excalidraw";
const result = buildDiagramSpec({
  template: "c4.container",
  palette: "c4-blue",
  title: "Library Loans deployment",
  system: {
    id: "library-loans",
    name: "Library Loans",
    description: "Processes and stores library loans.",
    containers: [
      {
        id: "reader-web",
        name: "Reader Web",
        technology: "React",
        description: "Lets readers request loans.",
      },
      {
        id: "loan-api",
        name: "Loan API",
        technology: "Node.js",
        description: "Handles loan requests.",
      },
      {
        id: "loan-store",
        name: "Loan Store",
        technology: "PostgreSQL",
        description: "Stores loan records.",
      },
    ],
  },
  relationships: [
    {
      id: "request-loan",
      from: "reader-web",
      to: "loan-api",
      description: "Requests a loan",
      technology: "HTTPS",
    },
    {
      id: "record-loan",
      from: "loan-api",
      to: "loan-store",
      description: "Records the loan",
      technology: "SQL",
    },
  ],
}, { seed: 102 });

for (const diagnostic of result.diagnostics) {
  console.error(diagnostic.code, diagnostic.path, diagnostic.message);
}
if (!result.ok) process.exit(1);
result.scene.write(output);
