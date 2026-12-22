// CoinGyaan Outlook cron worker.
// scheduled(): fires every 5 min and calls two Pages endpoints as separate requests:
//   /api/refresh  recomputes the live products, one ?group= per request so each
//                 stays inside the 50 external request limit, then the snapshot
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

// Must match GROUPS in functions/api/refresh.js.
const GROUPS = ["btc", "alts", "market", "context"];

// Each call is handled on its own so one failure never blocks the others.
function run(env) {
  const refresh = async () => {
    await Promise.allSettled(GROUPS.map((g) => ping(`refresh:${g}`, `${env.REFRESH_URL}?group=${g}`, env)));
    // After the groups, so the daily snapshot reads fresh values.
    await ping("refresh:snapshot", `${env.REFRESH_URL}?group=snapshot`, env);
  };
  return Promise.allSettled([refresh(), ping("collect", env.COLLECT_URL, env)]);
}

async function ping(name, target, env) {
  try {
    const res = await fetch(target, { method: "POST", headers: { "x-refresh-key": env.REFRESH_KEY } });
    let detail = "";
    // Logged: the collector's short diagnostic and the names of failed engines.
    if (name === "collect" && res.ok) detail = " " + (await res.text()).slice(0, 300);
    if (name.startsWith("refresh") && res.ok) detail = failures(await res.json());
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
