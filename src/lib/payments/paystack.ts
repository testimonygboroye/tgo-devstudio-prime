import mongoose from "mongoose";
import {connectToDatabase} from "@/lib/db";
import PaymentTransaction from "@/models/PaymentTransaction";
import FinancialLedgerEntry from "@/models/FinancialLedgerEntry";
import {allocateIncomingPayment} from "@/lib/finance/ledger";
import CommercialOrder from "@/models/CommercialOrder";
import DeliveryProject from "@/models/DeliveryProject";
import DeliveryMilestone from "@/models/DeliveryMilestone";
import {toMinorUnits,fromMinorUnits} from "@/lib/payments/money";
import {EngagementRedemption} from "@/models/Engagement";
import {getPaymentProvider} from "@/lib/payments/provider";
import FinanceInvoice from "@/models/FinanceInvoice";
import FinanceInstallmentPlan from "@/models/FinanceInstallmentPlan";
import ClientCreditAccount from "@/models/ClientCreditAccount";
import {ensureFinanceReceipt} from "@/lib/finance/receipts";
import {enqueueWebhookDeliveries} from "@/lib/integrations/webhooks";
import {writePlatformAuditEvent} from "@/lib/platform/audit";
import {notifyUser,notifyFounders} from "@/lib/platform/notifications";
export async function verifyAndRecordPaystackPayment(reference:string){
 await connectToDatabase();
 const initial=await PaymentTransaction.findOne({reference});if(!initial)throw new Error("Payment reference was not found.");if(initial.provider!=="paystack")throw new Error("This transaction was not initiated through Paystack.");
 const provider=getPaymentProvider("paystack");
 const data=await provider.verify(reference);
 if(data.reference!==initial.reference||data.amountMinor!==initial.amountMinor||data.currency!==initial.currency)throw new Error("Payment verification failed: provider amount, currency or reference did not match the order.");
 if(["failed","abandoned"].includes(data.status)&&["pending","pending_review"].includes(initial.status)){
  const terminalStatus=data.status==="abandoned"?"abandoned":"failed";
  const updated=await PaymentTransaction.findOneAndUpdate({reference,status:{$in:["pending","pending_review"]}},{$set:{status:terminalStatus,failureReason:"Paystack verification reports "+data.status+" for this checkout."}},{new:true});
  if(updated){
   await writePlatformAuditEvent({actorType:"system",actorId:"paystack-verify",actorLabel:"Paystack transaction reconciliation",action:"commerce.payment_checkout_ended",module:"finance",targetType:"payment_transaction",targetId:String(updated._id),outcome:"failure",metadata:{reference,status:terminalStatus}});
   await notifyUser(updated.clientId,{category:"payment-failed",title:terminalStatus==="abandoned"?"Payment checkout expired":"Payment was not successful",body:terminalStatus==="abandoned"?"Paystack reports that this checkout was abandoned. No payment was applied to your invoice. You can start a new payment when ready.":"Paystack reports that this transaction failed. No payment was applied to your invoice.",href:"/client/finance",actionLabel:"Review payment",priority:"high",requiresAction:true,sourceType:"PaymentTransaction",sourceId:String(updated._id)}).catch(()=>undefined);
   return updated;
  }
 }
 if(data.status==="reversed"){
  if(initial.status==="reversed")return initial;
  const dbSession=await mongoose.startSession();
  try{await dbSession.withTransaction(async()=>{
   const payment=await PaymentTransaction.findOne({reference}).session(dbSession);if(!payment)throw new Error("Payment reference was not found.");
   if(payment.status==="reversed")return;
   const wasPreviouslyPaid=Boolean(payment.verifiedAt);
   payment.status="reversed";payment.reversedAt=new Date();payment.failureReason="Paystack verification reports that this previously successful transaction was reversed.";await payment.save({session:dbSession});
   if(wasPreviouslyPaid){
    const reversalReference=payment.reference+":reversal";
    const overpaymentMinor=Number(payment.overpaymentMinor||0);
    const allocatedMinor=Number(payment.allocatedAmountMinor??(payment.amountMinor-overpaymentMinor));
    const creditAccount=overpaymentMinor>0?await ClientCreditAccount.findOne({clientId:payment.clientId,currency:payment.currency}).session(dbSession):null;
    const availableCreditMinor=Math.min(overpaymentMinor,Number(creditAccount?.balanceMinor||0));
    const usedCreditMinor=overpaymentMinor-availableCreditMinor;
    const advanceReversalMinor=allocatedMinor+usedCreditMinor;
    const reversalCommon={paymentTransactionId:payment._id,orderId:payment.orderId,clientId:payment.clientId,currency:payment.currency,source:"refund" as const,sourceReference:reversalReference,postedAt:new Date(),metadata:{provider:"paystack",reason:"provider_transaction_reversed"}};
    const reversalEntries=[
     ...(advanceReversalMinor>0?[{entryKey:reversalReference+":client-advance-debit",...reversalCommon,accountCode:"client_advance" as const,direction:"debit" as const,amountMinor:advanceReversalMinor}]:[]),
     ...(availableCreditMinor>0?[{entryKey:reversalReference+":client-credit-debit",...reversalCommon,accountCode:"client_credit" as const,direction:"debit" as const,amountMinor:availableCreditMinor}]:[]),
     {entryKey:reversalReference+":cash-credit",...reversalCommon,accountCode:"cash" as const,direction:"credit" as const,amountMinor:payment.amountMinor},
    ];
    await FinancialLedgerEntry.insertMany(reversalEntries as unknown as Parameters<typeof FinancialLedgerEntry.insertMany>[0],{session:dbSession});
    if(creditAccount&&availableCreditMinor>0)await ClientCreditAccount.updateOne({_id:creditAccount._id},{$inc:{balanceMinor:-availableCreditMinor}},{session:dbSession});
   }
   const paid=await PaymentTransaction.aggregate([{$match:{orderId:payment.orderId,status:{$in:["paid","partially_refunded","refunded"]}}},{$addFields:{netAllocatedMinor:{$max:[0,{$subtract:[{$ifNull:["$allocatedAmountMinor",{$max:[0,{$subtract:["$amountMinor",{$ifNull:["$overpaymentMinor",0]}]}]}]},{$ifNull:["$refundedAllocatedMinor",0]}]}]}}},{$group:{_id:null,total:{$sum:"$netAllocatedMinor"}}}]).session(dbSession);
   const order=await CommercialOrder.findById(payment.orderId).session(dbSession);
   if(order){const paidMinor=Number(paid[0]?.total||0);order.paymentStatus=paidMinor>=toMinorUnits(order.amount,order.currency)?"paid":paidMinor>0?"partially_paid":"pending";order.paymentProviderReference="";await order.save({session:dbSession});}
   const invoice=payment.invoiceId?await FinanceInvoice.findById(payment.invoiceId).session(dbSession):await FinanceInvoice.findOne({orderId:payment.orderId,clientId:payment.clientId,status:{$nin:["draft","void"]}}).session(dbSession);
   if(invoice){invoice.amountPaidMinor=Math.min(invoice.totalMinor,Number(paid[0]?.total||0));invoice.balanceMinor=Math.max(0,invoice.totalMinor-invoice.amountPaidMinor);invoice.status=invoice.balanceMinor===0?"paid":invoice.amountPaidMinor>0?"partially_paid":"issued";await invoice.save({session:dbSession});}
   if(payment.milestoneId){const project=await DeliveryProject.findOne({orderId:payment.orderId,clientId:payment.clientId}).session(dbSession);const milestone=project?await DeliveryMilestone.findOne({_id:payment.milestoneId,projectId:project._id}).session(dbSession):null;if(milestone){milestone.paymentStatus="pending";await milestone.save({session:dbSession});}}
   if(payment.installmentId){const plan=await FinanceInstallmentPlan.findOne({orderId:payment.orderId,clientId:payment.clientId,"installments._id":payment.installmentId}).session(dbSession);const item=plan?.installments.find(entry=>String(entry._id)===String(payment.installmentId));if(plan&&item){item.paidMinor=Math.max(0,item.paidMinor-payment.amountMinor);item.status=item.paidMinor===0?"pending":"partially_paid";if(plan.status==="completed")plan.status="active";await plan.save({session:dbSession});}}
  });}finally{await dbSession.endSession();}
  const reversed=await PaymentTransaction.findOne({reference});if(reversed){await writePlatformAuditEvent({actorType:"system",actorId:"paystack-verify",actorLabel:"Paystack transaction reconciliation",action:"commerce.payment_reversed",module:"finance",targetType:"payment_transaction",targetId:String(reversed._id),outcome:"failure",metadata:{reference,amountMinor:reversed.amountMinor,currency:reversed.currency}});await Promise.all([notifyUser(reversed.clientId,{category:"payment-reversed",title:"Payment reversal detected",body:"Paystack reports that payment "+reference+" was reversed. TGO has removed it from your paid balance and updated the invoice. Contact TGO if you believe this is incorrect.",href:"/client/finance",actionLabel:"Review payment",priority:"urgent",requiresAction:true,sourceType:"PaymentTransaction",sourceId:String(reversed._id)}),notifyFounders({category:"payment-reversed",title:"Paystack payment reversed",body:"Paystack verification reports a reversal for "+reference+". The invoice and ledger have been reconciled.",href:"/command-deck/finance",actionLabel:"Review payment",priority:"urgent",requiresAction:true,sourceType:"PaymentTransaction",sourceId:String(reversed._id)})]).catch(()=>undefined);}
  return reversed;
 }
 if(data.status!=="success")throw new Error("Payment is not successful yet. Current Paystack status: "+data.status+".");
 if(["paid","partially_refunded","refunded"].includes(initial.status)){
  if(data.transactionId&&initial.providerTransactionId&&String(data.transactionId)!==String(initial.providerTransactionId))throw new Error("Paystack transaction ID does not match the already-recorded successful payment. Founder reconciliation is required.");
  const verifiedMethod=data.channel==="bank_transfer"?"bank_transfer":"card";
  if(initial.paymentMethod!==verifiedMethod){initial.paymentMethod=verifiedMethod;await initial.save();}
  await enqueueWebhookDeliveries({eventId:"payment:"+String(initial._id)+":paid",eventName:"commerce.payment.succeeded",payload:{paymentId:String(initial._id),reference:initial.reference,amount:initial.amount,currency:initial.currency,orderId:String(initial.orderId),clientId:String(initial.clientId),verifiedAt:initial.verifiedAt?.toISOString()||new Date().toISOString()}});
  return initial;
 }
 const session=await mongoose.startSession();
 try{
  await session.withTransaction(async()=>{
   const payment=await PaymentTransaction.findOne({reference}).session(session);if(!payment)throw new Error("Payment reference was not found.");
   if(["paid","partially_refunded","refunded"].includes(payment.status))return;
   const wasPreviouslyPaid=Boolean(payment.verifiedAt);
   const invoiceBefore=payment.invoiceId?await FinanceInvoice.findOne({_id:payment.invoiceId,orderId:payment.orderId,clientId:payment.clientId}).session(session):await FinanceInvoice.findOne({orderId:payment.orderId,clientId:payment.clientId,status:{$nin:["draft","void"]}}).session(session);
   const priorPaidMatch:Record<string,unknown>={orderId:payment.orderId,status:{$in:["paid","partially_refunded","refunded"]},milestoneId:{$exists:false},installmentId:{$exists:false}};if(payment.invoiceId)priorPaidMatch.$or=[{invoiceId:payment.invoiceId},{invoiceId:{$exists:false}}];else priorPaidMatch.invoiceId={$exists:false};const priorPaid=await PaymentTransaction.aggregate([{$match:priorPaidMatch},{$addFields:{netAllocatedMinor:{$max:[0,{$subtract:[{$ifNull:["$allocatedAmountMinor",{$max:[0,{$subtract:["$amountMinor",{$ifNull:["$overpaymentMinor",0]}]}]}]},{$ifNull:["$refundedAllocatedMinor",0]}]}]}}},{$group:{_id:null,total:{$sum:"$netAllocatedMinor"}}}]).session(session);
   const linkedOrder=await CommercialOrder.findOne({_id:payment.orderId,clientId:payment.clientId}).session(session);if(!linkedOrder)throw new Error("The paid order could not be found.");
   const targetMinor=invoiceBefore?invoiceBefore.totalMinor:toMinorUnits(linkedOrder.amount,linkedOrder.currency);
   const remainingBefore=Math.max(0,targetMinor-Math.min(targetMinor,Number(priorPaid[0]?.total||0)));
   const allocation=payment.milestoneId||payment.installmentId?{allocatedAmountMinor:payment.amountMinor,overpaymentMinor:0}:allocateIncomingPayment(payment.amountMinor,remainingBefore);
   payment.status="paid";if(data.transactionId)payment.providerTransactionId=String(data.transactionId);else payment.providerTransactionId=undefined;payment.verifiedAt=new Date();payment.paymentMethod=data.channel==="bank_transfer"?"bank_transfer":"card";payment.expectedAmountMinor=payment.expectedAmountMinor||payment.amountMinor;payment.allocatedAmountMinor=allocation.allocatedAmountMinor;payment.overpaymentMinor=allocation.overpaymentMinor;await payment.save({session});
    await ensureFinanceReceipt(payment,session);
   if(!wasPreviouslyPaid&&payment.couponCode&&Number(payment.discountMinor||0)>0){
    const coupon=await EngagementRedemption.findOneAndUpdate({clientId:payment.clientId,couponCode:payment.couponCode,couponStatus:"reserved",couponPaymentReference:payment.reference},{$set:{couponStatus:"used"}},{new:true}).session(session);
    if(!coupon)throw new Error("The reserved discount coupon could not be verified for this payment.");
    const discountedOrder=await CommercialOrder.findOne({_id:payment.orderId,clientId:payment.clientId}).session(session);
    if(!discountedOrder)throw new Error("The order linked to the discount coupon could not be found.");
    discountedOrder.amount=Math.max(0,Number(discountedOrder.amount)-fromMinorUnits(Number(payment.discountMinor),payment.currency));
    await discountedOrder.save({session});
    const discountedInvoice=payment.invoiceId?await FinanceInvoice.findOne({_id:payment.invoiceId,orderId:payment.orderId,clientId:payment.clientId}).session(session):await FinanceInvoice.findOne({orderId:payment.orderId,clientId:payment.clientId,status:{$nin:["draft","void"]}}).session(session);
    if(discountedInvoice){
     discountedInvoice.discountMinor=Number(discountedInvoice.discountMinor||0)+Number(payment.discountMinor);
     discountedInvoice.totalMinor=Math.max(0,discountedInvoice.totalMinor-Number(payment.discountMinor));
     discountedInvoice.balanceMinor=Math.max(0,discountedInvoice.balanceMinor-Number(payment.discountMinor));
     await discountedInvoice.save({session});
    }
    const discountReference=payment.reference+":coupon";
    await FinancialLedgerEntry.create([
     {entryKey:discountReference+":expense",accountCode:"expense",direction:"debit",amountMinor:Number(payment.discountMinor),currency:payment.currency,source:"manual_adjustment",sourceReference:discountReference,clientId:payment.clientId,postedAt:new Date(),metadata:{reason:"loyalty_discount_coupon",couponCode:payment.couponCode,paymentReference:payment.reference}},
     {entryKey:discountReference+":receivable",accountCode:"accounts_receivable",direction:"credit",amountMinor:Number(payment.discountMinor),currency:payment.currency,source:"manual_adjustment",sourceReference:discountReference,clientId:payment.clientId,postedAt:new Date(),metadata:{reason:"loyalty_discount_coupon",couponCode:payment.couponCode,paymentReference:payment.reference}},
    ],{session});
   }
   if(payment.milestoneId){
    const project=await DeliveryProject.findOne({orderId:payment.orderId,clientId:payment.clientId}).session(session);
    if(!project)throw new Error("The delivery project is no longer linked to this order.");
    const milestone=await DeliveryMilestone.findOne({_id:payment.milestoneId,projectId:project._id}).session(session);
    if(!milestone)throw new Error("The paid milestone is no longer linked to this order.");
    milestone.paymentStatus="paid";if(milestone.qaStatus==="passed")milestone.status="awaiting_payment";await milestone.save({session});
    const paid=await PaymentTransaction.aggregate([{$match:{orderId:payment.orderId,status:{$in:["paid","partially_refunded","refunded"]}}},{$group:{_id:null,total:{$sum:"$amountMinor"}}}]).session(session);
    const order=await CommercialOrder.findById(payment.orderId).session(session);
    if(!order)throw new Error("The paid order could not be found.");
    const totalPaid=Number(paid[0]?.total||0);order.paymentStatus=totalPaid>=toMinorUnits(order.amount,order.currency)?"paid":"partially_paid";order.paymentProviderReference=payment.reference;order.paymentVerifiedAt=new Date();if(order.paymentStatus==="paid")order.status="confirmed";await order.save({session});
   }else{
    const order=await CommercialOrder.findOne({_id:payment.orderId,clientId:payment.clientId}).session(session);
    if(!order)throw new Error("The paid order could not be found.");
    const paid=await PaymentTransaction.aggregate([{$match:{orderId:payment.orderId,status:{$in:["paid","partially_refunded","refunded"]},milestoneId:{$exists:false}}},{$group:{_id:null,total:{$sum:"$amountMinor"}}}]).session(session);
    const totalPaid=Number(paid[0]?.total||0);
    order.paymentStatus=totalPaid>=toMinorUnits(order.amount,order.currency)?"paid":"partially_paid";
    if(order.paymentStatus==="paid")order.status="confirmed";
    order.paymentProviderReference=payment.reference;
    order.paymentVerifiedAt=new Date();
    await order.save({session});
   }
   const invoice=payment.invoiceId?await FinanceInvoice.findOne({_id:payment.invoiceId,orderId:payment.orderId,clientId:payment.clientId}).session(session):await FinanceInvoice.findOne({orderId:payment.orderId,clientId:payment.clientId,status:{$nin:["draft","void"]}}).session(session);
   if(invoice){
    const invoicePaidMatch:Record<string,unknown>={orderId:payment.orderId,status:{$in:["paid","partially_refunded","refunded"]},milestoneId:{$exists:false},installmentId:{$exists:false}};if(payment.invoiceId)invoicePaidMatch.$or=[{invoiceId:payment.invoiceId},{invoiceId:{$exists:false}}];else invoicePaidMatch.invoiceId={$exists:false};const invoicePaid=await PaymentTransaction.aggregate([{$match:invoicePaidMatch},{$addFields:{netAllocatedMinor:{$max:[0,{$subtract:[{$ifNull:["$allocatedAmountMinor",{$max:[0,{$subtract:["$amountMinor",{$ifNull:["$overpaymentMinor",0]}]}]}]},{$ifNull:["$refundedAllocatedMinor",0]}]}]}}},{$group:{_id:null,total:{$sum:"$netAllocatedMinor"}}}]).session(session);
    invoice.amountPaidMinor=Math.min(invoice.totalMinor,Number(invoicePaid[0]?.total||0));
    invoice.balanceMinor=Math.max(0,invoice.totalMinor-invoice.amountPaidMinor);
    invoice.status=invoice.balanceMinor===0?"paid":invoice.amountPaidMinor>0?"partially_paid":"issued";
    await invoice.save({session});
   }
   if(payment.installmentId){
    const plan=await FinanceInstallmentPlan.findOne({orderId:payment.orderId,clientId:payment.clientId,"installments._id":payment.installmentId}).session(session);
    if(!plan)throw new Error("The linked installment plan could not be found.");
    const installment=plan.installments.find(item=>String(item._id)===String(payment.installmentId));
    if(!installment)throw new Error("The linked installment could not be found.");
    if(!wasPreviouslyPaid)installment.paidMinor=Math.min(installment.amountMinor,installment.paidMinor+payment.amountMinor);
    installment.status=installment.paidMinor>=installment.amountMinor?"paid":"partially_paid";
    if(plan.installments.every(item=>item.status==="paid"))plan.status="completed";
    await plan.save({session});
   }
   if(!wasPreviouslyPaid){
    const ledgerCommon={paymentTransactionId:payment._id,orderId:payment.orderId,clientId:payment.clientId,currency:payment.currency,source:"paystack" as const,sourceReference:payment.reference,postedAt:new Date(),metadata:{providerTransactionId:payment.providerTransactionId,allocatedMinor:allocation.allocatedAmountMinor,overpaymentMinor:allocation.overpaymentMinor}};
    const ledgerEntries=[
     {entryKey:payment.reference+":cash-debit",...ledgerCommon,amountMinor:payment.amountMinor,accountCode:"cash" as const,direction:"debit" as const},
     ...(allocation.allocatedAmountMinor>0?[{entryKey:payment.reference+":client-advance-credit",...ledgerCommon,amountMinor:allocation.allocatedAmountMinor,accountCode:"client_advance" as const,direction:"credit" as const}]:[]),
     ...(allocation.overpaymentMinor>0?[{entryKey:payment.reference+":excess-clearing-credit",...ledgerCommon,amountMinor:allocation.overpaymentMinor,accountCode:"bank_transfer_clearing" as const,direction:"credit" as const}]:[]),
    ];
    await FinancialLedgerEntry.insertMany(ledgerEntries as unknown as Parameters<typeof FinancialLedgerEntry.insertMany>[0],{session});
    // Excess funds remain in the reconciliation clearing account until an authorised founder resolves them. Never auto-credit a client.
   }
  });
 }finally{await session.endSession();}
 const verified=await PaymentTransaction.findOne({reference});if(!verified)throw new Error("Verified payment record was not found.");if(verified.status==="paid"&&Number(verified.overpaymentMinor||0)>0){await notifyFounders({category:"payment-review",title:"Excess payment requires founder reconciliation",body:"Payment "+verified.reference+" includes "+fromMinorUnits(Number(verified.overpaymentMinor),verified.currency)+" "+verified.currency+" above the invoice balance. The excess has been held in reconciliation clearing and has not been credited to the client. Review the original provider transaction and authorise a refund or credit adjustment.",href:"/command-deck/finance",actionLabel:"Reconcile excess payment",priority:"urgent",requiresAction:true,sourceType:"PaymentTransaction",sourceId:String(verified._id)}).catch(error=>console.error("[Notifications] Excess payment reconciliation alert failed:",error));}if(verified.status==="paid")await enqueueWebhookDeliveries({eventId:"payment:"+String(verified._id)+":paid",eventName:"commerce.payment.succeeded",payload:{paymentId:String(verified._id),reference:verified.reference,amount:verified.amount,currency:verified.currency,orderId:String(verified.orderId),clientId:String(verified.clientId),verifiedAt:verified.verifiedAt?.toISOString()||new Date().toISOString()}});return verified;
}
