import { z } from "zod";
import { createSupabaseAdminClient, errorResponse, statusForError } from "@/lib/server";

const querySchema = z.object({
  order: z.string().trim().min(4).max(40),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/),
});

export async function GET(request: Request) {
  try {
    const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) return Response.json({ error: "Enter a valid order number and 10-digit mobile number." }, { status: 400 });
    const supabase = createSupabaseAdminClient();
    const { data: order, error } = await supabase.from("orders")
      .select("order_number,status,payment_status,created_at,order_items(product_name,quantity)")
      .eq("order_number", parsed.data.order.toUpperCase()).eq("phone", parsed.data.phone).single();
    if (error || !order) return Response.json({ error: "We couldn't find an order matching those details." }, { status: 404 });
    return Response.json({ order });
  } catch (error) {
    return errorResponse(error, statusForError(error));
  }
}
