# Deployment in JavaScript

## When to use it

Which host runs each replica and which port connects them? Two zones, hosts and replicas connected by a named port.

## Related types

Use a [C4 container diagram](type-c4-container.md) for service responsibilities independent of their hosts.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const type = { family: 2, align: "center", size: 14, color: "#111111" };
scene.text(0, 0, "Orders API · Deployment", { ...type, width: 560, size: 18 });
scene.rect(0, 36, 208, 88);
scene.text(12, 50, "Zone A · vm-a\nOrders API v2.4.1\ninstance 1", { family: 2, size: 14 });
scene.rect(352, 36, 208, 88);
scene.text(364, 50, "Zone B · vm-b\nOrders API v2.4.1\ninstance 2", { family: 2, size: 14 });
scene.arrow([[208, 80], [352, 80]]);
scene.text(208, 52, "Replicates on :8443", { ...type, width: 144 });
scene.text(0, 144, "Key · Box = host instance · Arrow = replication port · API = application programming interface",
  { ...type, width: 560 });
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Nest each instance name under its zone and host. Both instances run the same version. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
