const express = require('express');
const router = express.Router();
const Order = require('../models/order');
const Restaurant = require('../models/restaurant');
const { authenticate } = require('../middleware/authMiddleware');
const {
  applyTransition,
  allowedTransitions,
  IllegalTransitionError,
} = require('../domain/orderTransitions');

// How a refused Transition reads over HTTP. The domain module knows nothing about status codes.
const REFUSAL_STATUS_CODES = {
  unknown_status: 400,
  actor_not_permitted: 403,
  illegal_transition: 409,
  terminal_status: 409,
};

// Every order the client sees carries the Transitions the requesting actor may cause next,
// so the browser never needs its own copy of the transition table.
function withAvailableTransitions(order, actorKind) {
  const body = typeof order.toObject === 'function' ? order.toObject() : { ...order };
  body.availableTransitions = allowedTransitions(order.status, actorKind);
  return body;
}

router.get('/', authenticate, async (req, res, next) => {
  try {
    const query =
      req.user.role === 'restaurant_owner'
        ? { restaurant: { $in: [] } }
        : { customer: req.user._id };

    if (req.user.role === 'restaurant_owner') {
      const restaurants = await Restaurant.find({ owner: req.user._id }).select('_id');
      query.restaurant = { $in: restaurants.map((restaurant) => restaurant._id) };
    }

    const orders = await Order.find(query)
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('restaurant', 'name imageUrl');

    const actorKind = req.user.role === 'restaurant_owner' ? 'restaurant_owner' : 'customer';

    return res.status(200).json({
      orders: orders.map((order) => withAvailableTransitions(order, actorKind)),
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/', authenticate, async (req, res, next) => {
  try {
    if (req.user.role !== 'customer') {
      return res.status(403).json({ message: 'Customer access required' });
    }

    const restaurantId = req.body.restaurantId || req.body.restaurant;

    if (!restaurantId || !Array.isArray(req.body.items) || req.body.items.length === 0) {
      return res.status(400).json({ message: 'Validation failed' });
    }

    if (
      !req.body.deliveryAddress ||
      !req.body.deliveryAddress.line1 ||
      !req.body.deliveryAddress.city ||
      !req.body.deliveryAddress.state ||
      !req.body.deliveryAddress.postalCode ||
      !req.body.deliveryAddress.country
    ) {
      return res.status(400).json({ message: 'Validation failed' });
    }

    const restaurant = await Restaurant.findById(restaurantId);
    if (!restaurant) {
      return res.status(404).json({ message: 'Restaurant not found' });
    }

    const order = new Order({
      customer: req.user._id,
      restaurant: restaurant._id,
      items: req.body.items.map((item) => ({
        menuItemId: item.menuItemId,
        name: item.name,
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
        notes: item.notes,
      })),
      pricing: req.body.pricing || {},
      deliveryAddress: req.body.deliveryAddress,
      payment: req.body.payment || {},
    });

    await order.save();

    return res.status(201).json(order);
  } catch (error) {
    return next(error);
  }
});

// Which actor the requester is with respect to this order, or null if they have no standing on it.
async function resolveActor(req, order) {
  if (order.customer.toString() === req.user._id.toString()) {
    return { kind: 'customer', userId: req.user._id };
  }

  if (req.user.role === 'restaurant_owner') {
    const restaurant = await Restaurant.findById(order.restaurant._id || order.restaurant);

    if (restaurant && restaurant.owner.toString() === req.user._id.toString()) {
      return { kind: 'restaurant_owner', userId: req.user._id };
    }
  }

  return null;
}

router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).populate('restaurant', 'name imageUrl');

    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const actor = await resolveActor(req, order);

    if (!actor) {
      return res.status(403).json({ message: 'Order access denied' });
    }

    return res.status(200).json(withAvailableTransitions(order, actor.kind));
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/status', authenticate, async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).populate('restaurant', 'name imageUrl');

    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const actor = await resolveActor(req, order);

    if (!actor) {
      return res.status(403).json({ message: 'Order access denied' });
    }

    const fromStatus = order.status;

    try {
      applyTransition(order, { toStatus: req.body.status, actor });
    } catch (error) {
      if (error instanceof IllegalTransitionError) {
        return res
          .status(REFUSAL_STATUS_CODES[error.reason] || 409)
          .json({ message: error.message });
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
      return res.status(409).json({
        message: 'This order has already moved on. Reload to see where it is now.',
      });
    }

    return res.status(200).json(withAvailableTransitions(order, actor.kind));
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
