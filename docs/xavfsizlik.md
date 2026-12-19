# Xavfsizlik

Eng qimmat narsa: sotuvchining Uzum kaliti. Ikkinchisi: tannarx va savdo ma'lumoti.

## "Faqat o'qiymiz" qanday ta'minlanadi

Va'da bir joydagi shartga emas, bir-biridan mustaqil to'rt qatlamga tayanadi.

1. **Mijozda yozish yo'q.** `src/uzum/client.ts` uchta amal beradi: do'konlar, tovarlar, sotuvlar. Metod yoki so'rov tanasi parametri yo'q.
2. **Ruxsat ro'yxati.** `src/uzum/routes.ts` da uchta manzil bor, uchovi ham GET. Qolgan hammasi, ro'yxatda yo'q parametr ham, rad etiladi.
3. **Jarayon to'sig'i.** `src/uzum/guard.ts` butun dasturning `fetch` va `node:http(s)` chaqiruvlarini kuzatadi. Kimdir mijozni chetlab o'tsa ham, Uzum domeniga GET'dan boshqa so'rov chiqmaydi. Qayta yo'naltirish ham taqiqlangan, kalit begona serverga ketib qolmaydi.
4. **Testlar.** Uzumning rasmiy tavsifidagi 38 ta amalning har biri sinab ko'riladi: faqat uchtasi o'tadi. Manba kodida past darajali tarmoq modullari paydo bo'lsa, test yiqiladi.

Bu dastur ichidagi kafolat. Eng ishonchlisi Uzum tomonida: kalitni faqat ko'rish huquqi bilan yarating. Uzum API'sida kalit huquqini ko'rsatadigan amal topilmadi, shuning uchun dastur uni tekshira olmaydi. Ulash sahifasi faqat ko'rish huquqini tanlashni so'raydi. Kalitda tahrirlash huquqi bo'lsa ham, yuqoridagi to'rt qatlam o'zgarmaydi.

## Xavflar va choralar

| Xavf | Chora |
| --- | --- |
| Baza fayli o'g'irlandi | Kalitlar AES-256-GCM bilan shifrlangan, shifr siri bazadan alohida |
| Shifrlangan yozuvni boshqa do'konga ko'chirish | Shifr foydalanuvchi va do'kon raqamiga bog'langan |
| Kalit jurnalga tushishi | Jurnalga faqat oldindan ruxsat etilgan maydonlar yoziladi, xato matni yozilmaydi |
| Odam kalitni botga yozib yubordi | Xabar o'chiriladi, kalitni bekor qilish so'raladi, matn saqlanmaydi |
| Birovning tovarini raqami orqali ochish | Har so'rov foydalanuvchi raqami bilan cheklanadi, boshqa yo'l yo'q |
| Sessiyani o'g'irlash | Belgi faqat `HttpOnly` cookie'da, bazada uning xeshi turadi |
| Soxta Telegram kirishi | `initData` imzosi doimiy vaqtda solishtiriladi, bir soatdan eskisi olinmaydi |
| Begona saytdan so'rov yuborish | `Origin` tekshiriladi |
| Sahifani begona ramkaga joylash | Faqat `web.telegram.org` ga ruxsat |
| Sahifaga skript kiritish | Har so'rovga yangi nonce bilan CSP, tashqi skript yo'q |
| Jadval orqali Excel formulasi | `=`, `+`, `-`, `@` bilan boshlangan matn oldiga belgi qo'yiladi |
| Kirish havolasini messenjer oldindan ochib qo'yishi | Belgi `#` dan keyin turadi va faqat tugma bosilganda sarflanadi. 5 daqiqa, bir marta |
| Ko'p so'rov yuborish | Har amalga alohida chegara |

## Xaridor ma'lumoti

Uzum javobidan xaridorga oid hech narsa o'qilmaydi: sotuvlar tovar bo'yicha yig'ilgan holda so'raladi.

## O'chirish

"Do'konni uzish" kalit, tovarlar, tannarx, narx tarixi va xabarlarni birga o'chiradi. "Hisobimni o'chirish" qolgan hammasini. Bazada `secure_delete` yoqilgan. Zaxira nusxalar bo'lsa, ular server egasining o'z muddati bo'yicha o'chadi.

## Shifr sirini almashtirish

`SECRET_KEYS` ga yangi sir birinchi bo'lib yoziladi, eskisi ikkinchi bo'lib qoladi. Keyingi yangilanishda har kalit yangi sir bilan qayta shifrlanadi, shundan keyin eskisini olib tashlash mumkin.
