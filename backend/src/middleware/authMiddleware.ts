import type { Request, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import config from '../config/env.js';
import asyncHandler from './asyncHandler.js';
import User, { type UserDocument } from '../models/user.js';
import ApiError from '../utils/apiError.js';

/**
 * Reads the authenticated user off a request. Routes mounted behind
 * `authenticate` always have one; this turns that guarantee into a type.
 */
export function currentUser(req: Request): UserDocument {
  if (!req.user) {
    throw new ApiError(401, 'Authentication required');
  }

  return req.user;
}

export const authenticate: RequestHandler = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ message: 'Authentication required' });
    return;
  }

  try {
    const token = authHeader.slice('Bearer '.length);
    const decoded = jwt.verify(token, config.jwtSecret) as { id?: string };

    const user = decoded.id ? await User.findById(decoded.id) : null;

    if (!user) {
      res.status(401).json({ message: 'User not found' });
      return;
    }

    req.user = user;
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
});

export const requireRestaurantOwner: RequestHandler = (req, res, next) => {
  if (req.user?.role !== 'restaurant_owner') {
    res.status(403).json({ message: 'Restaurant owner access required' });
    return;
  }

  next();
};
