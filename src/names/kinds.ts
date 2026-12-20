import { memo } from "@/core/memo";
import { brandOf } from "@/core/same";
import { searchLatin } from "@/i18n/script";

/**
 * O'zbekcha nomdan tovar turi ruscha: do'konlarning ro'yxatida manzillar ruscha so'zlardan tuzilgan.
 * "Ayollar sharfi, yumshoq" dan "шарф женский". Ro'yxatda yo'q so'z taxmin qilinmaydi: null qaytadi.
 */
const NOUNS: [string, string][] = [
  // Birikmalar oldin turadi: "soch quritgich" ichidagi "soch" alohida tovar emas.
  ["soch qurit\\w*|fen(?:i|lar)?", "фен"], ["soch to ?g ?rila\\w*", "выпрямитель для волос"], ["epilyator\\w*", "эпилятор"], ["video ?registrator\\w*", "видеорегистратор"], ["shurupov[ey]rt\\w*|shurupovyort\\w*", "шуруповерт"], ["koptok\\w*|to ?p(?:i|lar)?(?= |$)", "мяч"], ["shina(?:si|lar)?", "шина"], ["akk?umulyator\\w*", "аккумулятор"], ["vitamin\\w*", "витамины"], ["protein\\w*", "протеин"], ["soch olish mashina\\w*", "машинка для стрижки"], ["soqol olish mashina\\w*|soqol olgich\\w*", "бритва"], ["chang ?(?:yut|sur)gich\\w*|changyutkich\\w*", "пылесос"],
  ["kir yuvish mashina\\w*", "стиральная машина"], ["idish yuvish mashina\\w*", "посудомоечная машина"], ["tikuv mashina\\w*", "швейная машина"], ["gosht (?:maydalagich|qiymalagich)\\w*", "мясорубка"],
  ["sharbat (?:chiqar|sik)\\w*", "соковыжималка"], ["suv isitgich\\w*", "водонагреватель"], ["havo namla\\w*", "увлажнитель воздуха"], ["havo tozala\\w*", "очиститель воздуха"], ["mikro ?tolqinli(?: pech\\w*)?", "микроволновая печь"],
  ["gaz plita\\w*", "газовая плита"], ["qahva filtr\\w*|kofe filtr\\w*", "фильтр для кофе"], ["qahva mashina\\w*", "кофемашина"], ["suv (?:idish|butilka)\\w*", "бутылка для воды"], ["tish cho ?tka\\w*", "зубная щетка"], ["tish pasta\\w*", "зубная паста"],
  ["soch bo ?yo\\w*", "краска для волос"], ["lab bo ?yo\\w*", "помада"], ["himoya (?:oyna|shisha)\\w*|oyna himoya\\w*", "защитное стекло"], ["(?:aqlli|smart) ?soat\\w*", "умные часы"], ["devor soat\\w*", "настенные часы"],
  ["stol (?:chirog|lampa)\\w*", "настольная лампа"], ["xotira karta\\w*", "карта памяти"], ["tashqi akkumulyator\\w*|pover ?bank\\w*|power ?bank\\w*", "внешний аккумулятор"], ["ichki kiyim\\w*", "нижнее белье"], ["yotoq (?:toplam|jild)\\w*|choyshab toplam\\w*", "постельное белье"],
  ["(?:makiya[jz]|pardoz|grim|kosmetik)(?: \\w+){0,2} (?:cho ?tka|kist)\\w*|(?:cho ?tka|kist)\\w*(?= (?:\\w+ ){0,5}makiya[jz])", "кисти для макияжа"], ["qo ?l(?:lar)?(?: uchun)? krem\\w*", "крем для рук"], ["yuz(?: uchun)? krem\\w*", "крем для лица"], ["oyoq(?: uchun)? krem\\w*", "крем для ног"],
  ["sichqon\\w* gilamcha\\w*", "коврик для мыши"], ["massaj gilamcha\\w*", "массажный коврик"], ["musofir sumka\\w*|sayohat sumka\\w*", "дорожная сумка"],
  ["oyoq kiyim\\w*|poya[bf]zal\\w*", "обувь"], ["yoga gilam\\w*", "коврик для йоги"], ["fitnes braslet\\w*", "фитнес браслет"], ["veb ?kamera\\w*", "веб камера"],
  // Idish va oshxona
  ["elektr ?choynak\\w*", "электрочайник"], ["choynak\\w*|choynik\\w*", "чайник"], ["termos\\w*", "термос"], ["krujka\\w*|finjon\\w*", "кружка"], ["piyola\\w*", "пиала"], ["likop\\w*|tarelka\\w*|lagan\\w*", "тарелка"], ["kosa(?:lar)?i?", "миска"], ["qozon\\w*", "казан"], ["kastryul\\w*", "кастрюля"], ["tova(?:lar)?(?:si)?|skovorod\\w*", "сковорода"],
  ["qoshi[qg]\\w*", "ложка"], ["sanchqi\\w*", "вилка"], ["picho[qg]\\w*", "нож"], ["stakan\\w*", "стакан"], ["dasturxon\\w*", "скатерть"], ["blender\\w*", "блендер"], ["mikser\\w*", "миксер"], ["toster\\w*", "тостер"], ["multivarka\\w*", "мультиварка"], ["aerogril\\w*", "аэрогриль"], ["tarozi\\w*", "весы"], ["konteyner\\w*", "контейнер"], ["lanch ?boks\\w*|ovqat idish\\w*", "ланч бокс"], ["butilka\\w*", "бутылка"], ["idish\\w*", "посуда"],
  // Uy
  ["sochi[qg]\\w*", "полотенце"], ["choyshab\\w*", "простыня"], ["ko ?rpa(?:lar)?(?:si)?", "одеяло"], ["yosti[qg]\\w*", "подушка"], ["parda(?:lar)?(?:si)?", "штора"], ["gilamcha\\w*|poyandoz\\w*", "коврик"], ["gilam\\w*", "ковер"], ["pled\\w*", "плед"], ["divan\\w*", "диван"], ["kreslo\\w*", "кресло"], ["stul\\w*", "стул"], ["stol(?:i|lar|chasi|cha)?", "стол"], ["shkaf\\w*", "шкаф"], ["javon\\w*|tokcha\\w*", "полка"], ["karavot\\w*|krovat\\w*", "кровать"], ["matras\\w*", "матрас"],
  ["qandil\\w*", "люстра"], ["chiro[qg]\\w*|lampa\\w*", "лампа"], ["oyna(?:si)?|ko ?zgu\\w*", "зеркало"], ["savat\\w*", "корзина"], ["cho ?tka\\w*", "щетка"], ["shvabra\\w*", "швабра"], ["quti(?:si|cha|lar)?\\w*", "коробка"], ["organayzer\\w*", "органайзер"], ["ilgak\\w*|ilgich\\w*", "вешалка"], ["vaza\\w*", "ваза"], ["sham(?:lar)?i?", "свеча"], ["soyabon\\w*", "зонт"], ["dazmol\\w*", "утюг"], ["ventilyator\\w*", "вентилятор"], ["isitgich\\w*", "обогреватель"], ["konditsioner\\w*|kondisioner\\w*", "кондиционер"], ["muzlat[gk]ich\\w*", "холодильник"], ["uzaytir[gk]ich\\w*", "удлинитель"], ["rozetka\\w*", "розетка"],
  // Kiyim
  ["shim(?:i|lar|lari)?", "брюки"], ["jinsi\\w*", "джинсы"], ["shorti\\w*", "шорты"], ["futbolka\\w*", "футболка"], ["mayka\\w*", "майка"], ["kofta\\w*", "кофта"], ["sviter\\w*", "свитер"], ["xudi\\w*|hudi\\w*", "худи"], ["tolstovka\\w*", "толстовка"], ["kurtka\\w*", "куртка"], ["palto\\w*", "пальто"], ["plash\\w*", "плащ"], ["kostyum\\w*", "костюм"], ["yubka\\w*", "юбка"], ["xalat\\w*", "халат"], ["pijama\\w*", "пижама"], ["paypo[qg]\\w*|noski\\w*", "носки"], ["kolgot\\w*", "колготки"], ["losin\\w*|lasin\\w*|leg+ins\\w*", "леггинсы"], ["shapka\\w*|qalpo[qg]\\w*", "шапка"], ["kepka\\w*", "кепка"], ["sharf\\w*", "шарф"], ["ro ?mol\\w*", "платок"], ["qo ?lqop\\w*", "перчатки"], ["kamar\\w*|belbo[qg]\\w*", "ремень"], ["bluzka\\w*", "блузка"], ["triko\\w*", "трико"], ["trusi\\w*|trusik\\w*", "трусы"],
  ["kro[sv]+ovka\\w*", "кроссовки"], ["keda\\w*|kedi", "кеды"], ["tufli\\w*", "туфли"], ["eti[kg]\\w*", "сапоги"], ["botinka\\w*", "ботинки"], ["shippa[kg]\\w*|tapochka\\w*", "тапочки"], ["sandal\\w*", "сандалии"],
  ["bosono[jg]\\w*|basanoj\\w*", "босоножки"], ["buts[aiy]\\w*", "бутсы"], ["balet(?:ka)?\\w*", "балетки"], ["mokasin\\w*", "мокасины"], ["lofer\\w*", "лоферы"], ["uggi\\w*", "угги"], ["kombinezon\\w*", "комбинезон"], ["sharovar\\w*", "шаровары"],
  ["sumka\\w*", "сумка"], ["ryu[kg]+za[kg]\\w*|ryukzak\\w*|papka\\w*", "рюкзак"], ["hamyon\\w*", "кошелек"], ["chamadon\\w*", "чемодан"], ["ko ?zoyna[kg]\\w*", "очки"], ["uzu[kg]\\w*", "кольцо"], ["zira[kg]\\w*|sirg ?a\\w*", "серьги"], ["marjon\\w*|taqincho[qg]\\w*", "колье"], ["bilaguzu[kg]\\w*|bilakuzu[kg]\\w*|braslet\\w*", "браслет"], ["soat(?:i|lar|lari)?", "часы"],
  // Texnika
  ["smartfon\\w*|telefon\\w*|iphone|ayfon\\w*", "смартфон"], ["gilof\\w*|chexol\\w*|chehol\\w*", "чехол"], ["quloqchin\\w*|naushnik\\w*|airpods", "наушники"], ["kolonka\\w*", "колонка"], ["zaryad\\w*|quvvatla\\w*", "зарядное устройство"], ["kabel\\w*", "кабель"], ["noutbu[kg]\\w*|notebook|macbook", "ноутбук"], ["planshet\\w*|ipad", "планшет"], ["monitor\\w*", "монитор"], ["klaviatura\\w*", "клавиатура"], ["sichqon\\w*", "мышь"], ["printer\\w*", "принтер"], ["kartrij\\w*|kartridj\\w*", "картридж"], ["fleshka\\w*", "флешка"], ["kamera\\w*", "камера"], ["mikrofon\\w*", "микрофон"], ["router\\w*", "роутер"], ["televizor\\w*", "телевизор"], ["pult\\w*", "пульт"], ["shtativ\\w*", "штатив"], ["registrator\\w*", "видеорегистратор"], ["geympad\\w*|jostik\\w*", "геймпад"],
  // Go'zallik va parvarish
  ["shampun\\w*", "шампунь"], ["sovun\\w*", "мыло"], ["krem(?:i|lar|lari)?", "крем"], ["atir\\w*|parfyum\\w*", "духи"], ["pomada\\w*", "помада"], ["tush(?:i)?", "тушь для ресниц"], ["nioqob\\w*|niqob\\w*", "маска"], ["dezodorant\\w*", "дезодорант"], ["salfetka\\w*", "салфетки"], ["tagli(?:k|klar|klari|gi)|pampers\\w*", "подгузники"], ["losyon\\w*|loson\\w*", "лосьон"], ["zardob\\w*|sivorotka\\w*", "сыворотка"], ["taro[qg]\\w*", "расческа"], ["konsiler\\w*", "консилер"], ["gubka\\w*|sponj\\w*", "спонж"], ["patch\\w*", "патчи"], ["gel(?:i|lar|lari)?", "гель"], ["yu[zn]i? moy\\w*|moy(?:i|lar)?", "масло"],
  // Bolalar, maktab, sport
  ["qo ?g ?irchoq\\w*", "кукла"], ["konstruktor\\w*", "конструктор"], ["pazl\\w*", "пазл"], ["mashinacha\\w*", "игрушечная машинка"], ["o ?yincho[qg]\\w*", "игрушка"], ["velosiped\\w*", "велосипед"], ["samokat\\w*", "самокат"], ["aravacha\\w*|kolyaska\\w*", "коляска"], ["daftar\\w*", "тетрадь"], ["ruchka\\w*", "ручка"], ["qalam\\w*", "карандаш"], ["kitob\\w*", "книга"], ["plastilin\\w*", "пластилин"], ["penal\\w*", "пенал"], ["gantel\\w*", "гантели"], ["to ?p(?:i|lar)", "мяч"], ["skakalka\\w*|arqon\\w*", "скакалка"], ["chodir\\w*", "палатка"],
  // Asbob va boshqalar
  ["drel\\w*|parma(?:si)?", "дрель"], ["shurupovert\\w*", "шуруповерт"], ["otvyortka\\w*|otvertka\\w*", "отвертка"], ["bolg ?a\\w*", "молоток"], ["asbob\\w*", "набор инструментов"], ["bo ?yo[qg]\\w*", "краска"], ["qahva\\w*|kofe", "кофе"], ["choy(?:i|lar)?", "чай"], ["asal\\w*", "мед"], ["xurmo\\w*", "финики"], ["shokolad\\w*", "шоколад"], ["paket\\w*", "пакеты"], ["filtr\\w*", "фильтр"], ["huni\\w*|voronka\\w*", "воронка"],
];
/** Kimga va qanaqa: otdan keyin turadi. */
const SIDES: [string, string][] = [
  ["ayol\\w*|xotin\\w*|qizlar\\w*", "женский"], ["erka[kg]\\w*|yigit\\w*", "мужской"], ["bola(?:lar)?\\w*|bollar|chaqalo[qg]\\w*|o ?g ?il\\w*|go ?da[kg]\\w*|farzand\\w*|bog ?cha\\w*", "детский"], ["sport\\w*", "спортивный"], ["maktab\\w*", "школьный"], ["oshxona\\w*", "кухонный"],
  ["charm\\w*|teri(?:dan|li)?", "кожаный"], ["paxta\\w*", "хлопковый"], ["yo ?g ?och\\w*", "деревянный"], ["simsiz", "беспроводной"], ["elektr\\w*", "электрический"], ["ipa[kg]\\w*", "шелковый"], ["jun(?:li|dan)?", "шерстяной"], ["keramik\\w*|sopol\\w*", "керамический"], ["shisha\\w*", "стеклянный"], ["ko ?p martalik", "многоразовый"], ["zanglama\\w*|po ?lat\\w*", "нержавеющий"],
];
const AIMS: [string, string][] = [["avto\\w*|mashina\\w*", "автомобиль"], ["vanna\\w*|hammom\\w*", "ванна"], ["oshxona\\w*", "кухня"], ["soch\\w*", "волос"], ["yuz\\w*", "лицо"], ["qo ?l\\w*", "рук"], ["kipri[kg]\\w*", "ресниц"], ["ko ?z\\w*", "глаз"], ["tovon\\w*", "пяток"], ["kiyim\\w*", "одежда"]];
/** Turi yozilmagan bo'lsa ham qatori aytib turadi: "Galaxy A16" telefon, "Buds 6" quloqchin. */
const LINES: [string, string][] = [
  ["kettle", "чайник"], ["earbuds|headphones?|earphones?|headset", "наушники"], ["speaker", "колонка"], ["power ?bank", "повербанк"], ["vacuum(?: cleaner)?", "пылесос"], ["mouse", "мышь"], ["keyboard", "клавиатура"], ["blender", "блендер"], ["hair ?dryer", "фен"], ["toothbrush", "зубная щетка"], ["smart ?tv", "телевизор"], ["laptop", "ноутбук"], ["phone case|case", "чехол"], ["charger", "зарядное устройство"],
  ["buds\\w*|freebuds", "наушники"], ["band", "фитнес браслет"], ["watch\\w*", "умные часы"], ["tab|pad", "планшет"], ["galaxy|redmi|poco|note \\d+", "смартфон"], ["playstation|xbox", "игровая приставка"]];
/** Umumiy nom: aniqrog'i ham yozilgan bo'lsa, o'shanisi olinadi. */
const WIDE = new Set(["обувь", "посуда", "набор инструментов", "фильтр"]);
const compiled = (list: [string, string][]) => list.map(([re, ru]) => [new RegExp(`(?<![a-z])(?:${re})(?![a-z])`, "g"), ru] as const);
type Rule = readonly [RegExp, string];
const [nouns, sides, aims, lines] = [NOUNS, SIDES, AIMS, LINES].map(compiled) as [Rule[], Rule[], Rule[], Rule[]];

/** Kirillda yozilgan bo'lsa ham o'zbekcha ekanini bildiradigan belgilar. */
const UZBEK = /(?<![a-z])(?:ayol|erkak|bolalar|qizlar|uchun|simsiz|yengil|yangi|qishki|yozgi)|[a-z]{3}(?:lari|larni|gichi?)(?![a-z])/;
export const isRussian = (title: string): boolean => {
  const letters = title.match(/\p{L}/gu) ?? [];
  const cyr = letters.filter((c) => /[а-яё]/i.test(c)).length;
  return cyr > 2 && cyr * 2 > letters.length - (title.match(/[A-Za-z]+/g) ?? []).join("").length && !/[ўқғҳ]/i.test(title) && !UZBEK.test(searchLatin(title));
};

interface Hit { at: number; end: number; ru: string }
function hits(s: string, list: Rule[]): Hit[] {
  const out: Hit[] = [];
  for (const [re, ru] of list) for (const m of s.matchAll(re)) if (!out.some((h) => m.index < h.end && m.index + m[0].length > h.at)) out.push({ at: m.index, end: m.index + m[0].length, ru });
  return out.sort((a, b) => a.at - b.at);
}
/** Oyoq kiyimi o'lchami ham kimga ekanini aytadi: "26-36" bolalarniki. */
const KID_SIZE = /(?<!\d)(?:1[6-9]|2\d|3[0-2]) (?:3\d|2\d|40)(?!\d)/;
export const SHOES = /^(?:кроссовки|кеды|туфли|сапоги|ботинки|тапочки|сандалии|босоножки|бутсы|балетки|мокасины|лоферы|угги|обувь)$/;
const sidesOf = (s: string) => { const all = new Set(hits(s, sides).map((h) => h.ru)); if (all.has("детский")) { all.delete("женский"); all.delete("мужской"); } return [...all]; };
/** Tovar turi ruscha, oti oldinda. Nom ruscha bo'lsa, o'zi. Aniqlab bo'lmasa null. */
export const kindName = memo((title: string): string | null => {
  const clean = title.replace(/\s+/g, " ").trim();
  if (isRussian(clean)) return clean.slice(0, 160);
  const all = searchLatin(clean);
  const brand = brandOf(title);
  const small = (KID_SIZE.test(all.replace(/[^a-z\d]+/g, " ")) || /(?<![a-z])bog.?cha/.test(all)) && !/(?<![a-z])(?:ayol|erka[kg]|katta)/.test(all);
  const said = (head: string, s: string, aim?: string) => [head, ...(small && SHOES.test(head) ? ["детский"] : sidesOf(s)), aim && `для ${aim}`, brand].filter(Boolean).join(" ");
  // Verguldan keyin odatda ta'rif keladi: tovarning o'zi birinchi bo'lakda turadi.
  for (const raw of new Set([all.split(/[,;:()|\u2014\u2013]| - /)[0]!, all])) {
    const s = raw.replace(/[^a-z\d]+/g, " ").trim();
    // Ayollar va erkaklar ko'ylagi ruschada ikki xil tovar.
    if (/(?<![a-z])ko ?yla[kg]\w*/.test(s)) { const side = sidesOf(s); return said(side.includes("мужской") ? "рубашка" : "платье", s); }
    const till = s.lastIndexOf(" uchun ");
    const [before, after] = till > 0 ? [s.slice(0, till), s.slice(till + 7)] : ["", s];
    const near = [...hits(before, nouns), ...hits(before, aims)].find((h) => h.end === before.length);
    // O'zbekchada asosiy ot oxirida turadi: "telefon gilofi", "choynak filtri".
    const found = hits(after, nouns);
    const rest = near ? [] : hits(before, nouns);
    const head = found.findLast((h) => !WIDE.has(h.ru)) ?? rest.findLast((h) => !WIDE.has(h.ru)) ?? found.at(-1) ?? rest.at(-1);
    // "Kiprik uzunlashtirish uchun": nima uchun ekani "uchun" dan bir so'z oldin ham turadi.
    const at = head ? [...found, ...rest].findIndex((h) => h === head) : -1;
    // "Noutbuk sumkasi", "telefon gilofi": yonidagi ot nima uchun ekanini aytadi.
    const beside = at > 0 ? [...found, ...rest][at - 1]! : null;
    const far = near ?? (beside && beside.end + 1 === head!.at ? beside : undefined) ?? hits(before, aims).find((h) => before.slice(h.end).trim().split(" ").length === 1);
    if (head) return said(head.ru, s, far && far.ru !== head.ru && !head.ru.includes("для") ? far.ru : undefined);
  }
  const line = hits(all.replace(/[^a-z\d]+/g, " "), lines)[0];
  return line && brand ? said(line.ru, all) : null;
});
