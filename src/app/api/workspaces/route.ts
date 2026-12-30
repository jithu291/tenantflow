import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { db, ensureSeeded } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/webhook";

export async function GET() {
  ensureSeeded();
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspaces = db
    .prepare(
      `SELECT w.id, w.name, w.slug, w.plan, m.role
       FROM workspaces w
       JOIN memberships m ON m.workspace_id = w.id
       WHERE m.user_id = ?
       ORDER BY w.created_at ASC`
    )
    .all(session.userId);

  return NextResponse.json({ user: session, workspaces });
}

export async function POST(req: Request) {
  ensureSeeded();
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const name = String(body.name || "").trim();
  if (!name) {
    return NextResponse.json({ error: "Workspace name is required" }, { status: 400 });
  }

  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") +
    "-" +
    crypto.randomUUID().slice(0, 4);

  const wsId = `ws_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare("INSERT INTO workspaces (id, name, slug, plan) VALUES (?, ?, ?, ?)").run(
    wsId,
    name,
    slug,
    "FREE"
  );
  db.prepare("INSERT INTO memberships (id, role, user_id, workspace_id) VALUES (?, ?, ?, ?)").run(
    `mem_${crypto.randomUUID().slice(0, 10)}`,
    "OWNER",
    session.userId,
    wsId
  );

  recordAuditLog(wsId, session.userId, "WORKSPACE_CREATED", `workspace:${slug}`, { name });

  return NextResponse.json({ id: wsId, name, slug, plan: "FREE", role: "OWNER" }, { status: 201 });
}
