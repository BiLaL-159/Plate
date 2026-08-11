# 0005: Thin events, and a datastore shared with the fulfillment worker

## Status

Accepted

## Context

[ADR-0004](0004-the-api-owns-transitions-the-worker-owns-consequences.md) makes the fulfillment worker a consumer of order-lifecycle events. Those events can carry either identifiers or a full snapshot of the order, and the choice determines whether the worker needs access to Plate's database.

Two alternatives were considered:

- **Fat events** carrying a complete order snapshot. The worker would need no database access at all, giving a genuinely clean service boundary. Rejected because a snapshot is stale the moment it is published, event size grows with the order, and any consumer needing a field the publisher did not think to include forces a change to the contract itself.
- **The worker reading through the API over HTTP.** Also a clean boundary, and rejected because it makes the worker's ability to do its job depend on the API being up — reintroducing, as a runtime dependency, the coupling the extraction was meant to relieve.

## Decision

Order lifecycle events carry identifiers and transition metadata only (see [event-contract.md](../event-contract.md)). Consumers that need order detail read it from MongoDB directly.

The fulfillment worker therefore shares a datastore with the API.

## Consequences

- This is a real coupling, and it is stated rather than disguised. Plate is a modular monolith with one extracted process ([ADR-0001](0001-modular-monolith-with-extracted-fulfillment-worker.md)), not a microservice fleet, and a shared datastore is consistent with that — as is the single-datastore commitment in [ADR-0002](0002-retain-mongodb.md).
- A schema change to the order document can break the worker without any change to the event contract. The contract is not the only interface between these two processes; the database schema is the other one.
- If Plate ever needed a genuinely independent fulfillment service, this is the decision that would have to be revisited first, and fat events are the path back.
- Events stay small and never go stale, because they assert only what was true at the moment of the transition and nothing about the order's wider state.
