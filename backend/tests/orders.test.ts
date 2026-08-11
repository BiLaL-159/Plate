import type { Express } from 'express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import createApp from '../src/app.js';
import {
  clearTestDatabase,
  connectTestDatabase,
  disconnectTestDatabase,
} from './helpers/database.js';
import {
  createRestaurant,
  deliveryAddress,
  signUp,
  type SignedUpUser,
} from './helpers/factories.js';

const app = createApp();

beforeAll(async () => {
  await connectTestDatabase('plate-orders');
});

afterEach(async () => {
  await clearTestDatabase();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

async function placeOrder(
  application: Express,
  customer: SignedUpUser,
  restaurantId: string,
  items = [
    {
      menuItemId: '507f1f77bcf86cd799439011',
      name: 'Garlic Bread',
      quantity: 2,
      unitPriceCents: 599,
    },
  ]
) {
  return request(application)
    .post('/api/orders')
    .set('Authorization', `Bearer ${customer.token}`)
    .send({ restaurantId, items, deliveryAddress, pricing: { deliveryFeeCents: 300 } });
}

describe('POST /api/orders', () => {
  it('prices an order from its items rather than trusting the client', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    const customer = await signUp(app, 'customer');
    const restaurantId = await createRestaurant(app, owner);

    const response = await placeOrder(app, customer, restaurantId);

    expect(response.status).toBe(201);
    expect(response.body.pricing.subtotalCents).toBe(1198);
    expect(response.body.pricing.totalCents).toBe(1498);
    expect(response.body.status).toBe('pending');
    expect(response.body.orderNumber).toMatch(/^ORD-/);
  });

  it('opens the status history at pending', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    const customer = await signUp(app, 'customer');
    const restaurantId = await createRestaurant(app, owner);

    const response = await placeOrder(app, customer, restaurantId);

    expect(response.body.statusHistory).toHaveLength(1);
    expect(response.body.statusHistory[0].status).toBe('pending');
  });

  it('refuses a Restaurant Owner placing an order', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    const restaurantId = await createRestaurant(app, owner);

    const response = await placeOrder(app, owner, restaurantId);

    expect(response.status).toBe(403);
  });

  it('refuses an order with no items', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    const customer = await signUp(app, 'customer');
    const restaurantId = await createRestaurant(app, owner);

    const response = await placeOrder(app, customer, restaurantId, []);

    expect(response.status).toBe(400);
  });

  it('refuses an order with an incomplete delivery address', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    const customer = await signUp(app, 'customer');
    const restaurantId = await createRestaurant(app, owner);

    const response = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        restaurantId,
        items: [
          { menuItemId: '507f1f77bcf86cd799439011', name: 'X', quantity: 1, unitPriceCents: 1 },
        ],
        deliveryAddress: { line1: '2 Test Avenue' },
      });

    expect(response.status).toBe(400);
  });

  it('refuses an order for a restaurant that does not exist', async () => {
    const customer = await signUp(app, 'customer');

    const response = await placeOrder(app, customer, '507f1f77bcf86cd799439011');

    expect(response.status).toBe(404);
  });
});

describe('GET /api/orders', () => {
  it('shows a Customer only their own orders', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    const customer = await signUp(app, 'customer');
    const otherCustomer = await signUp(app, 'customer');
    const restaurantId = await createRestaurant(app, owner);

    await placeOrder(app, customer, restaurantId);
    await placeOrder(app, otherCustomer, restaurantId);

    const response = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${customer.token}`);

    expect(response.status).toBe(200);
    expect(response.body.orders).toHaveLength(1);
  });

  it('shows a Restaurant Owner only orders for their own restaurants', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    const otherOwner = await signUp(app, 'restaurant_owner');
    const customer = await signUp(app, 'customer');

    const ownedRestaurant = await createRestaurant(app, owner);
    const otherRestaurant = await createRestaurant(app, otherOwner);

    await placeOrder(app, customer, ownedRestaurant);
    await placeOrder(app, customer, otherRestaurant);

    const response = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${owner.token}`);

    expect(response.body.orders).toHaveLength(1);
    expect(response.body.orders[0].restaurant._id).toBe(ownedRestaurant);
  });
});

describe('GET /api/orders/:id', () => {
  it('refuses a Customer reading someone else’s order', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    const customer = await signUp(app, 'customer');
    const intruder = await signUp(app, 'customer');
    const restaurantId = await createRestaurant(app, owner);

    const placed = await placeOrder(app, customer, restaurantId);

    const response = await request(app)
      .get(`/api/orders/${placed.body._id}`)
      .set('Authorization', `Bearer ${intruder.token}`);

    expect(response.status).toBe(403);
  });

  it('lets the Restaurant Owner read an order placed with them', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    const customer = await signUp(app, 'customer');
    const restaurantId = await createRestaurant(app, owner);

    const placed = await placeOrder(app, customer, restaurantId);

    const response = await request(app)
      .get(`/api/orders/${placed.body._id}`)
      .set('Authorization', `Bearer ${owner.token}`);

    expect(response.status).toBe(200);
    expect(response.body._id).toBe(placed.body._id);
  });
});

describe('PATCH /api/orders/:id/status', () => {
  async function orderAwaitingConfirmation() {
    const owner = await signUp(app, 'restaurant_owner');
    const customer = await signUp(app, 'customer');
    const restaurantId = await createRestaurant(app, owner);
    const placed = await placeOrder(app, customer, restaurantId);

    return { owner, customer, orderId: String(placed.body._id) };
  }

  function transition(orderId: string, token: string, status: string) {
    return request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status });
  }

  it('records fromStatus, sequence and cause when an Owner confirms', async () => {
    const { owner, orderId } = await orderAwaitingConfirmation();

    const response = await transition(orderId, owner.token, 'confirmed');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('confirmed');
    expect(response.body.statusHistory).toHaveLength(2);
    expect(response.body.statusHistory[1]).toMatchObject({
      fromStatus: 'pending',
      status: 'confirmed',
      sequence: 1,
      causedBy: 'restaurant_owner',
    });
  });

  it('tells the actor which transitions they may cause next', async () => {
    const { owner, orderId } = await orderAwaitingConfirmation();

    const response = await transition(orderId, owner.token, 'confirmed');

    expect(response.body.availableTransitions).toEqual(['preparing', 'cancelled']);
  });

  it('refuses a skipped status with 409 and leaves the order where it was', async () => {
    const { owner, orderId } = await orderAwaitingConfirmation();

    const response = await transition(orderId, owner.token, 'delivered');

    expect(response.status).toBe(409);

    const unchanged = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(unchanged.body.status).toBe('pending');
  });

  it('refuses a status Plate does not have with 400', async () => {
    const { owner, orderId } = await orderAwaitingConfirmation();

    const response = await transition(orderId, owner.token, 'banana');

    expect(response.status).toBe(400);
  });

  it('lets a Customer cancel while pending, and refuses once confirmed', async () => {
    const first = await orderAwaitingConfirmation();
    const cancelled = await transition(first.orderId, first.customer.token, 'cancelled');
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.status).toBe('cancelled');

    const second = await orderAwaitingConfirmation();
    await transition(second.orderId, second.owner.token, 'confirmed');
    const refused = await transition(second.orderId, second.customer.token, 'cancelled');

    expect(refused.status).toBe(403);
  });

  it('treats a terminal order as terminal', async () => {
    const { owner, customer, orderId } = await orderAwaitingConfirmation();
    await transition(orderId, customer.token, 'cancelled');

    const response = await transition(orderId, owner.token, 'preparing');

    expect(response.status).toBe(409);
  });

  it('refuses a Customer confirming their own order', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    const customer = await signUp(app, 'customer');
    const restaurantId = await createRestaurant(app, owner);

    const placed = await placeOrder(app, customer, restaurantId);

    const response = await request(app)
      .patch(`/api/orders/${placed.body._id}/status`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ status: 'confirmed' });

    expect(response.status).toBe(403);
  });

  it('refuses a Restaurant Owner who does not own the order’s restaurant', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    const intruder = await signUp(app, 'restaurant_owner');
    const customer = await signUp(app, 'customer');
    const restaurantId = await createRestaurant(app, owner);

    const placed = await placeOrder(app, customer, restaurantId);

    const response = await request(app)
      .patch(`/api/orders/${placed.body._id}/status`)
      .set('Authorization', `Bearer ${intruder.token}`)
      .send({ status: 'confirmed' });

    expect(response.status).toBe(403);
  });
});
