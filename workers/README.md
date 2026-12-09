# Job worker

A Node.js job worker for the two Camunda 8 processes, using the official `@camunda8/sdk` package. It calls the three local services in `services/` (see `services/README.md`).

Every job type starts with `g51-`. The UWE cluster is shared by the whole module, and a worker takes any job of its type whichever group created it, so the prefix keeps our jobs to our worker.

| Job type | BPMN task | Service call |
|---|---|---|
| `g51-check-stock` | M7 Check stock | `POST /stock/check` on inventory; returns `stockOk` and `shortItems` |
| `g51-take-payment` | M8 Take payment | `POST /payments` on payment-sim; returns `paymentStatus`, `paymentId`, `cardLast4` |
| `g51-update-inventory` | M8 Update inventory | `POST /deductions` on inventory; `409` becomes BPMN error `STOCK_CONFLICT` |
| `g51-refund-payment` | M8 Refund payment | `POST /refunds` on payment-sim; returns `refundId`, `refundStatus` |
| `g51-notify-producer` | M8 Notify producer (once per producer) | `POST /notifications`, only that producer's part of the order |
| `g51-notify-customer` | M8 Send order confirmation, Tell customer about refund | `POST /notifications`; the message depends on `notificationType` |

## Run

1. Install Node.js LTS (18 or later).
2. Run `npm install` in this folder.
3. Create your own API client on the cluster with only the Orchestration Cluster API scope, then copy `.env.example` to `.env` and paste its Env Vars block. Never commit `.env`.
4. Start the three services (see `services/README.md`).
5. Run `npm start`. It prints `Workers started: g51-check-stock, ...` and one line per job. Stop it with Ctrl+C.

## Test

Run `npm test`. The unit tests check what every service answer means for the job (complete, BPMN error, or failure with or without retries). `integration.test.js` runs the worker logic against the three real services for the case where stock runs out after payment. No Camunda credentials are needed.

## Notes

- Variable names follow `docs/process-variables.md`.
- Errors that the BPMN models handle (`STOCK_CONFLICT`, `PAYMENT_UNAVAILABLE`) are thrown as BPMN errors. Technical faults fail the job, so Camunda retries it and then raises an incident.
