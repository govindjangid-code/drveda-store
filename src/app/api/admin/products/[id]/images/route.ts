import { z } from "zod";
import { assertAdmin, errorResponse, statusForError } from "@/lib/server";

const imageSchema = z.object({
  id: z.string().uuid().optional(),
  storage_path: z.string().min(1).max(500),
  alt_text: z.string().max(240),
  position: z.number().int().min(0),
});

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { supabase, user } = await assertAdmin(request);
    const { id: productId } = await context.params;
    const images = z.array(imageSchema).max(30).parse(await request.json());
    if (images.some((image) => !image.storage_path.startsWith(`${productId}/`))) {
      return Response.json({ error: "Product images must be stored in this product's image folder." }, { status: 422 });
    }
    const { error: saveError } = await supabase.rpc("replace_product_images", {
      p_product_id: productId,
      p_images: images.map(({ id: _id, ...image }) => image),
    });
    if (saveError) return errorResponse(saveError);
    const { error: logError } = await supabase.from("admin_activity_log").insert({
      admin_id: user.id, action: "product.images_updated", entity_type: "product", entity_id: productId,
      details: { image_count: images.length },
    });
    if (logError) return errorResponse(new Error(`Images saved, but the admin activity log could not be written: ${logError.message}`), 500);
    return Response.json({ saved: images.length });
  } catch (error) {
    return errorResponse(error, statusForError(error));
  }
}
