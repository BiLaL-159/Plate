/**
 * The transition table from docs/order-lifecycle.md. This module is the single place
 * Plate enforces it: a move that does not appear below is refused, whoever asks.
 *
 * Deliberately free of Mongoose and Express, so the rules can be exercised without
 * a database and read without knowing how an Order is stored.
 */

/** The actor kinds an Order Lifecycle Event may name as its cause (docs/event-contract.md). */
export const ACTOR_KINDS = ['customer', 'restaurant_owner', 'courier_simulator', 'system'] as const;
export type ActorKind = (typeof ACTOR_KINDS)[number];

export const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'out_for_delivery',
  'delivered',
  'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const TERMINAL_STATUSES = ['delivered', 'cancelled'] as const;

export interface TransitionRow {
  from: OrderStatus;
  to: OrderStatus;
  actors: readonly ActorKind[];
}

export const TRANSITIONS: readonly TransitionRow[] = [
  { from: 'pending', to: 'confirmed', actors: ['restaurant_owner'] },
  { from: 'pending', to: 'cancelled', actors: ['customer', 'restaurant_owner'] },
  { from: 'confirmed', to: 'preparing', actors: ['restaurant_owner'] },
  { from: 'confirmed', to: 'cancelled', actors: ['restaurant_owner', 'system'] },
  { from: 'preparing', to: 'ready', actors: ['restaurant_owner'] },
  { from: 'preparing', to: 'cancelled', actors: ['restaurant_owner'] },
  { from: 'ready', to: 'out_for_delivery', actors: ['courier_simulator'] },
  { from: 'out_for_delivery', to: 'delivered', actors: ['courier_simulator'] },
];

export type IllegalTransitionReason =
  'unknown_status' | 'terminal_status' | 'illegal_transition' | 'actor_not_permitted';

export class IllegalTransitionError extends Error {
  readonly reason: IllegalTransitionReason;
  readonly fromStatus: OrderStatus;
  readonly toStatus: string | undefined;
  readonly actor?: ActorKind;

  constructor(
    reason: IllegalTransitionReason,
    message: string,
    details: { fromStatus: OrderStatus; toStatus: string | undefined; actor?: ActorKind }
  ) {
    super(message);
    this.name = 'IllegalTransitionError';
    this.reason = reason;
    this.fromStatus = details.fromStatus;
    this.toStatus = details.toStatus;
    this.actor = details.actor;
  }
}

export interface Actor {
  kind: ActorKind;
  userId?: string;
}

export interface StatusHistoryRow {
  status: OrderStatus;
  fromStatus?: OrderStatus;
  sequence?: number;
  causedBy?: ActorKind;
  /** Opaque here: this module does not know how the store identifies a user. */
  changedBy?: unknown;
  changedAt?: Date;
}

export interface TransitionableOrder {
  status: OrderStatus;
  statusHistory: StatusHistoryRow[];
}

export interface Transition {
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  sequence: number;
  causedBy: ActorKind;
  changedBy: string | undefined;
  changedAt: Date;
}

function isOrderStatus(value: string | undefined): value is OrderStatus {
  return ORDER_STATUSES.includes(value as OrderStatus);
}

function isTerminal(status: OrderStatus): boolean {
  return TERMINAL_STATUSES.includes(status as (typeof TERMINAL_STATUSES)[number]);
}

/**
 * `toStatus` is typed loosely on purpose: this function sits at the boundary where
 * an untrusted request supplies a status, and rejecting unknown ones is its job.
 */
export function applyTransition(
  order: TransitionableOrder,
  { toStatus, actor }: { toStatus: string | undefined; actor: Actor }
): Transition {
  const fromStatus = order.status;

  if (!isOrderStatus(toStatus)) {
    throw new IllegalTransitionError('unknown_status', `${toStatus} is not an order status`, {
      fromStatus,
      toStatus,
    });
  }

  if (isTerminal(fromStatus)) {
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

  return {
    fromStatus,
    toStatus,
    sequence,
    causedBy: actor.kind,
    changedBy: actor.userId,
    changedAt,
  };
}

export function allowedTransitions(fromStatus: OrderStatus, actorKind: ActorKind): OrderStatus[] {
  if (isTerminal(fromStatus)) {
    return [];
  }

  return TRANSITIONS.filter(
    (entry) => entry.from === fromStatus && entry.actors.includes(actorKind)
  ).map((entry) => entry.to);
}
