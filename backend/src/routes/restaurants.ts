import { Router } from 'express';
import type { FilterQuery, SortOrder } from 'mongoose';
import asyncHandler from '../middleware/asyncHandler.js';
import { authenticate, currentUser, requireRestaurantOwner } from '../middleware/authMiddleware.js';
import Restaurant, {
  type RestaurantAttributes,
  type RestaurantDocument,
} from '../models/restaurant.js';
import { queryInt, queryString } from '../utils/query.js';

const router = Router();

const SORTABLE_FIELDS = ['name', 'cuisine', 'rating.average', 'createdAt'];

function serializeMenu(restaurant: RestaurantDocument) {
  return restaurant.menu.map((category) => ({
    id: category._id?.toString() ?? '',
    name: category.name,
    description: category.description,
    sortOrder: category.sortOrder,
    items: category.items.map((item) => ({
      id: item._id?.toString() ?? '',
      name: item.name,
      description: item.description,
      imageUrl: item.imageUrl,
      priceCents: item.priceCents,
      isAvailable: item.isAvailable,
    })),
  }));
}

function serializeRestaurant(restaurant: RestaurantDocument, includeMenu: boolean) {
  const deliveryEstimateMinutes = restaurant.deliveryEstimateMinutes ?? { min: 15, max: 30 };
  const restaurantId = restaurant._id.toString();

  return {
    id: restaurantId,
    _id: restaurantId,
    name: restaurant.name,
    slug: restaurant.slug,
    cuisine: restaurant.cuisine,
    description: restaurant.description,
    tags: restaurant.tags ?? [],
    image: restaurant.imageUrl,
    imageUrl: restaurant.imageUrl,
    address: restaurant.address,
    priceRange: restaurant.priceRange,
    deliveryTime: `${deliveryEstimateMinutes.min}-${deliveryEstimateMinutes.max} min`,
    deliveryEstimateMinutes,
    rating: restaurant.rating?.average ?? 0,
    ratingCount: restaurant.rating?.count ?? 0,
    menu: includeMenu ? serializeMenu(restaurant) : (restaurant.menu ?? []),
    status: restaurant.status,
    createdAt: restaurant.createdAt,
    updatedAt: restaurant.updatedAt,
  };
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, queryInt(req.query.page, 1));
    const limit = Math.min(50, Math.max(1, queryInt(req.query.limit, 10)));
    const search = queryString(req.query.search);
    const cuisine = queryString(req.query.cuisine);
    const status = queryString(req.query.status);
    const priceRange = queryString(req.query.priceRange);
    const tag = queryString(req.query.tag).toLowerCase();
    const sortBy = queryString(req.query.sortBy) || 'createdAt';
    const sortOrder: SortOrder = req.query.sortOrder === 'asc' ? 1 : -1;
    const publicOnly = req.query.publicOnly !== 'false';

    const filter: FilterQuery<RestaurantAttributes> = {};

    if (status) {
      filter.status = { $in: [status], $ne: 'archived' };
    } else if (publicOnly) {
      filter.status = { $ne: 'archived' };
    }

    if (cuisine) {
      filter.cuisine = new RegExp(cuisine, 'i');
    }

    if (priceRange) {
      filter.priceRange = priceRange;
    }

    if (tag) {
      filter.tags = { $in: [new RegExp(tag, 'i')] };
    }

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { cuisine: { $regex: search, $options: 'i' } },
        { tags: { $in: [new RegExp(search, 'i')] } },
      ];
    }

    const sortField = SORTABLE_FIELDS.includes(sortBy) ? sortBy : 'createdAt';

    const [restaurants, total] = await Promise.all([
      Restaurant.find(filter)
        .sort({ [sortField]: sortOrder })
        .skip((page - 1) * limit)
        .limit(limit),
      Restaurant.countDocuments(filter),
    ]);

    res.status(200).json({
      restaurants: restaurants.map((restaurant) => serializeRestaurant(restaurant, false)),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  })
);

router.post(
  '/',
  authenticate,
  requireRestaurantOwner,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const {
      name,
      cuisine,
      description,
      tags,
      imageUrl,
      address,
      priceRange,
      deliveryEstimateMinutes,
      status,
    } = req.body;

    if (!name || !cuisine || !address) {
      res.status(400).json({ message: 'Validation failed' });
      return;
    }

    if (
      !address.line1 ||
      !address.city ||
      !address.state ||
      !address.postalCode ||
      !address.country
    ) {
      res.status(400).json({ message: 'Validation failed' });
      return;
    }

    const restaurant = new Restaurant({
      owner: user._id,
      name,
      cuisine,
      description,
      tags,
      imageUrl,
      address,
      priceRange,
      deliveryEstimateMinutes,
      status,
    });

    await restaurant.save();

    res.status(201).json(restaurant);
  })
);

router.get(
  '/mine',
  authenticate,
  requireRestaurantOwner,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);

    const restaurant = await Restaurant.findOne({ owner: user._id }).sort({ createdAt: -1 });

    if (!restaurant) {
      res.status(200).json({ restaurant: null });
      return;
    }

    res.status(200).json({ restaurant: serializeRestaurant(restaurant, true) });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const restaurant = await Restaurant.findById(req.params.id);

    if (!restaurant) {
      res.status(404).json({ message: 'Restaurant not found' });
      return;
    }

    res.status(200).json({ restaurant: serializeRestaurant(restaurant, true) });
  })
);

router.patch(
  '/:id',
  authenticate,
  requireRestaurantOwner,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);

    const restaurant = await Restaurant.findById(req.params.id);
    if (!restaurant) {
      res.status(404).json({ message: 'Restaurant not found' });
      return;
    }

    if (restaurant.owner.toString() !== user._id.toString()) {
      res.status(403).json({ message: 'You can only update your own restaurant' });
      return;
    }

    Object.assign(restaurant, req.body);
    await restaurant.save();

    res.status(200).json(restaurant);
  })
);

export default router;
