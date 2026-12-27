# Deployment in JavaScript

## When to use it

Which host runs each replica and which port connects them? Two zones, hosts and replicas connected by a named port.

## Related types

Use a [C4 container diagram](type-c4-container.md) for service responsibilities independent of their hosts.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "Zone A · vm-a\nOrders API v2.4.1\ninstance 1");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "Zone B · vm-b\nOrders API v2.4.1\ninstance 2");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Nest each instance name under its zone and host. Both instances run the same version. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
