# Choose the explanation

Keep the original question, audience, evidence and constraints. Finish
“After looking, the reader can …” in one sentence. Start with whichever
choice the user made. For a named notation, go straight to [diagram types](../composition-types/index.md)
and the chosen route's limits.

| Start with | Decide | Example |
| --- | --- | --- |
| [Reader questions](reader-questions.md) | What the reader should understand or do | Why can a selected seat become unavailable? |
| [Output formats](output-formats.md) | What the recipient gets and in what order | One image, a deck or a static storyboard |
| [Visual forms](visual-forms.md) | What the whole drawing or one part looks like | A wireframe beside a service schematic |

Use only the prompts you need. Replace bracketed fields with the same facts
across views. Combine them for this request. Keep file type separate.
For example, change one image to three frames while keeping the hold rule,
or keep the image and switch from explaining the rule to showing how to book.
A [deck](output-formats.md#slide-deck) can combine several forms.
A [composite diagram](visual-forms.md#composite-diagram) can itself contain diagrams.

- **How does it work?** Show [architecture and change](reader-questions.md#architecture-and-change).
  State the supported scope. Connect responsibilities and state to a change,
  the rule that affects it and the result that returns. Screen order cannot
  establish the architecture. Recover missing facts, state the limit or ask
  one material question.
- **How do I do it?** Give a [procedure](reader-questions.md#procedure) with
  exact actions and a completion check. Removing buttons or changing the
  title cannot turn it into a system explanation.
- **Will it fit?** Keep the requested notation, level and medium. If a view
  would omit a fact or Draw cannot deliver the requested file, explain the
  gap and get agreement before adding a view, changing format or offering
  stills in place of live UI, CAD, a slide file or a video.

Read the title alone. Does it name the principle or the user's action?
Hide the title, controls and badges. Can the reader still trace the rule
and its effect? Restore the controls to check a procedure. Separate what
is visible, stated only in text, interactive or missing. Trace endpoints
at the intended size. For an independent check, preserve the reader's
first account before giving hints. [Check the export](../composition-types/reader-checks.md) separately.

## Source record

In new or substantially revised sources, record the reader's purpose, whole
output, composition and authoring version. Use four plain comment lines
after any required prologue. The question can follow separately. Keep
strict JSON unchanged. Avoid block comments and reserved metadata. Check
for dropped comments after conversion.

See [JavaScript comments](../diagrams-js/authoring.md#source-comments) and [PlantUML comments](../diagrams-plantuml/authoring.md#source-comments).
For two views of the same facts, try [one dependency, two calls](../diagrams-js/dependency-and-sequence.md#one-dependency-two-calls).

## Build caption

Resolve Draw in the project that actually authors or builds the source.
Use the manifest beside the loaded module if the command runs elsewhere.
For a [global installation](../setup/installation.md#projects-without-local-node_modules)
use the same Node and package resolution as the authoring command.

```sh
# Run from the consuming project. A nearer installation takes precedence.
node -p 'require("@locus-forge/locus-draw/package.json").version'
```

Use `unknown` for an unresolved authoring version. A rebuild leaves that
history intact. Check the exporter first. When the host already supplies build
credits (for example Locus Map PNGs and Viewer), keep the source record and
verify the generated caption. Do not repeat it in the scene.
For a new standalone example without automatic credits, put
`[Product] [build version] · [purpose] · [composition]`
outside the reading path. Credit each producing product where relevant.
Omit unknown visible versions. Use unbound text or a supported footer,
preserving existing text and separate draft or revision notices. Put the
caption beside constrained exports and respect an unchanged or bare design.
Never add a domain object for attribution. Refresh or remove stale static
versions before delivery and inspect the rendered caption. Rebuilding alone
does not update static text.
