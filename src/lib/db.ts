import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";

const dbPath = path.join(process.cwd(), "tenantflow.db");
const globalForDb = globalThis as unknown as { db?: DatabaseSync };

export const db = globalForDb.db ?? new DatabaseSync(dbPath);
if (!globalForDb.db) {
  globalForDb.db = db;
}

db.exec(`
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    plan TEXT NOT NULL DEFAULT 'FREE',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS memberships (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL DEFAULT 'MEMBER',
    user_id TEXT NOT NULL,
    workspace_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, workspace_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    workspace_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS api_keys (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prefix TEXT NOT NULL,
    key_hash TEXT UNIQUE NOT NULL,
    scopes TEXT NOT NULL,
    last_used_at TEXT,
    workspace_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS webhook_endpoints (
    id TEXT PRIMARY KEY,
    url TEXT NOT NULL,
    secret TEXT NOT NULL,
    events TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    workspace_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS webhook_deliveries (
    id TEXT PRIMARY KEY,
    event TEXT NOT NULL,
    payload TEXT NOT NULL,
    status_code INTEGER NOT NULL,
    success INTEGER NOT NULL,
    duration_ms INTEGER NOT NULL,
    response_body TEXT NOT NULL,
    endpoint_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (endpoint_id) REFERENCES webhook_endpoints(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    action TEXT NOT NULL,
    resource TEXT NOT NULL,
    metadata TEXT NOT NULL,
    actor_id TEXT NOT NULL,
    workspace_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
  );
`);

export function ensureSeeded() {
  const existing = db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
  if (existing.count > 0) return;

  const passwordHash = bcrypt.hashSync("Demo@1234", 10);

  const ownerId = "usr_owner_1";
  const adminId = "usr_admin_1";
  const viewerId = "usr_viewer_1";

  const ws1Id = "ws_acme_1";
  const ws2Id = "ws_nova_2";

  db.prepare("INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)").run(
    ownerId,
    "Sreejith K (Owner)",
    "owner@tenantflow.dev",
    passwordHash
  );
  db.prepare("INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)").run(
    adminId,
    "Aisha Al Mansoori (Admin)",
    "admin@tenantflow.dev",
    passwordHash
  );
  db.prepare("INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)").run(
    viewerId,
    "Omar Hassan (Viewer)",
    "viewer@tenantflow.dev",
    passwordHash
  );

  db.prepare("INSERT INTO workspaces (id, name, slug, plan) VALUES (?, ?, ?, ?)").run(
    ws1Id,
    "Acme Cloud UAE",
    "acme-cloud-uae",
    "ENTERPRISE"
  );
  db.prepare("INSERT INTO workspaces (id, name, slug, plan) VALUES (?, ?, ?, ?)").run(
    ws2Id,
    "Nova FinTech",
    "nova-fintech",
    "PRO"
  );

  db.prepare("INSERT INTO memberships (id, role, user_id, workspace_id) VALUES (?, ?, ?, ?)").run(
    "mem_1",
    "OWNER",
    ownerId,
    ws1Id
  );
  db.prepare("INSERT INTO memberships (id, role, user_id, workspace_id) VALUES (?, ?, ?, ?)").run(
    "mem_2",
    "ADMIN",
    adminId,
    ws1Id
  );
  db.prepare("INSERT INTO memberships (id, role, user_id, workspace_id) VALUES (?, ?, ?, ?)").run(
    "mem_3",
    "VIEWER",
    viewerId,
    ws1Id
  );
  db.prepare("INSERT INTO memberships (id, role, user_id, workspace_id) VALUES (?, ?, ?, ?)").run(
    "mem_4",
    "OWNER",
    ownerId,
    ws2Id
  );

  db.prepare("INSERT INTO projects (id, name, description, status, workspace_id) VALUES (?, ?, ?, ?, ?)").run(
    "prj_1",
    "Payment Gateway Migration",
    "Zero-downtime Stripe & local UAE gateway integration with idempotency keys.",
    "ACTIVE",
    ws1Id
  );
  db.prepare("INSERT INTO projects (id, name, description, status, workspace_id) VALUES (?, ?, ?, ?, ?)").run(
    "prj_2",
    "IAM & RBAC Hardening",
    "Enforce least-privilege workspace policies and HMAC-signed webhook delivery.",
    "ACTIVE",
    ws1Id
  );
  db.prepare("INSERT INTO projects (id, name, description, status, workspace_id) VALUES (?, ?, ?, ?, ?)").run(
    "prj_3",
    "Open Banking Ledger",
    "Real-time reconciliation pipeline for multi-currency settlements.",
    "ACTIVE",
    ws2Id
  );

  const sampleKeyHash = crypto.createHash("sha256").update("tf_live_demo_key_998877").digest("hex");
  db.prepare("INSERT INTO api_keys (id, name, prefix, key_hash, scopes, workspace_id) VALUES (?, ?, ?, ?, ?, ?)").run(
    "key_1",
    "CI/CD Deployment Runner",
    "tf_live_demo",
    sampleKeyHash,
    "projects:read,webhooks:dispatch",
    ws1Id
  );

  db.prepare("INSERT INTO webhook_endpoints (id, url, secret, events, active, workspace_id) VALUES (?, ?, ?, ?, ?, ?)").run(
    "wh_1",
    "https://httpbin.org/post",
    "whsec_demo_secret_8472",
    "project.created,member.invited,apikey.created",
    1,
    ws1Id
  );

  db.prepare("INSERT INTO audit_logs (id, action, resource, metadata, actor_id, workspace_id) VALUES (?, ?, ?, ?, ?, ?)").run(
    "aud_1",
    "WORKSPACE_INITIALIZED",
    "workspace:acme-cloud-uae",
    JSON.stringify({ plan: "ENTERPRISE" }),
    ownerId,
    ws1Id
  );
}
