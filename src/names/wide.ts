/**
 * Hali hech kim yozmagan, lekin ko'p sotiladigan tovarlar. Ularning narxi oldindan yig'ilib turadi:
 * yangi sotuvchi tovar yozganda javob navbat kutmasdan, bazaning o'zidan chiqadi.
 */
const FOLK = (list: string[], sides = ["женские", "мужские"]) => list.flatMap((x) => sides.map((s) => `${x} ${s}`));
export const WIDE_KINDS: readonly string[] = [
  ...FOLK(["кроссовки", "ботинки", "тапочки", "брюки", "джинсы", "носки"]), ...FOLK(["сапоги", "туфли", "колготки", "сумка", "кошелек"], ["женские"]),
  "куртка женская", "куртка мужская", "футболка мужская", "футболка женская", "платье женское", "рубашка мужская", "худи мужское", "шапка женская", "шарф женский", "перчатки женские", "пижама женская", "ремень мужской",
  "кроссовки детские", "комбинезон детский", "куртка детская", "игрушка детская", "конструктор детский", "кукла детская", "коляска детская", "самокат детский", "подгузники детские",
  "чайник", "электрочайник", "термос", "термокружка", "кружка", "тарелка", "кастрюля", "сковорода", "набор посуды", "нож кухонный", "контейнер для еды", "бутылка для воды",
  "блендер", "миксер", "мясорубка", "мультиварка", "аэрогриль", "тостер", "кофемашина", "микроволновая печь", "соковыжималка", "весы кухонные", "утюг", "пылесос", "робот пылесос", "фен", "машинка для стрижки", "бритва мужская", "увлажнитель воздуха", "обогреватель", "вентилятор", "швейная машина",
  "полотенце", "постельное белье", "подушка", "одеяло", "плед", "штора", "коврик для ванной", "органайзер", "вешалки для одежды", "люстра", "настольная лампа", "зеркало", "настенные часы", "коробка для хранения",
  "чехол для телефона", "защитное стекло", "зарядное устройство", "кабель", "повербанк", "карта памяти", "клавиатура", "мышь", "коврик для мыши", "веб камера", "колонка",
  "рюкзак школьный", "рюкзак мужской", "чемодан", "очки солнцезащитные", "зонт",
  "шампунь", "крем для лица", "крем для рук", "духи женские", "духи мужские", "помада", "тушь для ресниц", "зубная щетка", "зубная паста", "мыло",
  "коврик для йоги", "гантели", "велосипед", "мяч футбольный", "видеорегистратор", "набор инструментов", "шуруповерт", "дрель", "тетрадь", "ручка",
];
/** Modeli narxini hal qiladigan tovarlar: turi emas, aynan shu modeli qidiriladi. */
export const WIDE_GOODS: readonly string[] = [
  "Apple iPhone 17 256GB", "Apple iPhone 17 Pro 256GB", "Apple iPhone 17 Pro Max 256GB", "Apple iPhone 16 128GB", "Apple iPhone 16 Pro 256GB", "Apple iPhone 15 128GB", "Apple iPhone 13 128GB",
  "Samsung Galaxy A07 4/64GB", "Samsung Galaxy A16 6/128GB", "Samsung Galaxy A17 6/128GB", "Samsung Galaxy A26 8/128GB", "Samsung Galaxy A36 8/128GB", "Samsung Galaxy A56 8/256GB", "Samsung Galaxy S25 12/256GB", "Samsung Galaxy S25 Ultra 12/256GB",
  "Xiaomi Redmi 14C 4/128GB", "Xiaomi Redmi Note 14 8/256GB", "Xiaomi Redmi Note 14 Pro 8/256GB", "Xiaomi Redmi 15C 4/128GB", "Xiaomi Poco X7 Pro 12/512GB", "Honor X9c 8/256GB", "Honor X7c 8/256GB", "Tecno Spark 30C 4/128GB", "Infinix Hot 50 8/256GB",
  "Apple AirPods Pro 3", "Apple AirPods 4", "Samsung Galaxy Buds 3", "Xiaomi Redmi Buds 6 Play", "Apple Watch Series 11 46mm", "Apple Watch SE 3 44mm", "Xiaomi Smart Band 10", "Xiaomi Redmi Watch 5 Active", "Samsung Galaxy Watch 8 44mm",
  "Sony PlayStation 5 Slim", "Apple MacBook Air 13 M4 256GB", "Apple iPad 11 128GB", "Samsung Galaxy Tab A9 4/64GB", "JBL Flip 6", "JBL Charge 5", "Logitech G102",
];
