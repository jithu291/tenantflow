"use client";

import { useCallback, useEffect, useState } from "react";

interface User {
  userId: string;
  email: string;
  name: string;
}

interface Workspace {
  id: string;
  name: string;
  slug: string;
  plan: string;
  role: string;
}

interface OverviewData {
  role: string;
  permissions: string[];
  projects: Array<{ id: string; name: string; description: string; status: string; created_at: string }>;
  members: Array<{ id: string; role: string; userId: string; name: string; email: string }>;
  apiKeys: Array<{ id: string; name: string; prefix: string; scopes: string; last_used_at: string | null }>;
  webhooks: Array<{ id: string; url: string; events: string; active: number }>;
  deliveries: Array<{
    id: string;
    event: string;
    payload: string;
    status_code: number;
    success: number;
    duration_ms: number;
    url: string;
    created_at: string;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    resource: string;
    metadata: string;
    created_at: string;
    actorName: string;
  }>;
}

const ALL_ROLES = ["OWNER", "ADMIN", "MEMBER", "VIEWER"] as const;
const MATRIX_ROWS = [
  { perm: "workspace:update", label: "Update Workspace", roles: ["OWNER"] },
  { perm: "member:role", label: "Change Member Roles", roles: ["OWNER"] },
  { perm: "member:invite", label: "Invite Members", roles: ["OWNER", "ADMIN"] },
  { perm: "apikey:manage", label: "Manage API Keys", roles: ["OWNER", "ADMIN"] },
  { perm: "webhook:manage", label: "Manage Webhooks", roles: ["OWNER", "ADMIN"] },
  { perm: "project:delete", label: "Delete Projects", roles: ["OWNER", "ADMIN"] },
  { perm: "project:create", label: "Create Projects", roles: ["OWNER", "ADMIN", "MEMBER"] },
  { perm: "audit:read", label: "Read Audit Logs", roles: ["OWNER", "ADMIN", "MEMBER", "VIEWER"] },
];

export function DashboardClient() {
  const [user, setUser] = useState<User | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWs, setActiveWs] = useState<string>("");
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [tab, setTab] = useState<"projects" | "rbac" | "apikeys" | "webhooks" | "audit">("projects");
  const [statusMsg, setStatusMsg] = useState<string>("");
  const [newSecret, setNewSecret] = useState<string>("");
  const [selectedPayload, setSelectedPayload] = useState<string>("");

  const [testApiKey, setTestApiKey] = useState("tf_live_demo_key_998877");
  const [apiTestResult, setApiTestResult] = useState<string>("");

  const [email, setEmail] = useState("owner@tenantflow.dev");
  const [password, setPassword] = useState("Demo@1234");
  const [projName, setProjName] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("MEMBER");
  const [keyName, setKeyName] = useState("");
  const [keyScopes, setKeyScopes] = useState("projects:read,webhooks:dispatch");
  const [whUrl, setWhUrl] = useState("");
  const [wsName, setWsName] = useState("");

  const loadWorkspaces = useCallback(async () => {
    const res = await fetch("/api/workspaces");
    if (!res.ok) {
      setUser(null);
      return;
    }
    const data = await res.json();
    setUser(data.user);
    setWorkspaces(data.workspaces);
    if (data.workspaces.length > 0) {
      setActiveWs((prev) => prev || data.workspaces[0].id);
    }
  }, []);

  const loadOverview = useCallback(async (wsId: string) => {
    if (!wsId) return;
    const res = await fetch(`/api/workspaces/${wsId}/overview`);
    if (res.ok) {
      setOverview(await res.json());
    }
  }, []);

  useEffect(() => {
    loadWorkspaces();
  }, [loadWorkspaces]);

  useEffect(() => {
    if (activeWs) loadOverview(activeWs);
  }, [activeWs, loadOverview]);

  async function handleLogin(demoEmail?: string) {
    setStatusMsg("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: demoEmail || email,
        password,
        demo: Boolean(demoEmail),
      }),
    });
    if (!res.ok) {
      setStatusMsg("Invalid credentials");
      return;
    }
    setActiveWs("");
    await loadWorkspaces();
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setWorkspaces([]);
    setActiveWs("");
    setOverview(null);
  }

  async function createWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!wsName.trim()) return;
    const res = await fetch("/api/workspaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: wsName }),
    });
    if (res.ok) {
      const created = await res.json();
      setWsName("");
      await loadWorkspaces();
      setActiveWs(created.id);
    }
  }

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg("");
    const res = await fetch(`/api/workspaces/${activeWs}/projects`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: projName, description: projDesc }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(data.error || "Action blocked by RBAC");
      return;
    }
    setProjName("");
    setProjDesc("");
    loadOverview(activeWs);
  }

  async function deleteProject(projectId: string) {
    const res = await fetch(`/api/workspaces/${activeWs}/projects?projectId=${projectId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = await res.json();
      setStatusMsg(data.error || "Action blocked by RBAC");
      return;
    }
    loadOverview(activeWs);
  }

  async function inviteMember(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg("");
    const res = await fetch(`/api/workspaces/${activeWs}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(data.error || "Failed to invite");
      return;
    }
    setInviteEmail("");
    loadOverview(activeWs);
  }

  async function updateRole(membershipId: string, role: string) {
    const res = await fetch(`/api/workspaces/${activeWs}/members`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ membershipId, role }),
    });
    if (!res.ok) {
      const data = await res.json();
      setStatusMsg(data.error || "Role update blocked");
      return;
    }
    loadOverview(activeWs);
  }

  async function createApiKey(e: React.FormEvent) {
    e.preventDefault();
    setNewSecret("");
    const res = await fetch(`/api/workspaces/${activeWs}/apikeys`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: keyName, scopes: keyScopes }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(data.error || "Action blocked by RBAC");
      return;
    }
    setNewSecret(data.rawSecret);
    setTestApiKey(data.rawSecret);
    setKeyName("");
    loadOverview(activeWs);
  }

  async function revokeApiKey(keyId: string) {
    const res = await fetch(`/api/workspaces/${activeWs}/apikeys?keyId=${keyId}`, {
      method: "DELETE",
    });
    if (res.ok) loadOverview(activeWs);
  }

  async function runApiPlayground() {
    setApiTestResult("Calling GET /api/v1/projects...");
    const res = await fetch("/api/v1/projects", {
      headers: { Authorization: `Bearer ${testApiKey}` },
    });
    const data = await res.json();
    setApiTestResult(JSON.stringify({ status: res.status, data }, null, 2));
    loadOverview(activeWs);
  }

  async function registerWebhook(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`/api/workspaces/${activeWs}/webhooks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: whUrl }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(data.error || "Failed to register webhook");
      return;
    }
    setWhUrl("");
    loadOverview(activeWs);
  }

  async function triggerTestWebhook() {
    setStatusMsg("Dispatching HMAC-SHA256 signed webhook...");
    await fetch(`/api/workspaces/${activeWs}/webhooks`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "project.created" }),
    });
    setStatusMsg("Webhook dispatched. Click any delivery row below to inspect the signed payload.");
    loadOverview(activeWs);
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 p-6 text-zinc-900">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 shadow-xl shadow-zinc-200/60">
          <div className="mb-6">
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              Enterprise Multi-Tenant SaaS
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-zinc-900">TenantFlow</h1>
            <p className="mt-1 text-sm text-zinc-500">
              Test workspace isolation, live RBAC permission matrices, API key scopes, and HMAC-SHA256 webhooks.
            </p>
          </div>

          <div className="mb-6 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              1-Click Demo Login
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => handleLogin("owner@tenantflow.dev")}
                className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                Owner
              </button>
              <button
                onClick={() => handleLogin("admin@tenantflow.dev")}
                className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-100"
              >
                Admin
              </button>
              <button
                onClick={() => handleLogin("viewer@tenantflow.dev")}
                className="rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-200"
              >
                Viewer
              </button>
            </div>
          </div>

          <div className="space-y-3 border-t border-zinc-200 pt-5">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900"
            />
            {statusMsg && <p className="text-xs text-rose-600">{statusMsg}</p>}
            <button
              onClick={() => handleLogin()}
              className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              Sign In
            </button>
          </div>
        </div>
      </div>
    );
  }

  const can = (perm: string) => overview?.permissions.includes(perm) ?? false;

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-4">
            <span className="text-lg font-bold tracking-tight text-indigo-600">TenantFlow</span>
            <select
              value={activeWs}
              onChange={(e) => setActiveWs(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-900"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name} ({ws.role})
                </option>
              ))}
            </select>
            <form onSubmit={createWorkspace} className="hidden items-center gap-2 sm:flex">
              <input
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                placeholder="New workspace..."
                className="w-36 rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1 text-xs text-zinc-900"
              />
              <button className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium hover:border-indigo-500">
                + Create
              </button>
            </form>
          </div>

          <div className="flex items-center gap-3">
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              {user.name} • {overview?.role}
            </span>
            <button
              onClick={handleLogout}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
            >
              Switch User
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {statusMsg && (
          <div className="mb-6 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm text-indigo-800">
            {statusMsg}
          </div>
        )}

        <div className="mb-6 flex flex-wrap gap-2 border-b border-zinc-200 pb-4">
          {(
            [
              { id: "projects", label: "Projects" },
              { id: "rbac", label: "RBAC & Members" },
              { id: "apikeys", label: "API Keys & Playground" },
              { id: "webhooks", label: "Signed Webhooks" },
              { id: "audit", label: "Audit Log" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                tab === t.id
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-white text-zinc-600 border border-zinc-200 hover:bg-zinc-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "projects" && (
          <div className="space-y-6">
            {can("project:create") && (
              <form
                onSubmit={createProject}
                className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm sm:flex-row"
              >
                <input
                  value={projName}
                  onChange={(e) => setProjName(e.target.value)}
                  placeholder="Project name"
                  className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
                <input
                  value={projDesc}
                  onChange={(e) => setProjDesc(e.target.value)}
                  placeholder="Short description"
                  className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
                <button className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500">
                  Create Project
                </button>
              </form>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              {overview?.projects.map((p) => (
                <div key={p.id} className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-zinc-900">{p.name}</h3>
                      <p className="mt-1 text-sm text-zinc-500">{p.description}</p>
                    </div>
                    {can("project:delete") && (
                      <button
                        onClick={() => deleteProject(p.id)}
                        className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "rbac" && (
          <div className="space-y-8">
            <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
              <div className="border-b border-zinc-200 bg-zinc-50 px-5 py-3">
                <h3 className="text-sm font-semibold text-zinc-900">
                  Live RBAC Permission Matrix (Your Role: <span className="text-indigo-600">{overview?.role}</span>)
                </h3>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50/50 text-zinc-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">Permission</th>
                    {ALL_ROLES.map((r) => (
                      <th
                        key={r}
                        className={`px-4 py-3 text-center font-semibold ${
                          overview?.role === r ? "bg-indigo-50 text-indigo-700" : ""
                        }`}
                      >
                        {r}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {MATRIX_ROWS.map((row) => (
                    <tr key={row.perm}>
                      <td className="px-5 py-2.5 font-medium text-zinc-800">{row.label}</td>
                      {ALL_ROLES.map((r) => (
                        <td
                          key={r}
                          className={`px-4 py-2.5 text-center ${
                            overview?.role === r ? "bg-indigo-50/50" : ""
                          }`}
                        >
                          {row.roles.includes(r) ? (
                            <span className="font-bold text-emerald-600">✓</span>
                          ) : (
                            <span className="text-zinc-300">—</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {can("member:invite") && (
              <form
                onSubmit={inviteMember}
                className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm sm:flex-row"
              >
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@company.com"
                  className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                >
                  <option value="ADMIN">ADMIN</option>
                  <option value="MEMBER">MEMBER</option>
                  <option value="VIEWER">VIEWER</option>
                </select>
                <button className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500">
                  Invite Member
                </button>
              </form>
            )}

            <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white shadow-sm">
              {overview?.members.map((m) => (
                <div key={m.id} className="flex items-center justify-between px-5 py-4">
                  <div>
                    <div className="font-medium text-zinc-900">{m.name}</div>
                    <div className="text-xs text-zinc-500">{m.email}</div>
                  </div>
                  {can("member:role") && m.role !== "OWNER" ? (
                    <select
                      value={m.role}
                      onChange={(e) => updateRole(m.id, e.target.value)}
                      className="rounded-lg border border-zinc-300 px-2.5 py-1 text-xs"
                    >
                      <option value="ADMIN">ADMIN</option>
                      <option value="MEMBER">MEMBER</option>
                      <option value="VIEWER">VIEWER</option>
                    </select>
                  ) : (
                    <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700">
                      {m.role}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "apikeys" && (
          <div className="space-y-6">
            {can("apikey:manage") && (
              <form
                onSubmit={createApiKey}
                className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm sm:flex-row"
              >
                <input
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  placeholder="Key label (e.g. GitHub Actions)"
                  className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
                <input
                  value={keyScopes}
                  onChange={(e) => setKeyScopes(e.target.value)}
                  placeholder="Scopes"
                  className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
                <button className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500">
                  Generate Key
                </button>
              </form>
            )}

            {newSecret && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                Copy your new API key now (stored as SHA-256 hash):{" "}
                <code className="ml-2 font-mono font-bold">{newSecret}</code>
              </div>
            )}

            <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white shadow-sm">
              {overview?.apiKeys.map((k) => (
                <div key={k.id} className="flex items-center justify-between px-5 py-4">
                  <div>
                    <div className="font-medium text-zinc-900">{k.name}</div>
                    <div className="text-xs text-zinc-500">
                      Prefix: <code>{k.prefix}...</code> • Scopes: {k.scopes}
                      {k.last_used_at ? ` • Last used: ${k.last_used_at}` : ""}
                    </div>
                  </div>
                  {can("apikey:manage") && (
                    <button
                      onClick={() => revokeApiKey(k.id)}
                      className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-zinc-900">
                Live API Key Playground (<code className="text-indigo-600">GET /api/v1/projects</code>)
              </h3>
              <p className="mt-1 text-xs text-zinc-500">
                Test Bearer token authentication against the live workspace API.
              </p>
              <div className="mt-3 flex gap-3">
                <input
                  value={testApiKey}
                  onChange={(e) => setTestApiKey(e.target.value)}
                  className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 font-mono text-xs"
                />
                <button
                  onClick={runApiPlayground}
                  className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
                >
                  Send Request
                </button>
              </div>
              {apiTestResult && (
                <pre className="mt-3 max-h-48 overflow-auto rounded-lg bg-zinc-950 p-3 font-mono text-xs text-emerald-400">
                  {apiTestResult}
                </pre>
              )}
            </div>
          </div>
        )}

        {tab === "webhooks" && (
          <div className="space-y-6">
            {can("webhook:manage") && (
              <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm sm:flex-row">
                <form onSubmit={registerWebhook} className="flex flex-1 gap-3">
                  <input
                    value={whUrl}
                    onChange={(e) => setWhUrl(e.target.value)}
                    placeholder="https://httpbin.org/post"
                    className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                  />
                  <button className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500">
                    Add Endpoint
                  </button>
                </form>
                <button
                  onClick={triggerTestWebhook}
                  className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  Dispatch Signed Event
                </button>
              </div>
            )}

            <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white shadow-sm">
              {overview?.webhooks.map((w) => (
                <div key={w.id} className="px-5 py-4">
                  <div className="font-mono text-sm text-zinc-900">{w.url}</div>
                  <div className="mt-1 text-xs text-zinc-500">Events: {w.events}</div>
                </div>
              ))}
            </div>

            <div>
              <h3 className="mb-3 text-sm font-semibold text-zinc-700">
                Recent Webhook Deliveries (Click to inspect HMAC-signed payload)
              </h3>
              <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white shadow-sm">
                {overview?.deliveries.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => setSelectedPayload(d.payload)}
                    className="flex w-full items-center justify-between px-5 py-3 text-left text-xs hover:bg-zinc-50"
                  >
                    <div>
                      <span className="font-mono font-semibold text-indigo-600">{d.event}</span> → {d.url}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={d.success ? "font-semibold text-emerald-600" : "font-semibold text-rose-600"}>
                        HTTP {d.status_code || "ERR"}
                      </span>
                      <span className="text-zinc-400">{d.duration_ms}ms</span>
                    </div>
                  </button>
                ))}
              </div>
              {selectedPayload && (
                <pre className="mt-3 max-h-48 overflow-auto rounded-lg bg-zinc-950 p-3 font-mono text-xs text-indigo-300">
                  {JSON.stringify(JSON.parse(selectedPayload), null, 2)}
                </pre>
              )}
            </div>
          </div>
        )}

        {tab === "audit" && (
          <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white shadow-sm">
            {overview?.auditLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between px-5 py-3.5 text-xs">
                <div>
                  <span className="font-semibold text-indigo-600">{log.action}</span>{" "}
                  <span className="text-zinc-700">on {log.resource}</span>{" "}
                  <span className="text-zinc-400">by {log.actorName}</span>
                </div>
                <span className="text-zinc-400">{log.created_at}</span>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
