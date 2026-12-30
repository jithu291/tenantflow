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

  if (!membership || !hasPermission(membership.role, "apikey:manage")) {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const body = await req.json();
  const name = String(body.name || "").trim();
  const scopes = String(body.scopes || "projects:read").trim();
  if (!name) return NextResponse.json({ error: "Key name is required" }, { status: 400 });

  const rawSecret = `tf_live_${crypto.randomBytes(18).toString("hex")}`;
  const prefix = rawSecret.slice(0, 12);
  const keyHash = crypto.createHash("sha256").update(rawSecret).digest("hex");
  const id = `key_${crypto.randomUUID().slice(0, 10)}`;

  db.prepare("INSERT INTO api_keys (id, name, prefix, key_hash, scopes, workspace_id) VALUES (?, ?, ?, ?, ?, ?)").run(
    id,
    name,
    prefix,
    keyHash,
    scopes,
    workspaceId
  );

  recordAuditLog(workspaceId, session.userId, "API_KEY_CREATED", `apikey:${prefix}`, { name, scopes });
  await dispatchWorkspaceWebhooks(workspaceId, "apikey.created", { keyId: id, name, prefix });

  return NextResponse.json({ id, name, prefix, scopes, rawSecret }, { status: 201 });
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

  if (!membership || !hasPermission(membership.role, "apikey:manage")) {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const keyId = searchParams.get("keyId");
  if (!keyId) return NextResponse.json({ error: "keyId is required" }, { status: 400 });

  db.prepare("DELETE FROM api_keys WHERE id = ? AND workspace_id = ?").run(keyId, workspaceId);
  recordAuditLog(workspaceId, session.userId, "API_KEY_REVOKED", `apikey:${keyId}`);

  return NextResponse.json({ ok: true });
}
