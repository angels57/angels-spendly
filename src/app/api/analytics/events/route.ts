import { featureOn } from "@/lib/analytics/flags";
import { ingest } from "@/lib/analytics/ingest";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request): Promise<Response> {
  if (!featureOn("capture")) return new Response(null, { status: 403 });
  const db = await createClient();
  return ingest(request, {
    async signedIn() {
      const { data, error } = await db.auth.getUser();
      if (error && (error.status === 429 || (error.status ?? 503) >= 500))
        throw error;
      return !!data.user;
    },
    async write(device, version, events) {
      const { data, error } = await db.rpc("analytics_ingest", {
        p_device: device,
        p_version: version,
        p_events: events,
      });
      if (error?.code === "42501") return null;
      if (error) throw error;
      return data;
    },
  });
}
