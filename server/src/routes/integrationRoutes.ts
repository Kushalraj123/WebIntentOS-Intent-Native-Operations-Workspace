import { Router } from 'express';
import { z } from 'zod';
import { Integration } from '../models/Integration.js';
import { DesktopAgent, ApplicationProfile, AutomationTask } from '../models/DesktopAgent.js';
import { AuditLog } from '../models/AuditLog.js';
import { authenticate, requirePermissions, AuthActor } from '../security/authMiddleware.js';
import { recordAuditLog } from '../security/auditService.js';
import { integrationRouter } from '../integration/integrationRouter.js';
import { IntegrationConfig, IntegrationMethod, IntegrationCapability } from '../integration/types.js';
import { performanceMonitor } from '../integration/performanceMonitor.js';

export const integrationRouterApi = Router();

const CreateIntegrationSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().min(1).max(500),
  applicationName: z.string().min(1).max(100),
  applicationVersion: z.string().optional(),
  method: z.enum(['api', 'oauth', 'webhook', 'database', 'browser_automation', 'desktop_ui_automation', 'accessibility_automation', 'ocr_computer_vision', 'csv_excel', 'human_assisted']),
  capabilities: z.array(z.enum(['read', 'write', 'execute', 'batch_read', 'batch_write', 'subscribe', 'verify', 'discover'])).min(1),
  credentials: z.object({
    type: z.enum(['api_key', 'oauth_token', 'basic_auth', 'database', 'windows_credential', 'none']),
    apiKey: z.string().optional(),
    oauthToken: z.string().optional(),
    oauthRefreshToken: z.string().optional(),
    clientId: z.string().optional(),
    clientSecret: z.string().optional(),
    username: z.string().optional(),
    password: z.string().optional(),
    databaseUri: z.string().optional(),
    databaseName: z.string().optional(),
    windowsCredential: z.object({
      username: z.string(),
      domain: z.string().optional(),
      encryptedPassword: z.string(),
    }).optional(),
  }),
  endpoint: z.string().url().optional().or(z.literal('')),
  baseUrl: z.string().url().optional().or(z.literal('')),
  timeoutMs: z.number().positive().max(300000).default(30000),
  retryPolicy: z.object({
    maxRetries: z.number().int().min(0).max(10).default(3),
    backoffMs: z.number().int().positive().default(1000),
    retryableErrors: z.array(z.string()).default([]),
  }).default({}),
  rateLimit: z.object({
    requestsPerWindow: z.number().int().positive(),
    windowMs: z.number().int().positive(),
  }).optional(),
  healthCheckPath: z.string().optional(),
  metadata: z.record(z.unknown()).default({}),
});

const UpdateIntegrationSchema = CreateIntegrationSchema.partial();

integrationRouterApi.use(authenticate);

integrationRouterApi.get('/', requirePermissions('integrations:read'), async (req, res) => {
  const { enabled, method, applicationName, page = '1', limit = '20' } = req.query;
  const filter: Record<string, unknown> = {};
  if (enabled !== undefined) filter.enabled = enabled === 'true';
  if (method) filter.method = method;
  if (applicationName) filter.applicationName = applicationName;

  const skip = (Number(page) - 1) * Number(limit);
  const integrations = await Integration.find(filter)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(Number(limit))
    .populate('createdBy', 'name email')
    .populate('updatedBy', 'name email')
    .lean();

  const total = await Integration.countDocuments(filter);

  res.json({
    integrations,
    pagination: { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / Number(limit)) },
  });
});

integrationRouterApi.get('/methods', requirePermissions('integrations:read'), (_req, res) => {
  const methods: Array<{ value: IntegrationMethod; label: string; description: string; requiresLocalAgent: boolean }> = [
    { value: 'api', label: 'Direct API', description: 'REST/GraphQL API integration', requiresLocalAgent: false },
    { value: 'oauth', label: 'OAuth Connector', description: 'OAuth 2.0 authorized integration', requiresLocalAgent: false },
    { value: 'webhook', label: 'Webhook', description: 'Event-driven webhook integration', requiresLocalAgent: false },
    { value: 'database', label: 'Database Access', description: 'Direct authorized database connection', requiresLocalAgent: false },
    { value: 'browser_automation', label: 'Browser Automation', description: 'Puppeteer/Playwright browser automation', requiresLocalAgent: true },
    { value: 'desktop_ui_automation', label: 'Desktop UI Automation', description: 'Windows UI Automation (UIA)', requiresLocalAgent: true },
    { value: 'accessibility_automation', label: 'Accessibility Automation', description: 'Windows Accessibility (MSAA/UIA)', requiresLocalAgent: true },
    { value: 'ocr_computer_vision', label: 'OCR & Computer Vision', description: 'Tesseract OCR + OpenCV vision', requiresLocalAgent: true },
    { value: 'csv_excel', label: 'CSV/Excel Import/Export', description: 'File-based data exchange', requiresLocalAgent: false },
    { value: 'human_assisted', label: 'Human-Assisted', description: 'Manual fallback with guided steps', requiresLocalAgent: false },
  ];
  res.json({ methods });
});

integrationRouterApi.get('/capabilities', requirePermissions('integrations:read'), (_req, res) => {
  const capabilities: Array<{ value: IntegrationCapability; label: string; description: string }> = [
    { value: 'read', label: 'Read Data', description: 'Retrieve data from the application' },
    { value: 'write', label: 'Write Data', description: 'Create or modify data in the application' },
    { value: 'execute', label: 'Execute Actions', description: 'Trigger actions or workflows' },
    { value: 'batch_read', label: 'Batch Read', description: 'Efficient bulk data retrieval' },
    { value: 'batch_write', label: 'Batch Write', description: 'Efficient bulk data modification' },
    { value: 'subscribe', label: 'Subscribe/Events', description: 'Receive real-time notifications' },
    { value: 'verify', label: 'Verify State', description: 'Confirm action results' },
    { value: 'discover', label: 'Discover Capabilities', description: 'Auto-detect available operations' },
  ];
  res.json({ capabilities });
});

integrationRouterApi.get('/:id', requirePermissions('integrations:read'), async (req, res) => {
  const integration = await Integration.findById(req.params.id)
    .populate('createdBy', 'name email')
    .populate('updatedBy', 'name email')
    .lean();

  if (!integration) {
    res.status(404).json({ error: 'Integration not found' });
    return;
  }

  res.json({ integration });
});

integrationRouterApi.post('/', requirePermissions('integrations:write'), async (req, res) => {
  const parsed = CreateIntegrationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid integration data', details: parsed.error.flatten() });
    return;
  }

  const actor = req.actor!;
  const integration = await Integration.create({
    ...parsed.data,
    createdBy: actor.userId,
    updatedBy: actor.userId,
  });

  const config: IntegrationConfig = {
    id: integration._id.toString(),
    name: integration.name,
    applicationName: integration.applicationName,
    applicationVersion: integration.applicationVersion,
    method: integration.method,
    capabilities: integration.capabilities,
    credentials: integration.credentials,
    endpoint: integration.endpoint,
    baseUrl: integration.baseUrl,
    timeoutMs: integration.timeoutMs,
    retryPolicy: integration.retryPolicy,
    rateLimit: integration.rateLimit,
    healthCheckPath: integration.healthCheckPath,
    metadata: integration.metadata,
    enabled: integration.enabled,
    createdAt: integration.createdAt,
    updatedAt: integration.updatedAt,
  };

  integrationRouter.registerIntegration(config);

  await recordAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    actionId: 'integration.create',
    resourceType: 'Integration',
    resourceId: integration._id.toString(),
    status: 'SUCCESS',
    ipAddress: actor.ipAddress,
    message: `Created integration "${integration.name}" (${integration.method}) for ${integration.applicationName}`,
  });

  res.status(201).json({ integration });
});

integrationRouterApi.patch('/:id', requirePermissions('integrations:write'), async (req, res) => {
  const parsed = UpdateIntegrationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid integration data', details: parsed.error.flatten() });
    return;
  }

  const actor = req.actor!;
  const integration = await Integration.findByIdAndUpdate(
    req.params.id,
    { ...parsed.data, updatedBy: actor.userId },
    { new: true, runValidators: true }
  ).lean();

  if (!integration) {
    res.status(404).json({ error: 'Integration not found' });
    return;
  }

  const config: IntegrationConfig = {
    id: integration._id.toString(),
    name: integration.name,
    applicationName: integration.applicationName,
    applicationVersion: integration.applicationVersion,
    method: integration.method,
    capabilities: integration.capabilities,
    credentials: integration.credentials,
    endpoint: integration.endpoint,
    baseUrl: integration.baseUrl,
    timeoutMs: integration.timeoutMs,
    retryPolicy: integration.retryPolicy,
    rateLimit: integration.rateLimit,
    healthCheckPath: integration.healthCheckPath,
    metadata: integration.metadata,
    enabled: integration.enabled,
    createdAt: integration.createdAt,
    updatedAt: integration.updatedAt,
  };

  integrationRouter.unregisterIntegration(config.id);
  integrationRouter.registerIntegration(config);

  await recordAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    actionId: 'integration.update',
    resourceType: 'Integration',
    resourceId: integration._id.toString(),
    status: 'SUCCESS',
    ipAddress: actor.ipAddress,
    message: `Updated integration "${integration.name}"`,
  });

  res.json({ integration });
});

integrationRouterApi.delete('/:id', requirePermissions('integrations:write'), async (req, res) => {
  const actor = req.actor!;
  const integration = await Integration.findByIdAndDelete(req.params.id).lean();

  if (!integration) {
    res.status(404).json({ error: 'Integration not found' });
    return;
  }

  integrationRouter.unregisterIntegration(integration._id.toString());

  await recordAuditLog({
    actorId: actor.userId,
    actorEmail: actor.email,
    actorRole: actor.role,
    actionId: 'integration.delete',
    resourceType: 'Integration',
    resourceId: integration._id.toString(),
    status: 'SUCCESS',
    ipAddress: actor.ipAddress,
    message: `Deleted integration "${integration.name}"`,
  });

  res.json({ success: true });
});

integrationRouterApi.post('/:id/test', requirePermissions('integrations:write'), async (req, res) => {
  const integration = await Integration.findById(req.params.id).lean();
  if (!integration) {
    res.status(404).json({ error: 'Integration not found' });
    return;
  }

  const adapter = integrationRouter['adapters']?.get(integration._id.toString());
  if (!adapter) {
    res.status(400).json({ error: 'No adapter available for this integration' });
    return;
  }

  const result = await adapter.testConnection();

  await Integration.findByIdAndUpdate(req.params.id, {
    healthStatus: result.success ? 'healthy' : 'unhealthy',
    lastHealthCheck: new Date(),
  });

  await recordAuditLog({
    actorId: req.actor!.userId,
    actorEmail: req.actor!.email,
    actorRole: req.actor!.role,
    actionId: 'integration.test',
    resourceType: 'Integration',
    resourceId: integration._id.toString(),
    status: result.success ? 'SUCCESS' : 'FAILED',
    ipAddress: req.actor!.ipAddress,
    message: `Connection test ${result.success ? 'passed' : 'failed'}: ${result.error || 'unknown error'}`,
  });

  res.json({ success: result.success, error: result.error, details: result.details });
});

integrationRouterApi.post('/:id/health', requirePermissions('integrations:read'), async (req, res) => {
  const integration = await Integration.findById(req.params.id).lean();
  if (!integration) {
    res.status(404).json({ error: 'Integration not found' });
    return;
  }

  const health = await integrationRouter.getHealthStatus(integration._id.toString());

  await Integration.findByIdAndUpdate(req.params.id, {
    healthStatus: health.status,
    lastHealthCheck: health.lastCheck,
  });

  res.json({ health });
});

integrationRouterApi.post('/select', requirePermissions('integrations:read'), async (req, res) => {
  const { requiredCapabilities, preferredMethods, excludeMethods, requiredApplication } = req.body;

  if (!requiredCapabilities || !Array.isArray(requiredCapabilities) || requiredCapabilities.length === 0) {
    res.status(400).json({ error: 'requiredCapabilities array is required' });
    return;
  }

  const decision = await integrationRouter.selectBestIntegration({
    requiredCapabilities,
    actor: req.actor!,
    preferredMethods,
    excludeMethods,
    requiredApplication,
  });

  res.json({ decision });
});

integrationRouterApi.get('/router/stats', requirePermissions('integrations:read'), (_req, res) => {
  const integrations = integrationRouter.listIntegrations();
  const stats = {
    total: integrations.length,
    byMethod: {} as Record<string, number>,
    byStatus: {} as Record<string, number>,
    enabled: integrations.filter(i => i.enabled).length,
    healthy: 0, // health status not in IntegrationConfig
  };

  for (const i of integrations) {
    stats.byMethod[i.method] = (stats.byMethod[i.method] || 0) + 1;
  }

  res.json({ stats });
});

integrationRouterApi.get('/agents', requirePermissions('agents:read'), async (_req, res) => {
  const agents = await DesktopAgent.find().sort({ lastHeartbeat: -1 }).lean();
  res.json({ agents });
});

integrationRouterApi.get('/agents/:agentId', requirePermissions('agents:read'), async (req, res) => {
  const agent = await DesktopAgent.findOne({ agentId: req.params.agentId })
    .populate('detectedApplications')
    .lean();

  if (!agent) {
    res.status(404).json({ error: 'Agent not found' });
    return;
  }

  res.json({ agent });
});

integrationRouterApi.post('/agents/heartbeat', async (req, res) => {
  const { agentId, deviceId, deviceName, os, osVersion, agentVersion, capabilities, resourceUsage, detectedApplications } = req.body;

  if (!agentId || !deviceId) {
    res.status(400).json({ error: 'agentId and deviceId are required' });
    return;
  }

  let agent = await DesktopAgent.findOne({ agentId });

  if (!agent) {
    agent = await DesktopAgent.create({
      agentId,
      deviceId,
      deviceName,
      os,
      osVersion,
      agentVersion,
      capabilities: capabilities || { uiAutomation: true, accessibility: true, ocr: false, computerVision: false, screenshot: true },
      resourceUsage: resourceUsage || { cpuPercent: 0, memoryMb: 0, diskMb: 0 },
      status: 'online',
      lastHeartbeat: new Date(),
      registeredAt: new Date(),
    });
  } else {
    agent.status = 'online';
    agent.lastHeartbeat = new Date();
    agent.lastSeenAt = new Date();
    agent.resourceUsage = resourceUsage || agent.resourceUsage;
    if (capabilities) agent.capabilities = { ...agent.capabilities, ...capabilities };
    await agent.save();
  }

  if (detectedApplications && Array.isArray(detectedApplications)) {
    for (const app of detectedApplications) {
      let profile = await ApplicationProfile.findOne({ name: app.name, detectedByAgentId: agentId });
      if (!profile) {
        profile = await ApplicationProfile.create({
          name: app.name,
          displayName: app.displayName || app.name,
          category: app.category || 'unknown',
          version: app.version,
          installedPath: app.installedPath,
          executableName: app.executableName,
          windowTitles: app.windowTitles || [],
          supportedMethods: app.supportedMethods || [],
          knownCapabilities: app.knownCapabilities || [],
          detectedByAgentId: agentId,
        });
      } else {
        profile.lastDetected = new Date();
        profile.isActive = true;
        profile.version = app.version || profile.version;
        profile.windowTitles = app.windowTitles || profile.windowTitles;
        profile.supportedMethods = app.supportedMethods || profile.supportedMethods;
        if (app.knownCapabilities) profile.knownCapabilities = app.knownCapabilities;
        await profile.save();
      }

      if (!agent.detectedApplications.includes(profile._id)) {
        agent.detectedApplications.push(profile._id);
      }
    }
    await agent.save();
  }

  res.json({ agent: agent.toObject() });
});

integrationRouterApi.post('/agents/:agentId/tasks', requirePermissions('agents:write'), async (req, res) => {
  const { workflowId, actionId, integrationId, input, targetApplicationId, priority, timeoutMs, retryPolicy, verificationRequired } = req.body;

  const agent = await DesktopAgent.findOne({ agentId: req.params.agentId });
  if (!agent) {
    res.status(404).json({ error: 'Agent not found' });
    return;
  }

  if (agent.status !== 'online') {
    res.status(400).json({ error: `Agent is ${agent.status}, cannot assign task` });
    return;
  }

  const task = await AutomationTask.create({
    taskId: `TASK-${Date.now().toString(36).toUpperCase()}`,
    workflowId,
    actionId,
    integrationId,
    input,
    targetApplication: targetApplicationId,
    priority: priority || 'normal',
    timeoutMs: timeoutMs || 60000,
    retryPolicy: retryPolicy || { maxRetries: 2, backoffMs: 2000 },
    verificationRequired: verificationRequired !== false,
    assignedAgentId: agent.agentId,
    status: 'assigned',
    assignedAt: new Date(),
  });

  agent.status = 'busy';
  agent.currentTask = { workflowId, actionId, startedAt: new Date(), progress: 0 };
  await agent.save();

  res.status(201).json({ task });
});

integrationRouterApi.get('/tasks', requirePermissions('agents:read'), async (req, res) => {
  const { status, agentId, workflowId, page = '1', limit = '20' } = req.query;
  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  if (agentId) filter.assignedAgentId = agentId;
  if (workflowId) filter.workflowId = workflowId;

  const skip = (Number(page) - 1) * Number(limit);
  const tasks = await AutomationTask.find(filter)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(Number(limit))
    .populate('targetApplication')
    .lean();

  const total = await AutomationTask.countDocuments(filter);

  res.json({ tasks, pagination: { page: Number(page), limit: Number(limit), total, pages: Math.ceil(total / Number(limit)) } });
});

integrationRouterApi.post('/tasks/:taskId/complete', async (req, res) => {
  const { result, error } = req.body;

  const task = await AutomationTask.findOneAndUpdate(
    { taskId: req.params.taskId },
    {
      status: error ? 'failed' : 'completed',
      result: result || undefined,
      error: error || undefined,
      completedAt: new Date(),
    },
    { new: true }
  ).lean();

  if (!task) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  if (task.assignedAgentId) {
    const agent = await DesktopAgent.findOne({ agentId: task.assignedAgentId });
    if (agent) {
      agent.status = 'online';
      agent.currentTask = undefined;
      await agent.save();
    }
  }

  res.json({ task });
});

integrationRouterApi.post('/tasks/:taskId/progress', async (req, res) => {
  const { progress } = req.body;

  const task = await AutomationTask.findOneAndUpdate(
    { taskId: req.params.taskId },
    { $set: { 'result.trace.$[].data.progress': progress } },
    { new: true }
  ).lean();

  if (!task) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  if (task.assignedAgentId) {
    const agent = await DesktopAgent.findOne({ agentId: task.assignedAgentId });
    if (agent && agent.currentTask) {
      agent.currentTask.progress = progress;
      await agent.save();
    }
  }

  res.json({ task });
});

// Performance Metrics
integrationRouterApi.get('/performance', requirePermissions('integrations:read'), async (req, res) => {
  const hoursRaw = req.query.hours as string | string[] | undefined;
  let hours: string;
  if (Array.isArray(hoursRaw)) {
    hours = hoursRaw[0];
  } else {
    hours = hoursRaw ?? '1';
  }
  const metrics = performanceMonitor.getSystemOverview(Number(hours));
  res.json(metrics);
});

integrationRouterApi.get('/performance/overview', requirePermissions('integrations:read'), async (req, res) => {
  const hoursRaw = req.query.hours as string | string[] | undefined;
  let hours: string;
  if (Array.isArray(hoursRaw)) {
    hours = hoursRaw[0];
  } else {
    hours = hoursRaw ?? '1';
  }
  const metrics = performanceMonitor.getSystemOverview(Number(hours));
  res.json(metrics);
});

integrationRouterApi.get('/performance/integration/:integrationId', requirePermissions('integrations:read'), async (req, res) => {
  const hoursRaw = req.query.hours as string | string[] | undefined;
  let hours: string = '1';
  if (Array.isArray(hoursRaw)) {
    hours = hoursRaw[0];
  } else if (hoursRaw !== undefined) {
    hours = hoursRaw;
  }
  const integrationId = req.params.integrationId as string;
  if (!integrationId) {
    res.status(400).json({ error: 'integrationId is required' });
    return;
  }
  const metrics = performanceMonitor.getIntegrationSummary(integrationId, Number(hours));
  res.json(metrics);
});

integrationRouterApi.get('/performance/prometheus', requirePermissions('integrations:read'), async (_req, res) => {
  const prometheusMetrics = performanceMonitor.exportPrometheusFormat();
  res.set('Content-Type', 'text/plain');
  res.send(prometheusMetrics);
});

// Error Recovery Events
integrationRouterApi.get('/recovery/events', requirePermissions('integrations:read'), async (req, res) => {
  const { hours = '24', limit = '100', status, category, strategy } = req.query;
  
  // This would query a recovery events collection - for now return mock structure
  // In production, you'd have a RecoveryEvent model
  res.json({ 
    events: [],
    stats: {
      totalEvents: 0,
      byCategory: {},
      byStrategy: {},
      successRate: 0,
      avgAttempts: 0,
      activeRecoveries: 0,
    }
  });
});

integrationRouterApi.get('/recovery/stats', requirePermissions('integrations:read'), async (req, res) => {
  const { hours = '24' } = req.query;
  
  // In production, query actual recovery events
  res.json({
    totalEvents: 0,
    byCategory: {},
    byStrategy: {},
    successRate: 0,
    avgAttempts: 0,
    activeRecoveries: 0,
  });
});

// Audit History
integrationRouterApi.get('/audit', requirePermissions('audit:read'), async (req, res) => {
  const { 
    page = '1', 
    limit = '50', 
    status, 
    action, 
    actor, 
    resource, 
    from, 
    to 
  } = req.query;

  const filter: Record<string, unknown> = {};
  if (status && status !== 'all') filter.status = status;
  if (action && action !== 'all') filter.actionId = action;
  if (actor && actor !== 'all') filter.actorEmail = actor;
  if (resource && resource !== 'all') filter.resourceType = resource;
  if (from) filter.timestamp = { ...(filter.timestamp || {}), $gte: new Date(from as string) };
  if (to) filter.timestamp = { ...(filter.timestamp || {}), $lte: new Date(to as string) };

  const skip = (Number(page) - 1) * Number(limit);
  const logs = await AuditLog.find(filter)
    .sort({ timestamp: -1 })
    .skip(skip)
    .limit(Number(limit))
    .lean();

  const total = await AuditLog.countDocuments(filter);

  res.json({ 
    logs, 
    pagination: { 
      page: Number(page), 
      limit: Number(limit), 
      total, 
      pages: Math.ceil(total / Number(limit)) 
    } 
  });
});

integrationRouterApi.get('/audit/stats', requirePermissions('audit:read'), async (_req, res) => {
  const totalLogs = await AuditLog.countDocuments();
  const byStatus = await AuditLog.aggregate([
    { $group: { _id: '$status', count: { $sum: 1 } } }
  ]);
  const byAction = await AuditLog.aggregate([
    { $group: { _id: '$actionId', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 20 }
  ]);
  const byActor = await AuditLog.aggregate([
    { $group: { _id: '$actorEmail', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 20 }
  ]);
  
  const verifiedCount = await AuditLog.countDocuments({ verificationPassed: true });
  const verificationRate = totalLogs > 0 ? verifiedCount / totalLogs : 0;

  res.json({
    totalLogs,
    byStatus: Object.fromEntries(byStatus.map(s => [s._id, s.count])),
    byAction: Object.fromEntries(byAction.map(a => [a._id, a.count])),
    byActor: Object.fromEntries(byActor.map(a => [a._id, a.count])),
    verificationRate,
  });
});

integrationRouterApi.post('/audit/export', requirePermissions('audit:read'), async (req, res) => {
  const { from, to, status } = req.body;
  
  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  if (from) filter.timestamp = { ...(filter.timestamp || {}), $gte: new Date(from) };
  if (to) filter.timestamp = { ...(filter.timestamp || {}), $lte: new Date(to) };

  const logs = await AuditLog.find(filter).sort({ timestamp: -1 }).lean();
  
  // Convert to CSV
  const headers = ['auditId', 'workflowId', 'actorId', 'actorEmail', 'actorRole', 'actionId', 'resourceType', 'resourceId', 'status', 'verificationPassed', 'ipAddress', 'message', 'timestamp'];
  const rows = logs.map(log => [
    log.auditId,
    log.workflowId || '',
    log.actorId,
    log.actorEmail,
    log.actorRole,
    log.actionId,
    log.resourceType,
    log.resourceId || '',
    log.status,
    (log.verificationPassed ?? false).toString(),
    log.ipAddress,
    `"${log.message.replace(/"/g, '""')}"`,
    log.timestamp,
  ]);
  
  const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="audit-export.csv"');
  res.send(csv);
});

// Workflow Planner Test Endpoint
integrationRouterApi.post('/planner/test', requirePermissions('integrations:read'), async (req, res) => {
  const { request, actorRole } = req.body;
  
  if (!request) {
    res.status(400).json({ error: 'Request is required' });
    return;
  }

  // This would use the planner service
  // For now return a basic structure
  res.json({
    plannerReport: {
      goalCapabilities: [],
      initialCapabilities: [],
      availableActionsConsidered: 0,
      validCandidatesFound: 0,
      selectedWorkflow: null,
      unoptimizedBaseline: null,
      alternativeWorkflows: [],
      actionSavings: null,
      excludedSteps: [],
      validityProof: [],
      permissionSummary: {
        allowed: true,
        blockedActions: []
      }
    }
  });
});