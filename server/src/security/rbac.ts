import { UserRole } from '../models/User.js';

export type Permission =
  | 'products:read'
  | 'products:write'
  | 'products:compare'
  | 'inventory:read'
  | 'inventory:write'
  | 'customers:read'
  | 'customers:write'
  | 'orders:read'
  | 'orders:write'
  | 'payments:read'
  | 'payments:write'
  | 'payments:investigate'
  | 'analytics:read'
  | 'reports:read'
  | 'reports:write'
  | 'reports:generate'
  | 'reports:export'
  | 'workflows:read'
  | 'workflows:execute'
  | 'workflows:approve'
  | 'audit:read'
  | 'users:read'
  | 'users:write'
  | 'permissions:read'
  | 'settings:read'
  | 'settings:write'
  | 'integrations:read'
  | 'integrations:write'
  | 'integrations:execute'
  | 'agents:read'
  | 'agents:write'
  | 'agents:execute'
  | 'automation:read'
  | 'automation:write'
  | 'automation:execute';

export const ALL_PERMISSIONS: Permission[] = [
  'products:read',
  'products:write',
  'products:compare',
  'inventory:read',
  'inventory:write',
  'customers:read',
  'customers:write',
  'orders:read',
  'orders:write',
  'payments:read',
  'payments:write',
  'payments:investigate',
  'analytics:read',
  'reports:read',
  'reports:write',
  'reports:generate',
  'reports:export',
  'workflows:read',
  'workflows:execute',
  'workflows:approve',
  'audit:read',
  'users:read',
  'users:write',
  'permissions:read',
  'settings:read',
  'settings:write',
  'integrations:read',
  'integrations:write',
  'integrations:execute',
  'agents:read',
  'agents:write',
  'agents:execute',
  'automation:read',
  'automation:write',
  'automation:execute',
];

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  ADMIN: [...ALL_PERMISSIONS],
  MANAGER: [
    'products:read',
    'products:write',
    'products:compare',
    'inventory:read',
    'inventory:write',
    'customers:read',
    'customers:write',
    'orders:read',
    'orders:write',
    'payments:read',
    'payments:investigate',
    'analytics:read',
    'reports:read',
    'reports:generate',
    'reports:export',
    'workflows:read',
    'workflows:execute',
    'workflows:approve',
    'audit:read',
    'users:read',
    'permissions:read',
    'settings:read',
    'integrations:read',
    'integrations:write',
    'integrations:execute',
    'agents:read',
    'agents:write',
    'agents:execute',
    'automation:read',
    'automation:write',
    'automation:execute',
  ],
  ANALYST: [
    'products:read',
    'products:compare',
    'inventory:read',
    'customers:read',
    'orders:read',
    'payments:read',
    'payments:investigate',
    'analytics:read',
    'reports:read',
    'reports:generate',
    'reports:export',
    'workflows:read',
    'workflows:execute',
    'audit:read',
    'permissions:read',
    'integrations:read',
    'agents:read',
    'automation:read',
  ],
  STAFF: [
    'products:read',
    'inventory:read',
    'inventory:write',
    'orders:read',
    'orders:write',
    'workflows:read',
    'workflows:execute',
    'integrations:read',
    'agents:read',
    'automation:read',
    'automation:execute',
  ]
};

export function hasPermissions(role: UserRole, required: Permission[]): { allowed: boolean; missing: Permission[] } {
  const granted = new Set(ROLE_PERMISSIONS[role] || []);
  const missing = required.filter((perm) => !granted.has(perm));
  return {
    allowed: missing.length === 0,
    missing
  };
}

export function getPermissionsForRole(role: UserRole): Permission[] {
  return ROLE_PERMISSIONS[role] || [];
}
