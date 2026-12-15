import { getStore } from "@netlify/blobs";
import { setTimeout as pause } from "node:timers/promises";

export default async function visit(request) {
  const headers = { "Cache-Control": "no-store" };

  if (request.method !== "POST") {
    return Response.json(
      { error: "Method not allowed" },
      { status: 405, headers: { ...headers, Allow: "POST" } }
    );
  }

  try {
    const store = getStore("visitor-counter");
    const key = "page-views";

    for (let attempt = 0; attempt < 10; attempt++) {
      const current = await store.getWithMetadata(key, {
        type: "json",
        consistency: "strong",
      });

      const count = (current?.data ?? 0) + 1;
      if (!Number.isSafeInteger(count) || count < 1 || (current && !current.etag)) {
        throw new Error("Invalid stored count");
      }

      const condition = current ? { onlyIfMatch: current.etag } : { onlyIfNew: true };
      const { modified } = await store.setJSON(key, count, condition);
      if (modified) return Response.json({ count }, { headers });

      if (attempt < 9) {
        await pause(10 + Math.random() * Math.min(20 * 2 ** attempt, 150));
      }
    }
  } catch (error) {
    console.error("Could not record page view:", error);
  }

  return Response.json(
    { error: "Page view counter unavailable" },
    { status: 503, headers }
  );
}
