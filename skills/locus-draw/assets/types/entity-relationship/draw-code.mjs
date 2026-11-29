import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 612, now: 0, background: "#ffffff" });
const ink = "#243247";
const border = "#64748b";
const width = 182;
const top = 77;
scene.text(24, 24, "Library loans", { color: ink, family: 2, size: 28 });

function entity(id, name, fields, x) {
  const frame = scene.rect(x, top, width, 51 + fields.length * 24, { color: border });
  frame.id = id;
  frame.backgroundColor = "#f8fafc";
  const title = scene.text(x + 12, top + 9, name, { color: ink, family: 2, size: 21 });
  const divider = scene.line([[x, top + 38], [x + width, top + 38]], { color: border });
  const rows = fields.map((field, index) => scene.text(x + 12, top + 48 + 24 * index, field, {
    color: ink, family: 2, size: 15,
  }));
  scene.group([frame, title, divider, ...rows]);
}

const memberX = 24;
const loanX = 390;
entity("member", "Member", ["* id: UUID (PK)", "* name: Text"], memberX);
entity("loan", "Loan", ["* id: UUID (PK)", "* member_id: UUID (FK)", "* due_on: Date"], loanX);

const y = top + 73;
scene.line([[memberX + width, y], [loanX, y]], { color: ink, strokeWidth: 2 });
scene.text(242, y - 23, "borrows", { color: ink, family: 2, align: "center", width: 112, size: 16 });
scene.text(214, y + 6, "1", { color: ink, family: 2, size: 16 });
scene.text(344, y + 6, "0..*", { color: ink, family: 2, size: 16 });
scene.write(process.argv[2] ?? "draw-code.excalidraw");
