import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import createApp from '../src/app.js';
import {
  clearTestDatabase,
  connectTestDatabase,
  disconnectTestDatabase,
} from './helpers/database.js';

const app = createApp();

beforeAll(async () => {
  await connectTestDatabase('plate-auth');
});

afterEach(async () => {
  await clearTestDatabase();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

describe('POST /api/auth/signup', () => {
  it('registers a Customer and returns a token, never the password', async () => {
    const response = await request(app).post('/api/auth/signup').send({
      name: 'Ada Customer',
      email: 'ada@plate.test',
      password: 'password123',
      role: 'customer',
    });

    expect(response.status).toBe(201);
    expect(response.body.user).toMatchObject({
      email: 'ada@plate.test',
      name: 'Ada Customer',
      role: 'customer',
    });
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user).not.toHaveProperty('password');
  });

  it('refuses a second account on the same email', async () => {
    const account = {
      name: 'Ada Customer',
      email: 'duplicate@plate.test',
      password: 'password123',
      role: 'customer',
    };

    await request(app).post('/api/auth/signup').send(account);
    const response = await request(app).post('/api/auth/signup').send(account);

    expect(response.status).toBe(409);
  });

  it('reports every invalid field at once', async () => {
    const response = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'A', email: 'not-an-email', password: 'short', role: 'wizard' });

    expect(response.status).toBe(422);
    expect(response.body.details.map((failure: { field: string }) => failure.field)).toEqual(
      expect.arrayContaining(['name', 'email', 'password', 'role'])
    );
  });
});

describe('POST /api/auth/login', () => {
  it('issues a token for correct credentials', async () => {
    await request(app).post('/api/auth/signup').send({
      name: 'Ada Customer',
      email: 'login@plate.test',
      password: 'password123',
      role: 'customer',
    });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'login@plate.test', password: 'password123' });

    expect(response.status).toBe(200);
    expect(response.body.token).toEqual(expect.any(String));
  });

  it('gives the same answer for a wrong password as for an unknown email', async () => {
    await request(app).post('/api/auth/signup').send({
      name: 'Ada Customer',
      email: 'known@plate.test',
      password: 'password123',
      role: 'customer',
    });

    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: 'known@plate.test', password: 'wrong-password' });

    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@plate.test', password: 'password123' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
  });
});

describe('authenticated routes', () => {
  it('refuse a request with no token', async () => {
    const response = await request(app).get('/api/orders');

    expect(response.status).toBe(401);
  });

  it('refuse a request with a token that is not ours', async () => {
    const response = await request(app)
      .get('/api/orders')
      .set('Authorization', 'Bearer not-a-real-token');

    expect(response.status).toBe(401);
  });
});
