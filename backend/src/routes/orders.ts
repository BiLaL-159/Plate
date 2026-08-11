import { Router, type Request } from 'express';
import type { FilterQuery } from 'mongoose';
import {
  allowedTransitions,
  applyTransition,
  IllegalTransitionError,
  type Actor,
  type ActorKind,
  type IllegalTransitionReason,
} from '../domain/orderTransitions.js';
import { authenticate, currentUser } from '../middleware/authMiddleware.js';
import asyncHandler from '../middleware/asyncHandler.js';
import Order, { type OrderAttributes, type OrderDocument } from '../models/order.js';
import Restaurant from '../models/restaurant.js';

const router = Router();

// How a refused Transition reads over HTTP. The domain module knows nothing about status codes.
const REFUSAL_STATUS_CODES: Record<IllegalTransitionReason, number> = {
  unknown_status: 400,
  actor_not_permitted: 403,
  illegal_transition: 409,
  terminal_status: 409,
};

/** Which actor the requester is with respect to this order, or null if they have no standing on it. */
async function resolveActor(req: Request, order: OrderDocument): Promise<Actor | null> {
  const user = currentUser(req);

  if (order.customer.toString() === user._id.toString()) {
    return { kind: 'customer', userId: user._id.toString() };
  }

  if (user.role === 'restaurant_owner') {
    const restaurant = await Restaurant.findById(order.restaurant);

    if (restaurant && restaurant.owner.toString() === user._id.toString()) {
      return { kind: 'restaurant_owner', userId: user._id.toString() };
    }
  }

  return null;
}

/**
 * Every order the client sees carries the Transitions the requesting actor may cause next,
 * so the browser never needs its own copy of the transition table.
 */
function withAvailableTransitions(order: OrderDocument, actorKind: ActorKind) {
  return {
    ...order.toObject(),
    availableTransitions: allowedTransitions(order.status, actorKind),
  };
}

router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    let filter: FilterQuery<OrderAttributes>;

    if (user.role === 'restaurant_owner') {
      const owned = await Restaurant.find({ owner: user._id }).select('_id');
      filter = { restaurant: { $in: owned.map((restaurant) => restaurant._id) } };
    } else {
      filter = { customer: user._id };
    }

    const orders = await Order.find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('restaurant', 'name imageUrl');

    res.status(200).json({ orders });
  })
);

router.post(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);

    if (user.role !== 'customer') {
      res.status(403).json({ message: 'Customer access required' });
      return;
    }

    const restaurantId = req.body.restaurantId || req.body.restaurant;
    const { deliveryAddress } = req.body;

    if (!restaurantId || !Array.isArray(req.body.items) || req.body.items.length === 0) {
      res.status(400).json({ message: 'Validation failed' });
      return;
    }

    if (
      !deliveryAddress ||
      !deliveryAddress.line1 ||
      !deliveryAddress.city ||
      !deliveryAddress.state ||
      !deliveryAddress.postalCode ||
      !deliveryAddress.country
    ) {
      res.status(400).json({ message: 'Validation failed' });
      return;
    }

    const restaurant = await Restaurant.findById(restaurantId);
    if (!restaurant) {
      res.status(404).json({ message: 'Restaurant not found' });
      return;
    }

    const order = new Order({
      customer: user._id,
      restaurant: restaurant._id,
      items: req.body.items.map(
        (item: {
          menuItemId: string;
          name: string;
          quantity: number;
          unitPriceCents: number;
          notes?: string;
        }) => ({
          menuItemId: item.menuItemId,
          name: item.name,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
          notes: item.notes,
        })
      ),
      pricing: req.body.pricing ?? {},
      deliveryAddress,
      payment: req.body.payment ?? {},
    });

    await order.save();

    res.status(201).json(order);
  })
);

router.get(
  '/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const order = await Order.findById(req.params.id).populate('restaurant', 'name imageUrl');
    if (!order) {
      res.status(404).json({ message: 'Order not found' });
      return;
    }

    const actor = await resolveActor(req, order);
    if (!actor) {
      res.status(403).json({ message: 'Order access denied' });
      return;
    }

    res.status(200).json(withAvailableTransitions(order, actor.kind));
  })
);

router.patch(
  '/:id/status',
  authenticate,
  asyncHandler(async (req, res) => {
    const order = await Order.findById(req.params.id).populate('restaurant', 'name imageUrl');
    if (!order) {
      res.status(404).json({ message: 'Order not found' });
      return;
    }

    const actor = await resolveActor(req, order);
    if (!actor) {
      res.status(403).json({ message: 'Order access denied' });
      return;
    }

    const fromStatus = order.status;

    try {
      applyTransition(order, { toStatus: req.body.status, actor });
    } catch (error) {
      if (error instanceof IllegalTransitionError) {
        res.status(REFUSAL_STATUS_CODES[error.reason]).json({ message: error.message });
        return;
      }

      throw error;
    }

    // Compare-and-swap on the status the transition was validated against. Two concurrent
    // requests would otherwise both pass the guard and both append, giving one order two
    // transitions at the same sequence.
    const { matchedCount } = await Order.updateOne(
      { _id: order._id, status: fromStatus },
      {
        $set: { status: order.status },
        $push: { statusHistory: order.statusHistory[order.statusHistory.length - 1] },
      }
    );

    if (matchedCount === 0) {
      res.status(409).json({
        message: 'This order has already moved on. Reload to see where it is now.',
      });
      return;
    }

    res.status(200).json(withAvailableTransitions(order, actor.kind));
  })
);

export default router;
