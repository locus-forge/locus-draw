# Request

Show what changes in Print Worker for the proposed proof mode on one C4 component diagram.

## Project notes

Print Worker runs in one process. An operator chooses a profile at startup.
The interactive profile passes an upload through Document Check. The overnight
profile reads a manifest with Batch Reader. Both give approved jobs to Spooler.

Spooler uses Printer Adapter to talk to an external print server. An acceptance
only assigns a job ID. The adapter passes completion receipts back to Spooler.
Job Register owns job status. Spooler asks it to mark a job complete before
issuing a notification.

Proof mode would render a watermarked copy of an approved upload before it
reaches Spooler. A local simulator would replace the print server behind the
same adapter. Existing profiles would remain available.
