# Sprint 3 plan and review: 23 November to 10 December 2026

Group 51, Bristol Regional Food Network (Use Case 2)

Board: https://github.com/users/esila-keskin/projects/1 (milestone "Sprint 3")

Submission: the repository as it stands before 14:00 on Thursday 10 December 2026.

## Sprint goal

Both functionalities run end to end against separate services instead of inside the job worker: a stock service, a simulated payment provider and a notification outbox. Each collapsed pool in M8 (Payment Provider, Producers) then has a real counterpart, and every failure between the process and a service has a modelled path.

## Where Sprint 2 left off

From docs/operational-bpmn-justification.md, section 9, and the Sprint 2 risks:

| Gap | Effect | Closed by |
|---|---|---|
| Stock came from a fixed file and `update-inventory` only wrote a log line | Stock never went down, so two orders could both pass the stock check for the last item | S3-1, S3-5 |
| The payment outcome was picked on the form (`paymentScenario`) | The customer chose whether their own payment worked, which no real system allows | S3-1, S3-6 |
| `notify-producer` only wrote a log line | Producers were not told anything that could be shown or checked | S3-1 |
| Every producer offered both delivery and collection; `earliestDate` was always today plus two days | D17 and D18 were not met | S3-4 |
| One person built all four models | The others needed a walkthrough before the review | S3-13 |

## Items, owners and status

The plan of 28 November gave each service to a different member, with pull requests due by 2 December and a rule that Esila Keskin would take over any item not started by then. No service had been started by 8 December, so the three services were moved to Esila Keskin on 8 December and every other member was given smaller items they could finish in the time left (the "Changes to the plan" section below).

| ID | Item | Planned owner | Done by | Status | Evidence |
|---|---|---|---|---|---|
| S3-1 | Stock, payment simulator and notification services (`services/`), and the worker calling them | Bruno Pedro (stock), Dylan (Ella) Morgan (payment), Mahtab Bin Lokman (notifications) | Esila Keskin | Done | services/, workers/worker-logic.js, commit 64ba084 |
| S3-4 | Decision table `producer-fulfilment-options` and its use in M7 (D17, D18) | Esila Keskin | Esila Keskin | Done | models/operational/producer-fulfilment-options.dmn, T7, T8 |
| S3-5 | M8: stock runs out after payment, refund and customer notice | Esila Keskin | Esila Keskin | Done | M8 model, F2-f, C1, C2 |
| S3-6 | Payment form without `paymentScenario`, test card list and 16-digit check | Dylan (Ella) Morgan | Dylan (Ella) Morgan | Done | camunda/forms/f2-enter-payment.form, S3-F2-form-validation.png |
| S3-7 | Test run of every path against the services, evidence and docs/test-results.md | Esila Keskin, Bruno Pedro | Esila Keskin (T1, T1-S, T6, T7, T8, C1, C2, M8 Run all, T3-R, F3-a, F3-b), Bruno Pedro (F3-c), Dylan (Ella) Morgan (T2, F2-a to F2-f), Mahtab Bin Lokman (T5, A1, A2) | Done | docs/test-results.md, docs/test-evidence/, camunda/tests/ |
| S3-8 | Traceability matrix v3, from stakeholder goal down to model element, code and test ID | Esila Keskin | Esila Keskin (sections 10 and 11), Mahtab Bin Lokman (section 5 rows) | Done | docs/traceability-matrix.md |
| S3-9 | LESP v2 tied to what was built | Dylan (Ella) Morgan (data and payment), Mahtab Bin Lokman (producers and customers) | Dylan (Ella) Morgan (L1, L2, P2), Mahtab Bin Lokman (L1, L7, E1, S1) | Done | docs/lesp-considerations.md |
| S3-10 | docs/task2-integration.md: how the Task 2 web app starts and drives the processes | Mahtab Bin Lokman | Mahtab Bin Lokman | Done | docs/task2-integration.md, pull request #65 |
| S3-11 | Contribution matrix, signed by each member | Everyone | Esila Keskin (contents); each member (agreed the shares and sent their signature line) | Done: shares agreed in the group chat, signature lines sent by each member and added by Esila | docs/contribution-matrix.md |
| S3-12 | Repository tidy-up: README run steps, decision statuses, tag `sprint-3-final` | Esila Keskin | Esila Keskin | Done | README.md, docs/decisions-and-assumptions.md, tag sprint-3-final |
| S3-13 | Walkthrough call: each member explains a part they did not build | Everyone | | Not held. The group worked through the group chat instead | |

## Changes to the plan

| Date | Change | Reason |
|---|---|---|
| 30 November | Every job type renamed with the prefix `g51-` | The module cluster is shared by every group, and a worker takes any job of its type (D30) |
| 8 December | S3-1 moved to Esila Keskin. Bruno Pedro given pull request reviews, the T3 replay and failure tests F3-a to F3-c. Dylan (Ella) Morgan given the T2 replay, the payment form, tests F2-a to F2-f and LESP rows L1, L2, L9 and P2. Mahtab Bin Lokman given the T5 replay, a keyboard check of the forms, process-variables.md, the Task 2 document and LESP rows L7, L1, S1 and E1 | No service pull request was open by 2 December, and none had been started by 8 December |
| 8 December | One worker on the cluster at a time from 9 December | The worker and services on each laptop have their own stock, so two workers would share jobs between two different stock files (D31) |
| 9 December | Bruno Pedro could not connect a worker to the cluster, so Esila Keskin ran the T3 replay and failure tests F3-a and F3-b on 10 December. Bruno Pedro ran F3-c against the stock service | Bruno Pedro had no API client of his own, and only one worker may run on the cluster at a time (D31) |
| 9 December | LESP rows L2 and L9 were first edited on `main` through the GitHub website (L9 added, then removed). The branch already had both rows, so `main`'s history was merged into the branch keeping the branch's text (commit 827e881) | Recorded so the history is clear |
| 9 December | The payment form was uploaded straight to `main` at 02:25 without a pull request. The same file was then exported from Web Modeler into the Sprint 3 branch, so `main` and the branch agree | Recorded so the history is clear |
| 10 December | The board still had the four Sprint 3 issues written before the plan of 28 November. Issues #59, #60 and #61 were renamed S3-9, S3-10 and S3-12 to match this plan, #58 was closed as not planned, the other items in this plan were added to the board, and user stories finished in Sprints 2 and 3 were closed | The board had not been kept up to date during the sprint |

## Interfaces

All three services are small Node.js HTTP services that keep their state in a JSON file. The worker is the only caller; the process engine never calls a service directly. Full endpoint list in services/README.md.

| Service | Port | Used by job type |
|---|---|---|
| Stock | 4001 | `g51-check-stock`, `g51-update-inventory` |
| Payment provider (simulated) | 4002 | `g51-take-payment`, `g51-refund-payment` |
| Notifications | 4003 | `g51-notify-producer`, `g51-notify-customer` |

Rules every service follows:

- Requests that change data carry the order ID, and repeating a request returns the first result instead of applying it twice. Camunda retries a job if the worker stops before completing it, so a deduction or a payment must not happen twice (D27).
- A deduction is all or nothing. If any line is short, nothing is deducted and the service answers 409 with the short items (D25).
- The payment service keeps only the last four digits of the card number (D20, D24).
- A payment service that does not answer becomes the BPMN error `PAYMENT_UNAVAILABLE`, the modelled retry path. Other technical faults fail the job, so Camunda retries it and, after the last retry, raises an incident in Operate (D26).

## Definition of done

- Merged through a pull request that someone other than the author reviewed.
- Unit tests pass (`npm test`) for any code change.
- The path it affects has been run on the cluster and a screenshot is in docs/test-evidence/.
- docs/traceability-matrix.md and docs/process-variables.md updated if names or variables changed.

## Dates

| Date | What |
|---|---|
| 28 November | Plan written, items assigned |
| 30 November | Job types prefixed `g51-` |
| 2 December | Service pull requests due (none opened) |
| 8 December | Work split again |
| 9 December | Models, services and worker pushed, full test run |
| 10 December | Contribution matrix signed. Last commit by 11:30. Submission point 14:00 |

## Risks

| Risk | Effect | Action |
|---|---|---|
| Services started late | Less time to test against them | Services were kept small, with no packages, and tested with unit tests and an integration test before the cluster runs |
| The module cluster is unavailable on the review day | No live demo | Every model, form, decision table and test case is exported to the repository, with screenshots of each test (R11) |
| Members cannot explain parts they did not build | Lower Q&A marks; any member can be asked about any model | A walkthrough call was planned for 9 December but not held; questions were answered in the group chat instead. Each member should read the README run steps and docs/test-results.md before the review |
| Tests share one stock file with 3 egg boxes | Two people testing at once take each other's stock | One tester at a time, with a stock reset before each test. Found by test C1 |

## Review

Both functionalities now run end to end against the three services, and every path in M7 and M8 was run and recorded with screenshots, including a refund that happened without being set up when two orders needed the same last egg boxes (C1, C2). The weak point was the start: the plan gave each service to a different member, but none had been started by 8 December, so the services were written in the last two days and the rest of the work was split again into smaller pieces. Because of that, most testing happened on one laptop on 9 December, there was little time for pull request reviews, and the failure tests were only run on the last day, F3-a and F3-b by Esila Keskin because Bruno Pedro could not connect his worker to the cluster. Next time we would agree a check-in a few days into the sprint, so an item that has not started is noticed and moved early rather than at the end.
