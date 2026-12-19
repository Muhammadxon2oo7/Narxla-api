const root = document.getElementById("oyna");
const byBrowser = () => (navigator.language.startsWith("ru") ? "ru" : "uz");
let lang = byBrowser();
const t = (key, vars = {}) => MATN[lang][key].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
const som = (n) => t("som", { n: String(n).replace(/\B(?=(\d{3})+$)/g, "\u00A0") });
const ask = (m) => chrome.runtime.sendMessage(m);
/** Matn faqat matn sifatida qo'yiladi: sahifadan kelgan nom kod bo'lib ishlamaydi. */
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
};
const show = (...nodes) => root.replaceChildren(...nodes.filter((n) => n != null));
const note = (error) => el("p", { className: "err", role: "alert", textContent: t(`ext.err.${error}`) });

function connect(error) {
  const input = el("input", { type: "password", autocomplete: "off", required: true, maxLength: 80 });
  const form = el("form", {}, el("label", {}, t("ext.code"), input));
  form.style.cssText = "display:grid;gap:12px";
  form.append(el("button", { textContent: t("ext.connect") }));
  form.onsubmit = async (e) => {
    e.preventDefault();
    const r = await ask({ code: input.value.trim() });
    if (r.ok) start(r.state);
    else connect(r.error);
  };
  show(el("h1", { textContent: t("ext.name") }), el("p", { className: "muted", textContent: t("ext.code.hint") }), form, error ? note(error) : null);
}

async function currentPage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id === undefined ? null : chrome.tabs.sendMessage(tab.id, "oqi").catch(() => null);
}

function priceOf(page) {
  const own = page.skus.find((s) => s.sku === page.sku);
  return own?.price ?? Math.min(...page.skus.map((s) => s.price));
}

async function start(state, error) {
  lang = state.lang;
  document.documentElement.lang = lang === "ru" ? "ru" : "uz";
  const page = await currentPage();
  if (!page) {
    const old = state.watched.filter((w) => !w.fresh && w.url);
    return show(
      el("h1", { textContent: t("ext.name") }),
      el("p", { textContent: t("ext.count", { n: state.watched.length }) }),
      el("p", { className: "muted", textContent: t(old.length ? "ext.old" : "ext.idle") }),
      old.length ? el("ul", {}, ...old.slice(0, 10).map((w) => el("li", {}, el("a", { href: w.url, target: "_blank", rel: "noreferrer", textContent: w.title })))) : null,
    );
  }
  const head = [el("h1", { textContent: page.title }), el("p", { className: "price", textContent: som(priceOf(page)) }), page.seller ? el("p", { className: "muted", textContent: page.seller }) : null];
  const mine = state.watched.filter((w) => w.product === page.product);
  if (state.own.includes(page.product)) return show(...head, el("p", { textContent: t("ext.own") }));
  const taken = new Set(mine.map((w) => w.for));
  const free = state.products.filter((p) => !taken.has(p.id));
  const select = el("select", {}, ...free.map((p) => el("option", { value: String(p.id), textContent: p.title })));
  const button = el("button", { textContent: t("ext.add") });
  button.onclick = async () => {
    button.disabled = true;
    const r = await ask({ add: { page, for: Number(select.value) } });
    start(r.ok ? r.state : state, r.error);
  };
  show(...head, mine.length ? el("p", { textContent: t("ext.watching") }) : null, ...(free.length ? [el("label", {}, t("ext.for"), select), button] : []), error ? note(error) : null);
}

ask({}).then((r) => (r.ok ? start(r.state) : connect(r.error === "code" ? null : r.error)));
