import { trackOrder } from "@/domain/orders";
import { route } from "@/lib/http";
import { now } from "@/lib/clock";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Server-sent events: one `data:` line with the order each time its status changes. */
export const GET = route(async ({ db, user, params, req }) => {
  await trackOrder(db, user!, params.id, now()); // 404 before opening the stream
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let last = "";
      const deadline = Date.now() + 280_000;
      while (Date.now() < deadline && !req.signal.aborted) {
        const order = await trackOrder(db, user!, params.id, now());
        if (order.status !== last) {
          last = order.status;
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(order)}\n\n`));
        }
        if (order.status === "DELIVERED" || order.status === "CANCELLED") break;
        await new Promise((r) => setTimeout(r, 2000));
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", connection: "keep-alive" } });
});
