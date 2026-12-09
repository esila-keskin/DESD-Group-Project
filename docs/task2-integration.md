# Task 2 integration

Group 51, Bristol Regional Food Network (Use Case 2). How the Task 2 web app will use the two Camunda processes built in Task 1.

## 1. Purpose

In Task 2 we build the customer web app. The app does not replace the Camunda processes. It starts them and drives them: the web pages take the place of the Camunda Forms, and the processes keep deciding what happens next (stock check, delivery or collection rules, payment retries, refunds). So everything tested in Task 1 stays true in Task 2.

## 2. Starting an order

When the customer clicks Checkout, the app's server creates an instance of the process `place-multivendor-order` through the Camunda Orchestration Cluster REST API (Camunda 8.9).

Base URL for a SaaS cluster: `https://${REGION_ID}.api.camunda.io/${CLUSTER_ID}/v2/`. The region and cluster IDs are on the cluster's page in Camunda Console.

Every call sends `Authorization: Bearer <token>`. The server gets the token with the OAuth client credentials flow (`grant_type=client_credentials`, client id, client secret and audience), using the values from the API client's Env Vars block in Camunda Console.

Request:

`POST /v2/process-instances`

```json
{
  "processDefinitionId": "place-multivendor-order",
  "variables": {
    "orderId": "ORD-3001",
    "basketItems": [
      {"productId": "P1", "productName": "Free-range eggs (6)", "producerId": "PR1", "producerName": "Hillside Farm", "quantity": 2, "unitPricePence": 320},
      {"productId": "P2", "productName": "Sourdough loaf", "producerId": "PR2", "producerName": "Old Mill Bakery", "quantity": 1, "unitPricePence": 450}
    ]
  }
}
```

`processDefinitionId` is the process ID from the BPMN file. With no version given, the latest deployed version is used. The answer contains a `processInstanceKey`, which the app stores with the order so it can find the order's tasks and variables later.

Sources: docs.camunda.io, version 8.9, Orchestration Cluster REST API: overview, authentication, "Create process instance".

## 3. Variable contract

The full list is in [process-variables.md](process-variables.md). The app only needs these:

| Direction | Variable | What it is |
|---|---|---|
| App sends at the start | `orderId` | the app's own order number, new for every order |
| App sends at the start | `basketItems` | list of `productId`, `productName`, `producerId`, `producerName`, `quantity`, `unitPricePence` |
| App reads back | `producerParts` | one part per producer, with what it offers, the dates and the method chosen |
| App reads back | `orderTotalPence` | the total in pence |
| App reads back | `commissionTotalPence` | the marketplace's 5% |
| App reads back | `orderStatus` | `CONFIRMED`, `UNPAID` or `REFUNDED` |
| App reads back | `paymentId` | the payment reference, to show on the receipt |

To read variables: `POST /v2/variables/search` with `{"filter": {"processInstanceKey": "<key>"}}`.

## 4. User tasks become web pages

Each Camunda form becomes one page of the app. When the process reaches a user task, the app finds the task, shows the page, and sends the customer's answers back when they click the button.

Find the task waiting for this order:

`POST /v2/user-tasks/search`

```json
{"filter": {"processInstanceKey": "<key>", "elementId": "Activity_1dzz5rv", "state": "CREATED"}}
```

Complete it with the customer's answers:

`POST /v2/user-tasks/{userTaskKey}/completion`

```json
{"variables": {"producerParts": [{"fulfilmentMethod": "delivery"}, {"fulfilmentMethod": "delivery"}], "orderConfirmed": true}}
```

A successful completion returns 204 with no body.

| Camunda form | User task | Web page | What the page sends back |
|---|---|---|---|
| `f1-review-basket` | Review basket and enter details (`Activity_0stcl0p`) | Checkout page | `customerName`, `customerEmail` |
| `f1-amend-order` | Amend quantities (`Activity_1y0mbbh`) | Change quantities page, shown when stock is short | `basketItems` with the new quantities |
| `f1-confirm-order` | Choose delivery or collection and confirm order (`Activity_1dzz5rv`) | Delivery or collection page | `producerParts` with `fulfilmentMethod` for each producer, `orderConfirmed` |
| `f2-enter-payment` | Enter payment details (`Activity_1muf6gd`, inside the payment process) | Payment page | `cardholderName`, `testCardNumber` |
| `f2-retry-payment` | Retry payment (`Activity_1b34ye9`, inside the payment process) | Payment declined page | `retryPayment` |

The payment tasks belong to the payment process, which is a child of the order process, so the app searches for them with that child's `processInstanceKey` (or by `elementId` and `processDefinitionId` `process-payment-commission`).

If the delivery or collection page sends a method that a producer does not offer, the process sends the customer back to the same page with `invalidChoices` filled in, and the page shows those messages at the top.

Sources: docs.camunda.io, version 8.9, "Search user tasks", "Complete user task", "Search variables".

## 5. End states become order statuses in the app

| End event in M7 | Status in the app | What the customer sees |
|---|---|---|
| Order placed | Confirmed | A confirmation page with the total, each producer's date and the payment reference. The email has already been sent by the process |
| Order cancelled by customer | Cancelled | "Your order was not placed." The basket is kept so they can try again |
| Order abandoned (after 30 minutes) | Expired | "Your checkout timed out after 30 minutes." The basket is kept, and stock is checked again if they restart |
| Order not placed (refunded) | Refunded | An apology: an item sold out after payment and the full amount has been refunded. The refund email has already been sent |
| Order not placed (unpaid) | Payment failed | "Your payment did not go through." They can start checkout again |

## 6. Services

The three local services in `services/` stand in for systems a real marketplace would have (details in [services/README.md](../services/README.md)):

| Service | Port | In Task 2 |
|---|---|---|
| Stock (`inventory`) | 4001 | Replaced by the app's own database. The worker's stock jobs then call the app instead of this service |
| Payment simulator (`payment-sim`) | 4002 | Stays separate. In a real system this is an outside payment provider, so it should never be part of our app. In Task 2 it is still simulated |
| Notifications | 4003 | Replaced by the app's own email sending, or kept as an outbox the app reads |

Every service ignores a repeated request for the same order (the same order and payment attempt for payments). So if the app or the worker sends something twice after a network problem, stock is not taken twice and the customer is not charged twice. The app can safely retry.

## 7. Security

- The API client ID and secret come from environment variables on the server, never from the code and never from the browser (see `workers/.env.example`). `.env` is never committed.
- The API client gets only the Orchestration Cluster API scope it needs, nothing else (least privilege).
- The app never stores a full card number. Only `cardLast4` is kept, and the process clears `testCardNumber` after the payment step.
- Only simulated payments and made-up test data are used, as the case study requires.

## 8. Open questions for Task 2

- Who is allowed to see a producer's part of an order? Each producer should see only their own items, but the admin may need to see all of them.
- How should the 30-minute timeout be shown to the customer? A countdown on the delivery or collection page would stop it coming as a surprise.
- Should the app reserve stock for the customer while they check out? Task 1 does not (decision D21) and refunds if stock runs out after payment. A short reservation would mean fewer refunds.
- How does a producer change their delivery and collection options? In Task 1 they are in the decision table, which only someone with access to Camunda can edit.
