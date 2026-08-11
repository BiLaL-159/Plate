# Plate Roadmap

This is the document referenced by [ADR-0001](adr/0001-modular-monolith-with-extracted-fulfillment-worker.md) and [ADR-0002](adr/0002-retain-mongodb.md) as "the project roadmap."

## What this project is for

Plate exists to support one claim, in this order of priority:

1. **Event-driven backend depth** — the API publishes order-lifecycle events; a separately deployable fulfillment worker consumes them, owns the order state machine, and handles duplicate delivery and failure.
2. **Production operations as supporting evidence** — CI, integration tests against a real database, structured logging traceable across the process boundary, health checks, and a live deployment.

Product breadth (more customer-facing screens, more CRUD) is **not** a goal. The customer and owner flows that exist today are considered sufficient.

## Definition of done

The project is complete when every item below is true. Nothing beyond this list is required, and reaching the end of it is the point at which the project stops.

### Async core

1. A guarded order state machine — a single transition table that rejects invalid transitions (e.g. `pending → delivered`) and treats `delivered` and `cancelled` as terminal. Enforced in one place, not scattered across routes.
2. The API publishes order-lifecycle events to a message broker rather than mutating order status inline.
3. A separately deployable fulfillment worker consumes those events and performs the consequences of each transition. It never decides an order's next status — see [ADR-0004](adr/0004-the-api-owns-transitions-the-worker-owns-consequences.md).
4. The worker is idempotent: the same event delivered twice does not advance an order twice.
5. Failure handling that can be demonstrated: retry with backoff, and a dead-letter destination for poison messages.
6. Order status reaches the browser by WebSocket push. The browser connects to the API, not to the worker; the worker publishes to a fanout exchange and each API instance forwards to the clients it holds. Because WebSocket supplies none of this itself, the following are part of this item and not optional extras:
   - authentication of the socket after connect, since the browser WebSocket API cannot send an `Authorization` header;
   - automatic reconnection with backoff on the client;
   - heartbeat/ping so dead connections are detected rather than lingering;
   - gap recovery on reconnect, using the event `sequence` so a client that missed transitions catches up instead of silently diverging.

### Payments

7. Payment authorization and capture through a real provider in test mode, populating the `payment` fields on the Order model that are currently never written.
8. The provider's webhook is treated as an event source into the same pipeline as the rest of order fulfillment — not as a separate synchronous CRUD path.

### Caching

9. Redis caching on the restaurant read path, sequenced **last** and preceded by a load test that establishes a baseline — a cache added before a baseline exists can never produce the before/after numbers this item requires.

    What is cached: restaurant detail with its embedded menu, and the unfiltered first page of the restaurant listing. Filtered and paginated queries deliberately go straight to MongoDB; their key space is combinatorial and their hit rate is near zero, and choosing not to cache them is part of the point.

    Invalidation is by generation counter rather than key enumeration, with short TTLs as a backstop. Redis is a cache only and never a system of record (see ADR-0002): a Redis outage must degrade latency and nothing else, and there is a test asserting exactly that.

    If the measured improvement turns out to be negligible, the README says so rather than implying otherwise.

### Operations

10. A test suite in three layers, run by Vitest, with real infrastructure supplied by Testcontainers rather than stubbed Mongoose statics:
    - **Unit** — the transition table, exhaustive over every from/to/actor combination, including the illegal ones.
    - **Integration against a real MongoDB and a real RabbitMQ** — the same event delivered twice advances the order once and captures payment once; a malformed event lands in the dead-letter queue and the consumer survives. These are the tests the project stands on.
    - **API integration** — routes against a real MongoDB, covering authorization boundaries.

    Stripe is stubbed throughout; the tests assert the worker's behaviour, not the provider's. There are no frontend tests — the claim this project makes is a backend one.
11. GitHub Actions running lint, `tsc --noEmit`, and the full suite on every pull request, on Node 24.
12. Structured logging via `pino`, with a correlation ID held in `AsyncLocalStorage` so every log line carries it without being threaded through function signatures. The ID is generated at the API edge, travels in the event envelope, and is rehydrated into the worker's logging context — so one search across two processes returns an order's entire life. Authorization headers, tokens, and payment fields are redacted.
13. Monitoring: `prom-client` instrumentation in the API and worker, with Prometheus, Grafana, and RabbitMQ's Prometheus plugin running as Compose services and a provisioned dashboard checked into the repository.

    The metrics that matter here are the pipeline's, not generic HTTP ones: events published versus consumed, queue depth and dead-letter queue depth, retries by event type, payment capture successes and failures, active socket connections, and — the most telling of them — the count of duplicate events suppressed by the idempotency check, which is direct evidence that at-least-once delivery is real and that deduplication is catching it.

    Monitoring is not hosted, for the same reason the worker is not: a hosted dashboard could only scrape the API, which is the one component least worth watching.
14. Liveness and readiness endpoints, kept distinct — liveness reports that the process is alive, readiness that MongoDB, RabbitMQ, and Redis are reachable — and a deployed frontend and API (see "Deployment posture" below). The worker has its own health surface; a worker that has quietly stopped consuming is otherwise invisible.
15. A single-command local path — `docker compose up` brings up the full system including broker, worker, Redis, and the monitoring stack — plus a recorded demo showing an order moving through the async pipeline end to end, including a poison message landing in the dead-letter queue.
16. A README that states the architecture and its tradeoffs, is explicit about which parts run in the hosted demo and which run only locally, and links to the ADRs.

## Deployment posture

| Component | Where it runs |
| --- | --- |
| Frontend | Vercel |
| API | Fly.io — machines auto-start in about a second, rather than the 30–60 second cold start of comparable free tiers |
| MongoDB | Atlas free tier |
| Message broker | CloudAMQP free tier |
| Redis (rate limiting) | Upstash free tier |
| Fulfillment worker | Local only |
| Courier simulator | Local only |
| Redis (caching), Prometheus, Grafana | Local only |

The **fulfillment worker is not hosted**, and that is deliberate. An always-on consumer costs money, and a consumer that has spun down is not a consumer: a hosted demo where an order sits at `pending` forever would misrepresent the system worse than not hosting it at all.

The **broker is hosted even though the worker is not**, because the hosted API publishes an event on every transition and would otherwise be writing into nothing. Treating a failed publish as non-fatal was rejected — it would make the dual-write gap documented in [event-contract.md](event-contract.md) the normal behaviour of the deployed system rather than a rare crash-window risk.

The consequence is the honest one, and it demonstrates the point of a queue better than any diagram: orders placed on the live site accumulate in the broker, and drain when the local worker is started. Nothing is lost while the consumer is down. That includes payment fulfillment — the provider's webhook reaches the hosted API and publishes successfully; capture completes when the worker next runs.

One operational caveat: CloudAMQP's free tier reaps queues left idle for 28 days, so a long-untouched demo depends on the topology being declared at startup rather than assumed to exist.

## Explicitly out of scope

These are excluded deliberately. They are not oversights, and adding them requires a decision, not drift.

- Distributed tracing (OpenTelemetry, Jaeger) — the correlation ID in item 12 covers the need at this scale.
- Kubernetes or any orchestration beyond Docker Compose and the deployment target.
- Further service extractions beyond the single fulfillment worker (see ADR-0001).
- A dedicated search service.
- GraphQL.
- Multi-region or high-availability deployment.
- Additional customer-facing product features.

## Timeline

There is no deadline. The project is sequenced for depth, and "done" is defined by the list above rather than by a date.
