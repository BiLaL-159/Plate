import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export const PRICE_RANGES = ['$', '$$', '$$$', '$$$$'] as const;
export type PriceRange = (typeof PRICE_RANGES)[number];

export const RESTAURANT_STATUSES = ['draft', 'active', 'paused', 'archived'] as const;
export type RestaurantStatus = (typeof RESTAURANT_STATUSES)[number];

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export interface Address {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface MenuItemAttributes {
  name: string;
  description?: string;
  imageUrl?: string;
  priceCents: number;
  isAvailable: boolean;
}

export interface MenuCategoryAttributes {
  name: string;
  description?: string;
  sortOrder: number;
  items: Types.DocumentArray<MenuItemAttributes>;
}

export interface RestaurantAttributes {
  owner: Types.ObjectId;
  name: string;
  slug: string;
  description?: string;
  cuisine: string;
  tags: string[];
  imageUrl?: string;
  address: Address;
  priceRange: PriceRange;
  deliveryEstimateMinutes: { min: number; max: number };
  rating: { average: number; count: number };
  status: RestaurantStatus;
  menu: Types.DocumentArray<MenuCategoryAttributes>;
  createdAt: Date;
  updatedAt: Date;
}

export type RestaurantDocument = HydratedDocument<RestaurantAttributes>;
type RestaurantModel = Model<RestaurantAttributes>;

const AddressSchema = new Schema<Address>(
  {
    line1: { type: String, required: true, trim: true },
    line2: { type: String, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    postalCode: { type: String, required: true, trim: true },
    country: { type: String, required: true, trim: true, default: 'US' },
  },
  { _id: false }
);

const MenuItemSchema = new Schema<MenuItemAttributes>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 500 },
    imageUrl: { type: String, trim: true },
    priceCents: { type: Number, required: true, min: 0 },
    isAvailable: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const MenuCategorySchema = new Schema<MenuCategoryAttributes>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 300 },
    sortOrder: { type: Number, default: 0 },
    items: [MenuItemSchema],
  },
  { timestamps: true }
);

const RestaurantSchema = new Schema<RestaurantAttributes, RestaurantModel>(
  {
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      default(this: RestaurantAttributes) {
        return slugify(this.name);
      },
    },
    description: { type: String, trim: true, maxlength: 1000 },
    cuisine: { type: String, required: true, trim: true, index: true },
    tags: [{ type: String, trim: true, lowercase: true }],
    imageUrl: { type: String, trim: true },
    address: { type: AddressSchema, required: true },
    priceRange: { type: String, enum: PRICE_RANGES, default: '$$' },
    deliveryEstimateMinutes: {
      min: { type: Number, min: 0, default: 20 },
      max: { type: Number, min: 0, default: 40 },
    },
    rating: {
      average: { type: Number, min: 0, max: 5, default: 0 },
      count: { type: Number, min: 0, default: 0 },
    },
    status: { type: String, enum: RESTAURANT_STATUSES, default: 'draft', index: true },
    menu: [MenuCategorySchema],
  },
  { timestamps: true }
);

RestaurantSchema.index({ slug: 1 }, { unique: true });
RestaurantSchema.index({ name: 'text', cuisine: 'text', tags: 'text' });
RestaurantSchema.index({ status: 1, cuisine: 1 });

RestaurantSchema.pre('validate', function (next) {
  if (!this.slug && this.name) {
    this.slug = slugify(this.name);
  }

  if (this.deliveryEstimateMinutes.min > this.deliveryEstimateMinutes.max) {
    this.invalidate('deliveryEstimateMinutes', 'Minimum delivery estimate cannot exceed maximum');
  }

  next();
});

const Restaurant = mongoose.model<RestaurantAttributes, RestaurantModel>(
  'Restaurant',
  RestaurantSchema
);

export default Restaurant;
