/* Serverga faqat kuzatuvdagi tovar narxi ketadi. Boshqa ochilgan sahifalar haqida hech narsa yuborilmaydi. */
const APP = "__APP__";
const FRESH = 10 * 60_000;

async function call(method, body) {
  const { code } = await chrome.storage.local.get("code");
  if (!code) return { ok: false, error: "code" };
  try {
    const r = await fetch(`${APP}/api/kuzatuv`, { method, credentials: "omit", headers: { Authorization: `Bearer ${code}`, ...(body && { "Content-Type": "application/json" }) }, ...(body && { body: JSON.stringify(body) }) });
    if (r.status === 401) {
      await chrome.storage.local.remove(["code", "state", "at"]);
      return { ok: false, error: "code" };
    }
    if (!r.ok) return { ok: false, error: r.status === 409 ? "full" : "net" };
    const state = await r.json();
    await chrome.storage.local.set({ state, at: Date.now() });
    return { ok: true, state };
  } catch {
    return { ok: false, error: "net" };
  }
}
async function load(force) {
  const { state, at } = await chrome.storage.local.get(["state", "at"]);
  return !force && state && Date.now() - at < FRESH ? { ok: true, state } : call("GET");
}
async function handle(m) {
  if (m.page) {
    const now = await load(false);
    return now.ok && now.state.watched.some((w) => w.product === m.page.product) ? call("POST", { page: m.page }) : now;
  }
  if (m.shop) {
    const now = await load(false);
    return now.ok && now.state.watched.some((w) => w.url === m.shop.url) ? call("POST", { shop: m.shop }) : now;
  }
  if (m.add) return call("POST", m.add);
  if (m.code) {
    await chrome.storage.local.set({ code: m.code });
    return load(true);
  }
  return load(true);
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return false;
  handle(message).then(reply);
  return true;
});
