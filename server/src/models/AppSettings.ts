import mongoose, { Schema, Document } from 'mongoose';

export interface IAppSettings extends Document {
  key: string;
  costWeights: {
    actionCount: number;
    executionTime: number;
    risk: number;
    resourceUsage: number;
  };
  requireApprovalForHighRisk: boolean;
  aiProviderMode: 'auto' | 'demo-deterministic' | 'llm-structured';
  rateLimitPerMinute: number;
  updatedBy?: string;
  updatedAt: Date;
}

const AppSettingsSchema = new Schema<IAppSettings>(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    costWeights: {
      actionCount: { type: Number, default: 100 },
      executionTime: { type: Number, default: 0.05 },
      risk: { type: Number, default: 5 },
      resourceUsage: { type: Number, default: 2 }
    },
    requireApprovalForHighRisk: { type: Boolean, default: true },
    aiProviderMode: { type: String, enum: ['auto', 'demo-deterministic', 'llm-structured'], default: 'auto' },
    rateLimitPerMinute: { type: Number, default: 120 },
    updatedBy: { type: String }
  },
  { timestamps: true }
);

export const AppSettings = mongoose.model<IAppSettings>('AppSettings', AppSettingsSchema);
