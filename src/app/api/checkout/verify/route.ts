import { createHmac, timingSafeEqual } from "node:crypto";
import Razorpay from "razorpay";
import { z } from "zod";
import { createSupabaseAdminClient, errorResponse, statusForError } from "@/lib/server";

const verifySchema = z.object({
  razorpay_order_id: z.string().min(1).max(100),
  razorpay_payment_id: z.string().min(1).max(100),
  razorpay_signature: z.string().min(1).max(256),
  method: z.enum(["razorpay", "upi"]),
  customer: z.object({
    name: z.string().min(2).max(120),
    email: z.string().email().max(254),
    phone: z.string().regex(/^[6-9]\d{9}$/),
    address: z.string().min(8).max(500),
    city: z.string().min(2).max(100),
    state: z.string().min(2).max(100),
    pincode: z.string().regex(/^\d{6}$/),
  }),
  items: z.array(z.object({
    product_id: z.string().uuid(),
    variant_id: z.string().uuid(),
    quantity: z.number().int().min(1).max(20),
  })).min(1).max(30),
});

export async function POST(request: Request) {
  try {
    const body = verifySchema.parse(await request.json());
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret) return Response.json({ error: "Payment verification is not configured." }, { status: 503 });
    const expected = createHmac("sha256", secret)
      .update(`${body.razorpay_order_id}|${body.razorpay_payment_id}`).digest("hex");
    const expectedBuffer = Buffer.from(expected);
    const receivedBuffer = Buffer.from(body.razorpay_signature);
    if (expectedBuffer.length !== receivedBuffer.length || !timingSafeEqual(expectedBuffer, receivedBuffer)) {
      return Response.json({ error: "Payment signature verification failed." }, { status: 400 });
    }
    const keyId = process.env.RAZORPAY_KEY_ID;
    if (!keyId) return Response.json({ error: "Payment verification is not configured." }, { status: 503 });
    const razorpay = new Razorpay({ key_id: keyId, key_secret: secret });
    const [fetchedPayment, razorpayOrder] = await Promise.all([
      razorpay.payments.fetch(body.razorpay_payment_id),
      razorpay.orders.fetch(body.razorpay_order_id),
    ]);
    if (fetchedPayment.order_id !== body.razorpay_order_id || fetchedPayment.currency !== "INR"
      || (fetchedPayment.status !== "captured" && fetchedPayment.status !== "authorized")
      || fetchedPayment.amount !== razorpayOrder.amount) {
      return Response.json({ error: "Payment has not been confirmed by Razorpay." }, { status: 400 });
    }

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
        throw new Error("A product is no longer available.");
      }
      if (!variant || variant.product_id !== product.id) throw new Error("A selected pack option does not belong to this product.");
      return {
        product_id: item.product_id,
        variant_id: variant.id,
        quantity: item.quantity,
        unit_price: Number(variant.selling_price),
      };
    });
    const total = Math.round(lineItems.reduce((sum, item) => sum + item.unit_price * item.quantity, 0) * 100) / 100;
    if (razorpayOrder.amount !== Math.round(total * 100)) {
      return Response.json({ error: "The verified payment amount does not match your cart." }, { status: 400 });
    }
    const payment = fetchedPayment.status === "authorized"
      ? await razorpay.payments.capture(fetchedPayment.id, fetchedPayment.amount, fetchedPayment.currency)
      : fetchedPayment;
    if (payment.status !== "captured") {
      return Response.json({ error: "Payment has not been captured by Razorpay." }, { status: 400 });
    }
    const { data, error: orderError } = await supabase.rpc("place_order", {
      p_customer_name: body.customer.name,
      p_email: body.customer.email,
      p_phone: body.customer.phone,
      p_address: body.customer,
      p_payment_method: body.method,
      p_transaction_reference: body.razorpay_payment_id,
      p_razorpay_order_id: body.razorpay_order_id,
      p_items: lineItems,
      p_total_amount: total,
    });
    if (orderError) return errorResponse(orderError, 409);
    return Response.json({ order: data });
  } catch (error) {
    return errorResponse(error, statusForError(error));
  }
}
