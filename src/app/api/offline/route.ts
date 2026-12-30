import { accept, ForbiddenScope } from "@/lib/offline/accept";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return new Response(null, { status: 403 });
  try {
    const db = await createClient();
    const {
      data: { user },
      error,
    } = await db.auth.getUser();
    if (error && (error.status === 429 || (error.status ?? 503) >= 500))
      throw error;
    if (!user) return new Response(null, { status: 401 });
    const receipt = await accept(
      user.id,
      await request.json().catch(() => null),
    );
    return Response.json(receipt, {
      status:
        receipt.status === "conflict"
          ? 409
          : receipt.status === "invalid"
            ? 422
            : 200,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return new Response(null, {
      status: error instanceof ForbiddenScope ? 403 : 503,
    });
  }
}
