import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { Product } from '../models/Product.js';
import { Customer } from '../models/Customer.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Report } from '../models/Report.js';
import { WorkflowRun } from '../models/WorkflowRun.js';
import { AuditLog } from '../models/AuditLog.js';
import { SessionContext } from '../models/SessionContext.js';
import { AppSettings } from '../models/AppSettings.js';
import { Integration } from '../models/Integration.js';
import { DesktopAgent } from '../models/DesktopAgent.js';
import { ApplicationProfile } from '../models/DesktopAgent.js';

function daysAgo(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

function lastMonthDate(day: number): Date {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - 1, day, 14, 30, 0);
  return d;
}

function twoMonthsAgoDate(day: number): Date {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - 2, day, 11, 15, 0);
  return d;
}

export async function seedDatabase(options: { forceReset?: boolean } = {}): Promise<{ seeded: boolean; counts: Record<string, number> }> {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0 && !options.forceReset) {
    return {
      seeded: false,
      counts: {
        users: existingUsers,
        products: await Product.countDocuments(),
        customers: await Customer.countDocuments(),
        orders: await Order.countDocuments(),
        payments: await Payment.countDocuments()
      }
    };
  }

  await Promise.all([
    User.deleteMany({}),
    Product.deleteMany({}),
    Customer.deleteMany({}),
    Order.deleteMany({}),
    Payment.deleteMany({}),
    Report.deleteMany({}),
    WorkflowRun.deleteMany({}),
    AuditLog.deleteMany({}),
    SessionContext.deleteMany({}),
    AppSettings.deleteMany({})
  ]);

  const demoPasswordHash = await bcrypt.hash('Demo@2026', 10);

  await User.insertMany([
    {
      userId: 'USR-1001',
      name: 'Aarav Mehta',
      email: 'admin@webintentos.io',
      passwordHash: demoPasswordHash,
      role: 'ADMIN',
      department: 'Platform Architecture',
      isActive: true,
      lastLoginAt: daysAgo(0)
    },
    {
      userId: 'USR-1002',
      name: 'Priya Nair',
      email: 'manager@webintentos.io',
      passwordHash: demoPasswordHash,
      role: 'MANAGER',
      department: 'Commerce Operations',
      isActive: true,
      lastLoginAt: daysAgo(1)
    },
    {
      userId: 'USR-1003',
      name: 'Rohan Kulkarni',
      email: 'analyst@webintentos.io',
      passwordHash: demoPasswordHash,
      role: 'ANALYST',
      department: 'Business Intelligence',
      isActive: true,
      lastLoginAt: daysAgo(0)
    },
    {
      userId: 'USR-1004',
      name: 'Sneha Verma',
      email: 'staff@webintentos.io',
      passwordHash: demoPasswordHash,
      role: 'STAFF',
      department: 'Warehouse & Fulfillment',
      isActive: true,
      lastLoginAt: daysAgo(2)
    }
  ]);

  await AppSettings.create({
    key: 'global',
    costWeights: {
      actionCount: 100,
      executionTime: 0.05,
      risk: 5,
      resourceUsage: 2
    },
    requireApprovalForHighRisk: true,
    aiProviderMode: 'auto',
    rateLimitPerMinute: 120,
    updatedBy: 'USR-1001'
  });

  // Products: includes P-1001, P-1002, P-1003 for Demo 1 & Demo 4, and 3 Headphone SKUs for Demo 5!
  const products = [
    {
      productId: 'P-1001',
      sku: 'SKU-PRO-KEYB',
      name: 'Apex Mechanical Keyboard Pro',
      category: 'Peripherals',
      brand: 'KeyForge',
      price: 6499,
      costPrice: 3800,
      stock: 42,
      reorderLevel: 15,
      totalSalesUnits: 418,
      totalRevenue: 2716582,
      rating: 4.8,
      status: 'ACTIVE',
      tags: ['keyboard', 'mechanical', 'flagship', 'peripherals'],
      description: 'Hot-swappable wireless mechanical keyboard with aircraft-grade aluminum frame.'
    },
    {
      productId: 'P-1002',
      sku: 'SKU-ULT-MOUSE',
      name: 'Vortex Ultra-Light Gaming Mouse',
      category: 'Peripherals',
      brand: 'KeyForge',
      price: 3999,
      costPrice: 2100,
      stock: 64,
      reorderLevel: 20,
      totalSalesUnits: 612,
      totalRevenue: 2447388,
      rating: 4.7,
      status: 'ACTIVE',
      tags: ['mouse', 'gaming', 'wireless', 'peripherals'],
      description: '49g magnesium alloy wireless esports mouse with 26K optical sensor.'
    },
    {
      productId: 'P-1003',
      sku: 'SKU-4K-MON',
      name: 'Lumina 27" 4K USB-C Studio Monitor',
      category: 'Computing',
      brand: 'LuminaDisplay',
      price: 28999,
      costPrice: 19500,
      stock: 14,
      reorderLevel: 15,
      totalSalesUnits: 165,
      totalRevenue: 4784835,
      rating: 4.9,
      status: 'LOW_STOCK',
      tags: ['monitor', '4k', 'display', 'computing'],
      description: 'Factory-calibrated 4K IPS display with 90W USB-C power delivery.'
    },
    {
      productId: 'P-1004',
      sku: 'SKU-NVME-2TB',
      name: 'TitanSpeed 2TB NVMe Gen4 SSD',
      category: 'Storage',
      brand: 'SiliconVault',
      price: 11499,
      costPrice: 7600,
      stock: 31,
      reorderLevel: 10,
      totalSalesUnits: 294,
      totalRevenue: 3380706,
      rating: 4.8,
      status: 'ACTIVE',
      tags: ['ssd', 'storage', 'nvme'],
      description: '7,400 MB/s PCIe Gen4 NVMe solid state drive with graphene heat spreader.'
    },
    // Demo 5: 3 matching headphones for ambiguity detection & intelligent recovery!
    {
      productId: 'P-1005',
      sku: 'SKU-AUD-STUDIO',
      name: 'SonicPulse Studio Pro Headphones',
      category: 'Audio',
      brand: 'SonicPulse',
      price: 8999,
      costPrice: 5100,
      stock: 22,
      reorderLevel: 15,
      totalSalesUnits: 340,
      totalRevenue: 3059660,
      rating: 4.8,
      status: 'ACTIVE',
      tags: ['headphones', 'studio', 'audio', 'wired'],
      description: 'Closed-back reference studio headphones with 50mm neodymium drivers.'
    },
    {
      productId: 'P-1006',
      sku: 'SKU-AUD-ANC',
      name: 'SonicPulse AirMax ANC Headphones',
      category: 'Audio',
      brand: 'SonicPulse',
      price: 14999,
      costPrice: 8800,
      stock: 11,
      reorderLevel: 15,
      totalSalesUnits: 510,
      totalRevenue: 7649490,
      rating: 4.9,
      status: 'LOW_STOCK',
      tags: ['headphones', 'anc', 'wireless', 'bluetooth', 'audio'],
      description: 'Hybrid active noise cancelling wireless headphones with 45-hour battery.'
    },
    {
      productId: 'P-1007',
      sku: 'SKU-AUD-GAME',
      name: 'HyperWave 7.1 Wireless Gaming Headphones',
      category: 'Audio',
      brand: 'HyperWave',
      price: 5499,
      costPrice: 3100,
      stock: 38,
      reorderLevel: 15,
      totalSalesUnits: 475,
      totalRevenue: 2612025,
      rating: 4.6,
      status: 'ACTIVE',
      tags: ['headphones', 'gaming', 'wireless', 'audio'],
      description: 'Low-latency 2.4GHz surround gaming headphones with detachable boom mic.'
    },
    {
      productId: 'P-1008',
      sku: 'SKU-WEAR-W1',
      name: 'ChronoFit OLED Smartwatch',
      category: 'Wearables',
      brand: 'ChronoFit',
      price: 12499,
      costPrice: 7400,
      stock: 19,
      reorderLevel: 12,
      totalSalesUnits: 230,
      totalRevenue: 2874770,
      rating: 4.5,
      status: 'ACTIVE',
      tags: ['watch', 'wearable', 'fitness'],
      description: 'AMOLED titanium smartwatch with dual-frequency GPS and SpO2 tracking.'
    },
    {
      productId: 'P-1009',
      sku: 'SKU-DOCK-TB4',
      name: 'NexusDock 14-in-1 Thunderbolt 4 Hub',
      category: 'Computing',
      brand: 'NexusTech',
      price: 16999,
      costPrice: 10900,
      stock: 7,
      reorderLevel: 10,
      totalSalesUnits: 128,
      totalRevenue: 2175872,
      rating: 4.7,
      status: 'LOW_STOCK',
      tags: ['dock', 'thunderbolt', 'usb-c', 'computing'],
      description: '14-port Thunderbolt 4 workstation dock supporting dual 4K 60Hz monitors.'
    },
    {
      productId: 'P-1010',
      sku: 'SKU-CAM-4K',
      name: 'StreamLens 4K AI Webcam',
      category: 'Peripherals',
      brand: 'LuminaDisplay',
      price: 7499,
      costPrice: 4200,
      stock: 0,
      reorderLevel: 10,
      totalSalesUnits: 192,
      totalRevenue: 1439808,
      rating: 4.6,
      status: 'OUT_OF_STOCK',
      tags: ['webcam', 'camera', '4k'],
      description: 'Auto-framing 4K HDR streaming webcam with dual beamforming microphones.'
    }
  ];

  await Product.insertMany(products);

  const customers = [
    {
      customerId: 'CUST-1001',
      name: 'Vikramaditya Singh',
      email: 'vikram.singh@acmecorp.in',
      phone: '+91-98201-44210',
      city: 'Bengaluru',
      tier: 'PLATINUM',
      totalOrders: 4,
      totalSpent: 72496,
      lastPurchaseAt: lastMonthDate(22)
    },
    {
      customerId: 'CUST-1002',
      name: 'Ananya Deshmukh',
      email: 'ananya.d@fintechlabs.in',
      phone: '+91-98112-33019',
      city: 'Mumbai',
      tier: 'GOLD',
      totalOrders: 3,
      totalSpent: 34497,
      lastPurchaseAt: lastMonthDate(18)
    },
    {
      customerId: 'CUST-1003',
      name: 'Karthik Subramanian',
      email: 'karthik.s@cloudnine.io',
      phone: '+91-98400-77123',
      city: 'Chennai',
      tier: 'GOLD',
      totalOrders: 2,
      totalSpent: 26498,
      lastPurchaseAt: lastMonthDate(14)
    },
    {
      customerId: 'CUST-1004',
      name: 'Meera Krishnan',
      email: 'meera.k@designstudio.in',
      phone: '+91-97450-11890',
      city: 'Hyderabad',
      tier: 'SILVER',
      totalOrders: 2,
      totalSpent: 15498,
      lastPurchaseAt: lastMonthDate(9)
    },
    {
      customerId: 'CUST-1005',
      name: 'Siddharth Malhotra',
      email: 'sid.malhotra@ventures.in',
      phone: '+91-99100-55432',
      city: 'New Delhi',
      tier: 'STANDARD',
      totalOrders: 2,
      totalSpent: 9498,
      lastPurchaseAt: daysAgo(10)
    },
    {
      customerId: 'CUST-1006',
      name: 'Divya Sharma',
      email: 'divya.sharma@pixelcraft.co',
      phone: '+91-98290-66211',
      city: 'Pune',
      tier: 'PLATINUM',
      totalOrders: 3,
      totalSpent: 51996,
      lastPurchaseAt: lastMonthDate(25)
    },
    {
      customerId: 'CUST-1007',
      name: 'Arjun Kapoor',
      email: 'arjun.kapoor@nexgen.in',
      phone: '+91-98711-22908',
      city: 'Gurugram',
      tier: 'SILVER',
      totalOrders: 1,
      totalSpent: 5499,
      lastPurchaseAt: daysAgo(4)
    },
    {
      customerId: 'CUST-1008',
      name: 'Neha Joshi',
      email: 'neha.joshi@brightmedia.in',
      phone: '+91-98230-88412',
      city: 'Ahmedabad',
      tier: 'GOLD',
      totalOrders: 2,
      totalSpent: 23998,
      lastPurchaseAt: lastMonthDate(5)
    }
  ];

  await Customer.insertMany(customers);

  // Orders & Payments:
  // Includes:
  // - Multiple orders in LAST MONTH (for Demo 3 "Prepare last month's sales report and export it" & customer spend > 5000 last month!)
  // - Payment PAY-1004 FAILED with realistic gateway trace & associated order ORD-1004 (for Demo 2!)
  // - Additional failed payments last month (for "Show failed payments from last month" -> "Export them")
  // - Orders PENDING > 7 days (for "Find orders that have been pending for more than seven days")
  const orders = [
    {
      orderId: 'ORD-1001',
      customerId: 'CUST-1001',
      customerName: 'Vikramaditya Singh',
      items: [
        { productId: 'P-1003', productName: 'Lumina 27" 4K USB-C Studio Monitor', quantity: 1, unitPrice: 28999, lineTotal: 28999 },
        { productId: 'P-1001', productName: 'Apex Mechanical Keyboard Pro', quantity: 1, unitPrice: 6499, lineTotal: 6499 }
      ],
      totalAmount: 35498,
      status: 'DELIVERED',
      paymentStatus: 'PAID',
      paymentId: 'PAY-1001',
      shippingCity: 'Bengaluru',
      createdAt: lastMonthDate(4),
      updatedAt: lastMonthDate(7)
    },
    {
      orderId: 'ORD-1002',
      customerId: 'CUST-1002',
      customerName: 'Ananya Deshmukh',
      items: [
        { productId: 'P-1006', productName: 'SonicPulse AirMax ANC Headphones', quantity: 1, unitPrice: 14999, lineTotal: 14999 },
        { productId: 'P-1002', productName: 'Vortex Ultra-Light Gaming Mouse', quantity: 1, unitPrice: 3999, lineTotal: 3999 }
      ],
      totalAmount: 18998,
      status: 'DELIVERED',
      paymentStatus: 'PAID',
      paymentId: 'PAY-1002',
      shippingCity: 'Mumbai',
      createdAt: lastMonthDate(8),
      updatedAt: lastMonthDate(11)
    },
    {
      orderId: 'ORD-1003',
      customerId: 'CUST-1003',
      customerName: 'Karthik Subramanian',
      items: [
        { productId: 'P-1004', productName: 'TitanSpeed 2TB NVMe Gen4 SSD', quantity: 1, unitPrice: 11499, lineTotal: 11499 },
        { productId: 'P-1006', productName: 'SonicPulse AirMax ANC Headphones', quantity: 1, unitPrice: 14999, lineTotal: 14999 }
      ],
      totalAmount: 26498,
      status: 'SHIPPED',
      paymentStatus: 'PAID',
      paymentId: 'PAY-1003',
      shippingCity: 'Chennai',
      createdAt: lastMonthDate(14),
      updatedAt: lastMonthDate(15)
    },
    {
      orderId: 'ORD-1004',
      customerId: 'CUST-1004',
      customerName: 'Meera Krishnan',
      items: [
        { productId: 'P-1005', productName: 'SonicPulse Studio Pro Headphones', quantity: 1, unitPrice: 8999, lineTotal: 8999 },
        { productId: 'P-1001', productName: 'Apex Mechanical Keyboard Pro', quantity: 1, unitPrice: 6499, lineTotal: 6499 }
      ],
      totalAmount: 15498,
      status: 'PENDING',
      paymentStatus: 'FAILED',
      paymentId: 'PAY-1004',
      shippingCity: 'Hyderabad',
      notes: 'Awaiting customer retry after 3DS verification failure.',
      createdAt: lastMonthDate(16),
      updatedAt: lastMonthDate(16)
    },
    {
      orderId: 'ORD-1005',
      customerId: 'CUST-1006',
      customerName: 'Divya Sharma',
      items: [
        { productId: 'P-1009', productName: 'NexusDock 14-in-1 Thunderbolt 4 Hub', quantity: 1, unitPrice: 16999, lineTotal: 16999 },
        { productId: 'P-1003', productName: 'Lumina 27" 4K USB-C Studio Monitor', quantity: 1, unitPrice: 28999, lineTotal: 28999 }
      ],
      totalAmount: 45998,
      status: 'DELIVERED',
      paymentStatus: 'PAID',
      paymentId: 'PAY-1005',
      shippingCity: 'Pune',
      createdAt: lastMonthDate(19),
      updatedAt: lastMonthDate(23)
    },
    {
      orderId: 'ORD-1006',
      customerId: 'CUST-1008',
      customerName: 'Neha Joshi',
      items: [
        { productId: 'P-1008', productName: 'ChronoFit OLED Smartwatch', quantity: 1, unitPrice: 12499, lineTotal: 12499 },
        { productId: 'P-1004', productName: 'TitanSpeed 2TB NVMe Gen4 SSD', quantity: 1, unitPrice: 11499, lineTotal: 11499 }
      ],
      totalAmount: 23998,
      status: 'DELIVERED',
      paymentStatus: 'PAID',
      paymentId: 'PAY-1006',
      shippingCity: 'Ahmedabad',
      createdAt: lastMonthDate(21),
      updatedAt: lastMonthDate(25)
    },
    {
      orderId: 'ORD-1007',
      customerId: 'CUST-1001',
      customerName: 'Vikramaditya Singh',
      items: [
        { productId: 'P-1006', productName: 'SonicPulse AirMax ANC Headphones', quantity: 2, unitPrice: 14999, lineTotal: 29998 }
      ],
      totalAmount: 29998,
      status: 'PENDING',
      paymentStatus: 'FAILED',
      paymentId: 'PAY-1007',
      shippingCity: 'Bengaluru',
      notes: 'UPI mandate expired before settlement.',
      createdAt: lastMonthDate(24),
      updatedAt: lastMonthDate(24)
    },
    {
      orderId: 'ORD-1008',
      customerId: 'CUST-1005',
      customerName: 'Siddharth Malhotra',
      items: [
        { productId: 'P-1007', productName: 'HyperWave 7.1 Wireless Gaming Headphones', quantity: 1, unitPrice: 5499, lineTotal: 5499 },
        { productId: 'P-1002', productName: 'Vortex Ultra-Light Gaming Mouse', quantity: 1, unitPrice: 3999, lineTotal: 3999 }
      ],
      totalAmount: 9498,
      status: 'PENDING',
      paymentStatus: 'PAID',
      paymentId: 'PAY-1008',
      shippingCity: 'New Delhi',
      notes: 'Held at regional hub for address confirmation (>7 days pending).',
      createdAt: daysAgo(12),
      updatedAt: daysAgo(12)
    },
    {
      orderId: 'ORD-1009',
      customerId: 'CUST-1002',
      customerName: 'Ananya Deshmukh',
      items: [
        { productId: 'P-1001', productName: 'Apex Mechanical Keyboard Pro', quantity: 1, unitPrice: 6499, lineTotal: 6499 },
        { productId: 'P-1005', productName: 'SonicPulse Studio Pro Headphones', quantity: 1, unitPrice: 8999, lineTotal: 8999 }
      ],
      totalAmount: 15498,
      status: 'PENDING',
      paymentStatus: 'PAID',
      paymentId: 'PAY-1009',
      shippingCity: 'Mumbai',
      notes: 'Warehouse packing queue delay (>7 days pending).',
      createdAt: daysAgo(9),
      updatedAt: daysAgo(9)
    },
    {
      orderId: 'ORD-1010',
      customerId: 'CUST-1007',
      customerName: 'Arjun Kapoor',
      items: [
        { productId: 'P-1007', productName: 'HyperWave 7.1 Wireless Gaming Headphones', quantity: 1, unitPrice: 5499, lineTotal: 5499 }
      ],
      totalAmount: 5499,
      status: 'PROCESSING',
      paymentStatus: 'PAID',
      paymentId: 'PAY-1010',
      shippingCity: 'Gurugram',
      createdAt: daysAgo(2),
      updatedAt: daysAgo(1)
    },
    {
      orderId: 'ORD-1011',
      customerId: 'CUST-1006',
      customerName: 'Divya Sharma',
      items: [
        { productId: 'P-1002', productName: 'Vortex Ultra-Light Gaming Mouse', quantity: 1, unitPrice: 3999, lineTotal: 3999 }
      ],
      totalAmount: 3999,
      status: 'DELIVERED',
      paymentStatus: 'PAID',
      paymentId: 'PAY-1011',
      shippingCity: 'Pune',
      createdAt: twoMonthsAgoDate(18),
      updatedAt: twoMonthsAgoDate(21)
    }
  ];

  await Order.insertMany(orders);

  const payments = [
    {
      paymentId: 'PAY-1001',
      orderId: 'ORD-1001',
      customerId: 'CUST-1001',
      customerName: 'Vikramaditya Singh',
      amount: 35498,
      currency: 'INR',
      method: 'CARD',
      gateway: 'Razorpay',
      status: 'CAPTURED',
      retryCount: 0,
      createdAt: lastMonthDate(4),
      updatedAt: lastMonthDate(4)
    },
    {
      paymentId: 'PAY-1002',
      orderId: 'ORD-1002',
      customerId: 'CUST-1002',
      customerName: 'Ananya Deshmukh',
      amount: 18998,
      currency: 'INR',
      method: 'UPI',
      gateway: 'Razorpay',
      status: 'CAPTURED',
      retryCount: 0,
      createdAt: lastMonthDate(8),
      updatedAt: lastMonthDate(8)
    },
    {
      paymentId: 'PAY-1003',
      orderId: 'ORD-1003',
      customerId: 'CUST-1003',
      customerName: 'Karthik Subramanian',
      amount: 26498,
      currency: 'INR',
      method: 'NETBANKING',
      gateway: 'PayU',
      status: 'CAPTURED',
      retryCount: 0,
      createdAt: lastMonthDate(14),
      updatedAt: lastMonthDate(14)
    },
    {
      paymentId: 'PAY-1004',
      orderId: 'ORD-1004',
      customerId: 'CUST-1004',
      customerName: 'Meera Krishnan',
      amount: 15498,
      currency: 'INR',
      method: 'CARD',
      gateway: 'Razorpay',
      status: 'FAILED',
      failureCode: 'CARD_3DS_DECLINED',
      failureReason:
        '3D Secure authentication timed out at issuing bank ACS (HDFC Bank) and exceeded the 120s OTP verification window.',
      gatewayTrace: 'rzp_err_3ds_timeout_9914 | acs_resp=N | bank_ref=HDFC-ACS-504',
      retryCount: 2,
      createdAt: lastMonthDate(16),
      updatedAt: lastMonthDate(16)
    },
    {
      paymentId: 'PAY-1005',
      orderId: 'ORD-1005',
      customerId: 'CUST-1006',
      customerName: 'Divya Sharma',
      amount: 45998,
      currency: 'INR',
      method: 'CARD',
      gateway: 'Stripe',
      status: 'CAPTURED',
      retryCount: 0,
      createdAt: lastMonthDate(19),
      updatedAt: lastMonthDate(19)
    },
    {
      paymentId: 'PAY-1006',
      orderId: 'ORD-1006',
      customerId: 'CUST-1008',
      customerName: 'Neha Joshi',
      amount: 23998,
      currency: 'INR',
      method: 'UPI',
      gateway: 'Razorpay',
      status: 'CAPTURED',
      retryCount: 0,
      createdAt: lastMonthDate(21),
      updatedAt: lastMonthDate(21)
    },
    {
      paymentId: 'PAY-1007',
      orderId: 'ORD-1007',
      customerId: 'CUST-1001',
      customerName: 'Vikramaditya Singh',
      amount: 29998,
      currency: 'INR',
      method: 'UPI',
      gateway: 'PayU',
      status: 'FAILED',
      failureCode: 'UPI_VPA_EXPIRED',
      failureReason: 'UPI collect request expired before customer approval on PSP app.',
      gatewayTrace: 'payu_upi_exp_4402 | npci_code=ZM',
      retryCount: 1,
      createdAt: lastMonthDate(24),
      updatedAt: lastMonthDate(24)
    },
    {
      paymentId: 'PAY-1008',
      orderId: 'ORD-1008',
      customerId: 'CUST-1005',
      customerName: 'Siddharth Malhotra',
      amount: 9498,
      currency: 'INR',
      method: 'WALLET',
      gateway: 'Razorpay',
      status: 'CAPTURED',
      retryCount: 0,
      createdAt: daysAgo(12),
      updatedAt: daysAgo(12)
    },
    {
      paymentId: 'PAY-1009',
      orderId: 'ORD-1009',
      customerId: 'CUST-1002',
      customerName: 'Ananya Deshmukh',
      amount: 15498,
      currency: 'INR',
      method: 'CARD',
      gateway: 'Stripe',
      status: 'CAPTURED',
      retryCount: 0,
      createdAt: daysAgo(9),
      updatedAt: daysAgo(9)
    },
    {
      paymentId: 'PAY-1010',
      orderId: 'ORD-1010',
      customerId: 'CUST-1007',
      customerName: 'Arjun Kapoor',
      amount: 5499,
      currency: 'INR',
      method: 'UPI',
      gateway: 'Razorpay',
      status: 'CAPTURED',
      retryCount: 0,
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2)
    },
    {
      paymentId: 'PAY-1011',
      orderId: 'ORD-1011',
      customerId: 'CUST-1006',
      customerName: 'Divya Sharma',
      amount: 3999,
      currency: 'INR',
      method: 'CARD',
      gateway: 'Razorpay',
      status: 'CAPTURED',
      retryCount: 0,
      createdAt: twoMonthsAgoDate(18),
      updatedAt: twoMonthsAgoDate(18)
    }
  ];

  await Payment.insertMany(payments);

  await AuditLog.create({
    auditId: 'AUD-SEED-001',
    workflowId: null,
    actorId: 'SYSTEM',
    actorEmail: 'system@webintentos.io',
    actorRole: 'ADMIN',
    actionId: 'system.seed',
    resourceType: 'Database',
    resourceId: 'webintentos',
    status: 'VERIFIED',
    beforeState: null,
    afterState: { products: products.length, customers: customers.length, orders: orders.length, payments: payments.length },
    verificationPassed: true,
    ipAddress: '127.0.0.1',
    message: 'Initialized WebIntentOS operational dataset with 10 products, 8 customers, 11 orders, and 11 payments.',
    timestamp: new Date()
  });

  await Integration.insertMany([
    {
      name: 'Shopify API',
      description: 'Direct REST API integration with Shopify for product, order, and customer management',
      applicationName: 'Shopify',
      applicationVersion: '2024-01',
      method: 'api',
      capabilities: ['read', 'write', 'execute', 'batch_read', 'batch_write', 'verify', 'discover'],
      credentials: {
        type: 'api_key',
        apiKey: 'shpat_demo_key_placeholder',
      },
      baseUrl: 'https://demo-shop.myshopify.com/admin/api/2024-01',
      timeoutMs: 30000,
      healthCheckPath: '/shop.json',
      metadata: { shopDomain: 'demo-shop.myshopify.com' },
      enabled: true,
      createdBy: 'USR-1001',
      updatedBy: 'USR-1001',
    },
    {
      name: 'Internal ERP Database',
      description: 'Direct authorized MongoDB connection to internal ERP system',
      applicationName: 'Internal ERP',
      applicationVersion: '3.2',
      method: 'database',
      capabilities: ['read', 'write', 'execute', 'batch_read', 'batch_write', 'verify', 'discover'],
      credentials: {
        type: 'database',
        databaseUri: 'mongodb://localhost:27017',
        databaseName: 'erp_production',
      },
      timeoutMs: 15000,
      metadata: { connectionPoolSize: 10 },
      enabled: true,
      createdBy: 'USR-1001',
      updatedBy: 'USR-1001',
    },
    {
      name: 'Inventory CSV Export',
      description: 'Scheduled CSV file export from warehouse management system',
      applicationName: 'Warehouse WMS',
      applicationVersion: '2.1',
      method: 'csv_excel',
      capabilities: ['read', 'batch_read', 'verify'],
      credentials: { type: 'none' },
      metadata: { filePath: './generated_reports/inventory_export.csv', format: 'csv', schedule: '0 2 * * *' },
      enabled: true,
      createdBy: 'USR-1001',
      updatedBy: 'USR-1001',
    },
    {
      name: 'Desktop Automation Agent',
      description: 'Windows UI Automation connector for legacy desktop applications',
      applicationName: 'Legacy POS System',
      applicationVersion: '1.0',
      method: 'desktop_ui_automation',
      capabilities: ['read', 'write', 'execute', 'verify'],
      credentials: { type: 'none' },
      metadata: { agentId: 'AGENT-001', executableName: 'pos.exe', windowTitles: ['Point of Sale - *'] },
      enabled: false,
      createdBy: 'USR-1001',
      updatedBy: 'USR-1001',
    },
  ]);

  await DesktopAgent.insertMany([
    {
      agentId: 'AGENT-001',
      deviceId: 'DESKTOP-WORKSTATION-01',
      deviceName: 'Warehouse Workstation 1',
      os: 'Windows 11 Pro',
      osVersion: '10.0.22631',
      agentVersion: '1.0.0',
      status: 'offline',
      lastHeartbeat: new Date(Date.now() - 3600000),
      connectedIntegrations: [],
      detectedApplications: [],
      capabilities: { uiAutomation: true, accessibility: true, ocr: true, computerVision: false, screenshot: true },
      resourceUsage: { cpuPercent: 2, memoryMb: 145, diskMb: 520 },
      registeredAt: new Date('2024-01-15'),
    },
    {
      agentId: 'AGENT-002',
      deviceId: 'LAPTOP-MANAGER-02',
      deviceName: 'Manager Laptop',
      os: 'Windows 11 Pro',
      osVersion: '10.0.22631',
      agentVersion: '1.0.0',
      status: 'online',
      lastHeartbeat: new Date(),
      connectedIntegrations: [],
      detectedApplications: [],
      capabilities: { uiAutomation: true, accessibility: true, ocr: false, computerVision: false, screenshot: true },
      resourceUsage: { cpuPercent: 5, memoryMb: 230, diskMb: 890 },
      registeredAt: new Date('2024-01-20'),
    },
  ]);

  return {
    seeded: true,
    counts: {
      users: 4,
      products: products.length,
      customers: customers.length,
      orders: orders.length,
      payments: payments.length,
      integrations: 4,
      agents: 2,
    }
  };
}
