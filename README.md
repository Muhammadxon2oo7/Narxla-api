# Narxla API

[Narxla](https://github.com/Muhammadxon2oo7/Narx) platformasining server qismi. Bozor narxlarini yig'adi, tovarlarni solishtiradi, tavsiya narxni hisoblaydi va Telegram botni yuritadi.

| | Manzil |
| --- | --- |
| Sayt (frontend) | [github.com/Muhammadxon2oo7/Narx](https://github.com/Muhammadxon2oo7/Narx), ishlab turgani: [narxla.e-investment.uz](https://narxla.e-investment.uz) |
| Server (shu repo) | ishlab turgani: [narxla-api.e-investment.uz/api/holat](https://narxla-api.e-investment.uz/api/holat) |
| Telegram bot | [@uznarxlabot](https://t.me/uznarxlabot) |

## Qanday ulangan

```mermaid
flowchart LR
  X[Sotuvchi brauzeri] --> F[Sayt, Vercel]
  F -->|POST /api/ichki, maxfiy kalit bilan| B[Narxla API]
  T[Telegram] -->|webhook| B
  B --> D[(Asosiy baza)]
  Y[Yig'uvchi] --> M[(Bozor bazasi)]
  B --> M
  Y --> S[Ochiq do'kon sahifalari]
  B -->|faqat o'qish| U[Uzum Seller API]
```

- Brauzer serverga to'g'ridan-to'g'ri murojaat qilmaydi. Sayt so'rovni `/api/ichki` orqali uzatadi, server har safar odamning kirish belgisini o'zi tekshiradi.
- Yig'uvchi alohida jarayon. U faqat bozor bazasiga yozadi, foydalanuvchilar bazasini ko'rmaydi.
- Uzum kaliti shifrlab saqlanadi. Uzumga faqat o'qish so'rovi ketadi, narxni o'zgartiradigan kod yo'q. Buni testlar tekshiradi.

## Ishga tushirish

Node.js 22.13 yoki yangiroq kerak.

```bash
npm ci && npm run build && npm start
curl http://localhost:3000/api/holat
```

Docker bilan:

```bash
cp .env.example .env
docker compose up -d --build
```

Bot, shifr siri va domen sozlamasi: [docs/ishga-tushirish.md](docs/ishga-tushirish.md).

## Manzillar

| Yo'l | Nima qiladi | Kimga ochiq |
| --- | --- | --- |
| `GET /api/holat` | Server va bot ishlab turganini aytadi | hammaga |
| `GET /api/narx` | Tovar nomi bo'yicha bozordagi narxlar | hammaga |
| `GET /api/toifa` | Tovar toifasini topadi | hammaga |
| `GET /api/karta` | Ulashish uchun rasm | hammaga |
| `GET /api/kengaytma` | Brauzer kengaytmasini beradi | hammaga |
| `GET /api/qidir` | Do'kondagi tovarlar ichidan qidiradi | kirgan odamga |
| `GET /api/tahlil` | Tahlil jadvali, Excel yoki CSV | kirgan odamga |
| `GET /api/jadval`, `/api/jadval/raqobatchilar` | To'ldirish uchun jadvallar | kirgan odamga |
| `GET, POST /api/kuzatuv` | Kengaytma ko'rgan raqobatchi narxini yozadi | kengaytma kodi bilan |
| `POST /api/kirish`, `/api/kirish/telegram`, `/api/tg` | Kirish: havola, Telegram, Mini App | o'z saytimizdan |
| `POST /api/bot` | Telegram xabarlarini qabul qiladi | webhook siri bilan |
| `POST /api/ichki` | Sayt uchun yagona eshik | `BACKEND_SECRET` bilan |

## Papkalar

| Papka | Ichida nima bor |
| --- | --- |
| `src/core` | Hisob: foyda, zarar chegarasi, tavsiya narx, omillar, bir xil tovarni aniqlash |
| `src/collect` | Ochiq do'kon sahifalaridan narx yig'ish, `robots.txt` ga amal qilish |
| `src/sources` | Manbalar ro'yxati: holati va huquqiy asosi |
| `src/uzum` | Uzum Seller API bilan faqat o'qish |
| `src/sync`, `src/watch` | Do'konni yangilash, raqobatchi narxini kuzatish |
| `src/analysis` | Tahlil savollari va ularning hisobi |
| `src/bot` | Telegram bot |
| `src/server` | Sahifalar uchun ma'lumot, kirish, shifrlash, fayllar |
| `src/db` | SQLite bazasi va uning versiyalari |
| `src/tariffs`, `src/market`, `data` | Komissiya jadvali, valyuta kursi, rasmiy statistika |
| `src/names` | Har xil yozilgan tovar nomini aniq modelga keltirish |
| `scripts` | Yig'uvchi, zaxira nusxa va yordamchi buyruqlar |

## Tekshirish

```bash
npm run check    # tiplar, birlik testlari, build
```

Brauzer testlari sayt reposida.

## Hujjatlar

- [Hisob qanday ishlaydi](docs/hisob.md)
- [Tahlil](docs/tahlil.md)
- [Narxlar qayerdan olinadi](docs/manbalar.md)
- [Tuzilish va qarorlar](docs/qarorlar.md)
- [Xavfsizlik](docs/xavfsizlik.md)
- [Cheklovlar](docs/cheklovlar.md)

## Ochiq ma'lumot

Valyuta kursi: O'zbekiston Markaziy banki, [cbu.uz](https://cbu.uz). Bozor narxlari: O'zbekiston Statistika qo'mitasi, [siat.stat.uz](https://siat.stat.uz), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
