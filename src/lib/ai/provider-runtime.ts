import { resolveProviderApiKey } from "@/lib/ai/provider-key";
import { supportsTextGenerationModel } from "@/lib/ai/model-capabilities";
import { AIProvider } from "@/models/AIWorkforce";
import type { AIChatbotScope } from "@/models/AIChatbot";
import { randomUUID } from "node:crypto";
import { connectToDatabase } from "@/lib/db";
import AIExecutionLog from "@/models/AIExecutionLog";
import { isProviderWideFailure } from "@/lib/ai/provider-failure";
import { notifyFounders } from "@/lib/platform/notifications";
import { getAdminBasePath } from "@/lib/adminPath";


export interface AICompletion {
  text: string;
  inputTokens: number;
  outputTokens: number;
  providerRequestId?: string;
  providerId?: string;
  model?: string;
  fallbackUsed?: boolean;
}

export async function runProviderCompletion(providerId: string, model: string, system: string, prompt: string, singleModelAttempt = false, timeoutMs = 11000): Promise<AICompletion> {
  const provider = providerId === "__gemini_environment__"
    ? { name: "Gemini environment provider", provider: "google", encryptedApiKey: "", enabled: true, lastTestStatus: "success", archivedAt: undefined, baseUrl: "" }
    : await AIProvider.findById(providerId).select("+encryptedApiKey");
  if (!provider || !provider.enabled || provider.lastTestStatus !== "success" || provider.archivedAt) throw new Error("AI provider is not enabled and connection-verified.");
  const key = resolveProviderApiKey(provider.name, provider.provider, provider.encryptedApiKey);
  const base = provider.provider === "google" ? "https://generativelanguage.googleapis.com/v1beta" : provider.provider === "openai" ? "https://api.openai.com/v1" : provider.provider === "anthropic" ? "https://api.anthropic.com/v1" : String(provider.baseUrl || "").replace(/\/$/, "");
  const headers: Record<string, string> = provider.provider === "google"
    ? { "Content-Type": "application/json", "x-goog-api-key": key }
    : provider.provider === "anthropic"
      ? { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" }
      : { "Content-Type": "application/json", Authorization: "Bearer " + key };
  const preferred = provider.provider === "google"
    ? ["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite"]
    : provider.provider === "anthropic"
      ? ["claude-3-5-haiku-latest", "claude-3-7-sonnet-latest", "claude-sonnet-4-5"]
      : provider.provider === "openai"
        ? ["gpt-4.1-mini", "gpt-4o-mini", "gpt-4.1-nano"]
        : [model || "default"];
  const discovered: string[] = [];
  if (!singleModelAttempt) try {
    const catalogueUrl = provider.provider === "google" ? base + "/models" : base + "/models";
    const catalogueResponse = await fetch(catalogueUrl, { headers: provider.provider === "google" ? { "x-goog-api-key": key } : provider.provider === "anthropic" ? { "x-api-key": key, "anthropic-version": "2023-06-01" } : { Authorization: "Bearer " + key }, signal: AbortSignal.timeout(5000), cache: "no-store" });
    if (catalogueResponse.ok) {
      const catalogue = await catalogueResponse.json().catch(() => ({}));
      const rows = Array.isArray(catalogue.models) ? catalogue.models : Array.isArray(catalogue.data) ? catalogue.data : [];
      for (const row of rows) {
        const id = String(row.name || row.id || "").replace(/^models\//, "");
        if (!id || id.length > 120) continue;
        if (provider.provider === "google" && !/^gemini-/i.test(id)) continue;
        if (provider.provider === "openai" && !/^(gpt-|o[1-9]|chatgpt-)/i.test(id)) continue;
        if (provider.provider === "anthropic" && !/^claude-/i.test(id)) continue;
        discovered.push(id);
      }
    }
  } catch { /* Use known model fallbacks when catalogue discovery is unavailable. */ }
  const candidates = (singleModelAttempt ? [model] : [model, ...preferred, ...discovered]).filter((id, index, all) => id && all.indexOf(id) === index);
  const failures: string[] = [];
  for (const candidate of candidates) {
    try {
      let response: Response;
      let data: any;
      if (provider.provider === "google") {
        const interactionInput = [system.trim() ? "SYSTEM INSTRUCTIONS:\n" + system.trim() : "", "USER REQUEST:\n" + prompt].filter(Boolean).join("\n\n");
        response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", { method: "POST", headers, signal: AbortSignal.timeout(Math.min(15000, timeoutMs)), cache: "no-store", body: JSON.stringify({ model: candidate.replace(/^models\//, ""), input: interactionInput, store: false }) });
        data = await response.json().catch(() => ({}));
        if (response.ok) {
          const text = Array.isArray(data.steps) ? data.steps.filter((step: any) => step.type === "model_output").flatMap((step: any) => step.content || []).filter((part: any) => part.type === "text").map((part: any) => part.text || "").join("") : String(data.output_text || "");
          if (text.trim()) return { text, inputTokens: Number(data.usage?.total_input_tokens || data.usage?.input_tokens || 0), outputTokens: Number(data.usage?.total_output_tokens || data.usage?.output_tokens || 0), providerRequestId: data.id, model: candidate, fallbackUsed: candidate !== model };
        }
        // Keep the recommended Interactions API as the primary path, but retain
        // generateContent compatibility for older/preview catalogue entries or
        // temporary Interactions API model incompatibilities. This prevents one
        // unsupported model endpoint from taking an otherwise healthy Gemini
        // provider offline for every TGO chatbot and AI employee.
        if ([400, 404, 405, 501].includes(response.status)) {
          const legacyResponse = await fetch(base + "/models/" + encodeURIComponent(candidate.replace("models/", "")) + ":generateContent", {
            method: "POST",
            headers,
            signal: AbortSignal.timeout(timeoutMs),
            cache: "no-store",
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: system }] },
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.2, maxOutputTokens: 4096 },
            }),
          });
          const legacyData = await legacyResponse.json().catch(() => ({}));
          if (legacyResponse.ok) {
            const legacyText = (legacyData.candidates?.[0]?.content?.parts || []).map((part: any) => String(part.text || "")).join("");
            if (legacyText.trim()) return {
              text: legacyText,
              inputTokens: Number(legacyData.usageMetadata?.promptTokenCount || 0),
              outputTokens: Number(legacyData.usageMetadata?.candidatesTokenCount || 0),
              providerRequestId: legacyData.responseId,
              model: candidate,
              fallbackUsed: candidate !== model,
            };
          }
          failures.push(candidate + " (Interactions HTTP " + response.status + "; generateContent HTTP " + legacyResponse.status + "): " + String(legacyData?.error?.message || data?.error?.message || "Both Gemini generation endpoints failed.").slice(0, 260));
          continue;
        }
      } else if (provider.provider === "anthropic") {
        response = await fetch(base + "/messages", { method: "POST", headers, signal: AbortSignal.timeout(timeoutMs), cache: "no-store", body: JSON.stringify({ model: candidate, system, max_tokens: 4096, temperature: 0.2, messages: [{ role: "user", content: prompt }] }) });
        data = await response.json().catch(() => ({}));
        if (response.ok) {
          const text = (data.content || []).filter((part: { type?: string }) => part.type === "text").map((part: { text?: string }) => part.text || "").join("");
          if (text.trim()) return { text, inputTokens: Number(data.usage?.input_tokens || 0), outputTokens: Number(data.usage?.output_tokens || 0), providerRequestId: data.id, model: candidate, fallbackUsed: candidate !== model };
        }
      } else {
        response = await fetch(base + "/chat/completions", { method: "POST", headers, signal: AbortSignal.timeout(timeoutMs), cache: "no-store", body: JSON.stringify({ model: candidate, temperature: 0.2, max_tokens: 4096, messages: [{ role: "system", content: system }, { role: "user", content: prompt }] }) });
        data = await response.json().catch(() => ({}));
        if (response.ok) {
          const text = String(data.choices?.[0]?.message?.content || "");
          if (text.trim()) return { text, inputTokens: Number(data.usage?.prompt_tokens || 0), outputTokens: Number(data.usage?.completion_tokens || 0), providerRequestId: data.id, model: candidate, fallbackUsed: candidate !== model };
        }
      }
      const message = String(data?.error?.message || data?.message || "Provider returned no completion.").slice(0, 260);
      failures.push(candidate + " (HTTP " + response.status + "): " + message);
      if ([401, 403].includes(response.status)) break;
    } catch (error) {
      failures.push(candidate + ": " + (error instanceof Error ? error.message : "Request failed."));
    }
  }
  throw new Error("All available models for provider " + provider.name + " failed. " + failures.join(" | ").slice(0, 1400));
}

/**
 * Routes every TGO AI completion through one globally ranked list of
 * live-verified provider/model pairs. Agent identity and memory remain TGO-owned;
 * no agent is pinned to a provider. Attempts share one bounded request budget.
 */
function modelQualityScore(model: string): number {
  const id = model.toLowerCase();
  // Provider-neutral capability heuristic. Live completion success is the
  // availability gate; a failed model is skipped for the next ranked candidate.
  let score = 50;
  if (/opus|gpt-5|o3|o1|gemini.*pro|deepseek-r1|qwen.*max/i.test(id)) score += 45;
  if (/sonnet|gpt-4[.]1(?!-mini|-nano)|gpt-4o(?!-mini)|deepseek-v3/i.test(id)) score += 30;
  if (/haiku|mini|nano|lite|small|flash|fast/i.test(id)) score -= 12;
  if (/preview|experimental/i.test(id)) score -= 5;
  return score;
}
async function discoverProviderModels(provider: any): Promise<string[]> {
  const base = provider.provider === "google" ? "https://generativelanguage.googleapis.com/v1beta"
    : provider.provider === "openai" ? "https://api.openai.com/v1"
    : provider.provider === "anthropic" ? "https://api.anthropic.com/v1"
    : String(provider.baseUrl || "").replace(/\/$/, "");
  let key = "";
  try { key = resolveProviderApiKey(provider.name, provider.provider, provider.encryptedApiKey); }
  catch { return []; }
  const headers: Record<string, string> = provider.provider === "google" ? { "x-goog-api-key": key }
    : provider.provider === "anthropic" ? { "x-api-key": key, "anthropic-version": "2023-06-01" }
    : { Authorization: "Bearer " + key };
  const fallback = provider.provider === "google" ? ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.1-pro-preview"]
    : provider.provider === "anthropic" ? ["claude-opus-4-1", "claude-sonnet-4-5", "claude-3-5-haiku-latest"]
    : provider.provider === "openai" ? ["gpt-4.1", "o3", "gpt-4.1-mini", "gpt-4o-mini"]
    : [String(provider.lastTestedModel || "default")];
  try {
    const response = await fetch(base + "/models", { headers, signal: AbortSignal.timeout(3500), cache: "no-store" });
    if (!response.ok) return [...new Set([provider.lastTestedModel, ...fallback].filter(Boolean) as string[])]
      .filter((id) => supportsTextGenerationModel(provider.provider, id))
      .filter((id) => !(provider.provider === "google" && /^gemini-2\.5-pro(?:-|$)/i.test(id)));
    const body: any = await response.json().catch(() => ({}));
    const rows = Array.isArray(body.models) ? body.models : Array.isArray(body.data) ? body.data : [];
    const discovered = rows.map((row: any) => String(row.name || row.id || "").replace(/^models\//, ""))
      .filter((id: string) => id && id.length < 120 && supportsTextGenerationModel(provider.provider, id))
      .filter((id: string) => !(provider.provider === "google" && /^gemini-2\.5-pro(?:-|$)/i.test(id)));
    return [...new Set([provider.lastTestedModel, ...discovered, ...fallback].filter(Boolean) as string[])]
      .filter((id) => supportsTextGenerationModel(provider.provider, id))
      .filter((id) => !(provider.provider === "google" && /^gemini-2\.5-pro(?:-|$)/i.test(id)));
  } catch {
    return [...new Set([provider.lastTestedModel, ...fallback].filter(Boolean) as string[])]
      .filter((id) => supportsTextGenerationModel(provider.provider, id));
  }
}

/** TGO-wide model router: one global ranking across every verified provider/model. */
export async function runProviderCompletionWithFallback(
  providerId: string,
  model: string,
  system: string,
  prompt: string,
  _scope: AIChatbotScope = "admin",
): Promise<AICompletion> {
  await connectToDatabase();
  // Legacy assignment fields are retained for compatibility but never pin execution.
  // Every chatbot, employee and automation uses the same live cross-provider pool.
  void providerId;
  void model;
  const traceId = randomUUID();
  const storedProviders: any[] = await AIProvider.find({}).select("+encryptedApiKey +apiKeyFingerprint").lean();
  // Mongoose legacy rows can store archivedAt as null. `$exists:false` would
  // silently exclude those valid, unarchived providers from the global pool.
  const failures: string[] = [];
  const eligibleProviders: any[] = storedProviders.filter((provider) =>
    provider.enabled === true && provider.lastTestStatus === "success" && !provider.archivedAt && !provider.disabledAt
  );
  // A provider can have an old successful test while its encrypted credential
  // can no longer be decrypted after an encryption-key rotation. Check that a
  // usable key can actually be resolved before model discovery, so dead
  // Claude/OpenAI rows do not consume routing time or produce misleading
  // "no model candidates" diagnostics. Environment-key recovery remains
  // supported by resolveProviderApiKey().
  const credentialReadyProviders: any[] = [];
  for (const provider of eligibleProviders) {
    try {
      resolveProviderApiKey(provider.name, provider.provider, provider.encryptedApiKey);
      credentialReadyProviders.push(provider);
    } catch {
      const message = provider.name + ": credentials are unavailable. Restore a decryptable saved key or configure the matching server environment key; this provider is skipped until then.";
      failures.push(message);
      await AIExecutionLog.create({
        traceId,
        feature: "ai_provider_credential_check",
        providerId: String(provider._id),
        providerName: provider.name,
        providerType: provider.provider,
        model: "credential-check",
        status: "failure",
        errorCode: "credential_unavailable",
        errorMessage: message,
      }).catch(() => undefined);
    }
  }
  // A duplicated API key must not consume the same provider quota multiple times.
  // Older databases may contain duplicates from before fingerprint uniqueness was enforced.
  const seenCredentialFingerprints = new Set<string>();
  const providers: any[] = credentialReadyProviders.filter((provider) => {
    const fingerprint = String(provider.apiKeyFingerprint || "").trim();
    if (!fingerprint) return true;
    if (seenCredentialFingerprints.has(fingerprint)) return false;
    seenCredentialFingerprints.add(fingerprint);
    return true;
  });
  // The founder can explicitly import/test GEMINI_API_KEY in Vercel without
  // relying on a database provider row being enabled on every deployment.
  // Keep it as a final, provider-independent fallback; never expose the key.
  const environmentGeminiKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim() || "";
  if (!providers.some((provider) => provider.provider === "google")) {
    console.warn("[TGO AI] Google provider inventory", {
      environmentKeyConfigured: Boolean(environmentGeminiKey),
      storedGoogleProviders: storedProviders.filter((provider) => provider.provider === "google").map((provider) => ({ enabled: provider.enabled === true, liveTestPassed: provider.lastTestStatus === "success", archived: Boolean(provider.archivedAt), disabled: Boolean(provider.disabledAt), encryptedCredentialPresent: Boolean(provider.encryptedApiKey) })),
    });
  }
  const storedGoogleProviders = storedProviders.filter((provider) => provider.provider === "google");
  // Do not add a second synthetic provider when an active, live-tested Google
  // provider is already in the registry. Otherwise the same environment key is
  // attempted twice, and the synthetic row's untested preview model burns quota.
  if (environmentGeminiKey && !providers.some((provider) => provider.provider === "google")) {
    const previouslyTestedEnvironmentModel = storedGoogleProviders.find((provider) =>
      provider.name === "Gemini environment provider" && provider.lastTestStatus === "success" && provider.lastTestedModel
    )?.lastTestedModel || "";
    providers.push({
      _id: "__gemini_environment__", name: "Gemini environment provider", provider: "google",
      encryptedApiKey: "", enabled: true, lastTestStatus: "success", lastTestedModel: previouslyTestedEnvironmentModel,
    });
  }
  if (!providers.some((provider) => provider.provider === "google")) {
    const savedState = storedGoogleProviders.length
      ? storedGoogleProviders.map((provider) => `enabled=${provider.enabled === true}, tested=${provider.lastTestStatus === "success"}, archived=${Boolean(provider.archivedAt)}, disabled=${Boolean(provider.disabledAt)}, credential=${Boolean(provider.encryptedApiKey)}`).join("; ")
      : "no saved Google provider record";
    failures.push(`Google provider is not eligible for global routing (${savedState}); GEMINI_API_KEY/GOOGLE_API_KEY runtime value is ${environmentGeminiKey ? "present" : "missing or empty"}.`);
  }
  if (!providers.length) {
    const diagnostic = failures.length ? failures.join(" | ").slice(0, 12000) : "No active, connection-verified provider is available in the global registry.";
    await AIExecutionLog.create({ traceId, feature: "ai_global_fallback_exhausted", model: "provider-inventory", status: "failure", errorCode: "no_eligible_provider", errorMessage: diagnostic }).catch(() => undefined);
    await notifyFounders({
      category: "ai-provider-failure",
      title: "No working AI provider is available",
      body: "The global AI gateway has no eligible provider credentials. Review provider configuration and the AI audit log.",
      href: getAdminBasePath() + "/ai-workforce",
      actionLabel: "Review AI audit log",
      priority: "urgent",
      requiresAction: true,
      dedupeKey: "ai-no-provider:" + Math.floor(Date.now() / (15 * 60 * 1000)),
      sourceType: "AIExecutionLog",
      sourceId: traceId,
    }).catch((error) => console.error("[TGO AI] Could not notify founders about missing provider inventory:", error));
    throw new Error("The AI service is temporarily unavailable. Please try again shortly or contact the appropriate TGO support team.");
  }
  const catalogues = await Promise.all(providers.map(async (provider: any) => ({ provider, models: await discoverProviderModels(provider) })));
  for (const catalogue of catalogues) {
    if (catalogue.models.length) continue;
    const message = catalogue.provider.name + ": provider credentials could not be resolved or no model candidates were discovered.";
    failures.push(message);
    await AIExecutionLog.create({ traceId, feature: "ai_model_discovery", providerId: String(catalogue.provider._id), providerName: catalogue.provider.name, providerType: catalogue.provider.provider, model: "model-discovery", status: "failure", errorCode: "model_discovery_unavailable", errorMessage: message }).catch(() => undefined);
  }
  // Rank the complete cross-provider catalogue by model capability, not by
  // which provider happened to pass a previous test. A prior test is only a
  // discovery hint; every invocation must re-establish current availability.
  const candidates = catalogues.flatMap(({ provider, models }) => models
    .filter((modelName) => supportsTextGenerationModel(provider.provider, modelName))
    .map((modelName) => ({ provider, modelName, score: modelQualityScore(modelName) })))
    .sort((a, b) => b.score - a.score || a.modelName.localeCompare(b.modelName) || String(a.provider.name).localeCompare(String(b.provider.name)));
  const seen = new Set<string>();
  const unavailableProviders = new Set<string>();
  let attempt = 0;
  const routingDeadline = Date.now() + 45000;
  const maximumAttempts = candidates.length;
  for (const candidate of candidates) {
    if (attempt >= maximumAttempts || routingDeadline - Date.now() < 1200) break;
    const providerKey = String(candidate.provider._id);
    if (unavailableProviders.has(providerKey)) continue;
    const identity = providerKey + ":" + candidate.modelName;
    if (seen.has(identity)) continue;
    seen.add(identity);
    attempt += 1;
    const startedAt = Date.now();
    try {
      const result = await runProviderCompletion(String(candidate.provider._id), candidate.modelName, system, prompt, true, Math.min(5000, routingDeadline - Date.now()));
      if (!result.text.trim()) throw new Error("Model returned an empty response.");
      await AIExecutionLog.create({ traceId, feature: "ai_completion", ...(String(candidate.provider._id) === "__gemini_environment__" ? {} : { providerId: String(candidate.provider._id) }), providerName: candidate.provider.name, providerType: candidate.provider.provider, model: candidate.modelName, status: attempt > 1 ? "fallback" : "success", durationMs: Date.now() - startedAt, inputTokens: result.inputTokens, outputTokens: result.outputTokens, fallbackFrom: attempt > 1 ? failures[failures.length - 1]?.slice(0, 300) : undefined }).catch(() => undefined);
      return { ...result, providerId: String(candidate.provider._id), model: result.model || candidate.modelName, fallbackUsed: attempt > 1 };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Model request failed.";
      const match = message.match(/HTTP\s+(\d{3})/i);
      const httpStatus = match ? Number(match[1]) : undefined;
      const errorCode = httpStatus === 429 ? "rate_limit" : httpStatus === 401 || httpStatus === 403 ? "authentication_or_permission" : httpStatus && httpStatus >= 500 ? "provider_server_error" : /timeout|abort/i.test(message) ? "timeout" : "model_unavailable_or_request_failed";
      if (isProviderWideFailure(httpStatus)) unavailableProviders.add(providerKey);
      failures.push(candidate.provider.name + "/" + candidate.modelName + ": " + message);
      await AIExecutionLog.create({ traceId, feature: "ai_completion", ...(String(candidate.provider._id) === "__gemini_environment__" ? {} : { providerId: String(candidate.provider._id) }), providerName: candidate.provider.name, providerType: candidate.provider.provider, model: candidate.modelName, status: "failure", durationMs: Date.now() - startedAt, httpStatus, errorCode, errorMessage: message.slice(0, 1900) }).catch(() => undefined);
    }
  }
  const reason = failures.length ? failures.join(" | ").slice(0, 12000) : "The global model routing time budget expired before a model completed.";
  await AIExecutionLog.create({
    traceId,
    feature: "ai_global_fallback_exhausted",
    model: "all-ranked-models",
    status: "failure",
    errorCode: "all_models_unavailable",
    errorMessage: reason,
  }).catch(() => undefined);
  const bucket = Math.floor(Date.now() / (15 * 60 * 1000));
  await notifyFounders({
    category: "ai-provider-failure",
    title: "AI service availability issue detected",
    body: "The AI gateway could not complete a request after attempting the currently ranked model pool. Open the AI audit log for provider-by-provider diagnostics.",
    href: getAdminBasePath() + "/ai-workforce",
    actionLabel: "Review AI audit log",
    priority: "urgent",
    requiresAction: true,
    dedupeKey: "ai-provider-failure:" + bucket,
    sourceType: "AIExecutionLog",
    sourceId: traceId,
    metadata: { traceId, attemptedModels: attempt, failureCount: failures.length },
  }).catch((error) => console.error("[TGO AI] Could not notify founders about exhausted model fallback:", error));
  // All product surfaces receive one safe, consistent failure message. Detailed
  // provider/model errors are retained in the founder-only AI execution audit log.
  throw new Error("The AI service is temporarily unavailable. Please try again shortly or contact the appropriate TGO support team.");
}
