// The actor kinds an Order Lifecycle Event may name as its cause (docs/event-contract.md).
const ACTOR_KINDS = ['customer', 'restaurant_owner', 'courier_simulator', 'system'];

const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

// The transition table from docs/order-lifecycle.md. This module is the single place
// Plate enforces it: a move that does not appear below is refused, whoever asks.
const TRANSITIONS = [
  { from: 'pending', to: 'confirmed', actors: ['restaurant_owner'] },
  { from: 'pending', to: 'cancelled', actors: ['customer', 'restaurant_owner'] },
  { from: 'confirmed', to: 'preparing', actors: ['restaurant_owner'] },
  { from: 'confirmed', to: 'cancelled', actors: ['restaurant_owner', 'system'] },
  { from: 'preparing', to: 'ready', actors: ['restaurant_owner'] },
  { from: 'preparing', to: 'cancelled', actors: ['restaurant_owner'] },
  { from: 'ready', to: 'out_for_delivery', actors: ['courier_simulator'] },
  { from: 'out_for_delivery', to: 'delivered', actors: ['courier_simulator'] },
];

class IllegalTransitionError extends Error {
  constructor(reason, message, details) {
    super(message);
    this.name = 'IllegalTransitionError';
    this.reason = reason;
    Object.assign(this, details);
  }
}

const TERMINAL_STATUSES = ['delivered', 'cancelled'];

function applyTransition(order, { toStatus, actor }) {
  const fromStatus = order.status;

  if (!ORDER_STATUSES.includes(toStatus)) {
    throw new IllegalTransitionError('unknown_status', `${toStatus} is not an order status`, {
      fromStatus,
      toStatus,
    });
  }

  if (TERMINAL_STATUSES.includes(fromStatus)) {
    throw new IllegalTransitionError(
      'terminal_status',
      `A ${fromStatus} order cannot change status`,
      { fromStatus, toStatus }
    );
  }

  const row = TRANSITIONS.find((entry) => entry.from === fromStatus && entry.to === toStatus);

  if (!row) {
    throw new IllegalTransitionError(
      'illegal_transition',
      `An order cannot move from ${fromStatus} to ${toStatus}`,
      { fromStatus, toStatus }
    );
  }

  if (!row.actors.includes(actor.kind)) {
    throw new IllegalTransitionError(
      'actor_not_permitted',
      `A ${actor.kind.replace(/_/g, ' ')} cannot move an order from ${fromStatus} to ${toStatus}`,
      { fromStatus, toStatus, actor: actor.kind }
    );
  }

  // The row count is a floor as well as the recorded sequences, so history written before
  // `sequence` existed (every row hydrating at 0) cannot produce a duplicate going forward.
  const sequence =
    Math.max(
      order.statusHistory.length - 1,
      ...order.statusHistory.map((entry) => entry.sequence ?? 0)
    ) + 1;
  const changedAt = new Date();

  order.status = toStatus;
  order.statusHistory.push({
    fromStatus,
    status: toStatus,
    sequence,
    causedBy: actor.kind,
    changedBy: actor.userId,
    changedAt,
  });

  return { fromStatus, toStatus, sequence, causedBy: actor.kind, changedBy: actor.userId, changedAt };
}

function allowedTransitions(fromStatus, actorKind) {
  if (TERMINAL_STATUSES.includes(fromStatus)) {
    return [];
  }

  return TRANSITIONS.filter(
    (entry) => entry.from === fromStatus && entry.actors.includes(actorKind)
  ).map((entry) => entry.to);
}

module.exports = {
  applyTransition,
  allowedTransitions,
  IllegalTransitionError,
  ACTOR_KINDS,
  ORDER_STATUSES,
  TERMINAL_STATUSES,
  TRANSITIONS,
};
