import { allocateIncomingPayment, allocateRefundAcrossPayment } from "@/lib/finance/ledger";

describe("verified invoice payment allocation", () => {
  it("allocates separate verified payments only up to the remaining invoice balance", () => {
    const first = allocateIncomingPayment(5000, 7000);
    expect(first).toEqual({ allocatedAmountMinor: 5000, overpaymentMinor: 0 });

    const second = allocateIncomingPayment(2000, 2000);
    expect(second).toEqual({ allocatedAmountMinor: 2000, overpaymentMinor: 0 });

    expect(first.allocatedAmountMinor + second.allocatedAmountMinor).toBe(7000);
  });

  it("holds excess funds outside invoice allocation", () => {
    expect(allocateIncomingPayment(10000, 7000)).toEqual({
      allocatedAmountMinor: 7000,
      overpaymentMinor: 3000,
    });
  });

  it("does not allocate a duplicate payment against an already settled invoice", () => {
    expect(allocateIncomingPayment(7000, 0)).toEqual({
      allocatedAmountMinor: 0,
      overpaymentMinor: 7000,
    });
  });
});

describe("refund allocation across invoice and excess funds", () => {
  it("refunds excess funds first without reducing the invoice paid amount", () => {
    expect(allocateRefundAcrossPayment({
      refundAmountMinor: 3000,
      previousRefundMinor: 0,
      previousAllocatedRefundMinor: 0,
      overpaymentMinor: 3000,
      allocatedAmountMinor: 7000,
    })).toEqual({ allocatedRefundMinor: 0, excessRefundMinor: 3000 });
  });

  it("allocates only the refund amount beyond excess to the invoice", () => {
    expect(allocateRefundAcrossPayment({
      refundAmountMinor: 4000,
      previousRefundMinor: 0,
      previousAllocatedRefundMinor: 0,
      overpaymentMinor: 3000,
      allocatedAmountMinor: 7000,
    })).toEqual({ allocatedRefundMinor: 1000, excessRefundMinor: 3000 });
  });

  it("tracks sequential refunds without refunding the same excess twice", () => {
    expect(allocateRefundAcrossPayment({
      refundAmountMinor: 2000,
      previousRefundMinor: 2000,
      previousAllocatedRefundMinor: 0,
      overpaymentMinor: 3000,
      allocatedAmountMinor: 7000,
    } )).toEqual({ allocatedRefundMinor: 1000, excessRefundMinor: 1000 });
  });
});
