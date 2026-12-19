import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { RELAYED_EVENTS } from "./tracking-rules";

/** Public relay: a browser funnel event is mirrored to Meta Conversions API with the same event id. */
export const relayTrackingEvent = createServerFn({ method: "POST" })
  .inputValidator((i: unknown) => z.object({
    name: z.enum(RELAYED_EVENTS),
    eventId: z.string().regex(/^[A-Za-z0-9_-]{8,80}$/),
    url: z.string().url().max(500),
    fbp: z.string().max(200).optional(),
    fbc: z.string().max(200).optional(),
    ud: z.object({ vid: z.string().uuid().optional(), em: z.string().regex(/^[a-f0-9]{64}$/).optional(), ph: z.string().regex(/^[a-f0-9]{64}$/).optional(), fn: z.string().regex(/^[a-f0-9]{64}$/).optional(), ln: z.string().regex(/^[a-f0-9]{64}$/).optional() }).optional(),
    params: z.object({
      value: z.number().nonnegative().max(10_000_000).optional(),
      currency: z.string().regex(/^[A-Z]{3}$/).optional(),
      content_ids: z.array(z.string().max(80)).max(10).optional(),
      content_name: z.string().max(200).optional(),
    }).default({}),
  }).parse(i))
  .handler(async ({ data }) => {
    const { getRequest, setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "no-store");
    const req = getRequest();
    // Only this site may relay events, and only for its own pages.
    const origin = new URL(req.url).origin;
    if (req.headers.get("origin") !== origin || new URL(data.url).origin !== origin) return { sent: false };
    const { relayWebEvent } = await import("./server/tracking.server");
    const r = await relayWebEvent(data);
    return { sent: r.sent, reason: r.sent ? undefined : (r as { reason?: string }).reason };
  });
