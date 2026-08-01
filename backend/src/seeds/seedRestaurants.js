const mongoose = require('mongoose');
const Restaurant = require('../models/restaurant');
const User = require('../models/user');

const SAMPLE_RESTAURANTS = [
  {
    name: 'Fresh Harvest',
    cuisine: 'Healthy',
    description: 'Fresh, organic ingredients crafted into nutritious and delicious meals.',
    tags: ['salads', 'bowls', 'organic'],
    imageUrl:
      'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&q=80&w=400&h=250',
    address: {
      line1: '120 Market Street',
      city: 'Seattle',
      state: 'WA',
      postalCode: '98101',
      country: 'US',
    },
    priceRange: '$$',
    deliveryEstimateMinutes: { min: 15, max: 30 },
    rating: { average: 4.8, count: 128 },
    status: 'active',
    menu: [
      {
        name: 'Featured',
        description: 'Popular picks',
        items: [
          {
            name: 'Signature Harvest Bowl',
            description: 'Quinoa, avocado, roasted veggies, and tahini dressing',
            imageUrl:
              'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&q=80&w=300&h=200',
            priceCents: 1499,
            isAvailable: true,
          },
          {
            name: 'Superfood Salad',
            description: 'Kale, spinach, berries, nuts, and lemon vinaigrette',
            imageUrl:
              'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&q=80&w=300&h=200',
            priceCents: 1299,
            isAvailable: true,
          },
        ],
      },
    ],
  },
  {
    name: 'Italiano Pasta',
    cuisine: 'Italian',
    description: 'Authentic Italian cuisine with homemade pasta and wood-fired pizzas.',
    tags: ['pasta', 'pizza', 'wine'],
    imageUrl:
      'https://images.unsplash.com/photo-1563379926898-05f4575a45d8?auto=format&fit=crop&q=80&w=400&h=250',
    address: {
      line1: '88 Pine Avenue',
      city: 'Seattle',
      state: 'WA',
      postalCode: '98104',
      country: 'US',
    },
    priceRange: '$$$',
    deliveryEstimateMinutes: { min: 20, max: 35 },
    rating: { average: 4.6, count: 93 },
    status: 'active',
    menu: [
      {
        name: 'Featured',
        description: 'Signature dishes',
        items: [
          {
            name: 'Truffle Pasta',
            description: 'Fresh fettuccine with black truffle cream sauce',
            imageUrl:
              'https://images.unsplash.com/photo-1611270629569-8b357cb88da9?auto=format&fit=crop&q=80&w=300&h=200',
            priceCents: 2299,
            isAvailable: true,
          },
          {
            name: 'Margherita Pizza',
            description: 'San Marzano tomatoes, fresh mozzarella, basil',
            imageUrl:
              'https://images.unsplash.com/photo-1593560708920-61dd98c46a4e?auto=format&fit=crop&q=80&w=300&h=200',
            priceCents: 1699,
            isAvailable: true,
          },
        ],
      },
    ],
  },
  {
    name: 'Sushi Palace',
    cuisine: 'Japanese',
    description: 'Premium Japanese sushi and sashimi made with the freshest seafood.',
    tags: ['sushi', 'asian', 'seafood'],
    imageUrl:
      'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&q=80&w=400&h=250',
    address: {
      line1: '450 3rd Street',
      city: 'Seattle',
      state: 'WA',
      postalCode: '98105',
      country: 'US',
    },
    priceRange: '$$$',
    deliveryEstimateMinutes: { min: 25, max: 40 },
    rating: { average: 4.9, count: 211 },
    status: 'active',
    menu: [
      {
        name: 'Featured',
        description: 'Chef specials',
        items: [
          {
            name: 'Dragon Roll',
            description: 'Eel, cucumber, and avocado with eel sauce',
            imageUrl:
              'https://images.unsplash.com/photo-1553621042-f6e147245754?auto=format&fit=crop&q=80&w=300&h=200',
            priceCents: 1899,
            isAvailable: true,
          },
          {
            name: 'Chef Selection Sashimi',
            description: 'Premium raw fish, chef daily selection',
            imageUrl:
              'https://images.unsplash.com/photo-1582450871972-ab5ca641643d?auto=format&fit=crop&q=80&w=300&h=200',
            priceCents: 2899,
            isAvailable: true,
          },
        ],
      },
    ],
  },
];

async function seedRestaurants() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/plate';
  await mongoose.connect(uri);

  const owner = await User.findOne({ role: 'restaurant_owner' });
  if (!owner) {
    const createdOwner = await User.create({
      name: 'Restaurant Admin',
      email: 'owner@plate.app',
      password: 'change-me-123',
      role: 'restaurant_owner',
    });
    console.log('Created seed owner', createdOwner._id.toString());
  }

  const ownerRecord = await User.findOne({ role: 'restaurant_owner' });
  const existingCount = await Restaurant.countDocuments();
  if (existingCount > 0) {
    console.log('Restaurants already exist, skipping seed');
    await mongoose.disconnect();
    return;
  }

  const restaurants = SAMPLE_RESTAURANTS.map((restaurant) => ({
    ...restaurant,
    owner: ownerRecord._id,
  }));

  await Restaurant.insertMany(restaurants);
  console.log(`Seeded ${restaurants.length} restaurants`);
  await mongoose.disconnect();
}

seedRestaurants().catch((error) => {
  console.error(error);
  process.exit(1);
});
