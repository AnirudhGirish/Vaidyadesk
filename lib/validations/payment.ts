import { z } from "zod";

export const addPaymentSchema = z.object({
  bill_id: z.string().uuid(),
  amount: z.number().positive().max(10_000_000),
  payment_mode: z.enum(["cash", "upi", "card", "netbanking", "cheque"]),
  reference_number: z.string().max(100).optional(),
  payment_type: z.enum(["payment", "advance", "refund"]).default("payment"),
  notes: z.string().max(500).optional(),
});

export type AddPaymentInput = z.infer<typeof addPaymentSchema>;
