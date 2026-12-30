import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { db, ensureSeeded } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { hasPermission, Role } from "@/lib/rbac";
import { dispatchWorkspaceWebhooks, recordAuditLog } from "@/lib/webhook";

export async function POST(
  req: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  ensureSeeded();
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { workspaceId } = await context.params;
  const membership = db
    .prepare("SELECT role FROM memberships WHERE user_id = ? AND workspace_id = ?")
    .get(session.userId, workspaceId) as { role: Role } | undefined;

  if (!membership || !hasPermission(membership.role, "project:create")) {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const body = await req.json();
  const name = String(body.name || "").trim();
  const description = String(body.description || "").trim();
  if (!name) return NextResponse.json({ error: "Project name is required" }, { status: 400 });

  const id = `prj_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare("INSERT INTO projects (id, name, description, status, workspace_id) VALUES (?, ?, ?, ?, ?)").run(
    id,
    name,
    description || "Workspace project",
    "ACTIVE",
    workspaceId
  );

  recordAuditLog(workspaceId, session.userId, "PROJECT_CREATED", `project:${id}`, { name });
  await dispatchWorkspaceWebhooks(workspaceId, "project.created", { projectId: id, name });

  return NextResponse.json({ id, name, description, status: "ACTIVE" }, { status: 201 });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  ensureSeeded();
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { workspaceId } = await context.params;
  const membership = db
    .prepare("SELECT role FROM memberships WHERE user_id = ? AND workspace_id = ?")
    .get(session.userId, workspaceId) as { role: Role } | undefined;

  if (!membership || !hasPermission(membership.role, "project:delete")) {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId");
  if (!projectId) return NextResponse.json({ error: "projectId is required" }, { status: 400 });

  db.prepare("DELETE FROM projects WHERE id = ? AND workspace_id = ?").run(projectId, workspaceId);
  recordAuditLog(workspaceId, session.userId, "PROJECT_DELETED", `project:${projectId}`);

  return NextResponse.json({ ok: true });
}
