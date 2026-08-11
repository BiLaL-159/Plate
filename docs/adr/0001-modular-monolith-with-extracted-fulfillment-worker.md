# 0001: Modular monolith with an extracted fulfillment worker

## Status

Accepted. Amended by [ADR-0004](0004-the-api-owns-transitions-the-worker-owns-consequences.md), which revises what the fulfillment worker does: the API owns state transitions, and the worker owns their consequences. The description of the frontend in the Context section below is also out of date — the client-side status timer it refers to has since been removed.

## Context

Plate's backend today is a single Express app (`backend/src/app.js`) with Mongoose models for `User`, `Restaurant`, and `Order`, and routes for auth, restaurants, menus, and orders. Order status changes are handled synchronously inside `PATCH /api/orders/:id/status` (`backend/src/routes/orders.js`), and the frontend currently fakes order-status progression with a client-side timer.

The project's goal is to demonstrate backend engineering judgment for new-grad backend/SWE roles, which means showing an understanding of service boundaries, asynchronous processing, and event-driven design — without taking on the operational cost and risk of running a real distributed system solo. A full microservices split (separate auth, restaurant, and order services, each with independent datastores) was considered and rejected: for an application at this scale, it would mean more infrastructure to run and pay for, more failure modes to reason about, and would likely read as overengineering rather than judgment in a technical interview.

## Decision

Plate stays a modular monolith: one Express API service owns auth, restaurants, menus, and orders, with clear internal module boundaries (`routes/`, `models/`, `middleware/`, `validators/`). Exactly one capability is extracted into its own deployable service: a **fulfillment worker** that consumes order-lifecycle events off a message broker (see the async architecture phase in the project roadmap) and drives the order status state machine (`pending → confirmed → preparing → ready → out_for_delivery → delivered`) asynchronously, publishing status-change events that a WebSocket gateway relays to connected clients.

This is the only planned service extraction. Restaurant/menu management and auth remain in the core API.

## Consequences

- The core API stays simple to run and reason about locally (`docker-compose up`), while still demonstrating a real event-driven boundary.
- The fulfillment worker needs its own event contract (documented separately once defined), its own Dockerfile, and its own failure/retry handling independent of the API's request/response cycle.
- If order-fulfillment logic needs to change, it now lives in two places conceptually (the API publishes events; the worker acts on them) rather than one — an intentional tradeoff in exchange for the API no longer blocking a request on multi-step fulfillment logic.
- Extracting further services later (e.g., a search service) remains possible without revisiting this decision, since the module boundaries in the core API are already clean.
