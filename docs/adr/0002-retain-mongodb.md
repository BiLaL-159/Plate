# 0002: Retain MongoDB instead of migrating or adding a second datastore

## Status

Accepted

## Context

Plate's domain data — `User`, `Restaurant` (with an embedded `menu` of categories and items), and `Order` (with embedded line items, pricing, delivery address, and status history) — is already modeled as Mongoose schemas in `backend/src/models/`. The restaurant/menu relationship is naturally a nested document (a restaurant's menu categories and items are always read and written together, never queried independently across restaurants), which is a reasonable fit for MongoDB's document model.

Two alternatives were considered: migrating orders and payments to PostgreSQL for stronger relational/transactional guarantees, or introducing Postgres alongside Mongo in a polyglot-persistence setup to demonstrate relational schema design. Both were rejected for this project: the effort split has been deliberately weighted toward depth in one stack (Node/Express/MongoDB/React) rather than breadth across two datastores, and none of Plate's actual access patterns (order creation, status transitions, restaurant search) require multi-row ACID transactions across unrelated tables that Mongo can't already express at the document level.

## Decision

Plate keeps MongoDB as its only datastore for the core API. No migration to a relational database, and no second datastore is introduced for transactional data. (Redis is introduced later, but strictly as a cache and is not a system of record — see the caching/performance phase of the project roadmap.)

## Consequences

- All schema evolution happens through Mongoose schema changes and manual migration scripts if needed, not a formal migration framework like the ones relational ORMs provide.
- Multi-document consistency (e.g., an order referencing a restaurant that's being edited concurrently) is handled at the application level, not via database-enforced foreign keys or transactions across collections — this is an accepted tradeoff, not an oversight.
- The project's resume narrative leans on demonstrating deep command of one datastore's indexing, query patterns, and tradeoffs (see `backend/src/models/restaurant.js` for compound and text indexes) rather than claiming breadth across relational and document databases.
