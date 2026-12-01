import mongoose, { Schema, Document } from 'mongoose';

export type CustomerTier = 'STANDARD' | 'SILVER' | 'GOLD' | 'PLATINUM';

export interface ICustomer extends Document {
  customerId: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  tier: CustomerTier;
  totalOrders: number;
  totalSpent: number;
  lastPurchaseAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const CustomerSchema = new Schema<ICustomer>(
  {
    customerId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    phone: { type: String, required: true },
    city: { type: String, required: true },
    tier: { type: String, enum: ['STANDARD', 'SILVER', 'GOLD', 'PLATINUM'], default: 'STANDARD' },
    totalOrders: { type: Number, default: 0 },
    totalSpent: { type: Number, default: 0 },
    lastPurchaseAt: { type: Date }
  },
  { timestamps: true }
);

export const Customer = mongoose.model<ICustomer>('Customer', CustomerSchema);
