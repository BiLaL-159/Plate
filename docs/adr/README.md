# Architecture Decision Records

This directory records the significant architectural decisions made on Plate, and why they were made — not just what was built. Each ADR is numbered sequentially and is immutable once accepted; if a decision changes later, a new ADR supersedes the old one rather than editing it in place.

## Format

Each ADR follows the same short structure: Status, Context, Decision, Consequences.

## Index

| ADR | Title | Status |
| --- | --- | --- |
| [0001](0001-modular-monolith-with-extracted-fulfillment-worker.md) | Modular monolith with an extracted fulfillment worker | Accepted |
| [0002](0002-retain-mongodb.md) | Retain MongoDB instead of migrating or adding a second datastore | Accepted |
| [0003](0003-rabbitmq-as-the-message-broker.md) | RabbitMQ as the message broker | Accepted |
| [0004](0004-the-api-owns-transitions-the-worker-owns-consequences.md) | The API owns order transitions; the fulfillment worker owns their consequences | Accepted (amends 0001) |
| [0005](0005-thin-events-and-a-shared-datastore.md) | Thin events, and a datastore shared with the fulfillment worker | Accepted |
| [0006](0006-authorize-at-checkout-capture-on-confirmation.md) | Authorize at checkout, capture on confirmation; no marketplace payouts | Accepted |
