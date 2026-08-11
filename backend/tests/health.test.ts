import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import createApp from '../src/app.js';
import { connectTestDatabase, disconnectTestDatabase } from './helpers/database.js';

const app = createApp();

beforeAll(async () => {
  await connectTestDatabase('plate-health');
});

afterAll(async () => {
  await disconnectTestDatabase();
});

describe('GET /health', () => {
  it('reports ok while the database is connected', async () => {
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'connected' });
  });
});
