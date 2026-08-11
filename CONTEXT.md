# Plate

Plate is a food ordering marketplace. Customers browse restaurants and place orders; restaurant owners publish menus and work through the orders they receive.

This file is the project's glossary. It defines what words mean here, and nothing else — no architecture, no implementation, no plans. Architecture decisions live in [docs/adr/](docs/adr/); scope lives in [docs/ROADMAP.md](docs/ROADMAP.md).

## Language

### People

**Customer**:
A person who places orders. Never used to mean the restaurant, even though a restaurant is a customer of the platform in a commercial sense.
_Avoid_: user, buyer, client, account

**Restaurant Owner**:
A person who publishes and operates a restaurant on Plate, and who accepts and works through its orders.
_Avoid_: merchant, vendor, seller, admin, restaurateur

**Courier**:
The person who collects a prepared order and delivers it to the customer. Plate has no courier participant — this term names an actor the domain has and the system does not.
_Avoid_: driver, rider, delivery person

**Courier Simulator**:
The stand-in that acts in the courier's place, so that orders can progress past preparation. Named explicitly because it substitutes for a missing participant; it is not a simulation of Plate's own decisions.

### Ordering

**Restaurant**:
A place that publishes a menu and receives orders. Owned by exactly one Restaurant Owner.

**Menu**:
The full set of what a restaurant offers, organised into Menu Categories.

**Menu Category**:
A named grouping within a menu, such as "Starters."
_Avoid_: section, group

**Menu Item**:
A single orderable thing on a menu, with a name and a price.
_Avoid_: dish, product, food, SKU

**Order**:
A customer's committed request for specific menu items from one restaurant, delivered to one address. An order belongs to exactly one restaurant; a customer wanting food from two restaurants places two orders.
_Avoid_: purchase, transaction, basket, checkout

**Cart**:
The items a customer has assembled but not yet committed. A cart is not an order and has no status.
_Avoid_: basket, bag

### Lifecycle

**Order Status**:
Where an order currently is in its life: `pending`, `confirmed`, `preparing`, `ready`, `out_for_delivery`, `delivered`, or `cancelled`.
_Avoid_: state, stage, phase

**Transition**:
A move from one order status to the next. Only some moves are legal, and a transition always records who caused it and when.
_Avoid_: status update, status change (as a verb)

**Order Lifecycle Event**:
The record that a transition has happened. Stated in the past tense, because it reports something already true rather than requesting something.
_Avoid_: message, command, notification

**Fulfillment**:
Everything that must happen as a *consequence* of a transition — taking payment, informing the customer, updating what they see. Fulfillment never decides an order's next status.
_Avoid_: processing, handling

**Cancellation**:
Ending an order before it is delivered. Terminal: a cancelled order cannot re-enter the lifecycle.
_Avoid_: refund (a refund is a payment outcome, not an order outcome), void

### Payment

**Authorization**:
A hold placed on the customer's card at checkout, reserving the order's total without taking it. Every order begins life authorized.
_Avoid_: charge, payment (both suggest money has moved, which it has not)

**Capture**:
Taking money that was previously held. Happens when the Restaurant Owner confirms the order, never before.
_Avoid_: charge, settle, collect

**Refund**:
Returning money that was captured. Distinct from releasing an authorization, which returns nothing because nothing was taken.
_Avoid_: reversal, void, cancellation (cancellation is what happens to an order; a refund is one possible consequence)
