# Xavfsizlik

Eng qimmat narsa: sotuvchining Uzum kaliti. Ikkinchisi: tannarx va savdo ma'lumoti.

## "Faqat o'qiymiz" qanday ta'minlanadi

Va'da bir joydagi shartga emas, bir-biridan mustaqil to'rt qatlamga tayanadi.

1. **Mijozda yozish yo'q.** `src/uzum/client.ts` uchta amal beradi: do'konlar, tovarlar, sotuvlar. Metod yoki so'rov tanasi parametri yo'q.
2. **Ruxsat ro'yxati.** `src/uzum/routes.ts` da uchta manzil bor, uchovi ham GET. Qolgan hammasi, ro'yxatda yo'q parametr ham, rad etiladi.
3. **Jarayon to'sig'i.** `src/uzum/guard.ts` butun dasturning `fetch`, `node:http(s)` va `node:http2` chaqiruvlarini kuzatadi. Kimdir mijozni chetlab o'tsa ham, shu yo'llardan Uzum domeniga ruxsat etilgan GET'dan boshqa so'rov chiqmaydi. Metodni almashtiradigan sarlavhalar va qayta yo'naltirish ham taqiqlangan.
4. **Testlar.** Uzumning rasmiy tavsifidagi 38 ta amalning har biri sinab ko'riladi: faqat uchtasi o'tadi. Yig'ilgan dastur soxta Uzum bilan ishga tushiriladi, do'kon ulanadi va shu jarayonning ichidan yetti xil yo'l bilan yozishga urinib ko'riladi. Soxta Uzumga faqat uchta GET yetib kelishi kerak.

Chegarasi ham bor: to'siq ochiq `tls` yoki `net` ulanishini ko'rmaydi. Bunday kod paydo bo'lsa, manba kodini o'qiydigan test yiqiladi.

Bu dastur ichidagi kafolat. Eng ishonchlisi Uzum tomonida: kalitni faqat ko'rish huquqi bilan yarating. Uzum API'sida kalit huquqini ko'rsatadigan amal topilmadi, shuning uchun dastur uni tekshira olmaydi. Ulash sahifasi faqat ko'rish huquqini tanlashni so'raydi. Kalitda tahrirlash huquqi bo'lsa ham, yuqoridagi to'rt qatlam o'zgarmaydi.

## Xavflar va choralar

| Xavf | Chora |
| --- | --- |
| Baza fayli o'g'irlandi | Kalitlar AES-256-GCM bilan shifrlangan, shifr siri bazadan alohida |
| Shifrlangan yozuvni boshqa do'konga ko'chirish | Shifr foydalanuvchi va do'kon raqamiga bog'langan |
| Kalit jurnalga tushishi | Jurnalga faqat oldindan ruxsat etilgan maydonlar yoziladi, xato matni yozilmaydi |
| Odam kalitni botga yozib yubordi | Xabar o'chiriladi, kalitni bekor qilish so'raladi, matn saqlanmaydi |
| Birovning tovarini raqami orqali ochish | Har so'rov foydalanuvchi raqami bilan cheklanadi, boshqa yo'l yo'q |
| Begona kirish havolasi bilan odamni boshqa akkauntga o'tkazib, keyin ulangan do'konni ko'rish | Ochiq akkaunt jim almashmaydi: ikkala nom ko'rsatiladi va tugma bosish kerak. Ulash sahifasida akkaunt nomi turadi |
| O'chirilgan do'kon raqami boshqaga o'tishi | Raqamlar qayta berilmaydi. Sinxron har yozuvdan oldin do'kon va kalit o'sha-o'sha ekanini tekshiradi |
| Sessiyani o'g'irlash | Belgi faqat `HttpOnly` cookie'da, bazada uning xeshi turadi |
| Begona yuborgan Telegram kirish havolasi | Botda uchta raqamdan sahifadagisi tanlanadi, xatosi so'rovni bekor qiladi. Havola o'zi hech kimni kiritmaydi: javob faqat so'rovni ochgan brauzerga beriladi, 5 daqiqa, bir marta |
| Soxta Telegram kirishi | `initData` imzosi doimiy vaqtda solishtiriladi, bir soatdan eskisi olinmaydi |
| Begona saytdan so'rov yuborish | `Origin` tekshiriladi |
| Sahifani begona ramkaga joylash | Faqat `web.telegram.org` ga ruxsat |
| Kengaytma kodi o'g'irlansa | Kod saytga kiritmaydi: faqat tovar nomi va kuzatuvdagi raqobatchilar ko'rinadi, raqobatchi narxini yozish mumkin. Tannarx va foyda ko'rinmaydi. Kod bazada ochiq saqlanmaydi, sahifadan uzib qo'yiladi |
| Kengaytma odam kirgan boshqa saytlarni kuzatishi | Boshqa do'kon sahifasi faqat Narxla belgisi bosilganda va faqat ochiq varaqda o'qiladi (`activeTab`). Doimiy ruxsat faqat Uzum tovar sahifasiga bor |
| Ochiq statistika manbasidan buzuq javob kelishi | Shakli va qiymat chegaralari tekshiriladi, mos kelmasa oldingi nusxa qoladi. Tavsiya narxga kirmaydi |
| Do'kon sahifasi buzuq yoki yolg'on narx berishi | Yig'uvchi alohida jarayonda, sirlarsiz ishlaydi. Narx o'zingiznikidan uch baravardan ko'p farq qilsa, "shubhali" deb belgilanadi va hisobga kirmaydi |
| Yig'uvchi begona manzilga yo'naltirilishi | Faqat reestrdagi do'kon manzillari, faqat https, har yo'naltirishda qayta tekshiriladi |
| Sahifaga skript kiritish | Har so'rovga yangi nonce bilan CSP, tashqi skript yo'q |
| Buzuq yoki shishirilgan Excel fayli | Fayl 3,5 MB gacha, ochilgan qismi 30 MB gacha, 20 000 qator va 100 ustundan ortig'i o'qilmaydi. O'qish vaqti fayl hajmiga mutanosib: yopilmagan teg yoki juda uzun son serverni band qilmaydi. Faqat matn va son olinadi, formula bajarilmaydi, fayl saqlanmaydi |
| Jadval orqali Excel formulasi | `=`, `+`, `-`, `@` bilan boshlangan matn oldiga belgi qo'yiladi, matn doim qo'shtirnoqda |
| Kirish havolasini messenjer oldindan ochib qo'yishi | Belgi `#` dan keyin turadi va faqat tugma bosilganda sarflanadi. 5 daqiqa, bir marta |
| Sayt va server orasidagi eshikka begona kirishi | Kamida 32 belgili sir kerak, u berilmasa eshik yo'q. Sirning o'zi ham yetmaydi: har so'rovda odamning kirish belgisi tekshiriladi. Shifrlangan kalit va shifr siri saytga hech qachon chiqmaydi |
| Ko'p so'rov yuborish | Har amalga alohida chegara |

## Ro'yxatdan o'tmagan odam

Kirmagan odam tovar saqlasa, unga shu brauzerga bog'langan vaqtinchalik joy ochiladi. Ismi ham, telefoni ham so'ralmaydi. Uzum kalitini ulab bo'lmaydi: kalit faqat Telegram bilan kirgan akkauntda saqlanadi. Brauzer ma'lumoti tozalansa, yozganlari ham yo'qoladi va bu ekranda aytilgan.

## Xaridor ma'lumoti

Uzum javobidan xaridorga oid hech narsa o'qilmaydi: sotuvlar tovar bo'yicha yig'ilgan holda so'raladi.

## O'chirish

"Do'konni uzish" kalit, tovarlar, tannarx, narx tarixi va xabarlarni birga o'chiradi. "Akkauntimni o'chirish" qolgan hammasini, botdagi suhbat holatini ham. Bazada `secure_delete` yoqilgan, o'chirishdan keyin jurnal fayli ham tozalanadi. Zaxira nusxalar bo'lsa, ular server egasining o'z muddati bo'yicha o'chadi.

## Shifr sirini almashtirish

`SECRET_KEYS` ga yangi sir birinchi bo'lib yoziladi, eskisi ikkinchi bo'lib qoladi. Keyingi yangilanishda har kalit yangi sir bilan qayta shifrlanadi, shundan keyin eskisini olib tashlash mumkin.

## Nomni aniqlash xizmati

`GROQ_API_KEY` yozilgan bo'lsa, brendi yoki modeli tushunarsiz tovar nomlari `api.groq.com` ga yuboriladi. Faqat nomning o'zi ketadi. Narx, tannarx, do'kon, foydalanuvchi raqami va kalitlar yuborilmaydi. Buni `tests/names` va `tests/uzum/readonly.test.ts` tekshiradi. Javob ma'lumot deb qabul qilinadi, buyruq deb emas.
