// CoinGyaan Outlook cron worker.
// scheduled(): fires every 5 min and calls two Pages endpoints as separate requests:
//   /api/refresh  recomputes the live products
//   /api/collect  appends the derivatives history observation (hour-gated)
// The key is sent in the x-refresh-key header, never in a URL, and is never logged.
export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(run(env));
  },
  async fetch() {
    return new Response("coingyaan-outlook-cron ok\n");
  },
};

// Each call is handled on its own so one failure never blocks the other.
function run(env) {
  return Promise.allSettled([
    ping("refresh", env.REFRESH_URL, env),
    ping("collect", env.COLLECT_URL, env),
  ]);
}

async function ping(name, target, env) {
  try {
    const res = await fetch(target, { method: "POST", headers: { "x-refresh-key": env.REFRESH_KEY } });
    let detail = "";
    // Logged: the collector's short diagnostic and the names of failed engines.
    if (name === "collect" && res.ok) detail = " " + (await res.text()).slice(0, 300);
    if (name === "refresh" && res.ok) detail = failures(await res.json());
    const line = `${name} ${res.status}${detail}`;
    if (res.ok) console.log(line); else console.error(line);
  } catch (e) {
    console.error(`${name} failed: ${e && e.message ? e.message : "request error"}`);
  }
}

// /api/refresh answers 200 even when single engines fail, so list those.
// URLs are stripped from error text before it is logged.
function failures(body) {
  const bad = Object.entries(body || {})
    .filter(([, v]) => v && v.ok === false)
    .map(([k, v]) => `${k}: ${String(v.error || v.reason || "").replace(/https?:\/\/\S+/g, "[url]").slice(0, 80)}`);
  return bad.length ? ` failed=${bad.length} ${bad.join(" | ")}` : " failed=0";
}
