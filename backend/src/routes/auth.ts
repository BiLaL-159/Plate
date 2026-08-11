import { Router } from 'express';
import asyncHandler from '../middleware/asyncHandler.js';
import validateRequest from '../middleware/validateRequest.js';
import User from '../models/user.js';
import ApiError from '../utils/apiError.js';
import createAuthToken from '../utils/authToken.js';
import { loginSchema, signupSchema } from '../validators/authValidators.js';

const router = Router();

router.post(
  '/signup',
  validateRequest(signupSchema),
  asyncHandler(async (req, res) => {
    const { name, email, password, role } = req.body;
    const normalizedEmail = String(email).trim().toLowerCase();

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      throw new ApiError(409, 'Email is already registered');
    }

    const user = new User({
      name: String(name).trim(),
      email: normalizedEmail,
      password,
      role,
    });
    await user.save();

    const payload = user.toAuthJSON();

    res.status(201).json({ user: payload, token: createAuthToken(payload) });
  })
);

router.post(
  '/login',
  validateRequest(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const normalizedEmail = String(email).trim().toLowerCase();

    const user = await User.findOne({ email: normalizedEmail }).select('+password');
    if (!user) {
      throw new ApiError(401, 'Invalid email or password');
    }

    const isMatch = await user.comparePassword(String(password));
    if (!isMatch) {
      throw new ApiError(401, 'Invalid email or password');
    }

    const payload = user.toAuthJSON();

    res.status(200).json({ user: payload, token: createAuthToken(payload) });
  })
);

export default router;
