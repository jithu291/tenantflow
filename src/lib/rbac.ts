export type Role = "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";

export type Permission =
  | "workspace:update"
  | "member:invite"
  | "member:role"
  | "project:create"
  | "project:delete"
  | "apikey:manage"
  | "webhook:manage"
  | "audit:read";

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  OWNER: [
    "workspace:update",
    "member:invite",
    "member:role",
    "project:create",
    "project:delete",
    "apikey:manage",
    "webhook:manage",
    "audit:read",
  ],
  ADMIN: [
    "member:invite",
    "project:create",
    "project:delete",
    "apikey:manage",
    "webhook:manage",
    "audit:read",
  ],
  MEMBER: ["project:create", "audit:read"],
  VIEWER: ["audit:read"],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function getPermissionsForRole(role: Role): Permission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}
