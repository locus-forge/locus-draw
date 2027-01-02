# Choose and review C4 views

Choose the question and scope before the drawing language. Use only the views the reader needs.
An ordinary architecture overview starts with the shallowest view that explains the requested responsibility.
Preserve a named level, an existing notation or a requested hand-drawn style.
For a read-only audit, compare the supplied view with its sources and the checklist below without running setup or builds.
Report each material mismatch with evidence and the smallest correction, and mark checks that need an unavailable image or source as untested.

## Choose the view

| Reader's question | Scope and content | JavaScript route |
| --- | --- | --- |
| Who interacts with the system? | **Context** centers one system, the people in their roles and directly connected systems. Show the goal of each interaction. Leave transport details for the next view. | [System context](../diagrams-js/type-c4-context.md) |
| What runs and where does data live? | **Container** opens one system. Name each application or data store, its job, technology and how it communicates. Keep relevant outside collaborators visible. | [Containers](../diagrams-js/type-c4-container.md) |
| Who does the work inside an application? | **Component** opens one container. Show responsibilities, implementation technologies and directly connected neighbors. Leave other containers closed. | [Components](../diagrams-js/type-c4-component.md) |
| How is this component implemented? | **Code** optionally opens one named component. Select just the classes, interfaces, functions, operations or tables that explain the decision. Prefer up-to-date source or IDE output on demand. | [UML classes](../diagrams-js/type-uml-class.md) or [entities](../diagrams-js/type-entity-relationship.md) |
| How does one scenario work? | **Dynamic** follows participants from the static model through one feature or outcome. Use numbered interactions on a collaboration view or a sequence. | [Classic sequence](../diagrams-js/type-sequence.md) |

Independent deployment is a clue to a runtime boundary. A browser client and server can ship together.
A schema, bucket or file store the team controls can belong inside its system even on a shared or hosted service.
A library inside one process usually belongs in a component or code view. For hosts and replicas use [deployment](../diagrams-js/type-deployment.md).
For a multi-system portfolio without one central system (**System Landscape**), compose a custom C4 landscape or use [IT state](../diagrams-js/type-it-state.md).

### Follow one example

For a Notification Service, show the operator and external SMS Gateway in Context if both interact with it.
Open the service to locate its Notification Worker. Open only the worker to show Job Input, Message Formatter and Delivery Adapter.
The gateway stays outside. Keep unknown technologies visible as unconfirmed and look for the implementation before claiming more.

- **Code** could show how Message Formatter builds text. In a proposed implementation, `Formatter.format(job)` calls `Template.render(values)`.
  Give that view the title “Message Formatter · proposed C4 Code”. Exclude delivery internals.
  An ordinary class diagram without an identified parent component remains a class diagram.
- **Dynamic** could show one valid text message going through those three components to the gateway.
  Use the [worked sequence](../diagrams-js/type-sequence.md#minimal-source). Acknowledgement by the gateway establishes acceptance only.
  A request for call order needs lifelines, even if a numbered overview also exists.

## Build from one model

For a series, prefer an existing architecture model that enforces containment and shares relationships.
When using JavaScript, project views from one set of identities, names, roles, parents, technologies and directed dependencies.
Keep scenario messages separate from dependencies. [Two calls can cross one dependency](../diagrams-js/dependency-and-sequence.md#one-dependency-two-calls).
A shared object is useful input. Draw does not enforce C4 hierarchy or reconcile separate files.
In JavaScript custom views, represent opened system and container scopes as real
[containers](../diagrams-js/authoring.md#compose-in-three-levels-primitives-elements-and-containers)
(`scene.module` or `layout.section`) exposing internal child ports so cross-boundary
relationships bind to concrete containers or components rather than to an orphan
dashed rectangle or the outer boundary frame.
The opt-in [`c4.container`](../diagrams-js/semantic-templates.md#c4container-internal-structure) template builds only an internal container grid without C4 stereotypes, external collaborators or a visible key; compose standard C4 views manually with `Scene`, or append a visible key below `result.scene.bounds()` when `c4.container` is required.

Reuse the same `id` across views by default, for example `message-formatter` in both Components and Dynamic.
Map local aliases explicitly only when joining an existing external schema you cannot rename.
Keep an interface distinct from its implementation. Matching names alone cannot establish identity.
Carry the same name, role and visual meaning across views. Give each detail a parent name and a way back.
Use ordered links in the host document or visible titles in a print series. Check the route in both directions after a rename.

For AI-assisted work, supply the scope, selected model and evidence. Ask for a separate review against the questions below.
Trace at least one consequential operation through the actual caller, callback or event producer, state owner and return.
Check the implementation or contract and the neighboring view. Record the source, assumptions and unresolved disagreements.
A valid build proves neither that the model is true nor that the image tells the right story.

## Review the export

Read the exported image first with interactive explanations closed. Then check it against the evidence.

| Check | What the reader should recover |
| --- | --- |
| Diagram | The title names the subject, the type and the exact scope. A visible key explains the notation used on this image. |
| Elements | Each has a name, explicit type and specific responsibility. Show the technology of containers and components. Explain unfamiliar abbreviations. Replace “business logic” with the actual job. |
| Boundaries | Each opened system or container scope is an owning container block (`scene.module` or `layout.section`) that moves with its children, and cross-boundary arrows bind to concrete internal ports rather than the enclosing boundary frame. |
| Visual distinctions | Explain colors, shapes, icons, borders and any meaning of size. Make roles apparent in text or shape without relying on hue. Keep peer sizes consistent when size has no meaning. |
| Relationships | Check that required links exist. Give every arrow one direction; never use double-headed arrows. Read it from source to target with one intent and an action plus object instead of generic “uses” or “calls”. Distinguish calls from data movement. Show the technology or protocol between containers. Explain unfamiliar terms on links too. |
| Line conventions | Check what each color, tip and line style means. Put conditions on the affected operation. An error note alone cannot identify the branch that stops delivery. |
| Portability | Check the full image at its intended reading size, then a reduced grayscale copy. Inspect contrast, clipping, label ownership and line crossings. Reflow an unreadable fixed export. Verify any linked detail, selection or note separately against its exact owner and outcome. |
| Series | Read from overview to detail and back. Look for changing names, repeated IDs with different roles, missing handoffs, mixed levels, inconsistent marks or an unexplained jump. |

For example, if Inventory returns a token to Reservation API, and that API confirms the hold,
draw the confirmation from Reservation API to Inventory. A direct Client → Inventory arrow would change the caller.
A passive record cannot send a notification on its own. Find the emitter and the handler that invokes the next operation.

## Sources and adaptation

This is an original practical adaptation of Simon Brown's [C4 model](https://c4model.com/),
licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
It condenses the guidance and adds Draw examples, implementation checks and export tests.
C4 allows different notations. The [Draw palette and shapes](../diagrams-js/style.md#standard-c4-cards),
print type, sequence marks and template limits are local choices.

- [Common diagramming problems](https://c4model.com/introduction#common-diagramming-problems) · [AI](https://c4model.com/ai) · [Review checklist](https://c4model.com/diagrams/checklist) · [Notation](https://c4model.com/diagrams/notation)
- [Context](https://c4model.com/diagrams/system-context) · [Containers](https://c4model.com/diagrams/container) · [Container definition](https://c4model.com/abstractions/container) · [Components](https://c4model.com/diagrams/component) · [Code](https://c4model.com/diagrams/code) · [Dynamic](https://c4model.com/diagrams/dynamic)
