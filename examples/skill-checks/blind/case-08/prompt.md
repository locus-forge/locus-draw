# Reservation exchange

Explain a successful reservation to an integrator who needs to see which service speaks at each moment. First Client calls Reservation API with Reserve seat. Then Reservation API sends Hold seat to Inventory. Inventory gives Reservation API a Hold token. Reservation API sends Confirm hold with that token to Inventory. Inventory replies with Confirmed. Finally Reservation API returns the Reservation number to Client. Preserve the order, including the two separate calls from the API to Inventory.
