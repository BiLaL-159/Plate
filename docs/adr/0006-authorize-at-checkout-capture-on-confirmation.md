# 0006: Authorize at checkout, capture on confirmation; no marketplace payouts

## Status

Accepted

## Context

Plate takes payment for orders through Stripe in test mode. The question is *when* money moves relative to the order lifecycle ([order-lifecycle.md](../order-lifecycle.md)).

Taking payment in full at checkout is the simpler implementation, and the wrong model. At checkout the restaurant has not yet accepted the order, and an order can still be cancelled by either party while `pending`. Charging before anyone has agreed to cook the food means every `pending → cancelled` transition becomes a refund.

## Decision

A `PaymentIntent` is created at checkout with `capture_method: 'manual'` and authorized against the customer's card. The money is held, not taken. An order is only created once authorization succeeds.

Capture happens as a consequence of `pending → confirmed`: the fulfillment worker consumes `order.confirmed` and captures, passing the event's `eventId` as Stripe's idempotency key so that a redelivered event cannot charge the card twice.

Because the lifecycle permits cancellation from both `confirmed` and `preparing` — after capture — cancellation is not a single payment operation. The worker consumes `order.cancelled` and either **cancels the intent**, releasing the hold, if payment was only authorized, or **refunds** if it was captured.

Stripe's `payment_intent.*` webhooks are the authoritative source of payment status. The worker initiates capture; the webhook is what records the result. The return value of an API call is never treated as the final word on money.

**Stripe Connect is out of scope.** Funds settle into the platform account and are never paid out to restaurants.

## Consequences

- Checkout has a hard runtime dependency on Stripe being reachable. This was preferred to authorizing asynchronously, which would create orders that may never become payable and that a restaurant cannot trust.
- Plate is not a functioning marketplace: it collects money on restaurants' behalf and has no mechanism to pay them. This is a deliberate scope boundary, and the README states it plainly rather than implying otherwise.
- One order transition can produce two different payment outcomes, so payment state and order status are related but not derivable from one another. Both must be read to know where an order really stands.
- The authorization hold has a finite lifetime at the card network. An order left `pending` long enough will see its authorization expire — a real-world concern this project does not handle.
