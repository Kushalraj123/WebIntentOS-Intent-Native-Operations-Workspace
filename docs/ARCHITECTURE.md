# WebIntentOS Architecture & Database Schema

## 1. System Architecture

```mermaid
flowchart TD
    User["User (Traditional UI or AI Command Center)"] -->|"REST + JWT"| API["Express API Gateway (Helmet, Rate Limit, Auth)"]
    API -->|"Traditional Navigation"| ModRoutes["14 Module REST Routes"]
    API -->|"Natural Language Goal"| Intent["AI Intent Engine (LLM / Deterministic Demo)"]
    Intent -->|"Validated JSON Goal + Capabilities"| Planner["Shortest-Valid-Workflow Planner (Capability DAG)"]
    Planner -->|"Permission-Aware Plan"| RBAC["RBAC & Approval Gate"]
    RBAC -->|"BLOCKED"| Audit["Immutable AuditLog"]
    RBAC -->|"AUTHORIZED"| Exec["Workflow Executor & Recovery Engine"]
    Exec -->|"Ambiguity Detected"| Clarify["WAITING_FOR_INPUT -> User Selection"]
    Clarify --> Exec
    Exec -->|"Run Actions"| Registry["Governed Action Registry"]
    Registry -->|"Read/Write"| DB["MongoDB (Mongoose Models)"]
    Exec -->|"Re-read & Verify"| Verify["Before/After State Verification"]
    Verify --> Audit
    Verify --> Session["User-Isolated SessionContext"]
    ModRoutes --> DB
    ModRoutes --> Audit
```

## 2. Database Schema (MongoDB / Mongoose)

- **Users** (`userId`, `name`, `email`, `passwordHash`, `role`, `department`, `isActive`, `lastLoginAt`)
- **Products** (`productId`, `sku`, `name`, `category`, `brand`, `price`, `costPrice`, `stock`, `reorderLevel`, `totalSalesUnits`, `totalRevenue`, `rating`, `status`, `tags`)
- **Customers** (`customerId`, `name`, `email`, `phone`, `city`, `tier`, `totalOrders`, `totalSpent`, `lastPurchaseAt`)
- **Orders** (`orderId`, `customerId`, `customerName`, `items[]`, `totalAmount`, `status`, `paymentStatus`, `paymentId`, `shippingCity`, `createdAt`)
- **Payments** (`paymentId`, `orderId`, `customerId`, `customerName`, `amount`, `currency`, `method`, `gateway`, `status`, `failureCode`, `failureReason`, `gatewayTrace`, `retryCount`)
- **Reports** (`reportId`, `title`, `type`, `format`, `fileName`, `filePath`, `rowCount`, `summary`, `dateRange`, `createdBy`)
- **WorkflowRuns** (`workflowId`, `sessionId`, `userId`, `userRole`, `originalRequest`, `intentMode`, `interpretedIntent`, `plannerReport`, `status`, `nodes[]`, `clarification`, `approval`, `finalResult`, `idempotencyKey`, `totalDurationMs`)
- **AuditLogs** (`auditId`, `workflowId`, `actorId`, `actorEmail`, `actorRole`, `actionId`, `resourceType`, `resourceId`, `status`, `beforeState`, `afterState`, `verificationPassed`, `idempotencyKey`, `ipAddress`, `message`, `timestamp`)
- **SessionContexts** (`{ userId, sessionId }`, `lastEntityType`, `lastRecords`, `lastWorkflowId`, `history[]`)
- **AppSettings** (`key`, `costWeights`, `requireApprovalForHighRisk`, `aiProviderMode`, `rateLimitPerMinute`)
