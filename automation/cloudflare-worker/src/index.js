const JOBS = [
  "/api/cron/webhook-delivery",
  "/api/cron/sales-followups",
  "/api/cron/executive-reports",
  "/api/cron/marketing-campaigns",
  "/api/cron/support-escalation",
  "/api/cron/engagement-expiry",
  "/api/cron/analytics-snapshot",
  "/api/cron/ai-workforce",
  "/api/cron/ai-chat-recovery"
];

async function runJobs(env) {
  const base = String(env.APP_BASE_URL || "").replace(/\/$/, "");
  if (!base || !env.PLATFORM_AUTOMATION_CRON_SECRET) {
    throw new Error("Set APP_BASE_URL and PLATFORM_AUTOMATION_CRON_SECRET as Worker variables/secrets.");
  }
  const results = await Promise.all(JOBS.map(async (path) => {
    try {
      const response = await fetch(base + path, {
        method: "GET",
        headers: { Authorization: "Bearer " + env.PLATFORM_AUTOMATION_CRON_SECRET, "User-Agent": "TGO-Portable-Automation/1.0" },
        redirect: "manual",
        signal: AbortSignal.timeout(55000)
      });
      const raw = await response.text();
      let payload = null;
      try { payload = JSON.parse(raw); } catch { /* API endpoints must return JSON; never log response bodies. */ }
      const contentType = response.headers.get("content-type") || "";
      const validApiResponse = contentType.includes("application/json") && payload !== null && typeof payload === "object";
      const applicationFailure = Boolean(validApiResponse && (
        payload.error ||
        payload.status === "error" ||
        payload.success === false ||
        payload.ok === false ||
        Number(payload.failed || 0) > 0 ||
        (Array.isArray(payload.results) && payload.results.some((item) => item.status === "failed" || item.status === "error" || item.ok === false))
      ));
      const safeDetail = !response.ok ? "HTTP " + response.status : !validApiResponse ? "Expected a JSON API response." : applicationFailure ? "Endpoint reported an application-level failure." : "";
      return { path, status: response.status, ok: response.ok && validApiResponse && !applicationFailure, detail: safeDetail };
    } catch (error) {
      return { path, ok: false, status: 0, detail: error instanceof Error ? error.message : "Request failed" };
    }
  }));
  return { ok: results.every((item) => item.ok), checkedAt: new Date().toISOString(), results };
}

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runJobs(env).then((result) => {
      console.log(JSON.stringify(result));
      if (!result.ok) throw new Error("One or more TGO automation jobs failed.");
    }).catch((error) => console.error("[TGO automation] Scheduled run failed:", error)));
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return Response.json({ ok: true, service: "TGO portable automation", schedule: "every 5 minutes", jobs: JOBS.length });
    }
    if (url.pathname === "/run" && request.method === "POST") {
      if (!env.MANUAL_TRIGGER_SECRET || request.headers.get("authorization") !== "Bearer " + env.MANUAL_TRIGGER_SECRET) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      try {
        const result = await runJobs(env);
        return Response.json(result, { status: result.ok ? 200 : 502 });
      } catch (error) {
        return Response.json({ error: error instanceof Error ? error.message : "Automation failed" }, { status: 503 });
      }
    }
    return new Response("Not found", { status: 404 });
  }
};
