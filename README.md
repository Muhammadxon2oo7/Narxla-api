# Narxla API

[Narxla](https://narxla.e-investment.uz) saytining serveri. Narxla sotuvchiga tovarining bozordagi narxini ko'rsatadi va qancha narx qo'yishni aytadi. Bu repo shu javobni tayyorlaydigan qism.

**Sayt kodi va loyiha haqida to'liq:** [Narx](https://github.com/Muhammadxon2oo7/Narx) · **Ishlab turgan server:** [narxla-api.e-investment.uz/api/holat](https://narxla-api.e-investment.uz/api/holat)

Server to'rt ish qiladi:

1. ochiq do'kon sahifalaridan narx yig'adi;
2. sotuvchining tovariga o'xshashlarini topadi;
3. tavsiya narx va zarar chegarasini hisoblaydi;
4. Telegram botni yuritadi va xabar yuboradi.

## Qanday ishlaydi

```mermaid
flowchart LR
  F[Sayt, Vercel] -->|/api/ichki, maxfiy kalit bilan| B[Server]
  T[Telegram] -->|/api/bot| B
  B --> D[(Asosiy baza)]
  M[(Bozor bazasi)] --> B
  Y[Yig'uvchi] --> M
  S[Ochiq do'kon sahifalari] --> Y
  U[Uzum sotuvchi API] -->|faqat o'qish| B
```

Ikki jarayon bor va ular ataylab ajratilgan:

| Jarayon | Nima qiladi | Nimani ko'radi |
| --- | --- | --- |
| **Server** | Sayt va botga javob beradi, ulangan do'konlarni har soatda o'qiydi | Asosiy baza, shifrlangan kalitlar, bozor bazasi |
| **Yig'uvchi** | Do'kon sahifalarini o'qiydi | Faqat bozor bazasi. Foydalanuvchilar va kalitlarga yo'li yo'q |

Begona sahifadan buzuq ma'lumot kelsa ham, u foydalanuvchi ma'lumotiga yetib bormaydi.

### Bitta tovarning yo'li

1. Sotuvchi tovar nomini yozadi yoki Uzum do'konini ulaydi.
2. Nom tozalanadi: turi, brendi, modeli va kim uchunligi ajratiladi (`src/names`, `src/core/same.ts`).
3. Yig'uvchi shu nomga mos manzillarni do'konlarning sayt xaritasidan topadi va sahifasini ochadi (`src/collect`).
4. Sahifadagi tovar yozuvidan narx olinadi, ekrandagi matn bilan solishtiriladi va vaqti bilan saqlanadi.
5. O'xshashlar orasidan narx, reyting farqi va zarar chegarasi bo'yicha tavsiya hisoblanadi (`src/core/worth.ts`, `src/core/advice.ts`).

Bazada bor tovarga javob bir soniyadan tez chiqadi. Yangi nom navbatga tushadi va topilgani qo'shilib boradi.

## Ishga tushirish

Node.js 22.13 yoki yangiroq kerak.

```bash
git clone https://github.com/Muhammadxon2oo7/Narxla-api.git
cd Narxla-api
npm ci && npm run build && npm start
curl http://localhost:3000/api/holat    # {"ok":true,"bot":"off"}
```

Narx yig'uvchi alohida ishga tushadi:

```bash
npm run yigish
```

Serverda Docker bilan. Server, yig'uvchi va kunlik zaxira nusxa birga turadi:

```bash
cp .env.example .env
docker compose up -d --build
```

### Asosiy sozlamalar

| O'zgaruvchi | Nima uchun |
| --- | --- |
| `APP_URL` | Saytning manzili |
| `API_URL` | Shu serverning manzili |
| `BACKEND_SECRET` | Sayt va server orasidagi maxfiy kalit, kamida 32 belgi. Saytda ham aynan shu yoziladi |
| `SECRET_KEYS` | Uzum kalitlarini shifrlash siri. Yaratish: `npm run yangi-sir` |
| `BOT_TOKEN`, `WEBHOOK_SECRET` | Telegram bot |
| `GROQ_API_KEY` | Ixtiyoriy: tushunarsiz yozilgan tovar nomini aniqlash |

Hech biri yozilmasa ham server ishga tushadi, faqat tegishli qismi o'chiq turadi. Qolgani [.env.example](.env.example) da, qadamma-qadam yo'riqnoma [docs/ishga-tushirish.md](docs/ishga-tushirish.md) da.

## API manzillari

| Manzil | Nima qaytaradi | Kim chaqiradi |
| --- | --- | --- |
| `GET /api/holat` | Server va bot ishlayotgani | Hamma |
| `GET /api/narx?q=...` | Tovar nomi bo'yicha bozordagi narxlar | Hamma |
| `GET /api/toifa` | Uzum turkumi va komissiyasi | Hamma |
| `GET /api/karta` | Ulashish uchun rasm | Hamma |
| `GET /api/kengaytma` | Brauzer kengaytmasi, zip | Hamma |
| `GET /api/qidir` | Do'kondagi tovarlar ichidan qidiruv | Kirgan odam |
| `GET /api/tahlil` | Tahlil jadvali, Excel yoki CSV | Kirgan odam |
| `GET /api/jadval`, `/api/jadval/raqobatchilar` | To'ldirib qaytariladigan jadval | Kirgan odam |
| `POST /api/kirish`, `/api/kirish/telegram`, `/api/tg` | Havola, Telegram yoki Mini App orqali kirish | O'z saytimiz |
| `GET, POST /api/kuzatuv` | Kengaytma ko'rgan raqobatchi narxi | Kengaytma, o'z kodi bilan |
| `POST /api/bot` | Telegram xabarlari | Telegram, maxfiy kalit bilan |
| `POST /api/ichki` | Sahifalar uchun hamma ma'lumot | Sayt, `BACKEND_SECRET` bilan |

Ishlab turgan serverda tashqariga faqat kerakli manzillar ochilgan: [deploy/nginx.conf](deploy/nginx.conf).

## Xavfsizlik

- **Narx o'zgartirilmaydi.** Uzum bilan ishlaydigan qism faqat uchta `GET` manzilni biladi. Uzum tavsifidagi 38 ta amalning har biri testda sinaladi, qolgan 35 tasi rad etiladi.
- **Kalit ochiq saqlanmaydi.** U AES-256-GCM bilan shifrlanadi, shifr siri bazada turmaydi, kalitning o'zi jurnalga yozilmaydi.
- **Saytga ishonib qo'yilmaydi.** `BACKEND_SECRET` to'g'ri bo'lsa ham, server har so'rovda odamning kirish belgisini o'zi tekshiradi va faqat uning ma'lumotini beradi.
- **Saytlar bezovta qilinmaydi.** So'rovlar orasi kamida 3 soniya, `robots.txt` ga amal qilinadi. Rad etgan sayt aylanib o'tilmaydi, manba to'xtaydi.

Batafsil: [docs/xavfsizlik.md](docs/xavfsizlik.md).

## Papkalar

| Papka | Ichida |
| --- | --- |
| `app/api` | API manzillari |
| `src/core` | Hisob: foyda, zarar chegarasi, tavsiya narx, o'xshash tovarni aniqlash |
| `src/collect` | Narx yig'ish |
| `src/sources` | Manbalar ro'yxati va har birining huquqiy holati |
| `src/uzum` | Uzum sotuvchi API, faqat o'qish |
| `src/sync`, `src/watch` | Ulangan do'konni yangilash, raqobatchini kuzatish |
| `src/analysis` | Tahlil savollari |
| `src/names` | Har xil yozilgan nomdan tovar turini topish |
| `src/server` | Sayt uchun ma'lumot, kirish, shifrlash |
| `src/bot` | Telegram bot |
| `src/db` | Asosiy baza va uning versiyalari |
| `src/tariffs`, `src/market`, `data` | Komissiya jadvali, valyuta kursi, davlat statistikasi |
| `scripts` | Yig'uvchi, zaxira nusxa va yordamchi buyruqlar |

## Testlar

```bash
npm run check    # tiplar, birlik testlari, build
```

Brauzer testlari [sayt reposida](https://github.com/Muhammadxon2oo7/Narx).

## Hujjatlar

[Hisob](docs/hisob.md) · [Manbalar](docs/manbalar.md) · [Tahlil](docs/tahlil.md) · [Qarorlar](docs/qarorlar.md) · [Xavfsizlik](docs/xavfsizlik.md) · [Cheklovlar](docs/cheklovlar.md)

Ochiq ma'lumot: valyuta kursi [cbu.uz](https://cbu.uz), bozor narxlari [siat.stat.uz](https://siat.stat.uz) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).
