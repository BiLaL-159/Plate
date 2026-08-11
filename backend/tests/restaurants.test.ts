import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import createApp from '../src/app.js';
import {
  clearTestDatabase,
  connectTestDatabase,
  disconnectTestDatabase,
} from './helpers/database.js';
import { createRestaurant, signUp } from './helpers/factories.js';

const app = createApp();

beforeAll(async () => {
  await connectTestDatabase('plate-restaurants');
});

afterEach(async () => {
  await clearTestDatabase();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

describe('GET /api/restaurants', () => {
  it('returns an empty page rather than an error when nothing is published', async () => {
    const response = await request(app).get('/api/restaurants');

    expect(response.status).toBe(200);
    expect(response.body.restaurants).toEqual([]);
    expect(response.body.pagination).toEqual({ page: 1, limit: 10, total: 0, pages: 0 });
  });

  it('paginates, and reports the total across all pages', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    await createRestaurant(app, owner);
    await createRestaurant(app, owner);
    await createRestaurant(app, owner);

    const response = await request(app).get('/api/restaurants?page=2&limit=2');

    expect(response.status).toBe(200);
    expect(response.body.restaurants).toHaveLength(1);
    expect(response.body.pagination).toMatchObject({ page: 2, limit: 2, total: 3, pages: 2 });
  });

  it('finds a restaurant by a fragment of its cuisine', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    await createRestaurant(app, owner, { name: 'Pasta Place', cuisine: 'Italian' });
    await createRestaurant(app, owner, { name: 'Curry House', cuisine: 'Indian' });

    const response = await request(app).get('/api/restaurants?search=ital');

    expect(response.status).toBe(200);
    expect(response.body.restaurants).toHaveLength(1);
    expect(response.body.restaurants[0].name).toBe('Pasta Place');
  });

  it('hides archived restaurants from the public listing', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    await createRestaurant(app, owner, { name: 'Closed Down', status: 'archived' });
    await createRestaurant(app, owner, { name: 'Still Open', status: 'active' });

    const response = await request(app).get('/api/restaurants');

    expect(response.body.restaurants.map((r: { name: string }) => r.name)).toEqual(['Still Open']);
  });
});

describe('POST /api/restaurants', () => {
  it('lets a Restaurant Owner publish a restaurant', async () => {
    const owner = await signUp(app, 'restaurant_owner');

    const restaurantId = await createRestaurant(app, owner, { name: 'The Test Kitchen' });

    const response = await request(app).get(`/api/restaurants/${restaurantId}`);
    expect(response.status).toBe(200);
    expect(response.body.restaurant.name).toBe('The Test Kitchen');
    expect(response.body.restaurant.slug).toBe('the-test-kitchen');
  });

  it('refuses a Customer', async () => {
    const customer = await signUp(app, 'customer');

    const response = await request(app)
      .post('/api/restaurants')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        name: 'Not Allowed',
        cuisine: 'Italian',
        address: {
          line1: '1 Test Street',
          city: 'Seattle',
          state: 'WA',
          postalCode: '98101',
          country: 'US',
        },
      });

    expect(response.status).toBe(403);
  });

  it('refuses an incomplete address', async () => {
    const owner = await signUp(app, 'restaurant_owner');

    const response = await request(app)
      .post('/api/restaurants')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Missing Address', cuisine: 'Italian', address: { line1: '1 Test Street' } });

    expect(response.status).toBe(400);
  });
});

describe('PATCH /api/restaurants/:id', () => {
  it('refuses a Restaurant Owner editing a restaurant they do not own', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    const intruder = await signUp(app, 'restaurant_owner');
    const restaurantId = await createRestaurant(app, owner);

    const response = await request(app)
      .patch(`/api/restaurants/${restaurantId}`)
      .set('Authorization', `Bearer ${intruder.token}`)
      .send({ name: 'Hijacked' });

    expect(response.status).toBe(403);

    const unchanged = await request(app).get(`/api/restaurants/${restaurantId}`);
    expect(unchanged.body.restaurant.name).not.toBe('Hijacked');
  });
});

describe('menus', () => {
  it('lets an owner add a category and an item to their own restaurant', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    const restaurantId = await createRestaurant(app, owner);

    const category = await request(app)
      .post('/api/menus')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ restaurantId, name: 'Starters', items: [] });

    expect(category.status).toBe(201);

    const item = await request(app)
      .post(`/api/menus/${restaurantId}/categories/${category.body.menuCategory._id}/items`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Garlic Bread', priceCents: 599 });

    expect(item.status).toBe(201);
    expect(item.body.menuItem).toMatchObject({ name: 'Garlic Bread', priceCents: 599 });

    const menu = await request(app).get(`/api/menus?restaurantId=${restaurantId}`);
    expect(menu.body.menu[0].items[0].name).toBe('Garlic Bread');
  });

  it('refuses an owner adding a category to a restaurant they do not own', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    const intruder = await signUp(app, 'restaurant_owner');
    const restaurantId = await createRestaurant(app, owner);

    const response = await request(app)
      .post('/api/menus')
      .set('Authorization', `Bearer ${intruder.token}`)
      .send({ restaurantId, name: 'Injected', items: [] });

    expect(response.status).toBe(403);
  });

  it('reports a missing category rather than failing obscurely', async () => {
    const owner = await signUp(app, 'restaurant_owner');
    const restaurantId = await createRestaurant(app, owner);

    const response = await request(app)
      .patch(`/api/menus/${restaurantId}/categories/507f1f77bcf86cd799439011`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Nowhere' });

    expect(response.status).toBe(404);
  });
});
