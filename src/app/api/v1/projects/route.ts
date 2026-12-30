import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { db, ensureSeeded } from "@/lib/db";

export async function GET(req: Request) {
  ensureSeeded();
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  if (!token) {
    return NextResponse.json({ error: "Missing Bearer API key" }, { status: 401 });
  }

  const keyHash = crypto.createHash("sha256").update(token).digest("hex");
  const apiKey = db
    .prepare("SELECT id, workspace_id, scopes FROM api_keys WHERE key_hash = ?")
    .get(keyHash) as { id: string; workspace_id: string; scopes: string } | undefined;

  if (!apiKey) {
    return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
  }

  if (!apiKey.scopes.includes("projects:read")) {
    return NextResponse.json({ error: "API key missing projects:read scope" }, { status: 403 });
  }

  db.prepare("UPDATE api_keys SET last_used_at = datetime('now') WHERE id = ?").run(apiKey.id);

  const projects = db
    .prepare("SELECT id, name, description, status, created_at FROM projects WHERE workspace_id = ?")
    .all(apiKey.workspace_id);

  return NextResponse.json({
    workspaceId: apiKey.workspace_id,
    count: projects.length,
    projects,
  });
}
