const test = require('node:test');
const assert = require('node:assert/strict');

const {
  applyTransition,
  allowedTransitions,
  IllegalTransitionError,
} = require('../src/domain/orderTransitions');

function pendingOrder() {
  return {
    status: 'pending',
    statusHistory: [{ status: 'pending', sequence: 0 }],
  };
}

test('a Restaurant Owner confirming a pending order records the transition', () => {
  const order = pendingOrder();

  const transition = applyTransition(order, {
    toStatus: 'confirmed',
    actor: { kind: 'restaurant_owner', userId: 'owner-1' },
  });

  assert.equal(order.status, 'confirmed');
  assert.equal(transition.fromStatus, 'pending');
  assert.equal(transition.toStatus, 'confirmed');
  assert.equal(transition.sequence, 1);

  assert.equal(order.statusHistory.length, 2);
  assert.deepEqual(
    { ...order.statusHistory[1], changedAt: undefined },
    {
      fromStatus: 'pending',
      status: 'confirmed',
      sequence: 1,
      causedBy: 'restaurant_owner',
      changedBy: 'owner-1',
      changedAt: undefined,
    }
  );
});

test('a status cannot be skipped, and the order is left untouched', () => {
  const order = pendingOrder();

  assert.throws(
    () =>
      applyTransition(order, {
        toStatus: 'delivered',
        actor: { kind: 'restaurant_owner', userId: 'owner-1' },
      }),
    (error) => {
      assert.ok(error instanceof IllegalTransitionError);
      assert.equal(error.reason, 'illegal_transition');
      return true;
    }
  );

  assert.equal(order.status, 'pending');
  assert.equal(order.statusHistory.length, 1);
});

test('delivered and cancelled are terminal', () => {
  for (const terminal of ['delivered', 'cancelled']) {
    const order = { status: terminal, statusHistory: [{ status: terminal, sequence: 3 }] };

    assert.throws(
      () =>
        applyTransition(order, {
          toStatus: 'preparing',
          actor: { kind: 'restaurant_owner', userId: 'owner-1' },
        }),
      (error) => {
        assert.equal(error.reason, 'terminal_status');
        return true;
      }
    );

    assert.equal(order.status, terminal);
  }
});

test('a transition may only be caused by the actors the table names', () => {
  const readyOrder = () => ({ status: 'ready', statusHistory: [{ status: 'ready', sequence: 3 }] });

  assert.throws(
    () =>
      applyTransition(readyOrder(), {
        toStatus: 'out_for_delivery',
        actor: { kind: 'restaurant_owner', userId: 'owner-1' },
      }),
    (error) => {
      assert.equal(error.reason, 'actor_not_permitted');
      return true;
    }
  );

  const collected = readyOrder();
  applyTransition(collected, { toStatus: 'out_for_delivery', actor: { kind: 'courier_simulator' } });
  assert.equal(collected.status, 'out_for_delivery');
  assert.equal(collected.statusHistory[1].causedBy, 'courier_simulator');
  assert.equal(collected.statusHistory[1].changedBy, undefined);
});

test('a Customer may cancel only while the order is pending', () => {
  const cancelled = pendingOrder();
  applyTransition(cancelled, {
    toStatus: 'cancelled',
    actor: { kind: 'customer', userId: 'customer-1' },
  });
  assert.equal(cancelled.status, 'cancelled');

  const confirmed = { status: 'confirmed', statusHistory: [{ status: 'confirmed', sequence: 1 }] };
  assert.throws(
    () =>
      applyTransition(confirmed, {
        toStatus: 'cancelled',
        actor: { kind: 'customer', userId: 'customer-1' },
      }),
    (error) => {
      assert.equal(error.reason, 'actor_not_permitted');
      return true;
    }
  );
  assert.equal(confirmed.status, 'confirmed');
});

test('the system may cancel a confirmed order when payment capture fails', () => {
  const order = { status: 'confirmed', statusHistory: [{ status: 'confirmed', sequence: 1 }] };

  const transition = applyTransition(order, { toStatus: 'cancelled', actor: { kind: 'system' } });

  assert.equal(order.status, 'cancelled');
  assert.equal(transition.causedBy, 'system');
  assert.equal(transition.sequence, 2);
});

test('allowedTransitions answers what an actor may cause next', () => {
  assert.deepEqual(allowedTransitions('pending', 'restaurant_owner'), ['confirmed', 'cancelled']);
  assert.deepEqual(allowedTransitions('preparing', 'restaurant_owner'), ['ready', 'cancelled']);
  assert.deepEqual(allowedTransitions('pending', 'customer'), ['cancelled']);
  assert.deepEqual(allowedTransitions('confirmed', 'customer'), []);
  assert.deepEqual(allowedTransitions('ready', 'restaurant_owner'), []);
  assert.deepEqual(allowedTransitions('ready', 'courier_simulator'), ['out_for_delivery']);
  assert.deepEqual(allowedTransitions('delivered', 'restaurant_owner'), []);
  assert.deepEqual(allowedTransitions('cancelled', 'restaurant_owner'), []);
});

test('a status Plate does not have is a malformed request, not a refused transition', () => {
  for (const toStatus of ['banana', undefined]) {
    assert.throws(
      () =>
        applyTransition(pendingOrder(), {
          toStatus,
          actor: { kind: 'restaurant_owner', userId: 'owner-1' },
        }),
      (error) => {
        assert.equal(error.reason, 'unknown_status');
        return true;
      }
    );
  }
});

test('sequence stays monotonic over history written before sequence existed', () => {
  // Orders created before statusHistory recorded a sequence hydrate with every row at 0.
  const order = {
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

  assert.equal(transition.sequence, 3);
  assert.ok(transition.sequence > 0, 'must not collide with the legacy rows');
});
