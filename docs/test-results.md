# Test results: Sprint 2

Group 51, Bristol Regional Food Network (Use Case 2).

## Setup

- Camunda 8 SaaS, cluster UWE Frenchay 2026 (Camunda 8.9), Web Modeler Test mode.
- Job worker from workers/ running locally with `npm start`.
- Stock levels from test-data/stock.json: P1 = 3, P2 = 10, P3 = 5.
- Each test case was saved in Web Modeler Test mode with its start variables, the expected end event and the recorded form steps. "Run all test cases" replays them.
- Screenshots are in docs/test-evidence/. The saved M7 test cases are in camunda/tests/m7-test-cases.json.

## Functionality 2 (M8) on its own

Start variables (F2-e also adds `"retryDelay": "PT1S"`):

```json
{
  "orderId": "ORD-2001",
  "customerName": "Test Customer",
  "customerEmail": "test.customer@example.com",
  "basketItems": [],
  "producerParts": [
    {"producerId": "PR1", "producerName": "Hillside Farm", "fulfilmentMethod": "delivery", "earliestDate": "2026-11-20", "subtotalPence": 640},
    {"producerId": "PR2", "producerName": "Old Mill Bakery", "fulfilmentMethod": "delivery", "earliestDate": "2026-11-20", "subtotalPence": 450}
  ],
  "orderTotalPence": 1090
}
```

| ID | Response chosen on the form | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|
| F2-a | approve | Order paid; paymentAttempts 1; commission 32 + 23 = 55; orderStatus CONFIRMED; testCardNumber null | As expected | Pass | F2-a-happy-path.png, F2-a-variables.png, F2-a-commission.png |
| F2-b | decline, then approve | Order paid; paymentAttempts 2; retryPayment true; commission 55; orderStatus CONFIRMED | As expected | Pass | F2-b-declined-then-approved.png, F2-b-variables.png, F2-b-retry-and-card.png |
| F2-c | decline three times | Not paid: declined 3 times; paymentAttempts 3; orderStatus UNPAID; Update inventory not run | As expected | Pass | F2-c-declined-three-times.png, F2-c-variables.png |
| F2-d | decline, then Try again left empty | Not paid: customer stopped; paymentAttempts 1; orderStatus UNPAID | As expected | Pass | F2-d-customer-stops.png, F2-d-variables.png |
| F2-e | unavailable | Not paid: service unavailable; two automatic retries; paymentAttempts 3; orderStatus UNPAID; testCardNumber null | As expected | Pass | F2-e-service-unavailable.png, F2-e-variables.png, F2-e-worker-terminal.png |

"Run all test cases" on 18 November 2026: all five Completed, with 100% of M8's elements covered (F2-all-test-cases.png). Web Modeler keeps one test file per project, so the M8 test cases were replaced when the M7 cases were saved; the screenshots are the evidence for them.

## Functionality 1 (M7), calling M8

The payment form inside the called M8 instance was completed in Tasklist, because Test mode cannot open forms in a called process.

| ID | Start data | Steps | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|
| T1 | basket-two-producers.json plus `"orderId": "ORD-1001"` | Enter name and email; Hillside Farm delivery, Old Mill Bakery collection; confirm; payment approve | Order placed; stockOk true; producerParts 640 and 450; orderTotalPence 1090; commissionTotalPence 55; orderStatus CONFIRMED | As expected | Pass | T1-happy-path.png, T1-variables.png, T1-called-payment-process-operate.png |
| T2 | basket-short-stock.json (4 egg boxes) plus `"orderId": "ORD-1002"` | Enter details; stock short, change eggs to 3; confirm; payment approve | First check: stockOk false, shortItems eggs requested 4, available 3. Second check: stockOk true. Order placed; orderTotalPence 1410 (960 + 450); commission 48 + 23 = 71 | As expected | Pass | T2-short-stock.png, T2-diagram.png, T2-variables.png |
| T3 | basket-two-producers.json plus `"orderId": "ORD-1003"` | Enter details; choose delivery or collection; leave "I confirm this order" unticked | Order cancelled by customer; orderConfirmed false; M8 not started | As expected | Pass | T3-cancelled.png |
| T4 | basket-two-producers.json plus `"orderId": "ORD-1004"`; timer set to `PT1M` for this run | Enter details; do not complete the confirm form | After one minute: confirm task cancelled, Order abandoned. Timer set back to `PT30M` afterwards | As expected | Pass | T4-timeout.png |
| T5 | basket-one-producer.json plus `"orderId": "ORD-1005"` | Enter details; confirm; payment approve | One producer part, 1290; commission 65 (64.5 rounded half up); Order placed | As expected | Pass | T5-one-producer.png, T5-variables.png, T5-order-status.png |

T1, T2, T3 and T5 are saved as Test mode cases, covering 81% of M7's elements (M7-all-test-cases.png). T1, T2 and T5 are not replayed with "Run all", because the replay cannot complete the payment form inside the called process. T4 is not saved as a Test mode case, because the runner cannot advance timers; the screenshot is the evidence.

## Problems found and fixed during testing

| Problem | Cause | Fix | Evidence |
|---|---|---|---|
| Incident: "Expected to find a form with id 'f2-enter-payment'" | M8 was deployed without its linked forms | Deployed both forms to the cluster, then retried the incident | fix-1-form-not-found-incident.png |
| F2-e marked failed by the test runner although the instance completed | Test mode cannot advance timers, and two 10-second waits took longer than the runner waits | Made the wait configurable with `retryDelay` (default 10 seconds); F2-e passes 1 second | fix-2-f2e-runner-timeout.png |
| Card number not cleared when the service was unavailable | Take payment's output mapping only runs when the job completes, not when it throws an error | Added `testCardNumber = null` as an output mapping on the error boundary event | F2-e-variables.png |
| Form text inside dynamic lists showed blanks | Inside a list, the current row's fields need the `this.` prefix | Changed the text views to `{{this.productName}}` and so on | |
| A test took the "not enough stock" path with an in-stock basket | Check stock was completed by hand without `stockOk`, so the default flow was taken | Not a model fault. The worker must be running so that it decides | |

## Versions

Saved versions in Web Modeler: "M7 drawn, not yet executable", "M7 executable v1", "M7 executable v1, tested"; "M8 drawn, not yet executable", "M8 executable v1", "M8 executable v2, all tests pass" (versions-m7.png, versions-m8.png).

# Test results: Sprint 3

## Setup

- Same cluster and Test mode as Sprint 2. Models checked against Camunda 8.9.
- New in Sprint 3: decision table `producer-fulfilment-options`, the fulfilment choice check in M7, and the refund path in M8.
- Job types now start with `g51-`, because the cluster is shared by the whole module.
- Screenshots are in docs/test-evidence/ and start with `S3-`.

### Functionality 1 (M7)

| ID | Scenario | Input | Expected | Actual | Result | Run by | Evidence |
|---|---|---|---|---|---|---|---|
| T1 | Two producers, both delivery, paid | ORD-3001, basket-two-producers.json | Order placed; earliest dates 2026-12-10 and 2026-12-09; orderTotalPence 1090; commissionTotalPence 55; orderStatus CONFIRMED; invalidChoices [] | As expected | Pass | Esila Keskin | S3-T1-form.png (dates and total 1090), S3-T1-path.png, S3-T1-variables.png (commissionTotalPence 55). The worker log for the same path with the three services is under T1-S |
| T2 | Short stock, customer amends | ORD-3002, basket-short-stock.json (4 egg boxes, 3 in stock) | Stock check short on eggs; quantity changed to 3; second check passes; Order placed; orderTotalPence 1410 (960 + 450); commissionTotalPence 71 (48 + 23); orderStatus CONFIRMED | As expected | Pass | Ella Morgan | S3-T2-path.png, S3-T2-variables.png, S3-T2-amend.png |
| T5 | One producer, two items | ORD-3005, basket-one-producer.json | One producer part (Hillside Farm, 1290); delivery from 2026-12-12 and collection from 2026-12-11 shown; Order placed; orderTotalPence 1290; commissionTotalPence 65 (64.5 rounded half up); orderStatus CONFIRMED; paymentAttempts 1 | As expected | Pass | Mahtab Bin Lokman | S3-T5-form.png, S3-T5-payment.png, S3-T5-path.png, S3-T5-variables.png, S3-T5-variables-2.png, S3-T5-test-case.png |
| T6 | Choice not offered, then corrected | ORD-3006, basket-two-producers.json; Old Mill Bakery set to collection first | Form shown again with "Old Mill Bakery does not offer collection"; after changing to delivery, Order placed; invalidChoices [] | As expected | Pass | Esila Keskin | S3-T6-form.png (Old Mill Bakery set to collection), S3-T6-back-at-task.png (the order goes back to the choice task), S3-T6-path.png (Steps (4): the choice task completed twice, ends at Order placed), S3-T6-variables.png (invalidChoices []). The message the customer sees ("Please change your choice. Old Mill Bakery does not offer collection.") is shown in the form preview in S3-A11y-confirm-form.png |
| T7 | Three producers, one offers collection only | ORD-3007, basket-three-producers.json | Avon Valley Dairy offered collection only from 2026-12-09; orderTotalPence 960; commissionTotalPence 49 (16 + 23 + 10); Order placed | As expected | Pass | Esila Keskin | S3-T7-form.png (Avon Valley Dairy collection only, total 960), S3-T7-path.png, S3-T7-variables.png (ORD-3007, CONFIRMED, invalidChoices []) |
| T8 | Producer with no row in the decision table | ORD-3080; Hillside Farm (PR1) 2 eggs, Chew Valley Apiary (PR9) 1 honey; Hillside delivery, Chew Valley collection; card 4242424242424242 | Chew Valley offered collection only from 2026-12-11 (default rule); Order placed; orderTotalPence 1290; commissionTotalPence 65 (32 + 33); orderStatus CONFIRMED; PR9 told "Collection from 2026-12-11" | As expected | Pass | Esila Keskin | S3-T8-path.png, S3-T8-variables.png, S3-T8-notifications.png; S3-T8-form.png is the same basket on the ORD-3008 run at 14:46 (the form does not show the order ID, and the offered options are the same) |
| T1-S | T1 end to end with the three services, first card declined | ORD-3011, basket-two-producers.json; card ending 1234 declined, then 4242424242424242 | PAY-0001 DECLINED, PAY-0002 APPROVED, only last 4 digits stored; stock taken off once; PR1 and PR2 each told only their own part (£6.40, £4.50); customer told £10.90 | As expected | Pass | Esila Keskin | S3-T1-payments.png, S3-T1-notifications.png, S3-worker-log.png |
| T3-R | T3 replayed on the Sprint 3 model with the worker and services running | Saved test case "T3 Customer does not confirm" (ORD-1003), played on 10 December 2026 | Order cancelled by customer; M8 not started | Completed, ends at Order cancelled by customer. The worker log shows Check stock for ORD-1003 answered by the stock service (0 short items) | Pass | Esila Keskin | S3-T3-replay.png |

### Functionality 2 (M8) with the payment simulator

| ID | Scenario | Input | Expected | Actual | Result | Run by | Evidence |
|---|---|---|---|---|---|---|---|
| F2-a | Order confirmed after 1 attempt | ORD-3211, Test Customer, test.customer@example.com, basket-two-producers.json, 4242 4242 4242 4242| Order paid; paymentAttempts 1; orderStatus CONFIRMED;| As expected | Pass | Ella Morgan | S3-F2a-path.png, S3-F2a-variables.png |
| F2-b | Order confirmed after 2 attempts | ORD-3202, Test Customer, test.customer@example.com, basket-two-producers.json, 4000 0000 0000 0002, 4242 4242 4242 4242 | Order paid; paymentAttempts 2; orderStatus CONFIRMED; | As expected | Pass | Ella Morgan | S3-F2b-path.png, S3-F2b-variables.png |
| F2-c | Order unpaid after 3 attempts | ORD-3203, Test Customer, test.customer@example.com, basket-two-producers.json, 4000 0000 0000 0002 | Order unpaid; paymentAttempts 3; orderStatus UNPAID; | As expected | Pass | Ella Morgan | S3-F2c-path.png, S3-F2c-variables.png |
| F2-d | Order unpaid after 1 attempt | ORD-3204, Test Customer, test.customer@example.com, basket-two-producers.json, 4000 0000 0000 0002 | Order unpaid; paymentAttempts 1; orderStatus UNPAID; | As expected | Pass | Ella Morgan | S3-F2d-path.png, S3-F2d-variables.png |
| F2-e | Order unpaid, payment unavailable | ORD-3217, Test Customer, test.customer@example.com, basket-two-producers.json with 4 egg boxes (total 1730), 4000 0000 0000 0119, retryDelay PT1S | Two automatic retries with the same card; Not paid: service unavailable; paymentAttempts 3; orderStatus UNPAID; testCardNumber null at the end | As expected | Pass | Ella Morgan | S3-F2e-path.png, S3-F2e-variables.png |
| F2-f | Order refunded, low stock | ORD-3216, Test Customer, test.customer@example.com, basket-two-producers.json with 4 egg boxes (3 in stock, total 1730), 4242 4242 4242 4242 | Payment approved; deduction refused, STOCK_CONFLICT; Refund payment, customer told; Not placed: refunded; paymentAttempts 1; orderStatus REFUNDED; paymentStatus APPROVED | As expected | Pass | Ella Morgan | S3-F2f-path.png, S3-F2f-variables.png |

"Run all test cases" for M8 on 9 December 2026: 100% of M8's elements covered; F2-a, F2-c, F2-d, F2-e and F2-f Completed; F2-b Failed (S3-M8-run-all.png). The reason is C2 below, not a fault in the model: after the stock was reset, F2-b on its own Completed (S3-M8-F2b-rerun.png).

### Failure and recovery tests

| ID | Scenario | Input | Expected | Actual | Result | Run by | Evidence |
|---|---|---|---|---|---|---|---|
| C1 | Found during testing: two orders for the last egg boxes at the same time | ORD-3008 (T8 basket) passed the stock check with 3 egg boxes in stock; while its forms were open, ORD-3202 (F2-b) was paid at 14:46 and took 2; ORD-3008 was paid at 14:55 | Deduction refused with 409, BPMN error STOCK_CONFLICT, payment PAY-0011 refunded (REF-0002, 1290 pence), customer told, Order not placed (refunded) | As expected. Nothing was set up for this; it happened because stock is not reserved (D21) and shows the refund path (D25) working | Pass | Esila Keskin | S3-race-refund-path.png, S3-race-refund-variables.png |
| C2 | Found during "Run all" for M8: the replayed test cases share one inventory service | All six F2 test cases replayed with no stock reset between them; F2-a and F2-b each need 2 of the 3 egg boxes | One of them is paid, its deduction refused with 409, and it takes the refund path | F2-a took the egg boxes; F2-b was paid on attempt 2, then got STOCK_CONFLICT and ended REFUNDED instead of CONFIRMED (the assertion message is in S3-M8-run-all-F2b-reason.png). Same cause as C1: stock is not reserved (D21), and the refund path (D25) worked | Pass (refund path); F2-b passes when run alone after a reset | Esila Keskin | S3-M8-run-all.png, S3-M8-run-all-F2b-reason.png, S3-M8-F2b-rerun.png |
| F3-a | Stock runs out after payment | ORD-3101, basket-two-producers.json (2 egg boxes and 1 loaf, total 1090); stock reset to 3 egg boxes; while the confirm form was open, another order (OTHER-1) took 2 egg boxes through POST /deductions, leaving 1; card 4242424242424242 | Payment approved; deduction refused, STOCK_CONFLICT; full payment refunded; customer told why; Order not placed (refunded); nothing taken from stock | PAY-0017 APPROVED for 1090; REF-0005 for 1090 pence, reason stock_conflict; MSG-0025 "Order ORD-3101 refunded" sent to the customer; egg boxes still 1 after the run; orderStatus REFUNDED, paymentAttempts 1 | Pass | Esila Keskin | S3-F3a-other-order.png (the other order leaves 1 egg box), S3-F3a-path.png (M7 path and variables), S3-F3a-refund-path.png (M8 ends at Not placed: refunded), S3-F3a-services.png (payment, refund and message), S3-F3a-stock.png, S3-F3a-worker.png |
| F3-b | Stock service unavailable | ORD-3102, same basket; stock reset, then the stock service stopped before Review basket was completed; card 4242424242424242 | Check stock fails 3 times, 5 seconds apart, then an incident in Operate; once the service is back and the incident is retried, the order carries on (D26) | Worker: "stock service could not be reached", retries left 2, 1, 0. Operate: incident "Job: No retries left." on Check stock. A retry pressed before the service was back failed again and raised a new incident. After the stock service was started and the incident retried: 0 short items, PAY-0018 APPROVED, stock deducted (201), both producers told, Order placed, orderStatus CONFIRMED | Pass | Esila Keskin | S3-F3b-service-stopped.png, S3-F3b-check-stock-failing.png, S3-F3b-incident.png, S3-F3b-recovered.png (incident gone after the retry), S3-F3b-worker.png, S3-F3b-payment.png, S3-F3b-retried.png |
| F3-c | Same deduction sent twice | ORD-3103, POST /deductions for 2 egg boxes sent twice after a stock reset (3 in stock) | The second request gets the first answer back; stock taken off once, egg boxes stay at 1 (D27) | 201 then 200 with the same body; final stock P1 = 1, P2 = 10. Run again on 10 December 2026 for the screenshot, with the same result | Pass | Bruno Pedro (screenshot run by Esila Keskin) | S3-F3c-idempotent.png |

### Accessibility check

| ID | Form | What was checked | Result | Run by | Evidence |
|---|---|---|---|---|---|
| A1 | f1-confirm-order | Keyboard only: every radio button and the confirm box reachable with Tab, top to bottom order, the message at the top readable and says what to change, every choice labelled | Pass: everything reached with Tab in top to bottom order, every choice labelled, the message names Old Mill Bakery and collection | Mahtab Bin Lokman | S3-A11y-confirm-form.png |
| A2 | f2-enter-payment | Keyboard only: both fields reachable with Tab; typing 1234 shows "Enter the 16 digits without spaces" | Pass: both fields reached with Tab; 1234 shows "Enter the 16 digits without spaces" and "Field must have minimum length of 16"; empty name shows "Field is required" | Mahtab Bin Lokman | S3-A11y-payment-form.png |
