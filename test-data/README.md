# Test data

These files contain the start variables used to run the two processes in Camunda. They match the scenarios in `docs/test-plan-outline.md`. Paste the contents of one basket file as the start variables when starting `place-multivendor-order`.

| File | Test case | Expected result at the stock check |
|---|---|---|
| `basket-one-producer.json` | Single-producer order (1290p gross and 65p commission) | In stock |
| `basket-two-producers.json` | Happy path split between two producers (1090p gross and 55p commission) | In stock |
| `basket-three-producers.json` | Three producers, one offering collection only (960p gross and 49p commission) | In stock |
| `basket-short-stock.json` | Insufficient stock: four egg boxes requested and three available | Customer is asked to amend the order |
| `stock.json` | Starting stock per product for the inventory service | Reference data |

`stock.json` is the starting stock for the inventory service (`services/inventory`), and `POST /reset` puts it back. From Sprint 3 the payment outcome is decided by the test card number entered on the payment form: `4242424242424242` is approved, `4000000000000002` is declined, `4000000000000119` makes the payment service unavailable, and a number that fails the Luhn check is declined.
