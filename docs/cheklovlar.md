# Cheklovlar va ochiq savollar

## Huquqiy savollar

Quyidagilar yurist tasdiqlashi kerak bo'lgan ochiq savollar, xulosa emas.

| Savol | Nega muhim | Hozir nima qilyapmiz |
| --- | --- | --- |
| Uzum sotuvchi shartnomasining 2.11-bandi rasmiy API bilan ishlaydigan dasturga tegishlimi | Band begona dasturni kelishuvsiz ishlatishni cheklaydi | Ulash sahifasida ogohlantiramiz va rozilik so'raymiz. Uzumdan yozma javob kelgunicha mijoz do'konini ulash tavsiya etilmaydi |
| Vazirlar Mahkamasining 662-son qarori, 187-22-band har bir chegirmaga qanday qo'llanadi | Chizilgan narx shu qoidaga mos bo'lishi kerak | "Xavfli" yoki "mos" deymiz, aybdor demaymiz. Har tekshiruvda yurist kerakligi yozilgan |
| Foydalanuvchi ma'lumotini saqlash tartibi | Shaxsiy ma'lumotlar to'g'risidagi qonun | Faqat Telegram raqami saqlanadi, ism va telefon emas. Server joyi va rozilik matni ochiq |

## Bilmagan narsalarimiz

- **Haqiqiy Uzum kaliti bilan hali sinalmagan.** Mijoz rasmiy API tavsifi va namuna javoblarga qarab yozilgan. Javob boshqacha chiqsa, dastur taxmin qilmaydi: "Uzum javobi o'zgargan" deb to'xtaydi va oxirgi ma'lumotni ko'rsatadi.
- **Bot haqiqiy Telegram bilan hali sinalmagan.** Soxta server bilan sinalgan, token kerak.
- **Brauzer kengaytmasi haqiqiy Uzum sahifasida hali sinalmagan.** Haqiqiy Chromium ichida, sahifaning sinov nusxasi bilan ishladi. Uzum sahifa tuzilishini o'zgartirsa, kengaytma taxmin qilmaydi, narxni yozmay qo'yadi.
- **Ma'lumot xizmati ulagichi haqiqiy kalit bilan sinalmagan.** Xizmat javob maydonlarining nomini ochiq yozmagan, shuning uchun maydon sozlamada ko'rsatiladi.
- **Docker fayli sinalmagan.** Uning qadamlari toza nusxada qo'lda takrorlangan, konteynerning o'zi yig'ilmagan.
- Uzum API'si komissiya birligini yozmagan. Qiymat 0,5 dan 50 gacha bo'lsagina foiz deb olinadi, aks holda jadval ishlatiladi.
- Uzum API'si chizilgan eski narxni va o'tgan narxlarni bermaydi.
- Oddiy ayollar ko'ylagi uchun jadvalda alohida qator topilmadi. Eng yaqin toifa olingan, qo'shnilari 24,5 dan 25,5% gacha.

## Hisob chegaralari

[Hisob hujjatining](hisob.md) oxirgi bo'limida. Qisqasi: natija oddiy soliq to'laydigan kichik sotuvchi uchun, QQS to'lovchi uchun emas.

## Texnik chegaralar

- Bitta server, bitta nusxa. Yuzlab do'kon uchun yetadi deb baholaymiz, yuklama sinovi o'tkazilmagan.
- Narx kuniga 4 marta o'qiladi. Ikki o'qish orasidagi qisqa pasayish ko'rinmay qolishi mumkin.
- Tariflar faylda turadi. Uzum tarifni o'zgartirsa, yangi fayl qo'shish kerak, tekshirilgan sana ekranda ko'rinadi.
