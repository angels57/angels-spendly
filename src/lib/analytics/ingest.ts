import { z } from "zod";
import { sameOrigin } from "@/lib/offline/origin";
import { batch, type EventV1 } from "./schema";

const MAX_BYTES = 64 * 1024;
const deviceHeader = z
  .string()
  .regex(/^[^:]+:\d{1,9}$/)
  .transform((value) => value.split(":"))
  .pipe(z.tuple([z.uuid(), z.coerce.number<string>().int()]));

export type IngestDeps = {
  signedIn: () => Promise<boolean>;
  /** Identificadores escritos o ya existentes. Null sin preferencia activa. */
  write: (
    device: string,
    version: number,
    events: EventV1[],
  ) => Promise<string[] | null>;
};

const reply = (status: number) => new Response(null, { status });

export async function ingest(
  request: Request,
  { signedIn, write }: IngestDeps,
): Promise<Response> {
  if (!sameOrigin(request)) return reply(403);
  try {
    if (!(await signedIn())) return reply(401);
    const device = deviceHeader.safeParse(
      request.headers.get("x-analytics-device"),
    );
    if (!device.success) return reply(403);
    if (Number(request.headers.get("content-length")) > MAX_BYTES)
      return reply(413);
    const body = await request.text();
    if (new TextEncoder().encode(body).byteLength > MAX_BYTES)
      return reply(413);
    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      return reply(400);
    }
    const parsed = batch.safeParse(json);
    if (!parsed.success) return reply(400);
    const acked = await write(...device.data, parsed.data.events);
    if (!acked) return reply(403);
    return Response.json(
      { acked },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return reply(503);
  }
}
