import mongoose, { Schema, Document } from 'mongoose';

export type ProductStatus = 'ACTIVE' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'DISCONTINUED';

export interface IProduct extends Document {
  productId: string;
  sku: string;
  name: string;
  category: string;
  brand: string;
  price: number;
  costPrice: number;
  stock: number;
  reorderLevel: number;
  totalSalesUnits: number;
  totalRevenue: number;
  rating: number;
  status: ProductStatus;
  tags: string[];
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

const ProductSchema = new Schema<IProduct>(
  {
    productId: { type: String, required: true, unique: true, index: true },
    sku: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true, index: true },
    category: { type: String, required: true, index: true },
    brand: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    costPrice: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, min: 0 },
    reorderLevel: { type: Number, required: true, default: 15 },
    totalSalesUnits: { type: Number, required: true, default: 0 },
    totalRevenue: { type: Number, required: true, default: 0 },
    rating: { type: Number, required: true, default: 4.5, min: 0, max: 5 },
    status: {
      type: String,
      enum: ['ACTIVE', 'LOW_STOCK', 'OUT_OF_STOCK', 'DISCONTINUED'],
      default: 'ACTIVE'
    },
    tags: [{ type: String }],
    description: { type: String, default: '' }
  },
  { timestamps: true }
);

export const Product = mongoose.model<IProduct>('Product', ProductSchema);
