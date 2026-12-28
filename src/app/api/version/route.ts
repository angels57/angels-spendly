import { releases } from "@/lib/releases";
export function GET() {
  return Response.json(releases[0], {
    headers: { "Cache-Control": "no-store" },
  });
}
