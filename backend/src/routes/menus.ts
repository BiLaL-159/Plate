import { Router, type Request } from 'express';
import asyncHandler from '../middleware/asyncHandler.js';
import { authenticate, currentUser, requireRestaurantOwner } from '../middleware/authMiddleware.js';
import Restaurant, { type RestaurantDocument } from '../models/restaurant.js';
import ApiError from '../utils/apiError.js';

const router = Router();

/** Loads the restaurant named in the route, rejecting anyone who does not own it. */
async function loadOwnedRestaurant(req: Request): Promise<RestaurantDocument> {
  const user = currentUser(req);

  const restaurant = await Restaurant.findById(req.params.restaurantId);
  if (!restaurant) {
    throw new ApiError(404, 'Restaurant not found');
  }

  if (restaurant.owner.toString() !== user._id.toString()) {
    throw new ApiError(403, 'You can only modify your own restaurant menus');
  }

  return restaurant;
}

type MenuCategory = ReturnType<RestaurantDocument['menu']['id']> & object;

function loadCategory(
  restaurant: RestaurantDocument,
  categoryId: string | undefined
): MenuCategory {
  const category = categoryId ? restaurant.menu.id(categoryId) : null;

  if (!category) {
    throw new ApiError(404, 'Menu category not found');
  }

  return category;
}

function loadItem(category: MenuCategory, itemId: string | undefined) {
  const item = itemId ? category.items.id(itemId) : null;

  if (!item) {
    throw new ApiError(404, 'Menu item not found');
  }

  return item;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { restaurantId } = req.query;

    if (!restaurantId) {
      res.status(400).json({ message: 'restaurantId query parameter is required' });
      return;
    }

    const restaurant = await Restaurant.findById(restaurantId);
    if (!restaurant) {
      res.status(404).json({ message: 'Restaurant not found' });
      return;
    }

    res.status(200).json({ menu: restaurant.menu ?? [] });
  })
);

router.post(
  '/',
  authenticate,
  requireRestaurantOwner,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const { restaurantId, name, description, sortOrder, items } = req.body;

    if (!restaurantId || !name || !Array.isArray(items)) {
      res.status(400).json({ message: 'Validation failed' });
      return;
    }

    const restaurant = await Restaurant.findById(restaurantId);
    if (!restaurant) {
      res.status(404).json({ message: 'Restaurant not found' });
      return;
    }

    if (restaurant.owner.toString() !== user._id.toString()) {
      res.status(403).json({ message: 'You can only modify your own restaurant menus' });
      return;
    }

    restaurant.menu.push({
      name,
      description,
      sortOrder,
      items: items.map(
        (item: {
          name: string;
          description?: string;
          imageUrl?: string;
          priceCents: number;
          isAvailable?: boolean;
        }) => ({
          name: item.name,
          description: item.description,
          imageUrl: item.imageUrl,
          priceCents: item.priceCents,
          isAvailable: item.isAvailable !== false,
        })
      ),
    });

    await restaurant.save();

    res.status(201).json({ menuCategory: restaurant.menu[restaurant.menu.length - 1] });
  })
);

router.patch(
  '/:restaurantId/categories/:categoryId',
  authenticate,
  requireRestaurantOwner,
  asyncHandler(async (req, res) => {
    const restaurant = await loadOwnedRestaurant(req);
    const category = loadCategory(restaurant, req.params.categoryId);

    const { name, description, sortOrder } = req.body;
    if (name !== undefined) category.name = name;
    if (description !== undefined) category.description = description;
    if (sortOrder !== undefined) category.sortOrder = sortOrder;

    await restaurant.save();

    res.status(200).json({ menuCategory: category });
  })
);

router.delete(
  '/:restaurantId/categories/:categoryId',
  authenticate,
  requireRestaurantOwner,
  asyncHandler(async (req, res) => {
    const restaurant = await loadOwnedRestaurant(req);
    const category = loadCategory(restaurant, req.params.categoryId);

    category.deleteOne();
    await restaurant.save();

    res.status(204).send();
  })
);

router.post(
  '/:restaurantId/categories/:categoryId/items',
  authenticate,
  requireRestaurantOwner,
  asyncHandler(async (req, res) => {
    const restaurant = await loadOwnedRestaurant(req);
    const category = loadCategory(restaurant, req.params.categoryId);

    const { name, description, imageUrl, priceCents, isAvailable } = req.body;
    if (!name || typeof priceCents !== 'number') {
      res.status(400).json({ message: 'Validation failed' });
      return;
    }

    category.items.push({
      name,
      description,
      imageUrl,
      priceCents,
      isAvailable: isAvailable !== false,
    });

    await restaurant.save();

    res.status(201).json({ menuItem: category.items[category.items.length - 1] });
  })
);

router.patch(
  '/:restaurantId/categories/:categoryId/items/:itemId',
  authenticate,
  requireRestaurantOwner,
  asyncHandler(async (req, res) => {
    const restaurant = await loadOwnedRestaurant(req);
    const category = loadCategory(restaurant, req.params.categoryId);

    const item = loadItem(category, req.params.itemId);

    const { name, description, imageUrl, priceCents, isAvailable } = req.body;
    if (name !== undefined) item.name = name;
    if (description !== undefined) item.description = description;
    if (imageUrl !== undefined) item.imageUrl = imageUrl;
    if (priceCents !== undefined) item.priceCents = priceCents;
    if (isAvailable !== undefined) item.isAvailable = isAvailable;

    await restaurant.save();

    res.status(200).json({ menuItem: item });
  })
);

router.delete(
  '/:restaurantId/categories/:categoryId/items/:itemId',
  authenticate,
  requireRestaurantOwner,
  asyncHandler(async (req, res) => {
    const restaurant = await loadOwnedRestaurant(req);
    const category = loadCategory(restaurant, req.params.categoryId);

    const item = loadItem(category, req.params.itemId);

    item.deleteOne();
    await restaurant.save();

    res.status(204).send();
  })
);

export default router;
