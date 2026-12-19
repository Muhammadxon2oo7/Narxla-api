/** Ko'p sotiladigan tovarlar: o'zbekcha nom -> Uzum toifa raqami. Bosh sahifadagi tugmalar ham shu yerdan. */
export interface Popular {
  key: string;
  uz: string;
  ru: string;
  id: number;
}

export const POPULAR: Popular[] = [
  { key: "dress", uz: "Ayollar ko'ylagi", ru: "Женское платье", id: 14546 },
  { key: "tshirt", uz: "Erkaklar futbolkasi", ru: "Мужская футболка", id: 12147 },
  { key: "hat", uz: "Bolalar shapkasi", ru: "Детская шапка", id: 11597 },
  { key: "sneakers", uz: "Krossovka", ru: "Кроссовки", id: 14237 },
  { key: "case", uz: "Telefon chexoli", ru: "Чехол для телефона", id: 11937 },
  { key: "earbuds", uz: "Simsiz quloqchin", ru: "Беспроводные наушники", id: 12980 },
  { key: "phone", uz: "Smartfon", ru: "Смартфон", id: 15271 },
  { key: "thermos", uz: "Termos", ru: "Термос", id: 11931 },
  { key: "towel", uz: "Oshxona sochig'i", ru: "Кухонное полотенце", id: 12674 },
  { key: "bedding", uz: "Choyshablar to'plami", ru: "Комплект постельного белья", id: 13358 },
  { key: "perfume", uz: "Atir", ru: "Парфюмерная вода", id: 12648 },
  { key: "toy", uz: "Yumshoq o'yinchoq", ru: "Мягкая игрушка", id: 12336 },
];

/** So'rovda shu o'zaklarning hammasi bo'lsa, ko'rsatilgan toifalar birinchi chiqadi. Aniqroq qoida tepada. */
export const PINS: [string[], number[]][] = [
  [["ayol", "koylak"], [14546, 15033, 12250]],
  [["qiz", "koylak"], [12548, 12199]],
  [["erkak", "koylak"], [14908]],
  [["koylak"], [14546, 12548, 14908]],
  [["quloqchin"], [12980, 2803, 12721, 15722]],
  [["naushnik"], [12980, 2803, 12721, 15722]],
  [["telefon", "chexol"], [11937]],
  [["chexol"], [11937]],
  [["telefon", "zaryadlovchi"], [14225, 12952]],
  [["zaryadlovchi"], [14225, 12952]],
  [["zaryadnik"], [14225, 12952]],
  [["oyinchoq", "mashina"], [13283, 13293]],
  [["oyinchoq"], [12336, 13283, 10035, 2584]],
  [["idish"], [11828, 12267, 11637]],
  [["tova"], [18093]],
  [["krossovka"], [14237]],
  [["velosiped"], [12983, 14653]],
  [["yuz", "krem"], [2634, 2635]],
];
