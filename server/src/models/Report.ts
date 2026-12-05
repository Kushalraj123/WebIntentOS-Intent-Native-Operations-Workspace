import mongoose, { Schema, Document } from 'mongoose';

export interface IReport extends Document {
  reportId: string;
  title: string;
  type: 'SALES' | 'PAYMENTS' | 'INVENTORY' | 'CUSTOMERS';
  format: 'CSV' | 'XLSX';
  fileName: string;
  filePath: string;
  fileContentBase64?: string;
  rowCount: number;
  summary: Record<string, unknown>;
  dateRange: {
    from?: Date;
    to?: Date;
  };
  createdBy: {
    userId: string;
    email: string;
    role: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const ReportSchema = new Schema<IReport>(
  {
    reportId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    type: { type: String, enum: ['SALES', 'PAYMENTS', 'INVENTORY', 'CUSTOMERS'], required: true },
    format: { type: String, enum: ['CSV', 'XLSX'], required: true, default: 'CSV' },
    fileName: { type: String, required: true },
    filePath: { type: String, required: true },
    fileContentBase64: { type: String },
    rowCount: { type: Number, required: true, default: 0 },
    summary: { type: Schema.Types.Mixed, default: {} },
    dateRange: {
      from: { type: Date },
      to: { type: Date }
    },
    createdBy: {
      userId: { type: String, required: true },
      email: { type: String, required: true },
      role: { type: String, required: true }
    }
  },
  { timestamps: true }
);

export const Report = mongoose.model<IReport>('Report', ReportSchema);
