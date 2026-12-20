/** Javobi faqat matnning o'ziga bog'liq hisob bir marta qilinadi: bitta nom bir sahifada yuzlab marta so'raladi. */
export function memo<T>(work: (text: string) => T, most = 20_000): (text: string) => T {
  const seen = new Map<string, T>();
  return (text) => {
    const old = seen.get(text);
    if (old !== undefined || seen.has(text)) return old as T;
    if (seen.size >= most) seen.clear();
    const made = work(text);
    seen.set(text, made);
    return made;
  };
}
