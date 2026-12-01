import mongoose, { Schema, Document } from 'mongoose';

export type PaymentStatus = 'CAPTURED' | 'FAILED' | 'PENDING' | 'REFUNDED';
export type PaymentMethod = 'UPI' | 'CARD' | 'NETBANKING' | 'WALLET';

export interface IPayment extends Document {
  paymentId: string;
  orderId: string;
  customerId: string;
  customerName: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  gateway: string;
  status: PaymentStatus;
  failureCode?: string | null;
  failureReason?: string | null;
  gatewayTrace?: string | null;
  retryCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentSchema = new Schema<IPayment>(
  {
    paymentId: { type: String, required: true, unique: true, index: true },
    orderId: { type: String, required: true, index: true },
    customerId: { type: String, required: true, index: true },
    customerName: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    method: { type: String, enum: ['UPI', 'CARD', 'NETBANKING', 'WALLET'], required: true },
    gateway: { type: String, required: true, default: 'Razorpay' },
    status: { type: String, enum: ['CAPTURED', 'FAILED', 'PENDING', 'REFUNDED'], required: true, index: true },
    failureCode: { type: String, default: null },
    failureReason: { type: String, default: null },
    gatewayTrace: { type: String, default: null },
    retryCount: { type: Number, default: 0 }
  },
  { timestamps: true }
);

export const Payment = mongoose.model<IPayment>('Payment', PaymentSchema);
