import crypto from "node:crypto";
import { db } from "./db";

export async function dispatchWorkspaceWebhooks(
  workspaceId: string,
  event: string,
  data: Record<string, unknown>
) {
  const endpoints = db
    .prepare("SELECT id, url, secret, events FROM webhook_endpoints WHERE workspace_id = ? AND active = 1")
    .all(workspaceId) as Array<{ id: string; url: string; secret: string; events: string }>;

  const matching = endpoints.filter((ep) =>
    ep.events
      .split(",")
      .map((e) => e.trim())
      .includes(event)
  );

  for (const ep of matching) {
    const payloadObj = {
      id: `evt_${crypto.randomUUID().slice(0, 12)}`,
      event,
      workspaceId,
      createdAt: new Date().toISOString(),
      data,
    };
    const payloadStr = JSON.stringify(payloadObj);
    const signature = crypto.createHmac("sha256", ep.secret).update(payloadStr).digest("hex");

    const started = Date.now();
    let statusCode = 0;
    let success = 0;
    let responseBody = "";

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(ep.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-TenantFlow-Event": event,
          "X-TenantFlow-Signature": `sha256=${signature}`,
        },
        body: payloadStr,
        signal: controller.signal,
      });
      clearTimeout(timeout);
      statusCode = res.status;
      success = res.ok ? 1 : 0;
      const text = await res.text();
      responseBody = text.slice(0, 400);
    } catch (err) {
      statusCode = 0;
      success = 0;
      responseBody = err instanceof Error ? err.message : "Delivery failed";
    }

    const durationMs = Date.now() - started;

    db.prepare(
      "INSERT INTO webhook_deliveries (id, event, payload, status_code, success, duration_ms, response_body, endpoint_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(
      `del_${crypto.randomUUID().slice(0, 12)}`,
      event,
      payloadStr,
      statusCode,
      success,
      durationMs,
      responseBody,
      ep.id
    );
  }
}

export function recordAuditLog(
  workspaceId: string,
  actorId: string,
  action: string,
  resource: string,
  metadata: Record<string, unknown> = {}
) {
  db.prepare(
    "INSERT INTO audit_logs (id, action, resource, metadata, actor_id, workspace_id) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(
    `aud_${crypto.randomUUID().slice(0, 12)}`,
    action,
    resource,
    JSON.stringify(metadata),
    actorId,
    workspaceId
  );
}
