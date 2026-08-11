import { describe, expect, it } from 'vitest';
import {
  allowedTransitions,
  applyTransition,
  IllegalTransitionError,
  type IllegalTransitionReason,
  type OrderStatus,
  type TransitionableOrder,
} from '../src/domain/orderTransitions.js';

function pendingOrder(): TransitionableOrder {
  return {
    status: 'pending',
    statusHistory: [{ status: 'pending', sequence: 0 }],
  };
}

function orderAt(status: OrderStatus, sequence: number): TransitionableOrder {
  return { status, statusHistory: [{ status, sequence }] };
}

/** Runs `act` once and returns the refusal, so assertions never re-run a mutating call. */
function refusal(act: () => unknown): IllegalTransitionError {
  try {
    act();
  } catch (error) {
    if (error instanceof IllegalTransitionError) {
      return error;
    }
    throw error;
  }

  throw new Error('Expected the transition to be refused, but it was allowed');
}

describe('applying a transition', () => {
  it('records a Restaurant Owner confirming a pending order', () => {
    const order = pendingOrder();

    const transition = applyTransition(order, {
      toStatus: 'confirmed',
      actor: { kind: 'restaurant_owner', userId: 'owner-1' },
    });

    expect(order.status).toBe('confirmed');
    expect(transition.fromStatus).toBe('pending');
    expect(transition.toStatus).toBe('confirmed');
    expect(transition.sequence).toBe(1);

    expect(order.statusHistory).toHaveLength(2);
    expect(order.statusHistory[1]).toMatchObject({
      fromStatus: 'pending',
      status: 'confirmed',
      sequence: 1,
      causedBy: 'restaurant_owner',
      changedBy: 'owner-1',
    });
  });

  it('refuses a skipped status and leaves the order untouched', () => {
    const order = pendingOrder();

    const error = refusal(() =>
      applyTransition(order, {
        toStatus: 'delivered',
        actor: { kind: 'restaurant_owner', userId: 'owner-1' },
      })
    );

    expect(error.reason).toBe<IllegalTransitionReason>('illegal_transition');
    expect(order.status).toBe('pending');
    expect(order.statusHistory).toHaveLength(1);
  });

  it.each(['delivered', 'cancelled'] as const)('treats %s as terminal', (terminal) => {
    const order = orderAt(terminal, 3);

    const error = refusal(() =>
      applyTransition(order, {
        toStatus: 'preparing',
        actor: { kind: 'restaurant_owner', userId: 'owner-1' },
      })
    );

    expect(error.reason).toBe<IllegalTransitionReason>('terminal_status');
    expect(order.status).toBe(terminal);
  });

  it('only permits the actors the table names for that move', () => {
    const error = refusal(() =>
      applyTransition(orderAt('ready', 3), {
        toStatus: 'out_for_delivery',
        actor: { kind: 'restaurant_owner', userId: 'owner-1' },
      })
    );

    expect(error.reason).toBe<IllegalTransitionReason>('actor_not_permitted');

    const collected = orderAt('ready', 3);
    applyTransition(collected, {
      toStatus: 'out_for_delivery',
      actor: { kind: 'courier_simulator' },
    });

    expect(collected.status).toBe('out_for_delivery');
    expect(collected.statusHistory[1]?.causedBy).toBe('courier_simulator');
    expect(collected.statusHistory[1]?.changedBy).toBeUndefined();
  });

  it('lets a Customer cancel only while the order is pending', () => {
    const cancelled = pendingOrder();
    applyTransition(cancelled, {
      toStatus: 'cancelled',
      actor: { kind: 'customer', userId: 'customer-1' },
    });
    expect(cancelled.status).toBe('cancelled');

    const confirmed = orderAt('confirmed', 1);
    const error = refusal(() =>
      applyTransition(confirmed, {
        toStatus: 'cancelled',
        actor: { kind: 'customer', userId: 'customer-1' },
      })
    );

    expect(error.reason).toBe<IllegalTransitionReason>('actor_not_permitted');
    expect(confirmed.status).toBe('confirmed');
  });

  it('lets the system cancel a confirmed order when payment capture fails', () => {
    const order = orderAt('confirmed', 1);

    const transition = applyTransition(order, {
      toStatus: 'cancelled',
      actor: { kind: 'system' },
    });

    expect(order.status).toBe('cancelled');
    expect(transition.causedBy).toBe('system');
    expect(transition.sequence).toBe(2);
  });

  it.each(['banana', undefined])(
    'treats %s as a malformed request rather than a refused transition',
    (toStatus) => {
      const error = refusal(() =>
        applyTransition(pendingOrder(), {
          toStatus,
          actor: { kind: 'restaurant_owner', userId: 'owner-1' },
        })
      );

      expect(error.reason).toBe<IllegalTransitionReason>('unknown_status');
    }
  );

  it('keeps sequence monotonic over history written before sequence existed', () => {
    // Orders created before statusHistory recorded a sequence hydrate with every row at 0.
    const order: TransitionableOrder = {
      status: 'preparing',
      statusHistory: [
        { status: 'pending', sequence: 0 },
        { status: 'confirmed', sequence: 0 },
        { status: 'preparing', sequence: 0 },
      ],
    };

    const transition = applyTransition(order, {
      toStatus: 'ready',
      actor: { kind: 'restaurant_owner', userId: 'owner-1' },
    });

    expect(transition.sequence).toBe(3);
  });
});

describe('allowedTransitions', () => {
  it('answers what an actor may cause next', () => {
    expect(allowedTransitions('pending', 'restaurant_owner')).toEqual(['confirmed', 'cancelled']);
    expect(allowedTransitions('preparing', 'restaurant_owner')).toEqual(['ready', 'cancelled']);
    expect(allowedTransitions('pending', 'customer')).toEqual(['cancelled']);
    expect(allowedTransitions('confirmed', 'customer')).toEqual([]);
    expect(allowedTransitions('ready', 'restaurant_owner')).toEqual([]);
    expect(allowedTransitions('ready', 'courier_simulator')).toEqual(['out_for_delivery']);
    expect(allowedTransitions('delivered', 'restaurant_owner')).toEqual([]);
    expect(allowedTransitions('cancelled', 'restaurant_owner')).toEqual([]);
  });
});
