const express = require('express');
const router = express.Router();
const Restaurant = require('../models/restaurant');
const { authenticate, requireRestaurantOwner } = require('../middleware/authMiddleware');

router.get('/', async (req, res, next) => {
  try {
    const { restaurantId } = req.query;

    if (!restaurantId) {
      return res.status(400).json({ message: 'restaurantId query parameter is required' });
    }

    const restaurant = await Restaurant.findById(restaurantId);
    if (!restaurant) {
      return res.status(404).json({ message: 'Restaurant not found' });
    }

    return res.status(200).json({ menu: restaurant.menu || [] });
  } catch (error) {
    return next(error);
  }
});

router.post('/', authenticate, requireRestaurantOwner, async (req, res, next) => {
  try {
    const { restaurantId, name, description, sortOrder, items } = req.body;

    if (!restaurantId || !name) {
      return res.status(400).json({ message: 'Validation failed' });
    }

    if (!Array.isArray(items)) {
      return res.status(400).json({ message: 'Validation failed' });
    }

    const restaurant = await Restaurant.findById(restaurantId);
    if (!restaurant) {
      return res.status(404).json({ message: 'Restaurant not found' });
    }

    if (restaurant.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can only modify your own restaurant menus' });
    }

    const category = {
      name,
      description,
      sortOrder,
      items: items.map((item) => ({
        name: item.name,
        description: item.description,
        imageUrl: item.imageUrl,
        priceCents: item.priceCents,
        isAvailable: item.isAvailable !== false,
      })),
    };

    restaurant.menu.push(category);
    await restaurant.save();

    const createdCategory = restaurant.menu[restaurant.menu.length - 1];
    return res.status(201).json({ menuCategory: createdCategory });
  } catch (error) {
    return next(error);
  }
});

async function loadOwnedRestaurant(req, res) {
  const restaurant = await Restaurant.findById(req.params.restaurantId);

  if (!restaurant) {
    res.status(404).json({ message: 'Restaurant not found' });
    return null;
  }

  if (restaurant.owner.toString() !== req.user._id.toString()) {
    res.status(403).json({ message: 'You can only modify your own restaurant menus' });
    return null;
  }

  return restaurant;
}

router.patch(
  '/:restaurantId/categories/:categoryId',
  authenticate,
  requireRestaurantOwner,
  async (req, res, next) => {
    try {
      const restaurant = await loadOwnedRestaurant(req, res);
      if (!restaurant) return undefined;

      const category = restaurant.menu.id(req.params.categoryId);
      if (!category) {
        return res.status(404).json({ message: 'Menu category not found' });
      }

      const { name, description, sortOrder } = req.body;
      if (name !== undefined) category.name = name;
      if (description !== undefined) category.description = description;
      if (sortOrder !== undefined) category.sortOrder = sortOrder;

      await restaurant.save();

      return res.status(200).json({ menuCategory: category });
    } catch (error) {
      return next(error);
    }
  }
);

router.delete(
  '/:restaurantId/categories/:categoryId',
  authenticate,
  requireRestaurantOwner,
  async (req, res, next) => {
    try {
      const restaurant = await loadOwnedRestaurant(req, res);
      if (!restaurant) return undefined;

      const category = restaurant.menu.id(req.params.categoryId);
      if (!category) {
        return res.status(404).json({ message: 'Menu category not found' });
      }

      category.deleteOne();
      await restaurant.save();

      return res.status(204).send();
    } catch (error) {
      return next(error);
    }
  }
);

router.post(
  '/:restaurantId/categories/:categoryId/items',
  authenticate,
  requireRestaurantOwner,
  async (req, res, next) => {
    try {
      const restaurant = await loadOwnedRestaurant(req, res);
      if (!restaurant) return undefined;

      const category = restaurant.menu.id(req.params.categoryId);
      if (!category) {
        return res.status(404).json({ message: 'Menu category not found' });
      }

      const { name, description, imageUrl, priceCents, isAvailable } = req.body;
      if (!name || typeof priceCents !== 'number') {
        return res.status(400).json({ message: 'Validation failed' });
      }

      category.items.push({
        name,
        description,
        imageUrl,
        priceCents,
        isAvailable: isAvailable !== false,
      });

      await restaurant.save();

      const createdItem = category.items[category.items.length - 1];
      return res.status(201).json({ menuItem: createdItem });
    } catch (error) {
      return next(error);
    }
  }
);

router.patch(
  '/:restaurantId/categories/:categoryId/items/:itemId',
  authenticate,
  requireRestaurantOwner,
  async (req, res, next) => {
    try {
      const restaurant = await loadOwnedRestaurant(req, res);
      if (!restaurant) return undefined;

      const category = restaurant.menu.id(req.params.categoryId);
      if (!category) {
        return res.status(404).json({ message: 'Menu category not found' });
      }

      const item = category.items.id(req.params.itemId);
      if (!item) {
        return res.status(404).json({ message: 'Menu item not found' });
      }

      const { name, description, imageUrl, priceCents, isAvailable } = req.body;
      if (name !== undefined) item.name = name;
      if (description !== undefined) item.description = description;
      if (imageUrl !== undefined) item.imageUrl = imageUrl;
      if (priceCents !== undefined) item.priceCents = priceCents;
      if (isAvailable !== undefined) item.isAvailable = isAvailable;

      await restaurant.save();

      return res.status(200).json({ menuItem: item });
    } catch (error) {
      return next(error);
    }
  }
);

router.delete(
  '/:restaurantId/categories/:categoryId/items/:itemId',
  authenticate,
  requireRestaurantOwner,
  async (req, res, next) => {
    try {
      const restaurant = await loadOwnedRestaurant(req, res);
      if (!restaurant) return undefined;

      const category = restaurant.menu.id(req.params.categoryId);
      if (!category) {
        return res.status(404).json({ message: 'Menu category not found' });
      }

      const item = category.items.id(req.params.itemId);
      if (!item) {
        return res.status(404).json({ message: 'Menu item not found' });
      }

      item.deleteOne();
      await restaurant.save();

      return res.status(204).send();
    } catch (error) {
      return next(error);
    }
  }
);

module.exports = router;
