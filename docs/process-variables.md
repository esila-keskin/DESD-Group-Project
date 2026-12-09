# Process variables: the data contract

Group 51, Bristol Regional Food Network (Use Case 2). These variables are shared by the Camunda forms, the two executable BPMN processes, the decision table and the job worker. Every form key, FEEL expression and worker must use these exact names. Updated for Sprint 3.

## Rules

- Money is stored in whole pence. Commission is 5% per producer, rounded half up.
- `testCardNumber` is set to null by Take payment as soon as the payment service answers (approved or declined), and by the end event "Not paid: service unavailable" if it never answers. It is kept while the service is unavailable, because the automatic retry sends the same card. Only the last 4 digits (`cardLast4`) are kept.
- Every job type starts with `g51-`, because the module cluster is shared by every group.

| Variable | Type | Set by | Example |
|---|---|---|---|
| `orderId` | text | start variables (the web app in Task 2) | `"ORD-3001"` |
| `customerName` | text | form `f1-review-basket` | `"Test Customer"` |
| `customerEmail` | text | form `f1-review-basket` | `"test.customer@example.com"` |
| `basketItems` | list of `{productId, productName, producerId, producerName, quantity, unitPricePence}` | start variables (`test-data/`); quantity changed by form `f1-amend-order` | see `test-data/basket-two-producers.json` |
| `stockOk` | true / false | worker `g51-check-stock` | `true` |
| `shortItems` | list of `{productId, productName, requested, available}` | worker `g51-check-stock`; also worker `g51-update-inventory` when stock runs out after payment (BPMN error `STOCK_CONFLICT`) | `[{"productId":"P1","productName":"Free-range eggs (6)","requested":4,"available":3}]` |
| `producerParts` | list of `{producerId, producerName, subtotalPence, offersDelivery, offersCollection, deliveryDate, collectionDate, fulfilmentMethod, earliestDate}` | script tasks "Split order by producer and work out total" and "Add delivery and collection dates"; `fulfilmentMethod` chosen on form `f1-confirm-order`; `earliestDate` is the date of the method the customer chose | `[{"producerId":"PR1","producerName":"Hillside Farm","subtotalPence":640,"offersDelivery":true,"offersCollection":true,"deliveryDate":"2026-12-12","collectionDate":"2026-12-11","fulfilmentMethod":"delivery","earliestDate":"2026-12-12"}]` |
| `fulfilmentOptions` | `{offersDelivery, offersCollection, deliveryNoticeDays, collectionNoticeDays}` | decision table `producer-fulfilment-options`, one result per producer | `{"offersDelivery":true,"offersCollection":false,"deliveryNoticeDays":2,"collectionNoticeDays":null}` |
| `optionsList` | list of `fulfilmentOptions`, in the same order as `producerParts` | multi-instance business rule task "Look up producer fulfilment options" | `[{"offersDelivery":true,"offersCollection":true,"deliveryNoticeDays":3,"collectionNoticeDays":2}]` |
| `orderTotalPence` | whole number | input mapping on "Choose delivery or collection and confirm order" (sum of the producer subtotals) | `1090` |
| `orderConfirmed` | true / false | form `f1-confirm-order` | `true` |
| `invalidChoices` | list of text, empty when every choice is allowed | script task "Check fulfilment choices" | `["Old Mill Bakery does not offer collection"]` |
| `cardholderName` | text | form `f2-enter-payment` | `"Test Customer"` |
| `testCardNumber` | text, exactly 16 digits | form `f2-enter-payment`; set to null as described in the rules above | `"4242424242424242"` |
| `paymentStatus` | `APPROVED` / `DECLINED` | worker `g51-take-payment` | `"APPROVED"` |
| `paymentId` | text | worker `g51-take-payment` | `"PAY-0002"` |
| `cardLast4` | text, 4 digits | worker `g51-take-payment` | `"4242"` |
| `paymentAttempts` | whole number, maximum 3 | script task "Count payment attempt" | `1` |
| `retryPayment` | true / false | form `f2-retry-payment` | `true` |
| `retryDelay` | ISO 8601 duration, optional | start variables; `PT10S` when not set | `"PT1S"` (test F2-e) |
| `producerShares` | list of `{producerId, grossPence, commissionPence, netPence}` | script task "Calculate commission" | `[{"producerId":"PR1","grossPence":640,"commissionPence":32,"netPence":608}]` |
| `commissionTotalPence` | whole number | end event "Order paid" | `55` |
| `refundId` | text | worker `g51-refund-payment` | `"REF-0001"` |
| `refundStatus` | `REFUNDED` | worker `g51-refund-payment` | `"REFUNDED"` |
| `notificationType` | `ORDER_CONFIRMED` / `ORDER_REFUNDED` | input mapping on "Send order confirmation" and "Tell customer about refund" | `"ORDER_CONFIRMED"` |
| `orderStatus` | `CONFIRMED` / `UNPAID` / `REFUNDED` | end events of Functionality 2 | `"CONFIRMED"` |

## Hand-off between the processes

Functionality 1 passes `orderId`, `customerName`, `customerEmail`, `basketItems`, `producerParts` and `orderTotalPence` to Functionality 2 through the call activity. Functionality 2 returns `paymentStatus`, `paymentAttempts`, `paymentId`, `producerShares`, `commissionTotalPence` and `orderStatus`. Functionality 1 then ends at Order placed, Order not placed (unpaid) or Order not placed (refunded), depending on `orderStatus`.

An unavailable payment service is not a status: the worker throws the BPMN error `PAYMENT_UNAVAILABLE`, which the error boundary event on Take payment catches. If stock runs out after payment, the worker throws `STOCK_CONFLICT`, the payment is refunded, the customer is told, and Functionality 2 returns `orderStatus` `REFUNDED`.
