import { z } from 'zod';
import { env } from '../config/env.js';
import { CapabilityKey } from './types.js';
import { parseNaturalDateRange, parseThresholdDays } from './dateParser.js';
import { ISessionContext } from '../models/SessionContext.js';

export const InterpretedIntentSchema = z.object({
  goal: z.string(),
  goalCapabilities: z.array(z.string()),
  initialCapabilities: z.array(z.string()),
  entities: z
    .object({
      productIds: z.array(z.string()).optional(),
      productId: z.string().optional(),
      productQuery: z.string().optional(),
      paymentId: z.string().optional(),
      orderId: z.string().optional(),
      stockValue: z.number().optional(),
      priceValue: z.number().optional(),
      orderStatus: z.enum(['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED']).optional(),
      minAmount: z.number().optional(),
      olderThanDays: z.number().optional(),
      paymentStatus: z.string().optional(),
      format: z.enum(['CSV', 'XLSX']).optional()
    })
    .default({}),
  conditions: z.array(z.string()).default([]),
  dateRange: z
    .object({
      fromDate: z.string(),
      toDate: z.string(),
      periodLabel: z.string()
    })
    .nullable()
    .default(null),
  requiredData: z.array(z.string()).default([]),
  outputFormat: z.enum(['TABLE', 'CSV', 'XLSX', 'DIAGNOSIS', 'MUTATION_RESULT', 'REPORT']).default('TABLE'),
  necessaryActionHints: z.array(z.string()).default([]),
  missingInformation: z.array(z.string()).default([]),
  potentialRisks: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(1),
  supported: z.boolean(),
  unsupportedReason: z.string().optional(),
  usesSessionContext: z.boolean().default(false)
});

export type InterpretedIntent = z.infer<typeof InterpretedIntentSchema>;

export interface IntentInterpretationResult {
  mode: 'llm-structured' | 'demo-deterministic';
  providerLabel: string;
  intent: InterpretedIntent;
}

function parseNumericAmount(raw: string): number | undefined {
  const cleaned = raw.replace(/[,₹$\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

export interface SessionContextSnapshot {
  lastEntityType?: string;
  lastRecords?: Array<Record<string, unknown>>;
}

export async function interpretNaturalLanguageIntent(params: {
  request: string;
  sessionContext?: SessionContextSnapshot | null;
  preferredMode?: 'auto' | 'demo-deterministic' | 'llm-structured';
}): Promise<IntentInterpretationResult> {
  const modePref = params.preferredMode || 'auto';
  const hasGemini = Boolean(env.geminiApiKey);
  const hasOpenAI = Boolean(env.openaiApiKey);

  if (modePref !== 'demo-deterministic' && (hasGemini || hasOpenAI)) {
    try {
      const llmResult = await interpretWithLLM(params.request, params.sessionContext, hasGemini ? 'gemini' : 'openai');
      if (llmResult) {
        return {
          mode: 'llm-structured',
          providerLabel: hasGemini ? `Gemini (${env.aiModel})` : 'OpenAI Structured Output',
          intent: llmResult
        };
      }
    } catch {
      // Fall back gracefully to honest deterministic mode
    }
  }

  const intent = interpretDeterministically(params.request, params.sessionContext);
  return {
    mode: 'demo-deterministic',
    providerLabel: 'Deterministic Intent Engine (Demo Mode — No external LLM key configured)',
    intent
  };
}

async function interpretWithLLM(
  request: string,
  sessionContext: SessionContextSnapshot | null | undefined,
  provider: 'gemini' | 'openai'
): Promise<InterpretedIntent | null> {
  const systemPrompt = `You are the AI Intent Interpreter for WebIntentOS. Convert user requests into strict JSON matching this schema:
{
  "goal": string,
  "goalCapabilities": CapabilityKey[],
  "initialCapabilities": CapabilityKey[],
  "entities": { "productIds"?: string[], "productId"?: string, "productQuery"?: string, "paymentId"?: string, "orderId"?: string, "stockValue"?: number, "priceValue"?: number, "orderStatus"?: string, "minAmount"?: number, "olderThanDays"?: number, "paymentStatus"?: string, "format"?: "CSV"|"XLSX" },
  "conditions": string[],
  "dateRange": { "fromDate": ISOString, "toDate": ISOString, "periodLabel": string } | null,
  "requiredData": string[],
  "outputFormat": "TABLE"|"CSV"|"XLSX"|"DIAGNOSIS"|"MUTATION_RESULT"|"REPORT",
  "necessaryActionHints": string[],
  "missingInformation": string[],
  "potentialRisks": string[],
  "confidence": number (0-1),
  "supported": boolean,
  "unsupportedReason"?: string,
  "usesSessionContext": boolean
}
Allowed capabilities: product_ids_known, product_catalog, product_records, product_comparison, product_id_known, stock_updated, price_updated, payment_id_known, payment_record, payment_records, order_record, order_records, overdue_orders, order_status_updated, payment_diagnosis, sales_aggregated, sales_report_exported, customer_records, high_spend_customers, customer_report_exported, session_records_available, session_records_exported.
Current date: ${new Date().toISOString()}.
Session context entity type: ${sessionContext?.lastEntityType || 'none'}, record count: ${sessionContext?.lastRecords?.length || 0}.`;

  let rawJson = '';
  if (provider === 'gemini') {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${env.aiModel}:generateContent?key=${env.geminiApiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\nUser request: ${request}` }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
        })
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    rawJson = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  } else {
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.openaiApiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: request }
        ]
      })
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
    rawJson = data.choices?.[0]?.message?.content || '';
  }

  if (!rawJson) return null;
  const parsed = JSON.parse(rawJson);
  const validated = InterpretedIntentSchema.safeParse(parsed);
  return validated.success ? validated.data : null;
}

export function interpretDeterministically(
  request: string,
  sessionContext?: SessionContextSnapshot | null
): InterpretedIntent {
  const text = request.trim();
  const lower = text.toLowerCase();
  const dateRange = parseNaturalDateRange(text);
  const format: 'CSV' | 'XLSX' = /\b(xlsx|excel|spreadsheet)\b/.test(lower) ? 'XLSX' : 'CSV';

  const productIds = Array.from(text.matchAll(/\bP-\d{3,5}\b/gi)).map((m) => m[0].toUpperCase());
  const paymentIdMatch = text.match(/\bPAY-\d{3,5}\b/i);
  const orderIdMatch = text.match(/\bORD-\d{3,5}\b/i);

  // 1. Contextual Follow-up: "Export them" / "Export those" (only when no explicit domain report/entity is requested)
  const hasExplicitDomain = /\b(sales|report|revenue|customers?|payments?|orders?|products?)\b/.test(lower);
  if (
    !hasExplicitDomain &&
    (/\b(export|download|save)\s+(them|those|these|it|results|records)\b/.test(lower) ||
      (lower === 'export' && (sessionContext?.lastRecords?.length || 0) > 0))
  ) {
    const hasRecords = (sessionContext?.lastRecords?.length || 0) > 0;
    return {
      goal: `Export previously retrieved ${sessionContext?.lastEntityType || 'session'} records as ${format}`,
      goalCapabilities: ['session_records_exported'],
      initialCapabilities: hasRecords ? ['session_records_available'] : [],
      entities: { format },
      conditions: ['Use isolated user session context'],
      dateRange,
      requiredData: ['session_context_records'],
      outputFormat: format,
      necessaryActionHints: ['context.exportRecords'],
      missingInformation: hasRecords ? [] : ['No prior query results found in the active session'],
      potentialRisks: [],
      confidence: 0.94,
      supported: true,
      usesSessionContext: true
    };
  }

  // 2. Demo 2: Payment Investigation ("Find why payment PAY-1004 failed" or "Find why this payment failed")
  if (
    paymentIdMatch ||
    (/\bpayments?\b/.test(lower) && /\b(why|reason|investigate|diagnose|cause|explain)\b/.test(lower))
  ) {
    const pid = paymentIdMatch ? paymentIdMatch[0].toUpperCase() : undefined;
    return {
      goal: pid ? `Investigate failure root cause for payment ${pid}` : 'Resolve failed payment and investigate root cause',
      goalCapabilities: ['payment_diagnosis'],
      initialCapabilities: pid ? ['payment_id_known'] : [],
      entities: { paymentId: pid },
      conditions: pid ? [`paymentId == ${pid}`] : ['status == FAILED'],
      dateRange,
      requiredData: ['payment_record', 'linked_order', 'gateway_trace'],
      outputFormat: 'DIAGNOSIS',
      necessaryActionHints: pid ? ['payment.investigate'] : ['payment.resolveFailedEntity', 'payment.investigate'],
      missingInformation: [],
      potentialRisks: [],
      confidence: pid ? 0.97 : 0.9,
      supported: true,
      usesSessionContext: false
    };
  }

  // 3. List failed payments (e.g. "Show failed payments from last month", "see the failed payment in last month")
  if (/\bpayments?\b/.test(lower) && /\b(show|see|view|list|find|get|fetch|failed|pending|captured)\b/.test(lower)) {
    const status = /\bfailed\b/.test(lower)
      ? 'FAILED'
      : /\bpending\b/.test(lower)
      ? 'PENDING'
      : /\bcaptured|paid|success\b/.test(lower)
      ? 'CAPTURED'
      : undefined;
    const conditions: string[] = [];
    if (status) conditions.push(`status == ${status}`);
    if (dateRange) conditions.push(`period == ${dateRange.periodLabel}`);
    return {
      goal: `Retrieve ${status ? status.toLowerCase() + ' ' : ''}payments${dateRange ? ` for ${dateRange.periodLabel}` : ''}`,
      goalCapabilities: ['payment_records'],
      initialCapabilities: [],
      entities: {
        paymentStatus: status,
        ...(dateRange ? { fromDate: dateRange.fromDate, toDate: dateRange.toDate } : {})
      } as InterpretedIntent['entities'],
      conditions,
      dateRange,
      requiredData: ['payments'],
      outputFormat: 'TABLE',
      necessaryActionHints: ['payment.list'],
      missingInformation: [],
      potentialRisks: [],
      confidence: 0.93,
      supported: true,
      usesSessionContext: false
    };
  }

  // 4. Demo 1: Product Comparison ("Compare these three products by price, stock and sales.")
  if (/\bcompare\b/.test(lower) && /\b(product|products|items|price|stock|sales|sku)\b/.test(lower)) {
    const hasExplicitIds = productIds.length > 0;
    const targetIds = hasExplicitIds ? productIds : ['P-1001', 'P-1002', 'P-1003'];
    return {
      goal: `Compare ${targetIds.length} products (${targetIds.join(', ')}) across price, stock, and sales`,
      goalCapabilities: ['product_comparison'],
      initialCapabilities: hasExplicitIds ? ['product_ids_known'] : [],
      entities: { productIds: targetIds },
      conditions: ['Compare metrics: price, stock, totalSalesUnits, totalRevenue'],
      dateRange: null,
      requiredData: ['product_records'],
      outputFormat: 'TABLE',
      necessaryActionHints: ['product.compareDirect'],
      missingInformation: [],
      potentialRisks: [],
      confidence: 0.96,
      supported: true,
      usesSessionContext: false
    };
  }

  // 5. Demo 4: Price Modification ("Change the price of product P-1001 to ₹1.")
  if (/\b(price|cost|mrp)\b/.test(lower) && /\b(change|update|set|modify|reduce|increase)\b/.test(lower)) {
    const priceMatch = text.match(/(?:to|at|=|₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)/i);
    const priceValue = priceMatch ? parseNumericAmount(priceMatch[1]) : undefined;
    const pid = productIds[0];
    const queryTerm = pid ? undefined : extractProductSearchTerm(text);

    return {
      goal: `Update selling price of ${pid || queryTerm || 'target product'} to ₹${priceValue ?? '?'}`,
      goalCapabilities: ['price_updated'],
      initialCapabilities: pid ? ['product_id_known'] : [],
      entities: {
        productId: pid,
        productQuery: queryTerm,
        priceValue
      },
      conditions: priceValue !== undefined ? [`newPrice == ₹${priceValue}`] : [],
      dateRange: null,
      requiredData: ['product_record'],
      outputFormat: 'MUTATION_RESULT',
      necessaryActionHints: pid ? ['product.updatePrice'] : ['product.resolveEntity', 'product.updatePrice'],
      missingInformation: priceValue === undefined ? ['Target numeric price'] : [],
      potentialRisks: ['HIGH_RISK_PRICE_MUTATION: Direct revenue and margin impact; requires products:write permission and approval'],
      confidence: 0.95,
      supported: true,
      usesSessionContext: false
    };
  }

  // 6. Demo 5 & Stock Update ("Update the stock of headphones to 50." / "Update stock of product P-1001 to 50.")
  if (/\b(stock|inventory|quantity|units)\b/.test(lower) && /\b(update|set|change|restock|adjust)\b/.test(lower)) {
    const stockMatch = text.match(/(?:to|at|=)\s*(\d+)/i) || text.match(/\b(\d+)\s*(?:units|pcs|pieces)?\s*$/i);
    const stockValue = stockMatch ? Number(stockMatch[1]) : undefined;
    const pid = productIds[0];
    const queryTerm = pid ? undefined : extractProductSearchTerm(text);

    return {
      goal: `Update inventory stock of ${pid || queryTerm || 'target product'} to ${stockValue ?? '?'} units`,
      goalCapabilities: ['stock_updated'],
      initialCapabilities: pid ? ['product_id_known'] : [],
      entities: {
        productId: pid,
        productQuery: queryTerm,
        stockValue
      },
      conditions: stockValue !== undefined ? [`newStock == ${stockValue}`] : [],
      dateRange: null,
      requiredData: ['product_record'],
      outputFormat: 'MUTATION_RESULT',
      necessaryActionHints: pid ? ['product.updateStock'] : ['product.resolveEntity', 'product.updateStock'],
      missingInformation: [
        ...(stockValue === undefined ? ['Target stock quantity'] : []),
        ...(!pid && !queryTerm ? ['Product ID or product name'] : [])
      ],
      potentialRisks: ['INVENTORY_MUTATION: Requires inventory:write permission and post-write DB verification'],
      confidence: 0.95,
      supported: true,
      usesSessionContext: false
    };
  }

  // 7. Demo 3: Automated Sales Report ("Prepare last month's sales report and export it.")
  if (/\b(sales\s+report|revenue\s+report|monthly\s+report|sales\s+summary)\b/.test(lower) || (/\breport\b/.test(lower) && /\b(sales|export|prepare|generate)\b/.test(lower))) {
    const wantsExport = /\b(export|csv|xlsx|excel|download|file|prepare|generate)\b/.test(lower);
    return {
      goal: `Generate ${dateRange?.periodLabel || 'sales'} report${wantsExport ? ` and export as ${format}` : ''}`,
      goalCapabilities: ['sales_report_exported'],
      initialCapabilities: [],
      entities: {
        format,
        ...(dateRange ? { fromDate: dateRange.fromDate, toDate: dateRange.toDate, periodLabel: dateRange.periodLabel } : {})
      } as InterpretedIntent['entities'],
      conditions: [dateRange ? `period == ${dateRange.periodLabel}` : 'period == All Available Orders', `format == ${format}`],
      dateRange,
      requiredData: ['orders', 'revenue_metrics'],
      outputFormat: format,
      necessaryActionHints: ['report.generateSalesAndExport'],
      missingInformation: [],
      potentialRisks: [],
      confidence: 0.96,
      supported: true,
      usesSessionContext: false
    };
  }

  // 8. High-spend customers ("Find all customers who purchased products above ₹5,000 last month and export their details.")
  if (/\bcustomers?\b/.test(lower) && (/\b(above|over|more\s+than|exceeding|greater\s+than|spent|purchased)\b/.test(lower) || /\bexport\b/.test(lower))) {
    const amountMatch = text.match(/(?:above|over|more\s+than|greater\s+than|exceeding|>=?)\s*(?:₹|rs\.?|inr)?\s*([\d,]+)/i);
    const minAmount = amountMatch ? parseNumericAmount(amountMatch[1]) ?? 5000 : 5000;
    const wantsExport = /\b(export|csv|xlsx|download)\b/.test(lower);

    return {
      goal: `Find customers spending above ₹${minAmount.toLocaleString('en-IN')}${dateRange ? ` in ${dateRange.periodLabel}` : ''}${wantsExport ? ' and export CSV' : ''}`,
      goalCapabilities: wantsExport ? ['customer_report_exported'] : ['high_spend_customers'],
      initialCapabilities: [],
      entities: {
        minAmount,
        format,
        ...(dateRange ? { fromDate: dateRange.fromDate, toDate: dateRange.toDate } : {})
      } as InterpretedIntent['entities'],
      conditions: [
        `spend > ₹${minAmount.toLocaleString('en-IN')}`,
        ...(dateRange ? [`period == ${dateRange.periodLabel}`] : [])
      ],
      dateRange,
      requiredData: ['customers', 'orders'],
      outputFormat: wantsExport ? format : 'TABLE',
      necessaryActionHints: wantsExport ? ['customer.filterBySpend', 'customer.exportCsv'] : ['customer.filterBySpend'],
      missingInformation: [],
      potentialRisks: [],
      confidence: 0.94,
      supported: true,
      usesSessionContext: false
    };
  }

  // 9. Overdue pending orders ("Find orders that have been pending for more than seven days.")
  if (/\borders?\b/.test(lower) && /\bpending\b/.test(lower)) {
    const days = parseThresholdDays(text) ?? 7;
    return {
      goal: `Find orders in PENDING state for more than ${days} days`,
      goalCapabilities: ['overdue_orders'],
      initialCapabilities: [],
      entities: { olderThanDays: days },
      conditions: ['status == PENDING', `age > ${days} days`],
      dateRange: null,
      requiredData: ['orders'],
      outputFormat: 'TABLE',
      necessaryActionHints: ['order.listOverduePending'],
      missingInformation: [],
      potentialRisks: [],
      confidence: 0.95,
      supported: true,
      usesSessionContext: false
    };
  }

  // 10. Order status update ("Update order ORD-1008 to SHIPPED")
  if (orderIdMatch && /\b(mark|update|set|change|move|ship|cancel|deliver|process)\b/.test(lower)) {
    const statusMatch = text.match(/\b(PENDING|PROCESSING|SHIPPED|DELIVERED|CANCELLED|REFUNDED)\b/i);
    const status = statusMatch ? (statusMatch[1].toUpperCase() as InterpretedIntent['entities']['orderStatus']) : undefined;
    return {
      goal: `Update status of order ${orderIdMatch[0].toUpperCase()} to ${status || '?'}`,
      goalCapabilities: ['order_status_updated'],
      initialCapabilities: [],
      entities: {
        orderId: orderIdMatch[0].toUpperCase(),
        orderStatus: status
      },
      conditions: status ? [`status == ${status}`] : [],
      dateRange: null,
      requiredData: ['order_record'],
      outputFormat: 'MUTATION_RESULT',
      necessaryActionHints: ['order.updateStatus'],
      missingInformation: status ? [] : ['Target order status (PROCESSING, SHIPPED, DELIVERED, CANCELLED)'],
      potentialRisks: ['ORDER_STATE_MUTATION: Modifies fulfillment lifecycle state'],
      confidence: 0.92,
      supported: true,
      usesSessionContext: false
    };
  }

  // Unsupported or out-of-domain request
  return {
    goal: 'Unsupported or out-of-scope request',
    goalCapabilities: [],
    initialCapabilities: [],
    entities: {},
    conditions: [],
    dateRange,
    requiredData: [],
    outputFormat: 'TABLE',
    necessaryActionHints: [],
    missingInformation: ['Actionable operations goal (e.g. product comparison, payment diagnosis, sales report, inventory or order update)'],
    potentialRisks: [],
    confidence: 0.25,
    supported: false,
    unsupportedReason:
      'WebIntentOS executes governed operations across Products, Inventory, Orders, Payments, Customers, and Reports. Try asking to compare products, investigate a payment ID, generate a report, filter orders/customers, or update product stock.',
    usesSessionContext: false
  };
}

function extractProductSearchTerm(text: string): string | undefined {
  // Match patterns like "stock of headphones to 50" or "price of wireless mouse to 2999"
  const ofToMatch = text.match(/(?:stock|inventory|price)\s+(?:of|for)\s+(?:the\s+|product\s+)?(.+?)\s+(?:to|at|=)\s+/i);
  if (ofToMatch && ofToMatch[1]) {
    return ofToMatch[1].trim();
  }
  if (/headphone/i.test(text)) return 'headphones';
  if (/keyboard/i.test(text)) return 'keyboard';
  if (/mouse/i.test(text)) return 'mouse';
  if (/monitor/i.test(text)) return 'monitor';
  return undefined;
}
