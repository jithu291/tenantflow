import { NextResponse } from "next/server";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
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

  if (!membership || !hasPermission(membership.role, "member:invite")) {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const body = await req.json();
  const email = String(body.email || "").trim().toLowerCase();
  const name = String(body.name || "").trim() || email.split("@")[0];
  const role = String(body.role || "MEMBER").toUpperCase() as Role;

  if (!email) return NextResponse.json({ error: "Email is required" }, { status: 400 });

  let user = db.prepare("SELECT id, name, email FROM users WHERE email = ?").get(email) as
    | { id: string; name: string; email: string }
    | undefined;

  if (!user) {
    const userId = `usr_${crypto.randomUUID().slice(0, 10)}`;
    const passwordHash = bcrypt.hashSync("Demo@1234", 10);
    db.prepare("INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)").run(
      userId,
      name,
      email,
      passwordHash
    );
    user = { id: userId, name, email };
  }

  const existingMember = db
    .prepare("SELECT id FROM memberships WHERE user_id = ? AND workspace_id = ?")
    .get(user.id, workspaceId);

  if (existingMember) {
    return NextResponse.json({ error: "User is already a member" }, { status: 409 });
  }

  const memId = `mem_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare("INSERT INTO memberships (id, role, user_id, workspace_id) VALUES (?, ?, ?, ?)").run(
    memId,
    role,
    user.id,
    workspaceId
  );

  recordAuditLog(workspaceId, session.userId, "MEMBER_INVITED", `user:${email}`, { role });
  await dispatchWorkspaceWebhooks(workspaceId, "member.invited", { email, role });

  return NextResponse.json({ id: memId, email, name: user.name, role }, { status: 201 });
}

export async function PATCH(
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

  if (!membership || !hasPermission(membership.role, "member:role")) {
    return NextResponse.json({ error: "Only workspace OWNER can change roles" }, { status: 403 });
  }

  const body = await req.json();
  const membershipId = String(body.membershipId || "");
  const role = String(body.role || "MEMBER").toUpperCase() as Role;

  db.prepare("UPDATE memberships SET role = ? WHERE id = ? AND workspace_id = ?").run(
    role,
    membershipId,
    workspaceId
  );
  recordAuditLog(workspaceId, session.userId, "MEMBER_ROLE_UPDATED", `membership:${membershipId}`, { role });

  return NextResponse.json({ ok: true });
}
