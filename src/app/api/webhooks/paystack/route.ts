import {allocateRefundAcrossPayment} from "@/lib/finance/ledger";
import {NextRequest,NextResponse} from "next/server";
import mongoose from "mongoose";
import {verifyPaystackWebhookSignature} from "@/lib/payments/paystack-webhook";
import {verifyAndRecordPaystackPayment} from "@/lib/payments/paystack";
import {writePlatformAuditEvent} from "@/lib/platform/audit";
import FinanceRefund from "@/models/FinanceRefund";
import PaymentTransaction from "@/models/PaymentTransaction";
import FinancialLedgerEntry from "@/models/FinancialLedgerEntry";
import CommercialOrder from "@/models/CommercialOrder";
import FinanceInvoice from "@/models/FinanceInvoice";

import {connectToDatabase} from "@/lib/db";
import {getVerifiedIntegrationCredentials} from "@/lib/integrations/credentials";
import {awardEngagementPoints} from "@/lib/engagement/award";
import {EngagementRedemption} from "@/models/Engagement";
import { notifyUser, notifyFounders } from "@/lib/platform/notifications";
import { getAdminBasePath } from "@/lib/adminPath";
import { toMinorUnits } from "@/lib/payments/money";
export const runtime="nodejs";
export const dynamic="force-dynamic";

export async function POST(request:NextRequest){
 const rawBody=Buffer.from(await request.arrayBuffer());
 const integrationCredentials=await getVerifiedIntegrationCredentials("paystack").catch(()=>null);
 const verified=verifyPaystackWebhookSignature({
  rawBody,signatureHeader:request.headers.get("paystack-signature"),
  legacySignatureHeader:request.headers.get("x-paystack-signature"),
  webhookSecret:process.env.PAYSTACK_WEBHOOK_SECRET||integrationCredentials?.webhookSecret,
  secretKey:process.env.PAYSTACK_SECRET_KEY||integrationCredentials?.secretKey,
 });
 if(!verified)return NextResponse.json({error:"Invalid or expired Paystack webhook signature."},{status:401});
 let event:unknown;try{event=JSON.parse(rawBody.toString("utf8"));}catch{return NextResponse.json({error:"Invalid webhook payload."},{status:400});}
 if(!event||typeof event!=="object"||Array.isArray(event))return NextResponse.json({error:"Invalid webhook payload."},{status:400});
 const payload=event as Record<string,unknown>;
 if(payload.event==="ping")return NextResponse.json({received:true,ping:true});
 const data=payload.data&&typeof payload.data==="object"&&!Array.isArray(payload.data)?payload.data as Record<string,unknown>:{};
 if(payload.event==="bank.transfer.rejected"){
  await connectToDatabase();
  const rejectedReference=String(data.reference||"");
  if(!rejectedReference)return NextResponse.json({error:"Rejected bank transfer event is missing its reference."},{status:400});
  const payment=await PaymentTransaction.findOne({reference:rejectedReference});
  if(!payment)return NextResponse.json({received:true,ignored:true,reason:"No matching TGO payment reference."});
  if(payment.status==="pending"){
   payment.status="failed";
   payment.paymentMethod="bank_transfer";
   payment.failureReason=String(data.gateway_response||data.message||"Paystack rejected the bank transfer because the amount was incorrect or the transaction was flagged for review.").slice(0,1000);
   await payment.save();
   if(payment.couponCode)await EngagementRedemption.updateOne({couponCode:payment.couponCode,couponStatus:"reserved",couponPaymentReference:rejectedReference},{$set:{couponStatus:"issued"},$unset:{couponPaymentReference:1}});
   await writePlatformAuditEvent({actorType:"system",actorId:"paystack-webhook",actorLabel:"Paystack rejected bank transfer webhook",action:"commerce.bank_transfer_rejected",module:"finance",targetType:"payment_transaction",targetId:String(payment._id),outcome:"failure",metadata:{reference:rejectedReference,amount:payment.amount,currency:payment.currency,reason:payment.failureReason}});
   await Promise.all([
    notifyUser(payment.clientId,{category:"payment-failed",title:"Bank transfer was not accepted",body:"Paystack did not accept the transfer for "+rejectedReference+". No payment has been applied to your invoice. Check the transfer amount and start a new payment if needed.",href:"/client/finance",actionLabel:"Review payment",priority:"high",requiresAction:true,sourceType:"PaymentTransaction",sourceId:String(payment._id)}),
    notifyFounders({category:"payment-failed",title:"Bank transfer rejected",body:"Paystack rejected bank transfer "+rejectedReference+". Review the transaction before taking further action.",href:getAdminBasePath()+"/finance",actionLabel:"Review payment",priority:"high",requiresAction:true,sourceType:"PaymentTransaction",sourceId:String(payment._id)}),
   ]).catch(error=>console.error("[Notifications] Rejected transfer notifications failed:",error));
  }
  return NextResponse.json({received:true,processed:true});
 }
 if(payload.event==="charge.failed"){
  await connectToDatabase();
  const failedReference=String(data.reference||"");
  if(!failedReference)return NextResponse.json({error:"Failed charge event is missing its reference."},{status:400});
  const payment=await PaymentTransaction.findOne({reference:failedReference,status:"pending"});
  if(payment){
   payment.status="failed";payment.failureReason=String(data.gateway_response||"Paystack reported a failed charge.").slice(0,1000);await payment.save();
   if(payment.couponCode)await EngagementRedemption.updateOne({couponCode:payment.couponCode,couponStatus:"reserved",couponPaymentReference:failedReference},{$set:{couponStatus:"issued"},$unset:{couponPaymentReference:1}});
   await writePlatformAuditEvent({actorType:"system",actorId:"paystack-webhook",actorLabel:"Paystack failed charge webhook",action:"commerce.payment_failed",module:"finance",targetType:"payment_transaction",targetId:String(payment._id),outcome:"failure",metadata:{reference:failedReference}});
   await Promise.all([
    notifyUser(payment.clientId,{category:"payment-failed",title:"Payment could not be completed",body:"Your payment "+failedReference+" was not successful. You can review the payment in your client portal.",href:"/client/finance",actionLabel:"Review payment",priority:"high",requiresAction:true,sourceType:"PaymentTransaction",sourceId:String(payment._id)}),
    notifyFounders({category:"payment-failed",title:"Customer payment failed",body:"Paystack reported a failed payment: "+failedReference+".",href:getAdminBasePath()+"/finance",actionLabel:"Review payment",priority:"high",sourceType:"PaymentTransaction",sourceId:String(payment._id)}),
   ]).catch(error=>console.error("[Notifications] Failed payment notifications could not be saved:",error));
  }
  return NextResponse.json({received:true,processed:Boolean(payment)});
 }
 if(["charge.dispute.create","charge.dispute.remind","charge.dispute.resolve"].includes(String(payload.event))){
  await connectToDatabase();
  const disputeReference=String(data.reference||"");
  const disputeTransactionId=String(data.transaction||data.id||"");
  const payment=disputeReference
    ? await PaymentTransaction.findOne({reference:disputeReference,provider:"paystack"})
    : await PaymentTransaction.findOne({provider:"paystack",providerTransactionId:disputeTransactionId});
  if(!payment)return NextResponse.json({received:true,ignored:true,reason:"Disputed payment reference was not found in TGO."});
  if(payload.event==="charge.dispute.resolve"){
   try{const reconciled=await verifyAndRecordPaystackPayment(payment.reference);return NextResponse.json({received:true,processed:true,status:reconciled?.status||"unknown"});}
   catch(error){return NextResponse.json({received:true,processed:false,requiresReview:true,message:error instanceof Error?error.message:"Dispute resolution requires manual reconciliation."});}
  }
  if(payment.status==="paid"){
   payment.status="pending_review";
   payment.failureReason="Paystack reported an open dispute for this transaction. Delivery clearance is paused pending resolution.";
   await payment.save();
   const paid=await PaymentTransaction.aggregate([{$match:{orderId:payment.orderId,status:{$in:["paid","partially_refunded","refunded"]}}},{$addFields:{netAllocatedMinor:{$max:[0,{$subtract:[{$ifNull:["$allocatedAmountMinor",{$max:[0,{$subtract:["$amountMinor",{$ifNull:["$overpaymentMinor",0]}]}]}]},{$ifNull:["$refundedAllocatedMinor",0]}]}]}}},{$group:{_id:null,total:{$sum:"$netAllocatedMinor"}}}]);
   const order=await CommercialOrder.findById(payment.orderId);
   if(order){const totalPaid=Number(paid[0]?.total||0);order.paymentStatus=totalPaid>=toMinorUnits(order.amount,order.currency)?"paid":totalPaid>0?"partially_paid":"pending";await order.save();}
   const invoice=await FinanceInvoice.findOne({orderId:payment.orderId,clientId:payment.clientId,status:{$nin:["draft","void"]}});
   if(invoice){invoice.amountPaidMinor=Math.min(invoice.totalMinor,Number(paid[0]?.total||0));invoice.balanceMinor=Math.max(0,invoice.totalMinor-invoice.amountPaidMinor);invoice.status=invoice.balanceMinor===0?"paid":invoice.amountPaidMinor>0?"partially_paid":"issued";await invoice.save();}
   await writePlatformAuditEvent({actorType:"system",actorId:"paystack-dispute-webhook",actorLabel:"Paystack dispute webhook",action:"commerce.payment_disputed",module:"finance",targetType:"payment_transaction",targetId:String(payment._id),outcome:"failure",metadata:{reference:payment.reference,event:payload.event}});
   await Promise.all([
    notifyUser(payment.clientId,{category:"payment-review",title:"Payment requires review",body:"Paystack has opened a dispute for payment "+payment.reference+". TGO has paused payment clearance while the provider resolves it.",href:"/client/finance",actionLabel:"View payment",priority:"urgent",requiresAction:true,sourceType:"PaymentTransaction",sourceId:String(payment._id)}),
    notifyFounders({category:"payment-review",title:"Paystack payment dispute opened",body:"Payment "+payment.reference+" is under dispute. Delivery clearance has been paused pending provider resolution.",href:getAdminBasePath()+"/finance",actionLabel:"Review payment",priority:"urgent",requiresAction:true,sourceType:"PaymentTransaction",sourceId:String(payment._id)}),
   ]).catch(error=>console.error("[Notifications] Dispute notifications failed:",error));
  }
  return NextResponse.json({received:true,processed:true,status:payment.status});
 }
 if(["refund.processed","refund.failed","refund.pending","refund.processing"].includes(String(payload.event))){
  await connectToDatabase();
  const providerRefundId=String(data.id||"");if(!providerRefundId)return NextResponse.json({error:"Refund event is missing its provider refund id."},{status:400});
  const refund=await FinanceRefund.findOne({providerReference:providerRefundId});if(!refund)return NextResponse.json({received:true,ignored:true,reason:"Refund is not managed by this finance workspace."});
  if(payload.event==="refund.failed"){
   refund.status="failed";refund.failureReason=String(data.failure_reason||data.message||"Paystack reported that the refund failed.");await refund.save();await PaymentTransaction.updateOne({_id:refund.paymentTransactionId,excessResolutionStatus:"refund_requested"},{$set:{excessResolutionStatus:"pending"},$unset:{excessResolvedAt:1,excessResolvedBy:1,excessResolutionReference:1}});
   await writePlatformAuditEvent({actorType:"system",actorId:"paystack-webhook",actorLabel:"Paystack refund webhook",action:"finance.refund_failed",module:"finance",targetType:"finance_refund",targetId:String(refund._id),outcome:"failure",metadata:{reference:refund.reference,providerRefundId}});
   await Promise.all([
    notifyUser(refund.clientId,{category:"refund-failed",title:"Refund could not be completed",body:"Your refund "+refund.reference+" could not be completed. TGO Support will review it.",href:"/client/finance",actionLabel:"View refund",priority:"high",requiresAction:true,sourceType:"FinanceRefund",sourceId:String(refund._id)}),
    notifyFounders({category:"refund-failed",title:"Customer refund failed",body:"Refund "+refund.reference+" failed at the payment provider.",href:getAdminBasePath()+"/finance",actionLabel:"Review refund",priority:"urgent",requiresAction:true,sourceType:"FinanceRefund",sourceId:String(refund._id)}),
   ]).catch(error=>console.error("[Notifications] Failed refund notifications could not be saved:",error));
   return NextResponse.json({received:true,processed:true});
  }
  if(payload.event==="refund.pending"||payload.event==="refund.processing"){
   refund.status="processing";await refund.save();return NextResponse.json({received:true,processed:true});
  }
  const dbSession=await mongoose.startSession();
  try{
   await dbSession.withTransaction(async()=>{
    const current=await FinanceRefund.findById(refund._id).session(dbSession);if(!current)throw new Error("Refund record disappeared.");
    if(current.status==="processed")return;
    const payment=await PaymentTransaction.findById(current.paymentTransactionId).session(dbSession);if(!payment)throw new Error("Original payment record was not found.");
    current.status="processed";current.processedAt=new Date();await current.save({session:dbSession});
    const previousRefundMinor=Number(payment.refundAmountMinor||0);const previousAllocatedRefundMinor=Number(payment.refundedAllocatedMinor||0);const {allocatedRefundMinor,excessRefundMinor}=allocateRefundAcrossPayment({refundAmountMinor:current.amountMinor,previousRefundMinor,previousAllocatedRefundMinor,overpaymentMinor:Number(payment.overpaymentMinor||0),allocatedAmountMinor:Number(payment.allocatedAmountMinor||payment.amountMinor)});payment.refundAmountMinor=previousRefundMinor+current.amountMinor;payment.refundedAllocatedMinor=previousAllocatedRefundMinor+allocatedRefundMinor;if(Number(payment.overpaymentMinor||0)>0&&payment.refundAmountMinor-payment.refundedAllocatedMinor>=Number(payment.overpaymentMinor||0))payment.excessResolutionStatus="refunded";payment.status=payment.refundAmountMinor>=payment.amountMinor?"refunded":"partially_refunded";await payment.save({session:dbSession});const common={refundId:current._id,paymentTransactionId:payment._id,orderId:payment.orderId,clientId:payment.clientId,currency:payment.currency,source:"refund" as const,sourceReference:current.reference,postedAt:new Date(),metadata:{allocatedRefundMinor,excessRefundMinor}};const entries=[...(allocatedRefundMinor>0?[{entryKey:current.reference+":client-advance-debit",...common,amountMinor:allocatedRefundMinor,accountCode:"client_advance" as const,direction:"debit" as const}]:[]),...(excessRefundMinor>0?[{entryKey:current.reference+":excess-clearing-debit",...common,amountMinor:excessRefundMinor,accountCode:"bank_transfer_clearing" as const,direction:"debit" as const}]:[]),{entryKey:current.reference+":cash-credit",...common,amountMinor:current.amountMinor,accountCode:"cash" as const,direction:"credit" as const}];await FinancialLedgerEntry.insertMany(entries as Parameters<typeof FinancialLedgerEntry.insertMany>[0],{session:dbSession});
    const order=await CommercialOrder.findById(payment.orderId).session(dbSession);
    if(order){
     const totals=await PaymentTransaction.aggregate([{$match:{orderId:order._id,status:{$in:["paid","partially_refunded","refunded"]}}},{$addFields:{netAllocatedMinor:{$max:[0,{$subtract:[{$ifNull:["$allocatedAmountMinor",{$max:[0,{$subtract:["$amountMinor",{$ifNull:["$overpaymentMinor",0]}]}]}]},{$ifNull:["$refundedAllocatedMinor",0]}]}]}}},{$group:{_id:null,netPaid:{$sum:"$netAllocatedMinor"}}}]).session(dbSession);
     const netPaid=Number(totals[0]?.netPaid||0);order.paymentStatus=netPaid>=toMinorUnits(order.amount,order.currency)?"paid":netPaid>0?"partially_paid":"pending";await order.save({session:dbSession});
     const invoice=await FinanceInvoice.findOne({orderId:order._id,clientId:payment.clientId,status:{$nin:["draft","void"]}}).session(dbSession);
     if(invoice){const invoiceTotals=await PaymentTransaction.aggregate([{$match:{orderId:order._id,invoiceId:invoice._id,status:{$in:["paid","partially_refunded","refunded"]}}},{$addFields:{netAllocatedMinor:{$max:[0,{$subtract:[{$ifNull:["$allocatedAmountMinor",{$max:[0,{$subtract:["$amountMinor",{$ifNull:["$overpaymentMinor",0]}]}]}]},{$ifNull:["$refundedAllocatedMinor",0]}]}]}}},{$group:{_id:null,netPaid:{$sum:"$netAllocatedMinor"}}}]).session(dbSession);invoice.amountPaidMinor=Math.max(0,Math.min(invoice.totalMinor,Number(invoiceTotals[0]?.netPaid||0)));invoice.balanceMinor=Math.max(0,invoice.totalMinor-invoice.amountPaidMinor);invoice.status=invoice.amountPaidMinor===0?"issued":invoice.balanceMinor===0?"paid":"partially_paid";await invoice.save({session:dbSession});}
    }
   });
  }finally{await dbSession.endSession();}
  await writePlatformAuditEvent({actorType:"system",actorId:"paystack-webhook",actorLabel:"Paystack refund webhook",action:"finance.refund_processed",module:"finance",targetType:"finance_refund",targetId:String(refund._id),outcome:"success",metadata:{reference:refund.reference,providerRefundId}});
  await Promise.all([
   notifyUser(refund.clientId,{category:"refund-processed",title:"Your refund has been processed",body:"Refund "+refund.reference+" has been processed.",href:"/client/finance",actionLabel:"View refund",priority:"normal",sourceType:"FinanceRefund",sourceId:String(refund._id)}),
   notifyFounders({category:"refund-processed",title:"Customer refund processed",body:"Refund "+refund.reference+" was processed successfully.",href:getAdminBasePath()+"/finance",actionLabel:"View refund",priority:"normal",sourceType:"FinanceRefund",sourceId:String(refund._id)}),
  ]).catch(error=>console.error("[Notifications] Refund notifications could not be saved:",error));
  return NextResponse.json({received:true,processed:true});
 }
 if(payload.event!=="charge.success")return NextResponse.json({received:true,ignored:true});
 const reference=String(data.reference||"");
 if(!/^TGO_[A-Z0-9]{24}$/.test(reference))return NextResponse.json({error:"Unknown payment reference."},{status:400});
 await connectToDatabase();
 const expectedPayment=await PaymentTransaction.findOne({reference});
 if(!expectedPayment)return NextResponse.json({error:"Unknown payment reference."},{status:400});
 const webhookTransactionId=String(data.id||"");if(["paid","partially_refunded","refunded"].includes(expectedPayment.status)&&(!webhookTransactionId||String(expectedPayment.providerTransactionId||"")===webhookTransactionId))return NextResponse.json({received:true,processed:true,duplicate:true});
 const receivedAmount=Number(data.amount);
 const receivedCurrency=String(data.currency||"").toUpperCase();
 if((Number.isFinite(receivedAmount)&&receivedAmount!==expectedPayment.amountMinor)||(receivedCurrency&&receivedCurrency!==expectedPayment.currency)){
  if(expectedPayment.status==="pending"){
   expectedPayment.status="pending_review";
   expectedPayment.paymentMethod=String(data.channel||"")==="bank_transfer"?"bank_transfer":expectedPayment.paymentMethod;
   expectedPayment.failureReason=("Provider success event amount/currency mismatch. Expected "+expectedPayment.amountMinor+" "+expectedPayment.currency+"; received "+(Number.isFinite(receivedAmount)?receivedAmount:"unknown")+" "+(receivedCurrency||"unknown")+". No payment credit was applied; administrator reconciliation is required.").slice(0,1000);
   await expectedPayment.save();
   await writePlatformAuditEvent({actorType:"system",actorId:"paystack-webhook",actorLabel:"Paystack amount-mismatch webhook",action:"commerce.payment_amount_mismatch",module:"finance",targetType:"payment_transaction",targetId:String(expectedPayment._id),outcome:"failure",metadata:{reference,expectedAmountMinor:expectedPayment.amountMinor,receivedAmountMinor:Number.isFinite(receivedAmount)?receivedAmount:null,expectedCurrency:expectedPayment.currency,receivedCurrency}});
   await Promise.all([
    notifyUser(expectedPayment.clientId,{category:"payment-review",title:"Payment is being reviewed",body:"Paystack reported a payment amount that does not match the requested amount. TGO has not marked your invoice as paid. We will update you after reconciliation.",href:"/client/finance",actionLabel:"View payment",priority:"high",requiresAction:true,sourceType:"PaymentTransaction",sourceId:String(expectedPayment._id)}),
    notifyFounders({category:"payment-review",title:"Payment amount mismatch requires review",body:"Payment "+reference+" was reported with an amount or currency different from its TGO instruction. No invoice credit was applied.",href:getAdminBasePath()+"/finance",actionLabel:"Reconcile payment",priority:"urgent",requiresAction:true,sourceType:"PaymentTransaction",sourceId:String(expectedPayment._id)}),
   ]).catch(error=>console.error("[Notifications] Payment mismatch notifications failed:",error));
  }
  return NextResponse.json({received:true,processed:true,requiresReview:true});
 }

 try{
  const payment=await verifyAndRecordPaystackPayment(reference);if(!payment)throw new Error("Verified payment record was not found.");if(String(data.channel||"")==="bank_transfer"&&payment.paymentMethod!=="bank_transfer"){payment.paymentMethod="bank_transfer";await payment.save();}
  if(payment.clientId){await awardEngagementPoints({clientId:String(payment.clientId),eventKey:"payment-verified:"+String(payment._id),eventType:"payment_verified",metadata:{paymentTransactionId:String(payment._id),reference}});}
  if((payment as unknown as {couponCode?:string}).couponCode){await EngagementRedemption.findOneAndUpdate({couponCode:(payment as unknown as {couponCode:string}).couponCode,couponStatus:"reserved",couponPaymentReference:reference},{$set:{couponStatus:"used"}});}
  try{await writePlatformAuditEvent({actorType:"system",actorId:"paystack-webhook",actorLabel:"Paystack payment webhook",action:"commerce.payment_webhook_verified",module:"finance",targetType:"payment_transaction",targetId:String(payment._id),outcome:"success",metadata:{reference,providerTransactionId:payment.providerTransactionId}});}catch(auditError){console.error("Paystack webhook audit write failed",auditError);}
  await Promise.all([
   notifyUser(payment.clientId,{category:"payment-confirmed",title:"Payment confirmed",body:"Your payment "+reference+" has been confirmed.",href:"/client/finance",actionLabel:"View payment",priority:"normal",sourceType:"PaymentTransaction",sourceId:String(payment._id)}),
   notifyFounders({category:"payment-received",title:"Customer payment received",body:"A payment was verified successfully: "+reference+".",href:getAdminBasePath()+"/finance",actionLabel:"View payment",priority:"normal",sourceType:"PaymentTransaction",sourceId:String(payment._id)}),
  ]).catch(error=>console.error("[Notifications] Successful payment notifications could not be saved:",error));
  return NextResponse.json({received:true,processed:true});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Payment verification failed."},{status:409});}
}
