import { getVerifiedIntegrationCredentials } from "@/lib/integrations/credentials";

type GmailMessageRef = { id: string; threadId?: string };
type GmailMessage = { id: string; threadId?: string; snippet?: string; payload?: Record<string, unknown>; internalDate?: string; labelIds?: string[] };

async function gmailRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const credentials = await getVerifiedIntegrationCredentials("gmail");
  const accessToken = String(credentials?.accessToken || "");
  if (!accessToken) throw new Error("Gmail is not connected with a usable OAuth grant. Reconnect Gmail from the Integration Centre.");
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me" + path, {
    ...init,
    headers: { Authorization: "Bearer " + accessToken, Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...(init.headers || {}) },
    cache: "no-store",
    signal: init.signal || AbortSignal.timeout(15000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = String((payload as { error?: { message?: string } }).error?.message || "Gmail API request failed.");
    throw new Error("Gmail API returned HTTP " + response.status + ": " + message.slice(0, 240));
  }
  return payload as T;
}

function decodeBody(value: string) {
  const normalised = value.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(normalised, "base64").toString("utf8");
}
function collectText(part: Record<string, unknown> | undefined): string {
  if (!part) return "";
  const mimeType = String(part.mimeType || "");
  const body = part.body && typeof part.body === "object" ? part.body as Record<string, unknown> : {};
  const own = typeof body.data === "string" && (mimeType === "text/plain" || mimeType === "text/html") ? decodeBody(body.data) : "";
  const children = Array.isArray(part.parts) ? part.parts as Record<string, unknown>[] : [];
  return [own, ...children.map(collectText)].filter(Boolean).join("\n").slice(0, 30000);
}

export async function searchGmailMessages(queryValue: unknown, maxResultsValue?: unknown) {
  const query = String(queryValue || "").trim();
  if (!query || query.length > 500) throw new Error("A Gmail search query of 1–500 characters is required.");
  const maxResults = Math.max(1, Math.min(25, Number(maxResultsValue) || 10));
  const result = await gmailRequest<{ messages?: GmailMessageRef[]; resultSizeEstimate?: number }>("/messages?q=" + encodeURIComponent(query) + "&maxResults=" + maxResults);
  const messages = await Promise.all((result.messages || []).slice(0, maxResults).map(async (message) => {
    const full = await gmailRequest<GmailMessage>("/messages/" + encodeURIComponent(message.id) + "?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date");
    const headers = ((full.payload?.headers as Array<{name:string;value:string}> | undefined) || []).reduce<Record<string,string>>((acc,h)=>{acc[h.name.toLowerCase()]=h.value;return acc;},{});
    return { id: full.id, threadId: full.threadId, from: headers.from || "", to: headers.to || "", subject: headers.subject || "(no subject)", date: headers.date || "", snippet: full.snippet || "", labels: full.labelIds || [] };
  }));
  return { query, resultSizeEstimate: result.resultSizeEstimate || messages.length, messages };
}

export async function readGmailConversation(threadIdValue: unknown) {
  const threadId = String(threadIdValue || "").trim();
  if (!/^[A-Za-z0-9_-]{5,200}$/.test(threadId)) throw new Error("A valid Gmail thread ID is required.");
  const thread = await gmailRequest<{ id: string; messages?: GmailMessage[] }>("/threads/" + encodeURIComponent(threadId) + "?format=full");
  const messages = (thread.messages || []).slice(-50).map(message => {
    const headers = ((message.payload?.headers as Array<{name:string;value:string}> | undefined) || []).reduce<Record<string,string>>((acc,h)=>{acc[h.name.toLowerCase()]=h.value;return acc;},{});
    return {id:message.id,threadId:message.threadId,from:headers.from||"",to:headers.to||"",cc:headers.cc||"",subject:headers.subject||"(no subject)",date:headers.date||"",messageIdHeader:headers["message-id"]||"",references:headers.references||"",snippet:message.snippet||"",body:collectText(message.payload),labels:message.labelIds||[]};
  });
  return {id:thread.id,messages};
}

export async function readGmailMessage(messageIdValue: unknown) {
  const messageId = String(messageIdValue || "").trim();
  if (!/^[A-Za-z0-9_-]{5,200}$/.test(messageId)) throw new Error("A valid Gmail message ID is required.");
  const message = await gmailRequest<GmailMessage>("/messages/" + encodeURIComponent(messageId) + "?format=full");
  const headers = ((message.payload?.headers as Array<{name:string;value:string}> | undefined) || []).reduce<Record<string,string>>((acc,h)=>{acc[h.name.toLowerCase()]=h.value;return acc;},{});
  return { id: message.id, threadId: message.threadId, from: headers.from || "", to: headers.to || "", cc: headers.cc || "", subject: headers.subject || "(no subject)", date: headers.date || "", messageIdHeader: headers["message-id"] || "", references: headers.references || "", snippet: message.snippet || "", body: collectText(message.payload), labels: message.labelIds || [] };
}

function encodeRaw(value: string) { return Buffer.from(value, "utf8").toString("base64url"); }
function safeHeader(value: unknown, label: string) {
  const text = String(value || "").trim();
  if (!text || /[\r\n]/.test(text) || text.length > 500) throw new Error("A valid " + label + " is required.");
  return text;
}
function buildRaw(input: { to: unknown; subject: unknown; body: unknown; cc?: unknown; replyTo?: unknown; references?: unknown }) {
  const to = safeHeader(input.to, "recipient");
  const subject = safeHeader(input.subject, "subject");
  const body = String(input.body || "");
  if (!body.trim() || body.length > 30000) throw new Error("Message body must contain 1–30,000 characters.");
  const headers = ["To: " + to, "Subject: " + subject, "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: 8bit"];
  if (input.cc) headers.splice(1, 0, "Cc: " + safeHeader(input.cc, "CC recipient"));
  if (input.replyTo) headers.splice(1, 0, "In-Reply-To: " + safeHeader(input.replyTo, "reply reference"));
  if (input.references) headers.splice(1, 0, "References: " + safeHeader(input.references, "message references"));
  return encodeRaw(headers.join("\r\n") + "\r\n\r\n" + body);
}
export async function createGmailDraft(input: { to: unknown; subject: unknown; body: unknown; cc?: unknown; replyTo?: unknown; references?: unknown; threadId?: unknown }) {
  const raw = buildRaw(input);
  const threadId = String(input.threadId || "").trim();
  const draft = await gmailRequest<{ id: string; message?: { id?: string; threadId?: string } }>("/drafts", { method: "POST", body: JSON.stringify({ message: { raw, ...(threadId ? { threadId } : {}) } }) });
  return { draftId: draft.id, messageId: draft.message?.id, threadId: draft.message?.threadId, status: "draft_saved" };
}
export async function replyToGmailMessage(messageIdValue: unknown, bodyValue: unknown) {
  const original = await readGmailMessage(messageIdValue);
  if (!original.from || !original.messageIdHeader || !original.threadId) throw new Error("The original Gmail message does not contain the headers needed for a threaded reply.");
  const subject = /^re:/i.test(original.subject) ? original.subject : "Re: " + original.subject;
  return sendGmailMessage({ to: original.from, subject, body: bodyValue, threadId: original.threadId, replyTo: original.messageIdHeader, references: [original.references, original.messageIdHeader].filter(Boolean).join(" ") });
}
export async function listGmailLabels() {
  const result = await gmailRequest<{ labels?: Array<{ id: string; name: string; type?: string }> }>("/labels");
  return (result.labels || []).map(label => ({ id: label.id, name: label.name, type: label.type || "user" }));
}

export async function updateGmailMessageLabels(messageIdValue: unknown, addLabelIdsValue: unknown = [], removeLabelIdsValue: unknown = []) {
  const messageId = String(messageIdValue || "").trim();
  if (!/^[A-Za-z0-9_-]{5,200}$/.test(messageId)) throw new Error("A valid Gmail message ID is required.");
  const validIds = (value: unknown) => Array.isArray(value) ? value.map(String).filter(id => /^[A-Za-z0-9_-]{1,100}$/.test(id)).slice(0, 50) : [];
  const addLabelIds = validIds(addLabelIdsValue);
  const removeLabelIds = validIds(removeLabelIdsValue);
  if (!addLabelIds.length && !removeLabelIds.length) throw new Error("At least one valid label change is required.");
  return gmailRequest<{ id: string; labelIds?: string[] }>("/messages/" + encodeURIComponent(messageId) + "/modify", {
    method: "POST", body: JSON.stringify({ addLabelIds, removeLabelIds }),
  });
}

export async function setGmailMessageReadState(messageIdValue: unknown, isRead: boolean) {
  return updateGmailMessageLabels(messageIdValue, isRead ? [] : ["UNREAD"], isRead ? ["UNREAD"] : []);
}

export async function readGmailAttachments(messageIdValue: unknown) {
  const messageId = String(messageIdValue || "").trim();
  if (!/^[A-Za-z0-9_-]{5,200}$/.test(messageId)) throw new Error("A valid Gmail message ID is required.");
  const message = await gmailRequest<GmailMessage>("/messages/" + encodeURIComponent(messageId) + "?format=full");
  const found: Array<{ filename: string; mimeType: string; size: number; attachmentId: string }> = [];
  const visit = (part: Record<string, unknown> | undefined) => {
    if (!part) return;
    const body = part.body && typeof part.body === "object" ? part.body as Record<string, unknown> : {};
    if (typeof body.attachmentId === "string") found.push({
      filename: String(part.filename || "attachment"),
      mimeType: String(part.mimeType || "application/octet-stream"),
      size: Number(body.size || 0),
      attachmentId: body.attachmentId,
    });
    const children = Array.isArray(part.parts) ? part.parts as Record<string, unknown>[] : [];
    children.forEach(visit);
  };
  visit(message.payload);
  if (found.length > 20) throw new Error("This message has more than 20 attachments. Narrow the request before reading them.");
  return Promise.all(found.map(async item => {
    const result = await gmailRequest<{ data?: string; size?: number }>("/messages/" + encodeURIComponent(messageId) + "/attachments/" + encodeURIComponent(item.attachmentId));
    const data = String(result.data || "").replace(/-/g, "+").replace(/_/g, "/");
    const buffer = Buffer.from(data, "base64");
    if (buffer.length > 10 * 1024 * 1024) throw new Error("Attachment " + item.filename + " exceeds the 10 MB AI-reading limit.");
    const textLike = /^text\//i.test(item.mimeType) || /json|xml|csv|javascript|typescript|markdown/i.test(item.mimeType + " " + item.filename);
    return {
      filename: item.filename,
      mimeType: item.mimeType,
      size: buffer.length,
      content: textLike ? buffer.toString("utf8").slice(0, 100000) : "",
      base64: textLike ? undefined : buffer.toString("base64"),
    };
  }));
}

export async function sendGmailMessage(input: { to: unknown; subject: unknown; body: unknown; cc?: unknown; replyTo?: unknown; references?: unknown; threadId?: unknown }) {
  const raw = buildRaw(input);
  const threadId = String(input.threadId || "").trim();
  const sent = await gmailRequest<{ id: string; threadId?: string }>("/messages/send", { method: "POST", body: JSON.stringify({ raw, ...(threadId ? { threadId } : {}) }) });
  return { messageId: sent.id, threadId: sent.threadId, status: "sent" };
}
