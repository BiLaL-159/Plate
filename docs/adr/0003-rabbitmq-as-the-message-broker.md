# 0003: RabbitMQ as the message broker

## Status

Accepted

## Context

[ADR-0001](0001-modular-monolith-with-extracted-fulfillment-worker.md) commits Plate to a single extracted service — a fulfillment worker consuming order-lifecycle events. That requires choosing a broker, and the choice determines how retry, dead-lettering, and delivery semantics are expressed.

Because the worker and broker are not hosted (see the deployment posture in [ROADMAP.md](../ROADMAP.md)) and run only under local Docker Compose, hosting cost and managed-tier limits placed no constraint on this decision. It was made purely on fit.

Three alternatives were considered:

- **Redis Streams.** Redis is already entering the project as a cache, so this would mean one fewer data system. Consumer groups, `XACK`, and `XAUTOCLAIM` provide at-least-once delivery and pending-message recovery. Rejected because Streams has no dead-letter concept: retry counting and the dead-letter path would be hand-rolled, and that is precisely the code where subtle delivery bugs live.
- **Kafka / Redpanda.** Rejected on the same reasoning ADR-0001 used to reject microservices. Plate's order volume does not need a partitioned, replayable log, and adopting one would read as overengineering rather than judgment. Being able to explain why Kafka was *not* needed is a stronger signal than using it.
- **BullMQ.** A Redis-backed job queue with retries, backoff, and dead-lettering built in. Rejected because it implements the interesting parts for us. The point of the fulfillment worker is to demonstrate an understanding of at-least-once delivery, idempotency, and failure handling — a library that supplies those reduces the demonstration to configuration.

## Decision

Plate uses **RabbitMQ** as its message broker, accessed from Node via `amqplib`. Retry-with-backoff and dead-lettering are implemented using RabbitMQ's own primitives — dead-letter exchanges, per-message ack/nack, and prefetch — rather than a higher-level queue library.

The broker runs as a single container in Docker Compose alongside the API and the fulfillment worker.

## Consequences

- Delivery semantics are at-least-once, so consumers must be idempotent. This is an explicit requirement, not an assumption.
- Retry and dead-letter behaviour is expressed in broker topology (exchanges, bindings, DLX) rather than in application code, which means the topology itself must be declared and version-controlled.
- The concepts the system is built on — exchange, routing key, binding, prefetch, ack/nack, dead-letter exchange — map directly onto RabbitMQ's own vocabulary, which keeps the implementation and its explanation in sync.
- Choosing a broker rather than a job-queue library means more code to write for retry handling than BullMQ would have required. That cost is accepted deliberately.
