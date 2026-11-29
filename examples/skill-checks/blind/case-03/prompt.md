# Notification worker

Explain what is inside the existing Notification Worker process. Job Input receives a message and hands it to Message Formatter. Message Formatter passes the prepared content to Delivery Adapter. Delivery Adapter sends it to the external SMS Gateway over HTTPS. A maintainer needs to know where each responsibility sits within that one process.
