import { z } from "zod";

const money = z.number().finite().nonnegative().max(10_000_000);

// A bill line as sent by the client. Name, GST and (for front desk) price are
// always taken from the catalogue on the server.
export const billItemInputSchema = z.object({
  item_id: z.string().uuid(),
  item_type: z.enum(["service", "medicine"]),
  quantity: z.number().int().positive().max(1000),
  /** Doctor-only price override; ignored for front desk. */
  unit_price: money.optional(),
});

export const initialPaymentSchema = z.object({
  amount: z.number().positive().max(10_000_000),
  payment_mode: z.enum(["cash", "upi", "card", "netbanking", "cheque"]),
  reference_number: z.string().max(100).optional(),
});

export const createBillSchema = z
  .object({
    patient_id: z.string().uuid(),
    visit_id: z.string().uuid().optional(),
    bill_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    items: z.array(billItemInputSchema).min(1).max(100),
    discount_type: z.enum(["flat", "percentage", "none"]).default("none"),
    discount_value: money.default(0),
    notes: z.string().max(1000).optional(),
    initial_payments: z.array(initialPaymentSchema).max(5).default([]),
  })
  .refine((b) => b.discount_type !== "percentage" || b.discount_value <= 100, {
    message: "Percentage discount cannot exceed 100",
    path: ["discount_value"],
  });

export const updateBillSchema = z
  .object({
    discount_type: z.enum(["flat", "percentage", "none"]).optional(),
    discount_value: money.optional(),
    notes: z.string().max(1000).optional(),
  })
  .refine((b) => b.discount_type !== "percentage" || (b.discount_value ?? 0) <= 100, {
    message: "Percentage discount cannot exceed 100",
    path: ["discount_value"],
  });

export const cancelBillSchema = z.object({
  reason: z.string().trim().min(3, "Please give a reason").max(500),
});

export type CreateBillInput = z.infer<typeof createBillSchema>;
export type UpdateBillInput = z.infer<typeof updateBillSchema>;
