# Reader questions

Keep the reader's actual question. Pick the closest purpose below and replace
the brackets with supported facts. The filled examples are fictional.
Choose an [output format](output-formats.md) and [visual form](visual-forms.md)
independently when needed. [Return to the guide](index.md).

- [How does the system work?](#architecture-and-change)
- [What depends on what?](#static-structure)
- [Why does the outcome change?](#mechanism)
- [What does each part do?](#object-anatomy)
- [Which path applies?](#branching-process)
- [Who communicates when?](#message-sequence)
- [How do I perform the task?](#procedure)
- [How do the options differ?](#comparison)
- [What does this idea mean?](#visual-concept)

## Architecture and change

Use this for a broad question about how a system works. Show what persists
and follow one change through it. Place the rule where it affects the path.
If you know only the screen order, look for evidence of ownership and state.
Report the gap or ask one question that would change the explanation.

**Title pattern** — How [parts] Govern [change] in [system]

```text
Explain how [system] works for [audience] within [scope]. Show [parts], their responsibilities and who owns [state]. Trace [change] across the boundaries. Show what each part passes on, how [rule] changes the outcome and where the result returns.
```

**Example** — Why Selecting a Seat Leaves It Available

```text
Explain a library kiosk to new staff from seat selection to confirmation. The kiosk remembers the selection, the booking service requests a hold and inventory owns availability. Trace A3 to inventory and back. Only a successful hold allows confirmation. If another visitor holds A3 first, show the refusal returning through the service to the kiosk.
```

**Check** — With the title and controls hidden, can a reader name who owns
each fact and predict what happens if the condition changes? A list of parts
or a retitled procedure leaves this unanswered.

## Static structure

Use this for stable responsibilities, boundaries and dependencies at one
level. Show containment and directed connections with distinct marks.

**Title pattern** — What [system] Depends On

```text
Show [audience] how [system] is organized. Name the responsibilities of [parts]. Mark [boundary] and label each dependency with its purpose. Distinguish membership from calls and transfers.
```

**Example** — What the Reservation Service Depends On

```text
Show an integrator the reservation service. The client requests seats through the Reservation API. The API relies on an external inventory service for holds. Enclose the API in the service boundary and label both dependencies.
```

**Check** — Can a reader say who depends on whom? A static link alone
establishes neither call order nor frequency.

## Mechanism

Use this when the reader needs to predict a result. Put two cases side by
side, hold the starting object fixed and vary one condition. For a grouped
total or window calculation over sample rows, [trace each grouping key to its destination](../diagrams-js/grouped-sums-and-set-overlap.md#trace-a-grouped-sum-from-its-keys).

**Title pattern** — Why [condition] Changes [outcome]

```text
Explain to [audience] why [system] produces different results for [case A] and [case B]. Start with the same [object]. Show what changes, what stays fixed and how [rule] determines each result.
```

**Example** — Why a Late Hold Fails

```text
Explain to library staff why a hold succeeds at noon and fails at 12:01. Start with seat A3 selected in both cases. Only the second request encounters another visitor's active hold. Inventory grants a hold only on a free seat.
```

**Check** — Can a reader justify a prediction for a third case?
Two outcomes without the cause establish only a difference.

## Object anatomy

Use this to identify parts of one object and explain their functions.
Attach [callouts and leader lines](../diagrams-js/callouts.md#callouts-and-leader-lines)
to the actual parts and keep the whole recognizable.

**Title pattern** — How the Parts of [object] Support [purpose]

```text
Explain [object] to [audience]. Locate [parts] on the whole object. Show how each contributes to [purpose] and what depends on it.
```

**Example** — How a Book Spine Helps Readers Find a Copy

```text
Explain a book spine to new library visitors. Locate the title, author and shelf mark. Show how the first two identify the work and the shelf mark locates this copy in the stacks.
```

**Check** — Can a reader point to each part and say what would be lost
without it? Include only functions supported by the source.

## Branching process

Use this to decide which path applies. Put the condition at each fork and
label the outgoing alternatives. Show any retry or shared next step.

**Title pattern** — When [process] Leads to [outcome A] or [outcome B]

```text
Explain [process] to [audience]. Start at [trigger]. Show the conditions that separate [cases]. Trace each branch to [outcomes] and mark any common next step.
```

**Example** — When a Return Goes to the Shelf or the Hold Desk

```text
Explain book returns to a volunteer. Start with a scanned return. A waiting request sends the book to the hold desk. Otherwise it goes to the shelf. Both paths end with recording the location.
```

**Check** — Can a reader trace every alternative to an outcome without
mistaking two branches for consecutive actions?

## Message sequence

Use this to recover the order of an exchange. Give each sender and receiver
a stable identity. Preserve repeated calls and their replies separately.

**Title pattern** — How [participants] Exchange [messages]

```text
Explain [scenario] to [audience]. Identify [participants]. Trace [messages] in order. Show the sender and receiver of every call and reply, including repeated interactions.
```

**Example** — How a Seat Reservation Is Confirmed

```text
Explain a reservation to an integrator. Client sends Reserve seat to Reservation API. The API sends Hold seat to Inventory, receives Hold token, sends Confirm hold with that token and receives Confirmed. It returns Reservation number to Client.
```

**Check** — Can a reader recover the sender, receiver and order of every
message? One exchange cannot establish every possible path.

## Procedure

Use this when a person asks how to do something. Show the starting state,
actions, responses and completion check. Keep exact control names where needed.

**Title pattern** — How to [action] and Check [result]

```text
Show [audience] how to [goal]. Begin with [starting state]. Name each actor, action and expected response. Include [handoff or exception]. End with [confirmation].
```

**Example** — How to Request a Seat and Check the Booking

```text
Show a visitor how to book a seat. Start on the floor plan. Select A3 and check that it is highlighted. Choose Request seat. If it is taken, pick another seat. Check that the receipt shows a reservation number for the chosen seat.
```

**Check** — Could a new user finish the task and tell that it worked?
Control order provides no evidence of where the system stores state.

## Comparison

Use this to distinguish similar choices. Align both outcomes by the same
criteria, scale and starting conditions. Include what stays unchanged. When
two rates share a numerator across different denominators, [draw each observation once inside two set boundaries](../diagrams-js/grouped-sums-and-set-overlap.md#compare-two-rates-that-share-a-numerator).

**Title pattern** — How [option A] and [option B] Affect [shared object]

```text
Compare [option A] and [option B] for [audience]. Start from [shared state]. Show each effect on [criteria], including what stays unchanged. Identify which choice fits [goal].
```

**Example** — How Selection and a Hold Affect Availability

```text
Compare selecting A3 and holding A3 for a visitor. Start with the same free seat. Show the kiosk highlight and inventory availability in each case. Both show A3, but only a hold prevents another visitor from obtaining it.
```

**Check** — Can a reader explain the difference on the same terms?
Leave an unsupported comparison open.

## Visual concept

Use this for an abstract idea that a familiar object can make concrete.
Make the shared relationship visible and label the limit of the analogy.

**Title pattern** — How [object] Illustrates [idea]

```text
Explain [idea] to [audience] using [object]. Emphasize [relationship]. Show where the analogy stops working.
```

**Example** — How a Bookmark Illustrates a Reference

```text
Explain a reference to new programmers using a bookmark. Show how it points to a passage without copying its words. Mark the limit of the analogy. A loose bookmark can fall out when the book moves.
```

**Check** — Can the reader describe the idea in a different setting and
identify a property that does not carry over?
