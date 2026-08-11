# Order Lifecycle Event Contract

The contract [ADR-0001](adr/0001-modular-monolith-with-extracted-fulfillment-worker.md) promised would be "documented separately once defined." Terms are defined in [CONTEXT.md](../CONTEXT.md); the transition rules these events report are in [order-lifecycle.md](order-lifecycle.md).

An Order Lifecycle Event reports that a transition **has already happened**. It is never a request for something to happen. Consumers may refuse to act on an event, but they cannot refuse the fact it records.

## Topology

A single topic exchange, `plate.orders`.

The routing key is `order.<toStatus>` — `order.confirmed`, `order.preparing`, `order.ready`, `order.out_for_delivery`, `order.delivered`, `order.cancelled`. One event shape, many routing keys, so a consumer binds only to the transitions it cares about while parsing a uniform structure.

Retry and dead-lettering are expressed in the topology itself, per [ADR-0003](adr/0003-rabbitmq-as-the-message-broker.md): each consumer queue has a dead-letter exchange, and messages that exhaust their retries land in a dead-letter queue rather than being dropped or redelivered forever.

## Envelope

| Field | Meaning |
| --- | --- |
| `eventId` | Unique identity of this event. The basis of consumer-side deduplication. |
| `correlationId` | Identifies the originating request, and travels unchanged from the API through the broker into the worker so one order's journey can be traced across processes. |
| `occurredAt` | When the transition was committed. |
| `orderId` | The order this concerns. |
| `orderNumber` | The order's human-facing identifier. |
| `customerId` | The customer whose order this is. |
| `restaurantId` | The restaurant the order belongs to. |
| `fromStatus` | The status the order left. |
| `toStatus` | The status the order reached. |
| `sequence` | The order's transition count. Monotonic per order. |
| `causedBy` | `{ actor, userId }` where `actor` is one of `customer`, `restaurant_owner`, `courier_simulator`, `system`, and `userId` is absent for the latter two. |

Every event is validated against a schema on consume. An event that fails validation goes to the dead-letter queue; it does not crash the consumer.

## Why the payload is thin

Events carry identifiers, not a snapshot of the order. Consumers that need detail read the order.

The consequence is that the fulfillment worker reads MongoDB directly, and therefore shares a datastore with the API. This is a deliberate, acknowledged coupling rather than an oversight — see [ADR-0005](adr/0005-thin-events-and-a-shared-datastore.md).

## Why `sequence` exists

RabbitMQ provides no ordering guarantee once prefetch exceeds one or a second consumer instance exists. Without a sequence number, a redelivered `order.confirmed` can arrive after `order.preparing`, and a consumer projecting state would push the customer's view of their order backwards.

Any consumer that projects order state ignores an event whose `sequence` is not greater than the last one it applied for that order.

## Why `causedBy` names an actor kind

The Courier Simulator and system-initiated cancellations have no user behind them. A nullable `userId` alone cannot distinguish "nobody caused this" from "the system caused this," and that distinction matters when reading an order's history.

## Idempotency

Delivery is at-least-once, so every consumer must tolerate seeing the same event twice.

Each consumer records the events it has handled in a `processed_events` collection with a unique index on `(consumer, eventId)`. A duplicate insert fails, and the handler treats that as "already done" and acknowledges the message without repeating the work. Records expire on a TTL.

The failure this prevents is concrete: without it, a redelivered `order.confirmed` captures a customer's payment twice.

## Known limitation: the dual write

The API commits a transition and then publishes its event. These are two operations, not one, so a crash in between loses the event.

The correct fix is the transactional outbox pattern: write the event to the database inside the same transaction as the transition, and relay it to the broker separately. Plate deliberately does not implement it. It roughly doubles the write path and adds a relay process, for a failure window that this project's scale does not make pressing.

This is recorded so that the gap is understood to be a decision rather than an omission.
