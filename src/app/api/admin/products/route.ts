import { z } from "zod";
import { assertAdmin, errorResponse, normalizeDraftProduct, statusForError } from "@/lib/server";

const productSchema = z.object({
  slug: z.string().trim().max(100).refine((value) => !value || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)),
  name: z.string().trim().max(140),
  sku: z.string().trim().max(80),
  category: z.string().trim().max(80),
  mrp: z.number().nonnegative().nullable(),
  selling_price: z.number().nonnegative().nullable(),
  discount_percent: z.number().min(0).max(100),
  description: z.string().max(8000),
  ingredients: z.array(z.string().trim().min(1).max(160)).max(80),
  benefits: z.array(z.string().trim().min(1).max(240)).max(80),
  usage_instructions: z.string().max(5000),
  specifications: z.record(z.string(), z.string().max(500)),
  reviews: z.array(z.object({
    name: z.string().trim().min(1).max(100),
    rating: z.number().int().min(1).max(5),
    title: z.string().trim().min(1).max(160),
    comment: z.string().trim().min(1).max(2000),
  })).max(100),
  inventory: z.number().int().min(0),
  is_visible: z.boolean(),
  is_featured: z.boolean(),
  is_best_seller: z.boolean(),
  draft: z.boolean(),
});

export async function POST(request: Request) {
  try {
    const { supabase, user } = await assertAdmin(request);
    const payload = productSchema.parse(await request.json());
    if (payload.is_visible && payload.draft) {
      return Response.json({ error: "Review and publish the draft before making it visible." }, { status: 422 });
    }
    if (payload.selling_price !== null && payload.mrp !== null && payload.selling_price > payload.mrp) {
      return Response.json({ error: "Selling price cannot exceed MRP." }, { status: 422 });
    }
    if (payload.is_visible) {
      return Response.json({ error: "Save the draft, upload at least five images, then publish it." }, { status: 422 });
    }
    const { data, error } = await supabase.from("products").insert(normalizeDraftProduct(payload)).select().single();
    if (error) return errorResponse(error);
    const { error: logError } = await supabase.from("admin_activity_log").insert({
      admin_id: user.id, action: "product.created", entity_type: "product", entity_id: data.id,
      details: { name: data.name },
    });
    if (logError) return errorResponse(new Error(`Product saved, but the admin activity log could not be written: ${logError.message}`), 500);
    return Response.json({ product: data }, { status: 201 });
  } catch (error) {
    return errorResponse(error, statusForError(error));
  }
}
