const JOBS = [
  "/api/cron/webhook-delivery",
  "/api/cron/sales-followups",
  "/api/cron/executive-reports",
  "/api/cron/marketing-campaigns",
  "/api/cron/support-escalation",
  "/api/cron/engagement-expiry",
  "/api/cron/analytics-snapshot",
  "/api/cron/scheduled-operations",
  "/api/cron/ai-workforce-bootstrap",
  "/api/cron/ai-task-execution",
  "/api/cron/ai-workforce",
  "/api/cron/ai-chat-recovery"
];

async function runJobs(env) {
  const base = String(env.APP_BASE_URL || "").replace(/\/$/, "");
  if (!base || !env.PLATFORM_AUTOMATION_CRON_SECRET) {
    throw new Error("Set APP_BASE_URL and PLATFORM_AUTOMATION_CRON_SECRET as Worker variables/secrets.");
  }
  const statusResponse = await fetch(base + "/api/cron/automation-status", {
    method: "GET",
    headers: { Authorization: "Bearer " + env.PLATFORM_AUTOMATION_CRON_SECRET, "User-Agent": "TGO-Portable-Automation/1.0" },
    redirect: "manual",
    signal: AbortSignal.timeout(10000)
  });
  const statusPayload = await statusResponse.json().catch(() => null);
  if (!statusResponse.ok || !statusPayload || typeof statusPayload.schedulerEnabled !== "boolean") {
    throw new Error("Could not verify the founder-controlled automation scheduler state.");
  }
  const paused = !statusPayload.schedulerEnabled;
  // Sensitive date/time operations (rollovers, lock/unlock, protected deletions)
  // continue even when the founder pauses AI/workforce automation.
  const selectedJobs = paused ? ["/api/cron/scheduled-operations"] : JOBS;
  const results = [];
  // Workers Free permits six simultaneous outgoing connections per invocation.
  // Keep one connection of headroom for retries/runtime activity.
  for (let offset = 0; offset < selectedJobs.length; offset += 5) {
    const batch = await Promise.all(selectedJobs.slice(offset, offset + 5).map(async (path) => {
    try {
      const response = await fetch(base + path, {
        method: "GET",
        headers: { Authorization: "Bearer " + env.PLATFORM_AUTOMATION_CRON_SECRET, "User-Agent": "TGO-Portable-Automation/1.0" },
        redirect: "manual",
        signal: AbortSignal.timeout(55000)
      });
      const contentType = response.headers.get("content-type") || "";
      const raw = await response.text();
      let payload = null;
      try { payload = JSON.parse(raw); } catch { /* Preserve a short diagnostic for non-JSON responses. */ }
      const applicationFailure = !payload || contentType.includes("text/html") || /^\s*<!doctype html/i.test(raw) || Boolean(payload && (
        payload.error ||
        payload.status === "error" ||
        payload.success === false ||
        Number(payload.failed || 0) > 0 ||
        Number(payload.failures || 0) > 0 ||
        (Array.isArray(payload.results) && payload.results.some((item) => item.status === "failed" || item.status === "error"))
      ));
      return {
        path,
        status: response.status,
        contentType,
        ok: response.ok && !applicationFailure,
        detail: applicationFailure ? "endpoint_failed_or_non_json" : "ok"
      };
    } catch (error) {
      return { path, ok: false, status: 0, detail: "request_failed" };
    }
    }));
    results.push(...batch);
  }
  return { ok: results.every((item) => item.ok), paused, checkedAt: new Date().toISOString(), results };
}

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runJobs(env).then((result) => {
      console.log(JSON.stringify(result));
      if (!result.ok) throw new Error("One or more TGO automation jobs failed.");
    }).catch((error) => console.error("[TGO automation] Scheduled run failed")));
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return Response.json({ ok: true, service: "TGO portable automation", schedule: "every minute", jobs: JOBS.length });
    }
    if (url.pathname === "/run" && request.method === "POST") {
      if (!env.MANUAL_TRIGGER_SECRET || request.headers.get("authorization") !== "Bearer " + env.MANUAL_TRIGGER_SECRET) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      try {
        const result = await runJobs(env);
        return Response.json(result, { status: result.ok ? 200 : 502 });
      } catch (error) {
        return Response.json({ error: "Automation failed" }, { status: 503 });
      }
    }
    return new Response("Not found", { status: 404 });
  }
};
