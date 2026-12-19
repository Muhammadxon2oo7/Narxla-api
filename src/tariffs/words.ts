/**
 * Kundalik o'zbekcha so'z -> Uzum toifa nomlaridagi ruscha o'zak.
 * Kalitlar tutuqsiz lotinda. Qo'shimchalar (-lar, -i, -ga...) qidiruvda olib tashlanadi.
 * Bir nechta o'zak bo'lsa, birinchisi asosiy.
 */
export const WORDS: Record<string, string[]> = {
  // kim uchun
  ayol: ["женск"], xotin: ["женск"], erkak: ["мужск"], bola: ["детск", "мальчик", "девоч"], qiz: ["девоч"], ogil: ["мальчик"],
  chaqaloq: ["новорожд", "малыш"], uy: ["дом"],
  // kiyim
  kiyim: ["одежд"], koylak: ["плать", "рубаш"], libos: ["плать"], futbolka: ["футболк"], mayka: ["майк"], shim: ["брюк", "джинс"],
  jinsi: ["джинс"], yubka: ["юбк"], kurtka: ["куртк"], palto: ["пальто"], plash: ["плащ"], sviter: ["свитер", "джемпер"],
  xudi: ["худи"], tolstovka: ["толстовк"], kostyum: ["костюм"], pijama: ["пижам"], xalat: ["халат"], paypoq: ["носк"],
  kolgotka: ["колгот"], trusik: ["трус"], lifchik: ["бюстгальтер"], byustgalter: ["бюстгальтер"], ichkiyim: ["нижн", "бель"],
  shorti: ["шорт"], shortik: ["шорт"], kombinezon: ["комбинезон"], jilet: ["жилет"], nimcha: ["жилет"], kardigan: ["кардиган"],
  legginsi: ["леггинс"], losin: ["леггинс", "лосин"], bluzka: ["блуз"], tunika: ["туник"], sarafan: ["сарафан"], abaya: ["абай"],
  // bosh, qo'l, taqinchoq
  shapka: ["шапк"], kepka: ["кепк", "бейсболк"], qalpoq: ["шапк", "колпак"], doppi: ["тюбетей"], romol: ["платк"], sharf: ["шарф"],
  qolqop: ["перчатк", "варежк"], kamar: ["ремн", "пояс"], soat: ["час"], kozoynak: ["очк"], sumka: ["сумк"], ryukzak: ["рюкзак"],
  hamyon: ["кошел"], chamadon: ["чемодан"], uzuk: ["кольц"], sirga: ["серьг"], zirak: ["серьг"], marjon: ["бус", "колье"],
  bilaguzuk: ["браслет"], taqinchoq: ["украшен", "бижутер"], soyabon: ["зонт"], kalit: ["ключ"], brelok: ["брелок"],
  // oyoq kiyim
  oyoqkiyim: ["обувь"], poyabzal: ["обувь"], krossovka: ["кроссовк"], tufli: ["туфл"], etik: ["сапог", "ботинк"], botinka: ["ботинк"],
  shippak: ["тапочк", "шлепанц"], sandal: ["сандал"], bosonojka: ["босонож"], ked: ["кед"], patinka: ["ботинк"],
  // telefon va elektronika
  iphone: ["iphone"], ayfon: ["iphone"], aifon: ["iphone"], samsung: ["android"], redmi: ["android"], xiaomi: ["android"], hijob: ["хиджаб"], xijob: ["хиджаб"],
  telefon: ["смартфон", "телефон"], smartfon: ["смартфон"], chexol: ["чехл", "чехол"], gilof: ["чехл", "чехол"], zaryadlovchi: ["заряд"], zaryadnik: ["заряд"],
  kabel: ["кабел"], quloqchin: ["наушник"], naushnik: ["наушник"], kolonka: ["колонк", "акустик"], powerbank: ["внешн", "аккумулятор"],
  noutbuk: ["ноутбук"], planshet: ["планшет"], kompyuter: ["компьютер"], klaviatura: ["клавиатур"], sichqoncha: ["мыш"],
  monitor: ["монитор"], televizor: ["телевизор"], printer: ["принтер"], kamera: ["камер"], fleshka: ["флеш", "usb"],
  plyonka: ["пленк", "плёнк"], oyna: ["зеркал", "стекл"], adapter: ["адаптер"], batareyka: ["батарейк"], router: ["роутер", "маршрутизатор"],
  lampa: ["ламп"], chiroq: ["светильник", "ламп", "фонар"], fonar: ["фонар"], gadjet: ["гаджет"],
  // oshxona
  oshxona: ["кухн", "кухон"], idish: ["посуда", "контейнер"], qozon: ["казан", "кастрюл"], kastryul: ["кастрюл"], tova: ["сковород"],
  skovorodka: ["сковород"], likop: ["тарелк"], tarelka: ["тарелк"], piyola: ["пиал"], kosa: ["салатник", "миск", "пиал"], krujka: ["кружк"], stakan: ["стакан"],
  choynak: ["чайник"], choy: ["чай"], termos: ["термос"], pichoq: ["нож"], qoshiq: ["ложк"], vilka: ["вилк"], qaychi: ["ножниц"],
  konteyner: ["контейнер"], banka: ["банк"], doska: ["доск"], taxtakach: ["доск"], sochiq: ["полотен"], salfetka: ["салфетк"],
  fartuk: ["фартук"], qolip: ["форм"], blender: ["блендер"], mikser: ["миксер"], gosht: ["мяс"], maydalagich: ["мясорубк", "измельчит"],
  kofe: ["кофе"], dasturxon: ["скатерт"],
  // uy
  adyol: ["одеял", "плед"], korpa: ["одеял"], yostiq: ["подушк"], choyshab: ["простын", "постельн"], parda: ["штор"], gilam: ["ковр", "ковер"],
  gilamcha: ["коврик"], mebel: ["мебел"], stol: ["стол"], stul: ["стул"], kreslo: ["кресл"], divan: ["диван"], krovat: ["кроват"],
  karavot: ["кроват"], shkaf: ["шкаф"], polka: ["полк"], matras: ["матрас"], savat: ["корзин"], vaza: ["ваз"], sham: ["свеч"],
  supurgi: ["веник", "щетк"], shvabra: ["швабр"], chelak: ["ведр"], ilgich: ["вешалк", "крюч"], quti: ["коробк", "органайзер"],
  organayzer: ["органайзер"], dazmol: ["утюг"], changyutgich: ["пылесос"], pilesos: ["пылесос"], kirmashina: ["стиральн"],
  muzlatgich: ["холодильник"], konditsioner: ["кондиционер"], ventilyator: ["вентилятор"], isitgich: ["обогревател"], fen: ["фен"],
  soqol: ["борода", "бород", "брить"], trimmer: ["триммер"], britva: ["бритв"],
  // go'zallik
  kosmetika: ["косметик"], krem: ["крем"], niqob: ["маск"], shampun: ["шампун"], balzam: ["бальзам"], atir: ["парфюм", "туалетн"],
  duxi: ["парфюм", "дух"], pomada: ["помад"], tush: ["тушь"], tirnoq: ["ногт"], lak: ["лак"], soch: ["волос"], yuz: ["лиц"],
  sovun: ["мыл"], gel: ["гель", "гел"], zardob: ["сыворотк"], dezodorant: ["дезодорант"], tish: ["зубн"], pasta: ["паст"], chotka: ["щетк"],
  taroq: ["расческ", "расчёск"], kiprik: ["ресниц"], qosh: ["бров"],
  // bolalar
  oyinchoq: ["игруш"], qogirchoq: ["кукл"], konstruktor: ["конструктор"], mashina: ["машин"], mashinka: ["машин"], kolyaska: ["коляск"],
  taglik: ["подгузник"], pampers: ["подгузник"], soska: ["пустыш", "соск"], butilka: ["бутыл"], velosiped: ["велосипед"], samokat: ["самокат"],
  top: ["мяч"], pazl: ["пазл"], oyin: ["игр"],
  // oziq-ovqat
  shokolad: ["шоколад"], konfet: ["конфет"], asal: ["мед", "мёд"], yong: ["орех"], yongoq: ["орех"], guruch: ["рис"], yog: ["масл"], shirinlik: ["сладост", "конфет"],
  suv: ["вод"], sharbat: ["сок"], pechenye: ["печень"], ziravor: ["специ", "приправ"],
  // kantselyariya, kitob
  kitob: ["книг", "литератур"], daftar: ["тетрад"], ruchka: ["ручк"], qalam: ["карандаш"], bloknot: ["блокнот"], papka: ["папк"], qogoz: ["бумаг"],
  // sport, avto, qurilish, bog'
  sport: ["спорт"], gantel: ["гантел"], avto: ["авто"], avtomobil: ["автомоб", "авто"], moy: ["масл"], shina: ["шин"], asbob: ["инструмент"], drel: ["дрел"],
  shurupovyort: ["шуруповерт", "шуруповёрт"], otvyortka: ["отвертк", "отвёртк"], bolgarka: ["болгарк", "шлифмашин"], boyoq: ["краск"], kley: ["кле"], kran: ["кран", "смесител"],
  smesitel: ["смесител"], rozetka: ["розетк"], qulf: ["замк", "замок"], urug: ["семен"], gul: ["цвет"], shlang: ["шланг"], nasos: ["насос"], bog: ["сад"],
  mushuk: ["кошек", "кошк"], it: ["собак"], ozuqa: ["корм"], kukun: ["порош"], yuvish: ["стирк", "мыть", "моющ"], mato: ["ткан"], ip: ["пряж", "нит"],
};

/** Ikki so'zli tushunchalar bitta o'zakka qisqartiriladi. */
export const PHRASES: [RegExp, string][] = [
  [/\boyoq kiyim/g, "oyoqkiyim"],
  [/\bich(ki)? kiyim/g, "ichkiyim"],
  [/\bkir (yuvish )?mashina/g, "kirmashina"],
  [/\bpower ?bank/g, "powerbank"],
  [/\bgosht maydalagich|\bgoshtmaydalagich/g, "maydalagich"],
  [/\bpoyafzal/g, "poyabzal"],
];
