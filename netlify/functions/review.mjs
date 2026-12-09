// Shared review state and version history for the paid social review page.
// GET  /api/review            -> { ads: { [id]: { current, versions } } }
// POST /api/review {id,name,fields} -> saves a new version for one post
import { getStore } from "@netlify/blobs";

const IDS = ["look-one", "look-two", "look-three", "headwear", "cord-shorts", "species-tees", "stories"];
const TEXT = ["cap", "head", "head2", "note"];
const store = () => getStore({ name: "mj-paid-review", consistency: "strong" });
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export default async (req) => {
  const s = store();
  if (req.method === "GET") {
    const ads = {};
    await Promise.all(IDS.map(async (id) => { const v = await s.get(id, { type: "json" }); if (v) ads[id] = v; }));
    return json({ ads });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let body;
  try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const id = String(body.id || "");
  const name = String(body.name || "").trim().replace(/\s+/g, " ");
  if (!IDS.includes(id)) return json({ error: "Unknown post" }, 400);
  if (!name || name.length > 40) return json({ error: "A first name is required" }, 400);

  const f = body.fields || {};
  const fields = { ok: !!f.ok };
  for (const k of TEXT) {
    if (f[k] == null) continue;
    const v = String(f[k]);
    if (v.length > 5000) return json({ error: "Text is too long" }, 400);
    fields[k] = v;
  }

  const rec = (await s.get(id, { type: "json" })) || { current: null, versions: [] };
  // The page sends which fields differ from the last saved (or original) version.
  const changed = Array.isArray(body.changed) ? body.changed.filter((k) => k === "ok" || TEXT.includes(k)) : [];
  const undo = Number.isInteger(body.undo) ? body.undo : null;
  const version = { n: (rec.versions.at(-1)?.n || 0) + 1, name, at: new Date().toISOString(), changed, fields, ...(undo ? { undo } : {}) };
  rec.current = fields;
  rec.versions.push(version);
  if (rec.versions.length > 200) rec.versions = rec.versions.slice(-200);
  await s.setJSON(id, rec);
  return json({ ok: true, record: rec });
};

export const config = { path: "/api/review", method: ["GET", "POST"] };
