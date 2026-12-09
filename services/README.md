# Local test services

Three small Node.js services that the job worker calls. They stand in for the real systems the marketplace would use, so the processes can be tested end to end without any live payment or email system. They use only Node.js itself (version 18 or later), with no packages to install.

| Service | Port | Stands in for | Used by job types |
|---|---|---|---|
| `inventory` | 4001 | the stock database | `g51-check-stock`, `g51-update-inventory` |
| `payment-sim` | 4002 | a payment provider's sandbox | `g51-take-payment`, `g51-refund-payment` |
| `notifications` | 4003 | an email service (messages go to an outbox) | `g51-notify-producer`, `g51-notify-customer` |

## Run

Open one terminal per service:

```
cd services/inventory
npm start
```

Do the same in `services/payment-sim` and `services/notifications`, then start the worker (`cd workers`, `npm start`). Each service keeps its state in its own `data/` folder, which is git-ignored, so stock and payments survive a restart.

Only one person in the group should run the services and the worker at a time. Otherwise jobs are shared between laptops and each laptop has its own stock.

## Test

Run `npm test` in each service folder, and in `workers` (the worker tests include one that runs the worker logic against all three services).

## Endpoints

### inventory (4001)

| Method and path | Body | Answer |
|---|---|---|
| `GET /health` | | `200 {"status":"ok"}` |
| `GET /stock` | | `200 {"stock":{"P1":3,...}}` |
| `POST /stock/check` | `{"items":[{"productId","productName","quantity"}]}` | `200 {"stockOk","shortItems"}`. An unknown product counts as 0 |
| `POST /deductions` | `{"orderId","items":[...]}` | `201 {"orderId","remaining"}`; the same orderId again gives `200` with the first answer and deducts nothing; `409 {"error":"INSUFFICIENT_STOCK","shortItems"}` if any line is short, and then nothing is deducted |
| `POST /reset` | | Testing only. Stock back to `test-data/stock.json` |

### payment-sim (4002)

The card number decides the result, like a payment provider's test cards. Never use a real card.

| Card number | Result |
|---|---|
| `4242424242424242` (or any other number that passes the Luhn check) | approved |
| `4000000000000002` | declined |
| `4000000000000119` | `503`, the service is unavailable |
| a number that fails the Luhn check, such as `4242424242424241` | declined |

| Method and path | Body | Answer |
|---|---|---|
| `GET /health` | | `200 {"status":"ok"}` |
| `POST /payments` | `{"orderId","attempt","amountPence","cardholderName","cardNumber"}` | `201 {"paymentId","status","cardLast4"}`; the same order and attempt again gives `200` with the first answer; `503` for the unavailable card |
| `POST /refunds` | `{"orderId","paymentId","amountPence","reason"}` | `201 {"refundId","status":"REFUNDED",...}`; a repeat gives `200`; `404` unknown payment; `409` payment was not approved |
| `GET /payments?orderId=ORD-1` | | `200 {"payments","refunds"}` |
| `POST /reset` | | Testing only |

Only the last 4 digits of a card are stored. The full number is never written to the state file.

### notifications (4003)

| Method and path | Body | Answer |
|---|---|---|
| `GET /health` | | `200 {"status":"ok"}` |
| `POST /notifications` | `{"orderId","recipientType":"customer" or "producer","recipientId","subject","body"}` | `201` with the stored message; the same message to the same person again gives `200` |
| `GET /notifications?orderId=ORD-1` | | `200 {"messages"}` |
| `POST /reset` | | Testing only |

## How the worker uses the answers

| Answer | What the worker does | Why |
|---|---|---|
| success | completes the job | |
| `409` from `/deductions` | throws BPMN error `STOCK_CONFLICT` | running out of stock after payment is a business outcome; M8 refunds the customer |
| `503` or no answer from `/payments` | throws BPMN error `PAYMENT_UNAVAILABLE` | M8 waits and tries again, up to 3 attempts |
| `400` | fails the job with no retries | the data is wrong, so retrying will not help; a person looks at the incident |
| `404` or `409` from `/refunds` | fails the job with no retries | money is involved, so a person checks it |
| no answer or `5xx` (all other calls) | fails the job with one retry fewer, 5 seconds apart | a technical fault; after the last retry Camunda raises an incident in Operate, and Retry there carries on once the service is back |
