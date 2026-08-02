const express = require('express');
const router = express.Router();
const Restaurant = require('../models/restaurant');
const { authenticate, requireRestaurantOwner } = require('../middleware/authMiddleware');

function serializeMenu(menu) {
  return (menu || []).map((category) => ({
    id: category._id?.toString?.() || '',
    name: category.name,
    description: category.description,
    sortOrder: category.sortOrder,
    items: (category.items || []).map((item) => ({
      id: item._id?.toString?.() || '',
      name: item.name,
      description: item.description,
      imageUrl: item.imageUrl,
      priceCents: item.priceCents,
      isAvailable: item.isAvailable,
    })),
  }));
}

function serializeRestaurantDetail(restaurant) {
  const deliveryEstimateMinutes = restaurant.deliveryEstimateMinutes || { min: 15, max: 30 };
  const restaurantId = restaurant._id?.toString?.() || restaurant.id?.toString?.() || '';

  return {
    id: restaurantId,
    _id: restaurantId,
    name: restaurant.name,
    slug: restaurant.slug,
    cuisine: restaurant.cuisine,
    description: restaurant.description,
    tags: restaurant.tags || [],
    image: restaurant.imageUrl,
    imageUrl: restaurant.imageUrl,
    address: restaurant.address,
    priceRange: restaurant.priceRange,
    deliveryTime: `${deliveryEstimateMinutes.min}-${deliveryEstimateMinutes.max} min`,
    deliveryEstimateMinutes,
    rating: restaurant.rating?.average || 0,
    ratingCount: restaurant.rating?.count || 0,
    menu: serializeMenu(restaurant.menu),
    status: restaurant.status,
    createdAt: restaurant.createdAt,
    updatedAt: restaurant.updatedAt,
  };
}

router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page || '1', 10));
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit || '10', 10)));
    const search = req.query.search ? String(req.query.search).trim() : '';
    const cuisine = req.query.cuisine ? String(req.query.cuisine).trim() : '';
    const status = req.query.status ? String(req.query.status).trim() : '';
    const priceRange = req.query.priceRange ? String(req.query.priceRange).trim() : '';
    const tag = req.query.tag ? String(req.query.tag).trim().toLowerCase() : '';
    const sortBy = req.query.sortBy ? String(req.query.sortBy).trim() : 'createdAt';
    const sortOrder = req.query.sortOrder === 'asc' ? 1 : -1;
    const publicOnly = req.query.publicOnly !== 'false';

    const filter = {};

    if (publicOnly) {
      filter.status = { $ne: 'archived' };
    }

    if (cuisine) {
      filter.cuisine = new RegExp(cuisine, 'i');
    }

    if (status) {
      filter.status = { $in: [status], $ne: 'archived' };
    } else if (publicOnly) {
      filter.status = { $ne: 'archived' };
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

    const sortField = ['name', 'cuisine', 'rating.average', 'createdAt'].includes(sortBy)
      ? sortBy
      : 'createdAt';

    const [restaurants, total] = await Promise.all([
      Restaurant.find(filter)
        .sort({ [sortField]: sortOrder })
        .skip((page - 1) * limit)
        .limit(limit),
      Restaurant.countDocuments(filter),
    ]);

    const serializedRestaurants = restaurants.map((restaurant) => {
      const deliveryEstimateMinutes = restaurant.deliveryEstimateMinutes || { min: 15, max: 30 };
      const restaurantId = restaurant._id?.toString?.() || restaurant.id?.toString?.() || '';

      return {
        id: restaurantId,
        _id: restaurantId,
        name: restaurant.name,
        slug: restaurant.slug,
        cuisine: restaurant.cuisine,
        description: restaurant.description,
        tags: restaurant.tags || [],
        image: restaurant.imageUrl,
        imageUrl: restaurant.imageUrl,
        address: restaurant.address,
        priceRange: restaurant.priceRange,
        deliveryTime: `${deliveryEstimateMinutes.min}-${deliveryEstimateMinutes.max} min`,
        deliveryEstimateMinutes,
        rating: restaurant.rating?.average || 0,
        ratingCount: restaurant.rating?.count || 0,
        menu: restaurant.menu || [],
        status: restaurant.status,
        createdAt: restaurant.createdAt,
        updatedAt: restaurant.updatedAt,
      };
    });

    return res.status(200).json({
      restaurants: serializedRestaurants,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/', authenticate, requireRestaurantOwner, async (req, res, next) => {
  try {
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
      return res.status(400).json({ message: 'Validation failed' });
    }

    if (
      !address.line1 ||
      !address.city ||
      !address.state ||
      !address.postalCode ||
      !address.country
    ) {
      return res.status(400).json({ message: 'Validation failed' });
    }

    const restaurant = new Restaurant({
      owner: req.user._id,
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

    return res.status(201).json(restaurant);
  } catch (error) {
    return next(error);
  }
});

router.get('/mine', authenticate, requireRestaurantOwner, async (req, res, next) => {
  try {
    const restaurant = await Restaurant.findOne({ owner: req.user._id }).sort({ createdAt: -1 });

    if (!restaurant) {
      return res.status(200).json({ restaurant: null });
    }

    return res.status(200).json({ restaurant: serializeRestaurantDetail(restaurant) });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const restaurant = await Restaurant.findById(req.params.id);

    if (!restaurant) {
      return res.status(404).json({ message: 'Restaurant not found' });
    }

    return res.status(200).json({ restaurant: serializeRestaurantDetail(restaurant) });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id', authenticate, requireRestaurantOwner, async (req, res, next) => {
  try {
    const restaurant = await Restaurant.findById(req.params.id);

    if (!restaurant) {
      return res.status(404).json({ message: 'Restaurant not found' });
    }

    if (restaurant.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can only update your own restaurant' });
    }

    Object.assign(restaurant, req.body);
    await restaurant.save();

    return res.status(200).json(restaurant);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
