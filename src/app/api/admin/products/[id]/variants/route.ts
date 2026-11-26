import { z } from "zod";
import { assertAdmin, errorResponse, statusForError } from "@/lib/server";

const variantsSchema = z.array(z.object({
  id: z.string().uuid().optional(),
  label: z.string().trim().min(1).max(80),
  pack_quantity: z.number().int().min(1).max(1000),
  selling_price: z.number().nonnegative(),
  mrp: z.number().nonnegative().nullable(),
})).max(4);

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { supabase, user } = await assertAdmin(request);
    const { id: productId } = await context.params;
    const variants = variantsSchema.parse(await request.json());
    if (variants.some((variant) => variant.mrp !== null && variant.selling_price > variant.mrp)) {
      return Response.json({ error: "A pack selling price cannot exceed its original price." }, { status: 422 });
    }

    const { data: product, error: productError } = await supabase.from("products")
      .select("is_visible,draft").eq("id", productId).single();
    if (productError) return errorResponse(productError, 404);
    if (product.is_visible && !product.draft && (variants.length < 1 || variants.length > 4)) {
      return Response.json({ error: "Published products must have at least one pack option." }, { status: 422 });
    }

    const { data: current, error: currentError } = await supabase.from("product_variants")
      .select("id").eq("product_id", productId);
    if (currentError) return errorResponse(currentError, 500);
    const currentIds = new Set((current ?? []).map((variant) => variant.id));
    if (variants.some((variant) => variant.id && !currentIds.has(variant.id))) {
      return Response.json({ error: "One or more variant IDs do not belong to this product." }, { status: 422 });
    }

    const { error } = await supabase.rpc("replace_product_variants", {
      p_product_id: productId,
      p_variants: variants.map((variant, position) => ({ ...variant, position })),
    });
    if (error) return errorResponse(error);
    const { error: logError } = await supabase.from("admin_activity_log").insert({
      admin_id: user.id, action: "product.variants_updated", entity_type: "product", entity_id: productId,
      details: { variant_count: variants.length },
    });
    if (logError) return errorResponse(new Error(`Variants saved, but the admin activity log could not be written: ${logError.message}`), 500);
    return Response.json({ saved: variants.length });
  } catch (error) {
    return errorResponse(error, statusForError(error));
  }
}
