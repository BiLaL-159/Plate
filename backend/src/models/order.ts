import crypto from 'node:crypto';
import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

// The status list and the rules governing movement between statuses live together in
// the domain module, so the schema and the transition table cannot drift apart.
import {
  ACTOR_KINDS,
  ORDER_STATUSES,
  type ActorKind,
  type OrderStatus,
} from '../domain/orderTransitions.js';

export { ORDER_STATUSES, type OrderStatus };

export const PAYMENT_STATUSES = ['pending', 'authorized', 'paid', 'failed', 'refunded'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

function generateOrderNumber(): string {
  return `ORD-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export interface OrderItemAttributes {
  menuItemId: Types.ObjectId;
  name: string;
  quantity: number;
  unitPriceCents: number;
  notes?: string;
}

export interface Pricing {
  subtotalCents: number;
  deliveryFeeCents: number;
  serviceFeeCents: number;
  taxCents: number;
  totalCents: number;
  currency: string;
}

export interface DeliveryAddress {
  name: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface StatusHistoryEntry {
  fromStatus?: OrderStatus;
  status: OrderStatus;
  sequence: number;
  causedBy?: ActorKind;
  changedAt: Date;
  changedBy?: Types.ObjectId;
}

export interface OrderAttributes {
  orderNumber: string;
  customer: Types.ObjectId;
  restaurant: Types.ObjectId;
  items: Types.DocumentArray<OrderItemAttributes>;
  pricing: Pricing;
  deliveryAddress: DeliveryAddress;
  status: OrderStatus;
  statusHistory: Types.DocumentArray<StatusHistoryEntry>;
  payment: {
    status: PaymentStatus;
    provider?: string;
    providerPaymentId?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

export type OrderDocument = HydratedDocument<OrderAttributes>;
type OrderModel = Model<OrderAttributes>;

const OrderItemSchema = new Schema<OrderItemAttributes>(
  {
    menuItemId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPriceCents: { type: Number, required: true, min: 0 },
    notes: { type: String, trim: true, maxlength: 500 },
  },
  { _id: false }
);

const PricingSchema = new Schema<Pricing>(
  {
    subtotalCents: { type: Number, required: true, min: 0, default: 0 },
    deliveryFeeCents: { type: Number, required: true, min: 0, default: 0 },
    serviceFeeCents: { type: Number, required: true, min: 0, default: 0 },
    taxCents: { type: Number, required: true, min: 0, default: 0 },
    totalCents: { type: Number, required: true, min: 0, default: 0 },
    currency: { type: String, required: true, trim: true, uppercase: true, default: 'USD' },
  },
  { _id: false }
);

const DeliveryAddressSchema = new Schema<DeliveryAddress>(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    line1: { type: String, required: true, trim: true },
    line2: { type: String, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    postalCode: { type: String, required: true, trim: true },
    country: { type: String, required: true, trim: true, default: 'US' },
  },
  { _id: false }
);

const StatusHistorySchema = new Schema<StatusHistoryEntry>(
  {
    fromStatus: { type: String, enum: ORDER_STATUSES },
    status: { type: String, enum: ORDER_STATUSES, required: true },
    sequence: { type: Number, required: true, min: 0, default: 0 },
    causedBy: { type: String, enum: ACTOR_KINDS },
    changedAt: { type: Date, default: Date.now },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { _id: false }
);

const OrderSchema = new Schema<OrderAttributes, OrderModel>(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
      default: generateOrderNumber,
    },
    customer: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    restaurant: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    items: {
      type: [OrderItemSchema],
      validate: {
        validator(items: OrderItemAttributes[]) {
          return items.length > 0;
        },
        message: 'Order must include at least one item',
      },
    },
    // Defaulted so the pre-validate hook below can always compute totals into it,
    // which the JavaScript version handled with an ad-hoc null check.
    pricing: { type: PricingSchema, required: true, default: () => ({}) },
    deliveryAddress: { type: DeliveryAddressSchema, required: true },
    status: { type: String, enum: ORDER_STATUSES, default: 'pending', index: true },
    statusHistory: {
      type: [StatusHistorySchema],
      default: () => [{ status: 'pending', sequence: 0 }],
    },
    payment: {
      status: { type: String, enum: PAYMENT_STATUSES, default: 'pending' },
      provider: { type: String, trim: true },
      providerPaymentId: { type: String, trim: true },
    },
  },
  { timestamps: true }
);

OrderSchema.index({ restaurant: 1, status: 1, createdAt: -1 });
OrderSchema.index({ customer: 1, createdAt: -1 });

OrderSchema.pre('validate', function (next) {
  if (!this.orderNumber) {
    this.orderNumber = generateOrderNumber();
  }

  const subtotalCents = this.items.reduce(
    (sum, item) => sum + item.unitPriceCents * item.quantity,
    0
  );

  this.pricing.subtotalCents = subtotalCents;
  this.pricing.totalCents =
    subtotalCents +
    (this.pricing.deliveryFeeCents || 0) +
    (this.pricing.serviceFeeCents || 0) +
    (this.pricing.taxCents || 0);

  next();
});

// Status is never assigned directly. Transitions go through applyTransition in
// src/domain/orderTransitions.ts, which is the only thing that knows which moves are legal.

const Order = mongoose.model<OrderAttributes, OrderModel>('Order', OrderSchema);

export default Order;
