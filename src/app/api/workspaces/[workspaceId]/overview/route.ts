import { NextResponse } from "next/server";
import { db, ensureSeeded } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { getPermissionsForRole, Role } from "@/lib/rbac";

export async function GET(
  _req: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  ensureSeeded();
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { workspaceId } = await context.params;
  const membership = db
    .prepare("SELECT role FROM memberships WHERE user_id = ? AND workspace_id = ?")
    .get(session.userId, workspaceId) as { role: Role } | undefined;

  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const projects = db
    .prepare("SELECT * FROM projects WHERE workspace_id = ? ORDER BY created_at DESC")
    .all(workspaceId);

  const members = db
    .prepare(
      `SELECT m.id, m.role, m.created_at, u.id as userId, u.name, u.email
       FROM memberships m
       JOIN users u ON u.id = m.user_id
       WHERE m.workspace_id = ?
       ORDER BY m.created_at ASC`
    )
    .all(workspaceId);

  const apiKeys = db
    .prepare("SELECT id, name, prefix, scopes, last_used_at, created_at FROM api_keys WHERE workspace_id = ? ORDER BY created_at DESC")
    .all(workspaceId);

  const webhooks = db
    .prepare("SELECT id, url, events, active, created_at FROM webhook_endpoints WHERE workspace_id = ? ORDER BY created_at DESC")
    .all(workspaceId);

  const deliveries = db
    .prepare(
      `SELECT d.id, d.event, d.status_code, d.success, d.duration_ms, d.response_body, d.created_at, e.url
       FROM webhook_deliveries d
       JOIN webhook_endpoints e ON e.id = d.endpoint_id
       WHERE e.workspace_id = ?
       ORDER BY d.created_at DESC
       LIMIT 20`
    )
    .all(workspaceId);

  const auditLogs = db
    .prepare(
      `SELECT a.id, a.action, a.resource, a.metadata, a.created_at, u.name as actorName, u.email as actorEmail
       FROM audit_logs a
       JOIN users u ON u.id = a.actor_id
       WHERE a.workspace_id = ?
       ORDER BY a.created_at DESC
       LIMIT 30`
    )
    .all(workspaceId);

  return NextResponse.json({
    role: membership.role,
    permissions: getPermissionsForRole(membership.role),
    projects,
    members,
    apiKeys,
    webhooks,
    deliveries,
    auditLogs,
  });
}
