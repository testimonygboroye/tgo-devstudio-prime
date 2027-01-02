"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Bot, ChevronDown, ExternalLink, MessageCircle, Send, ShieldCheck, ThumbsDown, ThumbsUp, Trash2, X, Copy, Pencil } from "lucide-react";
import PlatformConfirmDialog from "@/components/shared/PlatformConfirmDialog";

type Scope = "public" | "client" | "admin" | "workforce";
type ChatMessage = { messageId: string; role: "user" | "assistant"; content: string; feedback?: "helpful" | "unhelpful"; sources?: string[]; createdAt?: string; retryState?: "pending" | "processing" | "completed" | "failed" };
type ServiceStatus = "unconfigured" | "unverified" | "verified" | "live-success" | "unavailable";
const endpoint: Record<Scope, string> = { public: "/api/public/ai-chat", client: "/api/client/ai-chat", admin: "/api/admin/ai-chat", workforce: "/api/workforce/ai-chat" };
const supportHref: Record<Scope, string> = { public: "/contact", client: "/client/support", admin: "/admin/messages", workforce: "/workspaces" };

export default function AIChatWidget({ scope, adminBasePath = "/admin", showLauncher = true }: { scope: Scope; adminBasePath?: string; showLauncher?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [serviceStatus, setServiceStatus] = useState<ServiceStatus>("unconfigured");
  const [welcome, setWelcome] = useState("Hello. How can I help?");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedChatMessageIds,setSelectedChatMessageIds]=useState<string[]>([]);
  const [copiedMessageId,setCopiedMessageId]=useState<string | null>(null);
  const [copiedSelection,setCopiedSelection]=useState(false);
  const copyTimer=useRef<ReturnType<typeof setTimeout> | null>(null);
  const [chatSearch,setChatSearch]=useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showSupportAction, setShowSupportAction] = useState(false);
  const [confirmClearOpen,setConfirmClearOpen]=useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [launcherPos, setLauncherPos] = useState({ x: 0, y: 0 });
  const [keyboardInset, setKeyboardInset] = useState(0);
  const drag = useRef({ x: 0, y: 0, startX: 0, startY: 0, moved: false, active: false });
  const api = endpoint[scope];
  const support = scope === "admin" ? adminBasePath + "/messages" : supportHref[scope];

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const updateInset = () => setKeyboardInset(Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop));
    updateInset();
    viewport.addEventListener("resize", updateInset);
    viewport.addEventListener("scroll", updateInset);
    window.addEventListener("resize", updateInset);
    return () => {
      viewport.removeEventListener("resize", updateInset);
      viewport.removeEventListener("scroll", updateInset);
      window.removeEventListener("resize", updateInset);
    };
  }, []);

  useEffect(() => {
    if (!showLauncher) return;
    const frame = window.requestAnimationFrame(() => {
      setLauncherPos({ x: Math.max(12, window.innerWidth - 72), y: Math.max(12, window.innerHeight - 72) });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [showLauncher]);

  useEffect(() => {
    if (showLauncher) return;
    const openChat = () => setOpen(true);
    window.addEventListener("tgo:open-ai-chat", openChat);
    return () => window.removeEventListener("tgo:open-ai-chat", openChat);
  }, [showLauncher]);

  const load = useCallback(async () => {
    try {
      const response = await fetch(api, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Assistant could not be loaded.");
      setEnabled(Boolean(data.enabled));
      setServiceStatus(data.enabled ? (data.providerStatus === "verified" ? "verified" : "unverified") : "unconfigured");
      setWelcome(String(data.welcomeMessage || "Hello. How can I help?"));
      setMessages((data.messages || []) as ChatMessage[]);
      setError("");
    } catch {
      setServiceStatus("unavailable");
      setShowSupportAction(true);
      setError("The assistant is temporarily unavailable. Please contact the support team for assistance.");
    }
  }, [api]);

  useEffect(() => { const first=window.setTimeout(()=>void load(),0); const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 30000); return () => {window.clearTimeout(first);window.clearInterval(timer)}; }, [load]);
  useEffect(() => { if (!open) return; const frame = window.requestAnimationFrame(() => { const node = scrollRef.current; if (node) node.scrollTop = node.scrollHeight; }); return () => window.cancelAnimationFrame(frame); }, [open, messages.length]);
  useEffect(()=>{
    if(busy||!enabled)return;
    const pending=messages.find(message=>message.role==="user"&&message.retryState==="pending");
    if(!pending)return;
    let active=true;
    const timer=window.setTimeout(async()=>{
      if(!active||document.visibilityState!=="visible")return;
      setBusy(true);setError("");
      try{const response=await fetch(api,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:pending.content,messageId:pending.messageId,currentPage:pathname})});const data=await response.json();if(!response.ok)throw new Error(data.message||"Provider is still unavailable.");setMessages(current=>[...current.map(item=>item.messageId===pending.messageId?{...item,retryState:"completed" as const}:item),{...data.message,sources:data.sources||[]}]);setServiceStatus("live-success");setShowSupportAction(false);}
      catch{setMessages(current=>current.map(item=>item.messageId===pending.messageId?{...item,retryState:"pending"}:item));}
      finally{setBusy(false);}
    },15000);
    return()=>{active=false;window.clearTimeout(timer)};
  },[busy,enabled,messages,api,pathname]);

  useEffect(() => {
    if (!open || scope === "public") return;
    void fetch("/api/platform/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "read-ai-chat", scope }),
    }).catch(() => undefined);
  }, [open, scope]);
  useEffect(() => {
    if (!open || !("serviceWorker" in navigator)) return;
    const respondToPush = (event: MessageEvent) => {
      if (event.data?.type === "TGO_QUERY_AI_CHAT_OPEN") {
        event.ports?.[0]?.postMessage({ open: true, scope });
      }
    };
    navigator.serviceWorker.addEventListener("message", respondToPush);
    return () => navigator.serviceWorker.removeEventListener("message", respondToPush);
  }, [open, scope]);

  async function send(event?: React.FormEvent) {
    event?.preventDefault();
    const message = draft.trim();
    if (!message || busy || !enabled) return;
    setDraft("");
    setError("");
    setBusy(true);
    const messageId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "tgo-" + Date.now() + "-" + Math.random().toString(36).slice(2);
    setMessages(current => [...current, { messageId, role: "user", content: message, retryState: "pending" }]);
    try {
      const response = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, messageId, currentPage: pathname }) });
      const data = await response.json();
      if (!response.ok) {
        if (data.retryMessageId) {
          setMessages(current => current.map(item => item.messageId === messageId ? { ...item, messageId: data.retryMessageId, retryState: "pending" } : item));
          setError("Your message is saved. TGO will retry automatically when an AI provider becomes available.");
          setShowSupportAction(false);
          return;
        }
        throw new Error(data.message || "The assistant could not answer.");
      }
      setMessages(current => [...current.map(item => item.messageId === messageId ? { ...item, messageId: data.userMessageId || messageId, retryState: "completed" as const } : item), { ...data.message, sources: data.sources || [] }]);
      setServiceStatus("live-success");
      setShowSupportAction(false);
    } catch (cause) {
      setServiceStatus("unavailable");
      setShowSupportAction(true);
      setMessages(current => current.map(item => item.messageId === messageId ? { ...item, retryState: "pending" as const } : item));
      setError(cause instanceof Error ? cause.message : "The assistant is temporarily unavailable. Your message remains visible and will be retried automatically.");
    } finally {
      setBusy(false);
    }
  }

  const visibleChatMessages=messages.filter(message=>!chatSearch.trim()||message.content.toLowerCase().includes(chatSearch.trim().toLowerCase()));
  async function copyChatMessage(message:ChatMessage){
    const owner=message.role==="user"?"You":title;
    try{await navigator.clipboard.writeText(owner+": "+message.content);setError("");setCopiedMessageId(message.messageId);if(copyTimer.current)clearTimeout(copyTimer.current);copyTimer.current=setTimeout(()=>setCopiedMessageId(null),1000);}
    catch{setError("Clipboard access is unavailable. Allow clipboard permission and try again.");}
  }
  async function copySelectedChatMessages(){
    const selected=messages.filter(message=>selectedChatMessageIds.includes(message.messageId));
    if(!selected.length)return;
    try{await navigator.clipboard.writeText(selected.map(message=>(message.role==="user"?"You":title)+": "+message.content).join("\n\n"));setError("");setCopiedSelection(true);if(copyTimer.current)clearTimeout(copyTimer.current);copyTimer.current=setTimeout(()=>setCopiedSelection(false),1000);}
    catch{setError("Clipboard access is unavailable. Allow clipboard permission and try again.");}
  }
  async function editMessage(message:ChatMessage){
    const content=window.prompt("Edit your message and regenerate the AI response:",message.content);
    if(content===null||!content.trim()||content.trim()===message.content)return;
    setBusy(true);setError("");
    try{const response=await fetch(api,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"edit",messageId:message.messageId,content:content.trim()})});const data=await response.json();if(!response.ok)throw new Error(data.message||"Could not edit message.");setMessages(current=>current.map(item=>item.messageId===message.messageId?{...item,content:content.trim(),retryState:"pending" as const}:item).filter(item=>item.role==="user"||item.messageId===message.messageId));}
    catch(error){setError(error instanceof Error?error.message:"Could not edit message.");}finally{setBusy(false);}
  }

  async function feedback(messageId: string, value: "helpful" | "unhelpful") {
    try {
      const response = await fetch(api, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messageId, feedback: value }) });
      if (response.ok) setMessages((current) => current.map((message) => message.messageId === messageId ? { ...message, feedback: value } : message));
    } catch { /* Feedback is optional. */ }
  }

  async function clearHistory() {
    if (busy) return;
    try {
      const response = await fetch(api, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not clear history.");
      setMessages([]);
      setSelectedChatMessageIds([]);setChatSearch("");setConfirmClearOpen(false);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not clear history."); }
  }

  const title = scope === "public" ? "TGO Website Assistant" : scope === "client" ? "Your TGO Client Assistant" : "TGO Internal Assistant";
  function renderHighlighted(content: string) {
    const term = chatSearch.trim().toLocaleLowerCase();
    if (!term) return content;
    const output: React.ReactNode[] = [];
    let cursor = 0;
    let match = content.toLocaleLowerCase().indexOf(term, cursor);
    while (match >= 0) {
      if (match > cursor) output.push(content.slice(cursor, match));
      output.push(<mark key={match} className="rounded bg-amber-300 px-0.5 text-slate-950">{content.slice(match, match + term.length)}</mark>);
      cursor = match + term.length;
      match = content.toLocaleLowerCase().indexOf(term, cursor);
    }
    if (cursor < content.length) output.push(content.slice(cursor));
    return output;
  }
  const subtitle = scope === "public" ? "Public website guidance" : scope === "client" ? "Private to your signed-in account" : "Private to your staff account";

  function pointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (!showLauncher) return;
    drag.current = { x: event.clientX, y: event.clientY, startX: launcherPos.x, startY: launcherPos.y, moved: false, active: true };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function pointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    if (!drag.current.active || !showLauncher) return;
    const dx = event.clientX - drag.current.x, dy = event.clientY - drag.current.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) drag.current.moved = true;
    if (drag.current.moved) setLauncherPos({ x: Math.max(12, Math.min(window.innerWidth - 68, drag.current.startX + dx)), y: Math.max(12, Math.min(window.innerHeight - 68, drag.current.startY + dy)) });
  }
  function pointerUp(event: React.PointerEvent<HTMLButtonElement>) {
    drag.current.active = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  return <div className="font-sans">
    {open && <section className="fixed left-3 right-3 z-[130] sm:left-auto flex w-auto sm:w-[min(410px,calc(100vw-48px))] flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#0d1428] text-white shadow-2xl shadow-black/50 sm:right-6" aria-label={title} style={{ bottom: `calc(${keyboardInset}px + env(safe-area-inset-bottom, 0px) + 12px)`, height: `min(760px, calc(100dvh - ${keyboardInset}px - 24px))` }}>
      <header className="flex flex-col gap-3 border-b border-white/10 bg-[radial-gradient(circle_at_85%_0%,rgba(46,197,240,.2),transparent_40%),linear-gradient(125deg,#17112f,#101b35)] p-4">
        <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200"><Bot size={21}/></span><div><h2 className="text-sm font-bold">{title}</h2><p className="mt-0.5 text-[10px] text-slate-300">{subtitle}</p></div></div>
        <div className="flex items-center gap-1"><button onClick={() => void clearHistory()} title="Clear conversation history" aria-label="Clear conversation history" className="rounded-lg p-2 text-slate-300 hover:bg-white/10"><Trash2 size={16}/></button><button onClick={() => setOpen(false)} title="Minimise assistant" aria-label="Minimise assistant" className="rounded-lg p-2 text-slate-300 hover:bg-white/10"><ChevronDown size={18}/></button></div></div>
        {messages.length>0&&<div className="mt-3 space-y-2 border-t border-white/10 pt-3"><input aria-label="Search chatbot conversation" value={chatSearch} onChange={event=>setChatSearch(event.target.value)} placeholder="Search this conversation…" className="w-full min-w-0 rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500"/><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[10px] text-slate-400">{selectedChatMessageIds.length} selected · {visibleChatMessages.length} shown</span><button type="button" onClick={()=>void copySelectedChatMessages()} disabled={!selectedChatMessageIds.length} className="rounded-lg border border-violet-300/30 px-3 py-1.5 text-[10px] text-violet-200 disabled:opacity-40">{copiedSelection ? "Copied" : "Copy selected messages"}</button></div></div>}
      </header>
      <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <div className="rounded-2xl border border-cyan-300/10 bg-cyan-300/5 p-3 text-xs leading-5 text-slate-300"><span className="mb-1 flex items-center gap-2 font-semibold text-cyan-200"><ShieldCheck size={14}/> Privacy boundary</span>{scope === "public" ? "This assistant answers public website questions. Sign in to the client portal for private account details." : scope === "client" ? "Your answers are limited to your own signed-in account and public website information." : "This assistant uses only your authorised staff context and cannot disclose other people's private records."}</div>
        {!messages.length && <div className="rounded-2xl border border-white/10 bg-white/[.04] p-4"><p className="text-xs font-semibold text-cyan-200">{welcome}</p><p className="mt-2 text-xs leading-5 text-slate-400">Ask a question in natural language. The assistant can explain and guide, but cannot make changes or execute tasks.</p></div>}
{visibleChatMessages.map((message) => <div key={message.messageId} className={message.role === "user" ? "ml-8 rounded-2xl rounded-br-md bg-gradient-to-br from-violet-600 to-cyan-600 p-3 text-sm text-white" : "mr-3 rounded-2xl rounded-bl-md border border-white/10 bg-white/[.05] p-3 text-sm text-slate-100"}>
          <div className="mb-2 flex items-center justify-between gap-2"><label className="flex items-center gap-1 text-[10px] text-white/60"><input type="checkbox" checked={selectedChatMessageIds.includes(message.messageId)} onChange={event=>setSelectedChatMessageIds(ids=>event.target.checked?[...ids,message.messageId]:ids.filter(id=>id!==message.messageId))}/>Select</label><button type="button" onClick={()=>void copyChatMessage(message)} title={copiedMessageId===message.messageId?"Copied":"Copy message"} aria-label={copiedMessageId===message.messageId?"Copied":"Copy message"} className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 text-cyan-200">{copiedMessageId===message.messageId?<ShieldCheck size={14}/>:<Copy size={14}/>}</button>{message.role==="user"&&<button type="button" onClick={()=>void editMessage(message)} title="Edit and regenerate" aria-label="Edit and regenerate" className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 text-cyan-100"><Pencil size={14}/></button>}</div><p className="whitespace-pre-wrap break-words leading-6">{renderHighlighted(message.content)}</p>{message.role==="user"&&message.retryState==="pending"&&<p className="mt-2 text-[10px] text-cyan-100">Waiting for an available AI provider · automatic retry enabled</p>}
          {message.role === "assistant" && <><div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2"><button onClick={() => void feedback(message.messageId, "helpful")} aria-label="Helpful answer" className={`rounded-md p-1.5 ${message.feedback === "helpful" ? "bg-emerald-400/20 text-emerald-300" : "text-slate-400 hover:bg-white/10"}`}><ThumbsUp size={13}/></button><button onClick={() => void feedback(message.messageId, "unhelpful")} aria-label="Unhelpful answer" className={`rounded-md p-1.5 ${message.feedback === "unhelpful" ? "bg-rose-400/20 text-rose-300" : "text-slate-400 hover:bg-white/10"}`}><ThumbsDown size={13}/></button><span className="text-[10px] text-slate-500">Was this useful?</span></div>{message.sources?.length ? <div className="mt-2 text-[10px] text-slate-400">Based on: {message.sources.slice(0, 3).join(" · ")}</div> : null}</>}
        </div>)}
        {busy && <div className="mr-10 rounded-2xl border border-white/10 bg-white/[.05] p-3 text-xs text-cyan-200">Thinking…</div>}
        {error && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-xs text-rose-200">{error}</p>}{showSupportAction && <a href={support} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2.5 text-xs font-semibold text-white">Contact support <ExternalLink size={13}/></a>}
      </div>
      <div className="border-t border-white/10 bg-black/20 p-3"><form onSubmit={send} className="flex items-end gap-2"><textarea rows={2} maxLength={20000} disabled={!enabled} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Ask your question…" className="min-h-11 max-h-28 min-w-0 flex-1 resize-y rounded-xl border border-white/10 bg-slate-900 px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-400"/><button disabled={busy || !enabled || !draft.trim()} aria-label="Send message" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white disabled:opacity-40"><Send size={17}/></button></form><div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-slate-500"><span>{!enabled ? "AI assistant is not enabled" : serviceStatus === "live-success" ? "Live response succeeded" : serviceStatus === "verified" ? "Provider test passed · live response not yet verified" : serviceStatus === "unavailable" ? "AI generation unavailable · check provider diagnostics" : "Configured · live provider test required"}</span><a href={support} className="inline-flex items-center gap-1 text-cyan-300 hover:underline">Contact support <ExternalLink size={10}/></a></div></div>
    </section>}
    <PlatformConfirmDialog open={confirmClearOpen} title="Clear this assistant conversation?" description="This removes the conversation history for this signed-in account. This cannot be undone." confirmLabel="Clear history" destructive onCancel={()=>setConfirmClearOpen(false)} onConfirm={clearHistory}/>{showLauncher && <button onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} onClick={() => { if (drag.current.moved) { drag.current.moved = false; return; } setOpen((value) => !value); }} aria-label={open ? "Close AI assistant" : "Open AI assistant"} title="Drag to reposition · Tap to open" className="fixed z-[125] flex h-14 w-14 touch-none cursor-grab items-center justify-center rounded-full border border-cyan-200/30 bg-gradient-to-br from-violet-600 to-cyan-500 text-white shadow-xl shadow-violet-950/40 transition hover:scale-105 active:cursor-grabbing" style={{ left: launcherPos.x || undefined, top: launcherPos.y || undefined, right: launcherPos.x ? undefined : 16, bottom: launcherPos.y ? undefined : 16 }}>{open ? <X size={22}/> : <MessageCircle size={23}/>}</button>}
  </div>;
}
