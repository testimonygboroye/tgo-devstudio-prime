import {NextRequest,NextResponse} from "next/server";
import {getServerSession} from "@/lib/auth/serverSession";
import {connectToDatabase} from "@/lib/db";
import {searchGmailMessages,readGmailMessage,readGmailConversation,readGmailAttachments,listGmailLabels,updateGmailMessageLabels,setGmailMessageReadState,createGmailDraft,sendGmailMessage} from "@/lib/ai/gmail-tools";
import {writePlatformAuditEvent} from "@/lib/platform/audit";
export const dynamic="force-dynamic";
function fail(message:string,status=400){return NextResponse.json({ok:false,error:message},{status});}
async function authorize(){const session=await getServerSession();if(!session)return {session:null,response:fail("Authentication required.",401)};if(!session.role?.isFounderRole&&!session.role?.featurePermissions?.includes("platform.integrations.manage"))return {session:null,response:fail("Founder or authorised integration-management permission required.",403)};await connectToDatabase();return {session,response:null};}
export async function GET(request:NextRequest){const auth=await authorize();if(auth.response)return auth.response;try{const q=request.nextUrl.searchParams.get("q")||"in:inbox";const [result,labels]=await Promise.all([searchGmailMessages(q,25),listGmailLabels()]);return NextResponse.json({ok:true,...result,labels},{headers:{"Cache-Control":"private, no-store"}});}catch(error){return fail(error instanceof Error?error.message:"Gmail inbox could not be loaded.",502);}}
export async function POST(request:NextRequest){const auth=await authorize();if(auth.response)return auth.response;const session=auth.session!;let body:Record<string,unknown>;try{body=await request.json();}catch{return fail("Invalid Gmail request body.");}const action=String(body.action||"");try{let result:unknown;
 if(action==="search")result=await searchGmailMessages(body.query,body.maxResults);
 else if(action==="read")result=await readGmailMessage(body.messageId);
 else if(action==="thread")result=await readGmailConversation(body.threadId);
 else if(action==="attachments")result=await readGmailAttachments(body.messageId);
 else if(action==="labels")result=await listGmailLabels();
 else if(action==="mark_read"||action==="mark_unread")result=await setGmailMessageReadState(body.messageId,action==="mark_read");
 else if(action==="modify_labels")result=await updateGmailMessageLabels(body.messageId,body.addLabelIds,body.removeLabelIds);
 else if(action==="ai_draft"){
  const prompt=String(body.prompt||"").trim();if(prompt.length<5||prompt.length>12000)return fail("Provide email context or a draft of 5–12,000 characters.");
  const {runProviderCompletionWithFallback}=await import("@/lib/ai/provider-runtime");
  const completion=await runProviderCompletionWithFallback("","", "You are TGO DevStudio's email writing assistant. Draft or improve business email copy using only the supplied facts. Do not invent commitments, dates, prices, attachments, or actions. Return only the email body, with a professional, clear and human tone. Never send email.",prompt,"admin");
  result={draftText:completion.text,providerId:completion.providerId,model:completion.model};
  }
  else if(action==="draft"||action==="reply_draft"){
  let input={to:body.to,subject:body.subject,body:body.body,cc:body.cc,threadId:body.threadId,replyTo:body.replyTo,references:body.references};
  if(action==="reply_draft"){const original=await readGmailMessage(body.messageId);if(!original.from||!original.threadId||!original.messageIdHeader)return fail("Original message is missing threaded-reply headers.");input={to:original.from,subject:/^re:/i.test(original.subject)?original.subject:"Re: "+original.subject,body:body.body,cc:undefined,threadId:original.threadId,replyTo:original.messageIdHeader,references:[original.references,original.messageIdHeader].filter(Boolean).join(" ")};}
  result=await createGmailDraft(input);
 }else if(action==="send_approved"){
  if(!session.role?.isFounderRole||body.approved!==true)return fail("Only an authenticated founder can approve and send this email.",403);
  result=await sendGmailMessage({to:body.to,subject:body.subject,body:body.body,cc:body.cc,threadId:body.threadId,replyTo:body.replyTo,references:body.references});
 }else return fail("Unsupported Gmail action.");
 await writePlatformAuditEvent({actorType:"human",actorId:String(session.user._id),actorLabel:session.user.name,action:"gmail."+action,module:"integrations",targetType:"gmail_message",targetId:String(body.messageId||"draft"),outcome:"success",metadata:{approved:action==="send_approved"&&body.approved===true,recipient:action==="send_approved"||action==="draft"||action==="reply_draft"?String(body.to||"").slice(0,200):undefined}}).catch(error=>console.error("[Gmail] Audit write failed after operation:",error));
 return NextResponse.json({ok:true,result,message:action==="send_approved"?"Email sent with explicit founder approval.":action==="ai_draft"?"AI draft prepared. Review it before saving or sending.":action.includes("draft")||action==="draft"?"Draft saved in Gmail.":"Gmail operation completed."});
 }catch(error){return fail(error instanceof Error?error.message:"Gmail operation failed.",502);}}
