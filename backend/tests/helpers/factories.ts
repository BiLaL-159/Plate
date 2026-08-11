import type { Express } from 'express';
import request from 'supertest';
import type { UserRole } from '../../src/models/user.js';

export interface SignedUpUser {
  id: string;
  email: string;
  token: string;
}

let sequence = 0;

/** Signs a user up through the real endpoint, so tests exercise the same path clients do. */
export async function signUp(
  app: Express,
  role: UserRole,
  name = 'Test Person'
): Promise<SignedUpUser> {
  sequence += 1;
  const email = `${role}-${sequence}-${Date.now()}@plate.test`;

  const response = await request(app)
    .post('/api/auth/signup')
    .send({ name, email, password: 'password123', role });

  if (response.status !== 201) {
    throw new Error(`Sign-up failed: ${response.status} ${JSON.stringify(response.body)}`);
  }

  return {
    id: String(response.body.user.id),
    email,
    token: String(response.body.token),
  };
}

export async function createRestaurant(
  app: Express,
  owner: SignedUpUser,
  overrides: Record<string, unknown> = {}
): Promise<string> {
  sequence += 1;

  const response = await request(app)
    .post('/api/restaurants')
    .set('Authorization', `Bearer ${owner.token}`)
    .send({
      name: `Test Kitchen ${sequence}`,
      cuisine: 'Italian',
      status: 'active',
      address: {
        line1: '1 Test Street',
        city: 'Seattle',
        state: 'WA',
        postalCode: '98101',
        country: 'US',
      },
      ...overrides,
    });

  if (response.status !== 201) {
    throw new Error(
      `Restaurant creation failed: ${response.status} ${JSON.stringify(response.body)}`
    );
  }

  return String(response.body._id);
}

export const deliveryAddress = {
  name: 'Test Person',
  phone: '555-0100',
  line1: '2 Test Avenue',
  city: 'Seattle',
  state: 'WA',
  postalCode: '98101',
  country: 'US',
};
