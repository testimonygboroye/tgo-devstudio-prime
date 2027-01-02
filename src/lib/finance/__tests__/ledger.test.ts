import {allocateIncomingPayment,buildCreditAdjustmentEntries,buildCreditRestorationEntries,buildExpenseLedgerEntries,buildPaymentLedgerEntries,buildRefundLedgerEntries} from "../ledger";

function expectBalanced(entries:Array<{direction:string;amountMinor:number}>){
 const debits=entries.filter(x=>x.direction==="debit").reduce((sum,x)=>sum+x.amountMinor,0);
 const credits=entries.filter(x=>x.direction==="credit").reduce((sum,x)=>sum+x.amountMinor,0);
 expect(debits).toBe(credits);
}

describe("incoming bank-transfer allocation",()=>{
 it("allocates two separate transfers of 30 and 40 against a 70 invoice",()=>{
  const first=allocateIncomingPayment(3000,7000);
  expect(first).toEqual({allocatedAmountMinor:3000,overpaymentMinor:0});
  const second=allocateIncomingPayment(4000,4000);
  expect(second).toEqual({allocatedAmountMinor:4000,overpaymentMinor:0});
 });
 it("keeps a short payment partially allocated",()=>expect(allocateIncomingPayment(5000,7000)).toEqual({allocatedAmountMinor:5000,overpaymentMinor:0}));
 it("allocates only the invoice balance and leaves the excess as client credit",()=>expect(allocateIncomingPayment(10000,7000)).toEqual({allocatedAmountMinor:7000,overpaymentMinor:3000}));
 it("routes a later duplicate or excess transfer entirely to credit after the invoice is paid",()=>expect(allocateIncomingPayment(4000,0)).toEqual({allocatedAmountMinor:0,overpaymentMinor:4000}));
 it("rejects negative and fractional amounts",()=>{expect(()=>allocateIncomingPayment(-1,7000)).toThrow();expect(()=>allocateIncomingPayment(1000,1.5)).toThrow();});
});

describe("immutable finance ledger posting helpers",()=>{
 const postedAt=new Date("2026-11-10T00:00:00.000Z");
 it("balances a verified payment",()=>{const entries=buildPaymentLedgerEntries({reference:"TGO_PAYMENT_1",paymentTransactionId:"507f1f77bcf86cd799439011",orderId:"507f1f77bcf86cd799439012",clientId:"507f1f77bcf86cd799439013",amountMinor:125000,currency:"NGN"},postedAt);expect(entries).toHaveLength(2);expectBalanced(entries);});
 it("balances a bank or provider refund",()=>{const entries=buildRefundLedgerEntries({reference:"TGO_REFUND_1",refundId:"507f1f77bcf86cd799439014",paymentTransactionId:"507f1f77bcf86cd799439011",orderId:"507f1f77bcf86cd799439012",clientId:"507f1f77bcf86cd799439013",amountMinor:25000,currency:"NGN"},postedAt);expect(entries).toHaveLength(2);expectBalanced(entries);});
 it("balances a client-credit restoration",()=>{const entries=buildCreditRestorationEntries({reference:"TGO_REFUND_2",paymentTransactionId:"507f1f77bcf86cd799439011",orderId:"507f1f77bcf86cd799439012",clientId:"507f1f77bcf86cd799439013",amountMinor:25000,currency:"NGN"},postedAt);expect(entries).toHaveLength(2);expectBalanced(entries);});
 it("balances an approved expense",()=>{const entries=buildExpenseLedgerEntries({reference:"TGO_EXP_1",expenseId:"507f1f77bcf86cd799439015",amountMinor:10000,currency:"NGN"},postedAt);expect(entries).toHaveLength(2);expectBalanced(entries);});
 it("balances an account-credit issuance",()=>{const entries=buildCreditAdjustmentEntries({reference:"TGO_CREDIT_1",clientId:"507f1f77bcf86cd799439013",amountMinor:10000,currency:"NGN",reason:"Approved goodwill credit"},postedAt);expect(entries).toHaveLength(2);expectBalanced(entries);});
 it("rejects zero, negative and non-integer minor-unit amounts",()=>{expect(()=>buildPaymentLedgerEntries({reference:"x",paymentTransactionId:"p",orderId:"o",clientId:"c",amountMinor:0,currency:"NGN"})).toThrow();expect(()=>buildPaymentLedgerEntries({reference:"x",paymentTransactionId:"p",orderId:"o",clientId:"c",amountMinor:-1,currency:"NGN"})).toThrow();expect(()=>buildPaymentLedgerEntries({reference:"x",paymentTransactionId:"p",orderId:"o",clientId:"c",amountMinor:1.2,currency:"NGN"})).toThrow();});
});
