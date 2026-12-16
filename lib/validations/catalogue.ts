import { z } from "zod";

// Service schemas
export const createServiceSchema = z
  .object({
    name: z.string().min(1, "Name is required").max(200),
    description: z.string().optional(),
    category: z.string().optional(),
    duration_type: z.enum(["single", "package"]).default("single"),
    package_days: z.number().int().positive().optional(),
    base_price: z.number().positive("Base price must be positive"),
    gst_applicable: z.boolean().default(false),
    gst_rate: z.number().min(0).max(28).default(18),
    track_stock: z.boolean().default(false),
    low_stock_threshold: z.number().int().min(0).default(5),
    unit: z.string().max(50).default("units"),
  })
  .refine(
    (data) => {
      if (data.duration_type === "package" && !data.package_days) {
        return false;
      }
      return true;
    },
    {
      message: "package_days is required for package type",
      path: ["package_days"],
    },
  );

export const updateServiceSchema = z
  .object({
    name: z.string().min(1).max(200).optional(),
    description: z.string().optional(),
    category: z.string().optional(),
    duration_type: z.enum(["single", "package"]).optional(),
    package_days: z.number().int().positive().optional(),
    base_price: z.number().positive().optional(),
    gst_applicable: z.boolean().optional(),
    gst_rate: z.number().min(0).max(28).optional(),
    is_active: z.boolean().optional(),
    track_stock: z.boolean().optional(),
    low_stock_threshold: z.number().int().min(0).optional(),
    unit: z.string().max(50).optional(),
  })
  .refine(
    (data) => {
      if (data.duration_type === "package" && !data.package_days) {
        return false;
      }
      return true;
    },
    {
      message: "package_days is required for package type",
      path: ["package_days"],
    },
  );

// Medicine schemas
export const createMedicineSchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  type: z.enum(["ayurvedic", "general"]).default("ayurvedic"),
  form: z.string().optional(),
  unit: z.string().optional(),
  price_per_unit: z.number().positive().optional(),
  gst_applicable: z.boolean().default(false),
  gst_rate: z.number().min(0).max(28).default(18),
  track_stock: z.boolean().default(true),
  low_stock_threshold: z.number().int().min(0).default(10),
});

export const updateMedicineSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  type: z.enum(["ayurvedic", "general"]).optional(),
  form: z.string().optional(),
  unit: z.string().optional(),
  price_per_unit: z.number().positive().optional(),
  gst_applicable: z.boolean().optional(),
  gst_rate: z.number().min(0).max(28).optional(),
  is_active: z.boolean().optional(),
  track_stock: z.boolean().optional(),
  low_stock_threshold: z.number().int().min(0).optional(),
});

// Stock schemas
export const stockAddSchema = z.object({
  item_type: z.enum(["medicine", "service"]),
  item_id: z.string().uuid(),
  quantity: z.number().int().positive("Quantity must be positive"),
  notes: z.string().max(500).optional(),
});

export const stockAdjustSchema = z.object({
  item_type: z.enum(["medicine", "service"]),
  item_id: z.string().uuid(),
  new_quantity: z.number().int().min(0),
  notes: z.string().min(1, "Notes required for stock adjustment").max(500),
});

// Types for use in components
export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;
export type CreateMedicineInput = z.infer<typeof createMedicineSchema>;
export type UpdateMedicineInput = z.infer<typeof updateMedicineSchema>;
export type StockAddInput = z.infer<typeof stockAddSchema>;
export type StockAdjustInput = z.infer<typeof stockAdjustSchema>;
