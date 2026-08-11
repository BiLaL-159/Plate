import jwt, { type SignOptions } from 'jsonwebtoken';
import config from '../config/env.js';
import type { AuthUser } from '../models/user.js';

export default function createAuthToken(user: AuthUser): string {
  return jwt.sign(user, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  } as SignOptions);
}
