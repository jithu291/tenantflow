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

  if (!membership || !hasPermission(membership.role, "webhook:manage")) {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const body = await req.json();
  const url = String(body.url || "").trim();
  const events = String(body.events || "project.created,member.invited").trim();
  if (!url.startsWith("http")) {
    return NextResponse.json({ error: "Valid HTTP/HTTPS URL is required" }, { status: 400 });
  }

  const id = `wh_${crypto.randomUUID().slice(0, 10)}`;
  const secret = `whsec_${crypto.randomBytes(16).toString("hex")}`;

  db.prepare("INSERT INTO webhook_endpoints (id, url, secret, events, active, workspace_id) VALUES (?, ?, ?, ?, ?, ?)").run(
    id,
    url,
    secret,
    events,
    1,
    workspaceId
  );

  recordAuditLog(workspaceId, session.userId, "WEBHOOK_REGISTERED", `webhook:${id}`, { url, events });

  return NextResponse.json({ id, url, secret, events, active: 1 }, { status: 201 });
}

export async function PUT(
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

  if (!membership || !hasPermission(membership.role, "webhook:manage")) {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const body = await req.json();
  const event = String(body.event || "project.created");
  await dispatchWorkspaceWebhooks(workspaceId, event, {
    triggeredBy: session.email,
    test: true,
  });

  recordAuditLog(workspaceId, session.userId, "WEBHOOK_TEST_DISPATCHED", `event:${event}`);

  return NextResponse.json({ ok: true });
}
