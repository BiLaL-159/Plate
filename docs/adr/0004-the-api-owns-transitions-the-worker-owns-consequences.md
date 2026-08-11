# 0004: The API owns order transitions; the fulfillment worker owns their consequences

## Status

Accepted. Amends [ADR-0001](0001-modular-monolith-with-extracted-fulfillment-worker.md).

## Context

ADR-0001 states that the fulfillment worker "drives the order status state machine." That sentence does not survive contact with the domain, for two reasons.

First, almost every transition in a food-delivery order has a human actor. A restaurant owner accepts the order, starts preparing it, and marks it ready. A courier collects and delivers it. A worker cannot "drive" transitions that are, in reality, records of decisions people made.

Second, Plate has no courier. The `User` model defines exactly two roles, `customer` and `restaurant_owner`. The statuses `out_for_delivery` and `delivered` therefore have no actor in the system who could legitimately cause them.

ADR-0001's context paragraph is also now stale: it describes the frontend faking order-status progression with a client-side timer, which was removed during the core product flow work. No simulation exists today, and order status does not change on screen at all.

Three designs were considered:

- **The worker as simulator** — consumes an event and advances the order on a timer. Rejected: this is the deleted client-side fake relocated behind a queue. The pipeline would be real while the thing it transports is fiction, which is worse than not having the pipeline.
- **The worker owns transitions** — the API publishes an intent and returns `202 Accepted`; the worker validates and persists the transition. Rejected: it makes an owner's "accept order" action eventually consistent for no user benefit, and adds architecture the domain does not ask for. ADR-0001 already established that right-sizing is this project's stance.
- **The worker reacts to transitions** — chosen, below.

## Decision

Order status transitions are validated and persisted **synchronously by the API**, against a single guarded state machine. The actor gets an immediate, authoritative answer about whether their action was legal.

Having persisted a transition, the API publishes an order-lifecycle event. The **fulfillment worker consumes those events and performs the consequences** of a transition: capturing payment, pushing the update to connected clients, and any notification or read-model work. The worker never decides what an order's next status is.

Because Plate has no courier role, a separate, explicitly named **courier simulator** stands in for that missing actor and drives `ready → out_for_delivery → delivered`. It is a stub for an absent participant, not a simulation of the system's own logic, and it publishes the same events a real courier application would.

## Consequences

- Idempotency in the worker is load-bearing rather than decorative: redelivery of a `status_changed` event must not capture a payment twice. This is the concrete failure the at-least-once semantics of [ADR-0003](0003-rabbitmq-as-the-message-broker.md) make possible.
- The state machine has exactly one home — the API. It is not partially enforced in the worker, and the worker cannot be the reason an order reaches an illegal state.
- The courier simulator is a deployable of its own concern and must remain clearly named as a stand-in, in code and in the README. If a courier role is ever added, it replaces the simulator without changing the event contract.
- ADR-0001 remains accepted for its primary decision — modular monolith with exactly one extracted fulfillment service. Only its characterisation of what that service does is amended here.
