import { z } from "zod";
import { createSupabaseAdminClient, errorResponse, statusForError } from "@/lib/server";

const requestSchema = z.object({
  method: z.literal("upi"),
  checkout_token: z.string().uuid(),
  customer: z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().regex(/^[6-9]\d{9}$/),
    address: z.string().trim().min(8).max(500),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    pincode: z.string().trim().regex(/^\d{6}$/),
  }),
  items: z.array(z.object({
    product_id: z.string().uuid(),
    variant_id: z.string().uuid(),
    quantity: z.number().int().min(1).max(20),
  }))
    .min(1).max(30),
});

export async function POST(request: Request) {
  try {
    const body = requestSchema.parse(await request.json());
    const supabase = createSupabaseAdminClient();
    const ids = [...new Set(body.items.map((item) => item.product_id))];
    const { data: products, error } = await supabase.from("products")
      .select("id,name,selling_price,is_visible,draft").in("id", ids);
    if (error) return errorResponse(error, 500);
    if (!products || products.length !== ids.length) {
      return Response.json({ error: "One or more products are no longer available." }, { status: 409 });
    }

    const variantIds = [...new Set(body.items.map((item) => item.variant_id))];
    const { data: variants, error: variantError } = await supabase.from("product_variants")
      .select("id,product_id,label,pack_quantity,selling_price,mrp").in("id", variantIds);
    if (variantError) return errorResponse(variantError, 500);
    if (!variants || variants.length !== variantIds.length) {
      return Response.json({ error: "One or more pack options are no longer available." }, { status: 409 });
    }

    const lineItems = body.items.map((item) => {
      const product = products.find((entry) => entry.id === item.product_id);
      const variant = variants.find((entry) => entry.id === item.variant_id);
      if (!product || !product.is_visible || product.draft || product.selling_price === null) {
        throw new Error("A product is no longer available. Refresh your cart.");
      }
      if (!variant || variant.product_id !== product.id) throw new Error("A selected pack option does not belong to this product.");
      return {
        product_id: product.id,
        variant_id: variant.id,
        quantity: item.quantity,
        unit_price: Number(variant.selling_price),
      };
    });
    const subtotal = Math.round(lineItems.reduce((sum, item) => sum + item.unit_price * item.quantity, 0) * 100) / 100;
    const total = subtotal;
    if (!Number.isSafeInteger(Math.round(total * 100))) throw new Error("Order total is invalid.");

    const { data, error: orderError } = await supabase.rpc("place_order", {
      p_customer_name: body.customer.name,
      p_email: body.customer.email,
      p_phone: body.customer.phone,
      p_address: body.customer,
      p_payment_method: body.method,
      p_transaction_reference: null,
      p_razorpay_order_id: null,
      p_items: lineItems,
      p_total_amount: total,
      p_checkout_token: body.checkout_token,
    });
    if (orderError?.code === "PGRST202") {
      return Response.json({ error: "Checkout setup is incomplete. Apply the latest Supabase migration, then try again." }, { status: 503 });
    }
    if (orderError?.code === "P0001") {
      return Response.json({ error: orderError.message }, { status: 409 });
    }
    if (orderError) return errorResponse(new Error("Your order could not be created. Please try again."), 500);
    return Response.json({ order: { order_number: data.order_number, payment_status: data.payment_status }, total });
  } catch (error) {
    return errorResponse(error, statusForError(error));
  }
}
