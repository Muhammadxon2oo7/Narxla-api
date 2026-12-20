/** Har element bitta migratsiya. Eskisi o'zgartirilmaydi, yangisi oxiriga qo'shiladi. */
export const MIGRATIONS: string[] = [
  /* sql */ `
  CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    telegram_id INTEGER UNIQUE,
    lang TEXT NOT NULL DEFAULT 'uz' CHECK (lang IN ('uz','uzc','ru')),
    tax_regime TEXT NOT NULL DEFAULT 'yatt' CHECK (tax_regime IN ('yatt','self','company','unknown')),
    ads INTEGER NOT NULL DEFAULT 500 CHECK (ads BETWEEN 0 AND 10000),
    returns INTEGER NOT NULL DEFAULT 500 CHECK (returns BETWEEN 0 AND 9000),
    payout TEXT NOT NULL DEFAULT 'biweekly' CHECK (payout IN ('biweekly','weekly','daily','urgent')),
    margin INTEGER NOT NULL DEFAULT 2000 CHECK (margin BETWEEN 100 AND 9000),
    notify INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  ) STRICT;

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  ) STRICT;
  CREATE TABLE login_links (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  ) STRICT;

  CREATE TABLE shops (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    marketplace TEXT NOT NULL CHECK (marketplace IN ('uzum')),
    external_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    key_cipher TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','ok','bad_key','rate_limited','unavailable','changed')),
    synced_at TEXT,
    tried_at TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (user_id, marketplace, external_id)
  ) STRICT;

  CREATE TABLE products (
    id INTEGER PRIMARY KEY,
    shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    marketplace TEXT NOT NULL,
    external_product INTEGER NOT NULL,
    external_sku INTEGER NOT NULL,
    title TEXT NOT NULL,
    variant TEXT,
    category_name TEXT,
    category_id INTEGER,
    litres INTEGER,
    price INTEGER NOT NULL CHECK (price >= 0),
    stock INTEGER,
    uzum_cost INTEGER,
    uzum_commission INTEGER,
    fact_commission INTEGER,
    fact_logistics INTEGER,
    fact_returns INTEGER,
    sold30 INTEGER,
    old_price INTEGER,
    discount_start TEXT,
    state TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    seen_at TEXT NOT NULL,
    UNIQUE (shop_id, external_sku)
  ) STRICT;

  -- Tannarx o'zgarsa, yangi qator yoziladi: eski hisobni keyin ham tushuntirish mumkin.
  CREATE TABLE costs (
    id INTEGER PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    cost INTEGER NOT NULL CHECK (cost >= 0),
    source TEXT NOT NULL CHECK (source IN ('hand','file')),
    created_at TEXT NOT NULL
  ) STRICT;
  CREATE INDEX costs_latest ON costs (product_id, id DESC);

  CREATE TABLE price_days (
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    low INTEGER NOT NULL,
    high INTEGER NOT NULL,
    last INTEGER NOT NULL,
    PRIMARY KEY (product_id, day)
  ) STRICT, WITHOUT ROWID;

  CREATE TABLE alerts (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
    shop_id INTEGER REFERENCES shops(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('loss','attention','old_price','sync')),
    price INTEGER,
    floor INTEGER,
    profit INTEGER,
    lowest INTEGER,
    created_at TEXT NOT NULL,
    sent_at TEXT,
    seen_at TEXT
  ) STRICT;
  CREATE INDEX alerts_user ON alerts (user_id, id DESC);

  CREATE TABLE chats (
    chat_id INTEGER PRIMARY KEY,
    state TEXT NOT NULL,
    updated_at TEXT NOT NULL
  ) STRICT;
  `,
  /* sql */ `
  -- O'chgan do'kon yoki tovar raqami boshqaga berilmaydi: eski havola va kechikkan sinxron begona yozuvga tegmaydi.
  CREATE TABLE users_yangi (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    telegram_id INTEGER UNIQUE,
    lang TEXT NOT NULL DEFAULT 'uz' CHECK (lang IN ('uz','uzc','ru')),
    tax_regime TEXT NOT NULL DEFAULT 'yatt' CHECK (tax_regime IN ('yatt','self','company','unknown')),
    ads INTEGER NOT NULL DEFAULT 500 CHECK (ads BETWEEN 0 AND 10000),
    returns INTEGER NOT NULL DEFAULT 500 CHECK (returns BETWEEN 0 AND 9000),
    payout TEXT NOT NULL DEFAULT 'biweekly' CHECK (payout IN ('biweekly','weekly','daily','urgent')),
    margin INTEGER NOT NULL DEFAULT 2000 CHECK (margin BETWEEN 100 AND 9000),
    notify INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    name TEXT,
    digest INTEGER NOT NULL DEFAULT 0,
    quiet_from INTEGER NOT NULL DEFAULT 23 CHECK (quiet_from BETWEEN 0 AND 23),
    quiet_to INTEGER NOT NULL DEFAULT 8 CHECK (quiet_to BETWEEN 0 AND 23)
  ) STRICT;
  INSERT INTO users_yangi (id, telegram_id, lang, tax_regime, ads, returns, payout, margin, notify, created_at) SELECT id, telegram_id, lang, tax_regime, ads, returns, payout, margin, notify, created_at FROM users;
  DROP TABLE users;
  ALTER TABLE users_yangi RENAME TO users;
  CREATE TABLE shops_yangi (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    marketplace TEXT NOT NULL CHECK (marketplace IN ('uzum')),
    external_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    key_cipher TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','ok','bad_key','rate_limited','unavailable','changed')),
    synced_at TEXT,
    tried_at TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (user_id, marketplace, external_id)
  ) STRICT;
  INSERT INTO shops_yangi (id, user_id, marketplace, external_id, name, key_cipher, status, synced_at, tried_at, created_at) SELECT id, user_id, marketplace, external_id, name, key_cipher, status, synced_at, tried_at, created_at FROM shops;
  DROP TABLE shops;
  ALTER TABLE shops_yangi RENAME TO shops;
  CREATE TABLE products_yangi (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    marketplace TEXT NOT NULL,
    external_product INTEGER NOT NULL,
    external_sku INTEGER NOT NULL,
    title TEXT NOT NULL,
    variant TEXT,
    category_name TEXT,
    category_id INTEGER,
    litres INTEGER,
    price INTEGER NOT NULL CHECK (price >= 0),
    stock INTEGER,
    uzum_cost INTEGER,
    uzum_commission INTEGER,
    fact_commission INTEGER,
    fact_logistics INTEGER,
    fact_returns INTEGER,
    sold30 INTEGER,
    old_price INTEGER,
    discount_start TEXT,
    state TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    seen_at TEXT NOT NULL,
    muted INTEGER NOT NULL DEFAULT 0,
    UNIQUE (shop_id, external_sku)
  ) STRICT;
  INSERT INTO products_yangi (id, shop_id, marketplace, external_product, external_sku, title, variant, category_name, category_id, litres, price, stock, uzum_cost, uzum_commission, fact_commission, fact_logistics, fact_returns, sold30, old_price, discount_start, state, active, seen_at) SELECT id, shop_id, marketplace, external_product, external_sku, title, variant, category_name, category_id, litres, price, stock, uzum_cost, uzum_commission, fact_commission, fact_logistics, fact_returns, sold30, old_price, discount_start, state, active, seen_at FROM products;
  DROP TABLE products;
  ALTER TABLE products_yangi RENAME TO products;

  -- Telegram bitta xabarni ikki marta yuborishi mumkin.
  CREATE TABLE updates (id INTEGER PRIMARY KEY, at TEXT NOT NULL) STRICT;
  `,
  /* sql */ `
  -- Raqobatchi: sotuvchi o'zi tanlagan Uzum tovari. Narxi qayerdan va qachon olingani doim yoziladi.
  CREATE TABLE rivals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    external_product INTEGER,
    external_sku INTEGER,
    title TEXT NOT NULL,
    seller TEXT,
    url TEXT,
    price INTEGER NOT NULL CHECK (price > 0),
    prev INTEGER,
    changed_at TEXT,
    in_stock INTEGER NOT NULL DEFAULT 1,
    source TEXT NOT NULL CHECK (source IN ('hand','page','service')),
    seen_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  ) STRICT;
  CREATE INDEX rivals_product ON rivals (product_id);
  CREATE INDEX rivals_external ON rivals (external_product);
  CREATE TABLE rival_days (
    rival_id INTEGER NOT NULL REFERENCES rivals(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    low INTEGER NOT NULL,
    high INTEGER NOT NULL,
    last INTEGER NOT NULL,
    PRIMARY KEY (rival_id, day)
  ) STRICT, WITHOUT ROWID;

  -- Uzumda ko'rilgan narx o'zgarishlari. Narxni biz emas, egasi o'zgartiradi: shu jadval faqat kuzatuv.
  CREATE TABLE price_changes (
    id INTEGER PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    was INTEGER NOT NULL,
    price INTEGER NOT NULL,
    advised INTEGER,
    day TEXT NOT NULL,
    at TEXT NOT NULL
  ) STRICT;
  CREATE INDEX price_changes_product ON price_changes (product_id, id DESC);

  CREATE TABLE sales_days (
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    sold INTEGER NOT NULL,
    price INTEGER,
    PRIMARY KEY (product_id, day)
  ) STRICT, WITHOUT ROWID;
  -- Qaysi kun to'liq o'qilgani: sotuv bo'lmagan kun bilan o'qilmagan kun aralashmasin.
  CREATE TABLE sales_read (
    shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    read_at TEXT NOT NULL,
    PRIMARY KEY (shop_id, day)
  ) STRICT, WITHOUT ROWID;

  ALTER TABLE products ADD COLUMN rule TEXT NOT NULL DEFAULT 'cheaper' CHECK (rule IN ('cheaper','same','keep'));
  ALTER TABLE price_days ADD COLUMN stock INTEGER;

  -- Brauzer kengaytmasi ulangan qurilmalar. Kodning o'zi saqlanmaydi, faqat izi.
  CREATE TABLE devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    used_at TEXT
  ) STRICT;

  -- Ma'lumot xizmatidan shu kuni so'ralgan tovarlar.
  CREATE TABLE service_reads (product INTEGER PRIMARY KEY, day TEXT NOT NULL) STRICT;

  CREATE TABLE alerts_yangi (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
    shop_id INTEGER REFERENCES shops(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('loss','attention','old_price','sync','rival','rival_floor','rival_sharp')),
    price INTEGER,
    floor INTEGER,
    profit INTEGER,
    lowest INTEGER,
    was INTEGER,
    rival INTEGER,
    advice INTEGER,
    created_at TEXT NOT NULL,
    sent_at TEXT,
    seen_at TEXT
  ) STRICT;
  INSERT INTO alerts_yangi (id, user_id, product_id, shop_id, kind, price, floor, profit, lowest, created_at, sent_at, seen_at) SELECT id, user_id, product_id, shop_id, kind, price, floor, profit, lowest, created_at, sent_at, seen_at FROM alerts;
  DROP TABLE alerts;
  ALTER TABLE alerts_yangi RENAME TO alerts;
  CREATE INDEX alerts_user ON alerts (user_id, id DESC);
  `,
  `
  -- Eskirgan raqobatchi narxlari haqida oxirgi eslatma kuni.
  ALTER TABLE users ADD COLUMN nudged_on TEXT;
  `,
  /* sql */ `
  -- Uzumdan boshqa marketlar: kaliti yo'q, tovarlari jadvaldan keladi, komissiya va yetkazishni egasi aytadi.
  CREATE TABLE shops_yangi (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    marketplace TEXT NOT NULL CHECK (marketplace IN ('uzum','yandex','wildberries','ozon','other')),
    external_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    key_cipher TEXT,
    commission INTEGER CHECK (commission BETWEEN 0 AND 9000),
    delivery INTEGER CHECK (delivery >= 0),
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','ok','bad_key','rate_limited','unavailable','changed')),
    synced_at TEXT,
    tried_at TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (user_id, marketplace, external_id),
    CHECK ((marketplace = 'uzum') = (key_cipher IS NOT NULL))
  ) STRICT;
  INSERT INTO shops_yangi (id, user_id, marketplace, external_id, name, key_cipher, status, synced_at, tried_at, created_at) SELECT id, user_id, marketplace, external_id, name, key_cipher, status, synced_at, tried_at, created_at FROM shops;
  -- O'chgan do'kon raqami qayta berilmasligi uchun hisoblagich ham ko'chadi.
  DELETE FROM sqlite_sequence WHERE name = 'shops_yangi';
  INSERT INTO sqlite_sequence (name, seq) SELECT 'shops_yangi', seq FROM sqlite_sequence WHERE name = 'shops';
  DROP TABLE shops;
  ALTER TABLE shops_yangi RENAME TO shops;

  ALTER TABLE products ADD COLUMN code TEXT;
  ALTER TABLE products ADD COLUMN own_commission INTEGER;
  ALTER TABLE products ADD COLUMN own_logistics INTEGER;
  -- Uzum kabinetidagi qadoq hajmi. 0: o'lcham kiritilmagan, Uzum eng yuqori yetkazish haqini oladi.
  ALTER TABLE products ADD COLUMN uzum_litres INTEGER;
  -- Uzum taklif qilgan aksiya. Muddati o'tgani saqlanmaydi.
  ALTER TABLE products ADD COLUMN promo_price INTEGER;
  ALTER TABLE products ADD COLUMN promo_name TEXT;
  ALTER TABLE products ADD COLUMN promo_until TEXT;
  ALTER TABLE products ADD COLUMN promo_in INTEGER NOT NULL DEFAULT 0;
  `,
  /* sql */ `
  -- Ochiq statistikadan o'qilgan bozor narxlari. Bitta qator: oxirgi to'g'ri javob va oxirgi urinish vaqti.
  CREATE TABLE market (id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT, tried_at TEXT NOT NULL) STRICT;
  `,
  /* sql */ `
  -- Uzum do'koni ham kalitsiz bo'lishi mumkin: tovarlarini egasi qo'lda yoki jadvaldan kiritadi.
  CREATE TABLE shops_yangi (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    marketplace TEXT NOT NULL CHECK (marketplace IN ('uzum','yandex','wildberries','ozon','other')),
    external_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    key_cipher TEXT,
    commission INTEGER CHECK (commission BETWEEN 0 AND 9000),
    delivery INTEGER CHECK (delivery >= 0),
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','ok','bad_key','rate_limited','unavailable','changed')),
    synced_at TEXT,
    tried_at TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (user_id, marketplace, external_id),
    CHECK (marketplace = 'uzum' OR key_cipher IS NULL)
  ) STRICT;
  INSERT INTO shops_yangi (id, user_id, marketplace, external_id, name, key_cipher, commission, delivery, status, synced_at, tried_at, created_at) SELECT id, user_id, marketplace, external_id, name, key_cipher, commission, delivery, status, synced_at, tried_at, created_at FROM shops;
  DELETE FROM sqlite_sequence WHERE name = 'shops_yangi';
  INSERT INTO sqlite_sequence (name, seq) SELECT 'shops_yangi', seq FROM sqlite_sequence WHERE name = 'shops';
  DROP TABLE shops;
  ALTER TABLE shops_yangi RENAME TO shops;

  -- 1: hali Telegram orqali kirmagan odam. Ma'lumoti shu brauzerdagi kirish belgisi tugaguncha turadi.
  ALTER TABLE users ADD COLUMN guest INTEGER NOT NULL DEFAULT 0;
  `,
  /* sql */ `
  -- Raqobatchi narxi ochiq do'kon sahifasidan ham kelishi mumkin (market): uni alohida yig'uvchi o'qiydi.
  CREATE TABLE rivals_yangi (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    external_product INTEGER,
    external_sku INTEGER,
    title TEXT NOT NULL,
    seller TEXT,
    url TEXT,
    price INTEGER NOT NULL CHECK (price > 0),
    prev INTEGER,
    changed_at TEXT,
    in_stock INTEGER NOT NULL DEFAULT 1,
    source TEXT NOT NULL CHECK (source IN ('hand','page','service','market')),
    seen_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  ) STRICT;
  INSERT INTO rivals_yangi (id, product_id, external_product, external_sku, title, seller, url, price, prev, changed_at, in_stock, source, seen_at, created_at) SELECT id, product_id, external_product, external_sku, title, seller, url, price, prev, changed_at, in_stock, source, seen_at, created_at FROM rivals;
  DELETE FROM sqlite_sequence WHERE name = 'rivals_yangi';
  INSERT INTO sqlite_sequence (name, seq) SELECT 'rivals_yangi', seq FROM sqlite_sequence WHERE name = 'rivals';
  DROP TABLE rivals;
  ALTER TABLE rivals_yangi RENAME TO rivals;
  CREATE INDEX rivals_product ON rivals (product_id);
  CREATE INDEX rivals_external ON rivals (external_product);

  -- Markaziy bank kursi: kuniga bitta qator. So'ralgan kun alohida, chunki bank dam olish kunida eski sanani beradi.
  CREATE TABLE rates (day TEXT PRIMARY KEY, body TEXT NOT NULL) STRICT, WITHOUT ROWID;
  CREATE TABLE rates_asked (day TEXT PRIMARY KEY) STRICT, WITHOUT ROWID;
  `,
  /* sql */ `
  -- Sotuvchi saqlab qo'ygan tahlil ko'rinishi: faqat nomi va sayt ichidagi manzili.
  CREATE TABLE views (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    path TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE (user_id, path)
  ) STRICT;
  `,
  /* sql */ `
  -- Raqobatchi narxi kamida shuncha foiz tushsa xabar beriladi (bp).
  ALTER TABLE users ADD COLUMN step INTEGER NOT NULL DEFAULT 100 CHECK (step BETWEEN 100 AND 5000);
  `,
  /* sql */ `
  -- Har xil yozilgan tovar nomining aniq ko'rinishi. Bo'sh: aniqlab bo'lmagan. Kimniki ekani yozilmaydi.
  CREATE TABLE names (title TEXT PRIMARY KEY, name TEXT, at TEXT NOT NULL) STRICT, WITHOUT ROWID;
  CREATE TABLE names_asked (day TEXT PRIMARY KEY, n INTEGER NOT NULL) STRICT, WITHOUT ROWID;
  `,
  /* sql */ `
  -- Saytdan boshlangan kirish so'rovi. Bot tasdiqlagach user_id yoziladi. Belgilarning faqat izi turadi.
  CREATE TABLE asks (
    ask_hash TEXT PRIMARY KEY,
    secret_hash TEXT NOT NULL UNIQUE,
    code INTEGER NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  ) STRICT;

  -- Uzum har tovarda ko'rsatadigan jami sotuv, qaytganlari va reytingi (o'ndan bir aniqlikda: 48 = 4,8).
  ALTER TABLE products ADD COLUMN sold_all INTEGER;
  ALTER TABLE products ADD COLUMN returned_all INTEGER;
  ALTER TABLE products ADD COLUMN rating INTEGER;
  `,
  /* sql */ `
  -- Kalitsiz yozilgan tovarning Uzumdagi sahifasi, egasi havolasini bergan bo'lsa. O'z reytingi va buyurtmasi shundan o'qiladi.
  ALTER TABLE products ADD COLUMN page INTEGER;
  -- Tovar turi ruscha: o'xshashlari shu so'z bilan qidiriladi. NULL: hali so'ralmagan, bo'sh: aniqlab bo'lmagan.
  ALTER TABLE names ADD COLUMN kind TEXT;
  `,
  /* sql */ `
  -- Egasi tanlab qo'ygan paket. Pul olinmaydi va cheklov yo'q: to'lov ochilganda qaysi birini xohlagani ma'lum turadi.
  ALTER TABLE users ADD COLUMN plan TEXT CHECK (plan IN ('free', 'start', 'pro', 'biznes'));
  ALTER TABLE users ADD COLUMN plan_at TEXT;
  `,
];
