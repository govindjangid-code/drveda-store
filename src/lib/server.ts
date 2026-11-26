import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { ZodError } from "zod";

type DraftProductFields = {
  slug: string;
  name: string;
  sku: string;
  category: string;
};

export function normalizeDraftProduct<T extends DraftProductFields>(product: T, id: string = randomUUID()): T {
  return {
    ...product,
    slug: product.slug.trim() || `draft-${id}`,
    name: product.name.trim() || "Untitled draft product",
    sku: product.sku.trim() || `DRAFT-${id}`,
    category: product.category.trim() || "Uncategorized",
  };
}

export function createSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Supabase server credentials are not configured.");
  return createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function assertAdmin(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Authentication required.");
  const supabase = createSupabaseAdminClient();
  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user) throw new Error("Authentication required.");
  const { data: profile, error: profileError } = await supabase
    .from("profiles").select("role").eq("id", user.id).single();
  if (profileError || profile?.role !== "admin") throw new Error("Admin access required.");
  return { supabase, user };
}

export function errorResponse(error: unknown, status = 400) {
  const message = error instanceof ZodError
    ? error.issues.map((issue) => `${issue.path.join(".") || "request"}: ${issue.message}`).join("; ")
    : error instanceof Error ? error.message : "Request failed.";
  return Response.json({ error: message }, { status });
}

export function statusForError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("Authentication required")) return 401;
  if (message.includes("Admin access required")) return 403;
  if (message.includes("credentials are not configured")) return 503;
  return 400;
}
