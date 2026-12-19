/* Faqat o'qiydi: odam o'zi ochgan tovar sahifasidagi yozuvni kengaytmaning ichki qismiga beradi. */
const read = () => readPage([...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent), location.href);
chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message === "oqi") reply(read());
});
const page = read();
if (page) chrome.runtime.sendMessage({ page }).catch(() => undefined);
