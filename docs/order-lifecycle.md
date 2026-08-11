# Order Lifecycle

The rules governing how an Order moves through its statuses. Terms used here are defined in [CONTEXT.md](../CONTEXT.md); the architectural split between deciding a transition and reacting to one is [ADR-0004](adr/0004-the-api-owns-transitions-the-worker-owns-consequences.md).

The API is the single place these rules are enforced. A transition that does not appear in the table below is rejected, whoever requests it.

## Legal transitions

| From | To | Caused by |
| --- | --- | --- |
| `pending` | `confirmed` | Restaurant Owner |
| `pending` | `cancelled` | Customer or Restaurant Owner |
| `confirmed` | `preparing` | Restaurant Owner |
| `confirmed` | `cancelled` | Restaurant Owner, or the system on payment capture failure |
| `preparing` | `ready` | Restaurant Owner |
| `preparing` | `cancelled` | Restaurant Owner |
| `ready` | `out_for_delivery` | Courier Simulator |
| `out_for_delivery` | `delivered` | Courier Simulator |

`delivered` and `cancelled` are terminal. No transition leaves either.

Every transition records which status it moved from and to, when it happened, and who caused it.

## Rules and their reasons

**A Customer may cancel only while the order is `pending`.**
Once the Restaurant Owner has confirmed, food and money are committed. Cancelling after that point is a support conversation, not a state transition. Allowing cancellation up to `preparing` would create a window where the restaurant has accepted and the customer can still walk away unilaterally.

**Statuses cannot be skipped.**
An owner may not move `pending → preparing`, even though accepting an order and starting to cook it is one motion in real life. `confirmed` is the point at which payment is captured, and collapsing it would lose a distinct and meaningful moment in the order's life.

**Transitions cannot be reversed.**
There is no undo. A mistaken `ready` stands. Reversal would mean an order's recorded history no longer describes what actually happened, and the history is the only account of the order there is.

**Payment capture failure cancels the order by request, not by decree.**
Payment is captured as a consequence of `confirmed`. If capture fails, the order must not remain `confirmed` — but per ADR-0004 the fulfillment worker does not decide statuses. It therefore *requests* `confirmed → cancelled` through the same guarded path every other actor uses, as a system actor. The state machine remains the single authority; the worker is simply another party asking it for something.

**Cancellation has two different payment outcomes.**
Cancellation is legal from `pending`, `confirmed`, and `preparing`. The first is before capture and the other two are after it. A cancellation therefore either releases the authorization hold or refunds captured money, depending on where the payment had got to — one order transition, two possible money outcomes. See [ADR-0006](adr/0006-authorize-at-checkout-capture-on-confirmation.md).

## Actors

`out_for_delivery` and `delivered` are caused by a Courier, and Plate has no courier participant. The Courier Simulator acts in that role. If a real courier is ever added, it takes over these transitions without the rules above changing.
