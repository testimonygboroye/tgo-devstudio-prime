import { NextRequest } from "next/server";
import { handleAIChat } from "@/lib/ai/chatbot-runtime";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=50;
export const GET=(request:NextRequest)=>handleAIChat(request,"workforce","GET");
export const POST=(request:NextRequest)=>handleAIChat(request,"workforce","POST");
export const PATCH=(request:NextRequest)=>handleAIChat(request,"workforce","PATCH");
export const DELETE=(request:NextRequest)=>handleAIChat(request,"workforce","DELETE");
