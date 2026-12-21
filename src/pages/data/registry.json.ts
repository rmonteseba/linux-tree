import type { APIRoute } from "astro";
import registry from "../../data/registry.json";

export const GET: APIRoute = () =>
  new Response(JSON.stringify(registry, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'inline; filename="linux-tree-registry.json"',
    },
  });
