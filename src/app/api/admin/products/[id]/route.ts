import { z } from "zod";
import { assertAdmin, errorResponse, normalizeDraftProduct, statusForError } from "@/lib/server";

const updateSchema = z.object({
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

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await assertAdmin(request);
    const { id } = await context.params;
    const payload = updateSchema.parse(await request.json());
    if (payload.is_visible && (payload.draft || payload.name.trim().length < 2 || payload.selling_price === null)) {
      return Response.json({ error: "Enter a product name and selling price, then turn off Keep as draft to publish." }, { status: 422 });
    }
    if (payload.selling_price !== null && payload.mrp !== null && payload.selling_price > payload.mrp) {
      return Response.json({ error: "Selling price cannot exceed MRP." }, { status: 422 });
    }
    if (payload.is_visible) {
      const { count: variantCount, error: variantError } = await supabase.from("product_variants")
        .select("id", { count: "exact", head: true }).eq("product_id", id);
      if (variantError) return errorResponse(variantError, 500);
      if ((variantCount ?? 0) < 1 || (variantCount ?? 0) > 4) {
        return Response.json({ error: "Add at least one priced pack option before publishing." }, { status: 422 });
      }
    }
    const normalizedPayload = normalizeDraftProduct(payload, id);
    const updatePayload = payload.is_visible ? {
      ...normalizedPayload,
      description: normalizedPayload.description.trimStart().toUpperCase().startsWith("DRAFT:")
        ? "" : normalizedPayload.description,
      usage_instructions: normalizedPayload.usage_instructions.trimStart().toUpperCase().startsWith("DRAFT:")
        ? "" : normalizedPayload.usage_instructions,
    } : normalizedPayload;
    const { data, error } = await supabase.from("products")
      .update({ ...updatePayload, updated_at: new Date().toISOString() })
      .eq("id", id).select().single();
    if (error) return errorResponse(error);
    const { error: logError } = await supabase.from("admin_activity_log").insert({
      admin_id: user.id, action: "product.updated", entity_type: "product", entity_id: data.id,
      details: { name: data.name },
    });
    if (logError) return errorResponse(new Error(`Product saved, but the admin activity log could not be written: ${logError.message}`), 500);
    return Response.json({ product: data });
  } catch (error) {
    return errorResponse(error, statusForError(error));
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await assertAdmin(request);
    const { id } = await context.params;
    const { data: product, error: findError } = await supabase.from("products").select("name").eq("id", id).single();
    if (findError) return errorResponse(findError, 404);
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) return errorResponse(error);
    const { error: logError } = await supabase.from("admin_activity_log").insert({
      admin_id: user.id, action: "product.deleted", entity_type: "product", entity_id: id,
      details: { name: product.name },
    });
    if (logError) return errorResponse(new Error(`Product deleted, but the admin activity log could not be written: ${logError.message}`), 500);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error, statusForError(error));
  }
}
