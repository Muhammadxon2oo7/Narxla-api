# Ishga tushirish

## 1. O'z kompyuteringizda

```bash
npm ci && npm run build && npm start
```

Do'konni ulab ko'rish uchun hisob kerak. Telegram'siz kirish havolasi:

```bash
npm run kirish
```

## 2. Uzum kaliti

1. [seller.uzum.uz](https://seller.uzum.uz) ga kiring.
2. Sozlamalardan "Ключи API" bo'limini oching.
3. Yangi kalit yarating. **Faqat ko'rish huquqini bering**, tahrirlashni belgilamang.
4. Narxla'da "Do'konni ulash" sahifasini ochib, kalitni o'sha yerga qo'ying.

Kalitni faylga, chatga yoki botga yozmang. Bekor qilish ham o'sha bo'limda.

## 3. Telegram bot

1. Telegramda [@BotFather](https://t.me/BotFather) ga `/newbot` yozing, nom tanlang.
2. `cp .env.example .env` qiling.
3. Bergan tokenini `.env` dagi `BOT_TOKEN=` ga, bot nomini `BOT_USERNAME=` ga yozing.
4. Dasturni qayta ishga tushiring. Buyruqlar ro'yxati va tavsif o'zi o'rnatiladi.

Botning hisob qismi shu holda ishlaydi. "Do'konim" tugmasi (Mini App) uchun https manzil ham kerak, u keyingi bo'limda.

## 4. Server

Docker o'rnatilgan Linux server va unga qaratilgan domen kerak.

```bash
cp .env.example .env
npm run --silent yangi-sir    # chiqqan satrni SECRET_KEYS= ga yozing
docker compose up -d --build
```

Node o'rnatilmagan serverda sirni boshqa kompyuterda yaratish mumkin.

`.env` da to'ldiring:

| O'zgaruvchi | Qiymat |
| --- | --- |
| `APP_URL` | `https://domeningiz` |
| `SECRET_KEYS` | yuqorida yaratilgan sir. Yo'qotsangiz, ulangan do'konlar kalitini qayta kiritish kerak bo'ladi |
| `REQUIRE_SECRETS` | `1` |
| `TRUST_PROXY` | `1` |
| `BOT_TOKEN`, `BOT_USERNAME` | BotFather'dan |

https uchun oldiga Caddy qo'yish eng osoni. `/etc/caddy/Caddyfile`:

```
domeningiz {
  reverse_proxy 127.0.0.1:3000
}
```

Tekshirish: `curl https://domeningiz/api/holat` javobi `{"ok":true}` bo'lishi kerak.

## 5. Sayt Vercel'da, server o'zingizda

Sahifalarni Vercel chizadi. Baza, shifr siri, bot va Uzum kalitlari faqat serverda turadi.

**Server.** 4-bo'limdagidek, `.env` da qo'shimcha:

| O'zgaruvchi | Qiymat |
| --- | --- |
| `APP_URL` | saytning manzili: `https://domeningiz` |
| `API_URL` | serverning manzili: `https://api.domeningiz` |
| `BACKEND_SECRET` | `openssl rand -hex 32` bergan satr |
| `WEBHOOK_SECRET` | yana bitta `openssl rand -hex 32`. Shunda Telegram xabarlarni o'zi yuboradi |
| `HOST_PORT` | `8170` |

nginx namunasi: [deploy/nginx.conf](../deploy/nginx.conf). Undan faqat `/api` ostidagi beshta manzil ochiladi.

**Vercel.** Repo'ni import qiling va Production muhitiga yozing:

| O'zgaruvchi | Qiymat |
| --- | --- |
| `APP_URL` | `https://domeningiz` |
| `BACKEND_URL` | `https://api.domeningiz` |
| `BACKEND_SECRET` | serverdagi bilan aynan bir xil |
| `BOT_USERNAME` | bot nomi, @ belgisisiz |

`SECRET_KEYS` va `BOT_TOKEN` Vercel'ga yozilmaydi. Preview muhitiga ham `BACKEND_SECRET` bermang: sinov nusxasi haqiqiy bazaga ulanib qoladi.

Tekshirish: `https://domeningiz/api/holat` ham, `https://api.domeningiz/api/holat` ham `"ok":true` qaytaradi.

Ikkalasini birga yangilang, avval serverni.

## 6. Zaxira nusxa

`zaxira` xizmati har kuni nusxa oladi, butunligini tekshiradi va oxirgi 7 tasini saqlaydi. Nusxa shu serverning o'zida turadi: disk ishdan chiqsa, u ham ketadi. Vaqti-vaqti bilan boshqa joyga ko'chiring. Hozir olish:

```bash
docker compose exec zaxira node scripts/zaxira.mjs --bir
```

Nusxani va `SECRET_KEYS` ni alohida joylarda saqlang: ikkalasi birga o'g'irlansa, kalitlar ochiladi.

## 7. Yangi tarif

[Uzum jadvalini](https://docs.google.com/spreadsheets/d/1J9EQEJqZcF3eRS4nLLAjR0M8jcb0QabZGFpfIP_mpRU) CSV qilib saqlang. Birinchi sana stavka amal qila boshlagan kun, ikkinchisi siz tekshirgan kun:

```bash
node scripts/tarif-yukla.mjs jadval.csv 2026-10-19 2026-12-19
```

Yangi fayl `data/tariffs` ga tushadi. Uni `src/tariffs/index.ts` dagi ro'yxatga qo'shing va `npm test` ni ishga tushiring.

## 8. Bozor narxlari

Server [siat.stat.uz](https://siat.stat.uz) dan kuniga bir marta o'zi yangilaydi. `.env` da `MARKET=0` bo'lsa, so'ramaydi va dastur bilan kelgan nusxa ishlaydi. O'sha nusxani yangilash:

```bash
npm run bozor
npm run kurs    # valyuta kursi
```

Yangi fayl `data/market` ga tushadi. Uning nomini `src/market/index.ts` da almashtiring va `npm test` ni ishga tushiring.
