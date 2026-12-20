# Tahlil: savollar va ularning javobi

Tahlil sahifasi savollardan iborat. Har savolga bitta modul javob beradi. Modul ma'lumotni o'zi izlamaydi: unga tayyor ma'lumot beriladi, u faqat hisoblaydi. Shuning uchun modul internetga chiqa olmaydi va bazaga yozmaydi.

## Modullar

| Savol | Fayl | Nimadan hisoblanadi |
| --- | --- | --- |
| Sotuvga nima xalaqit beryapti? | `omil.ts` | O'xshash tovarlar, Uzumda o'sha bo'limdan, boshqa do'konlarda nomi bo'yicha: buyurtma, narx, reyting, rasm, sharh, turlar soni |
| Narxim bozorda qayerda turibdi? | `orin.ts` | Raqobatchilar va do'konlardan topilgan aynan shu tovar, 72 soatdan eski bo'lmagan. Topilmasa, kamida 4 ta o'xshashi |
| Xaridor kimdan olyapti? | `talab.ts` | Uzum sahifasida yozilgan buyurtma soni, haftalik xaridor, reyting va narx |
| Raqobatchilar nimani o'zgartirdi? | `ozgarish.ts` | Raqobatchining oldingi va hozirgi narxi |
| Aksiyaga kirsam, foyda qoladimi? | `aksiya.ts` | Aksiya narxi va hamma xarajat |
| Chizilgan narxim qoidaga mosmi? | `eski-narx.ts` | O'z narx tarixingiz, 30 kun |
| Tovarni qanchadan olsam arziydi? | `xarid.ts` | Bozordagi o'rtadagi narx va xohlagan foyda |
| Chetdan olib kelsam, qancha turadi? | `import.ts` | Markaziy bank kursi, boj, QQS va rasmiylashtirish haqi |
| Yana nima sotsam bo'ladi? | `yangi.ts` | Siz sotadigan brendlarning do'konlardagi boshqa tovarlari |
| Omborda qancha pul yotibdi? | `qoldiq.ts` | Qoldiq, tannarx va 30 kunlik sotuv |
| Har sotuvdan nima qoladi? | `foyda.ts` | Narx va hamma xarajat |
| Pulni tez olish qanchaga tushadi? | `pul.ts` | Uzumning pul yechish shartlari va 30 kunlik savdo |
| Qaysi kuni ko'proq sotiladi? | `hafta.ts` | Kunlik sotuv. Kunlar yetarli bo'lmasa, javob bermaydi |
| Kurs va narxlar qanday o'zgardi? | `kurs.ts` | Markaziy bank va Statistika qo'mitasi |

Fayllar `src/analysis/modules/` papkasida.

## Sotuvga ta'sir qiladigan omillar

Hisob `src/core/factors.ts` da, internetga va bazaga tegmaydi.

1. O'xshash tovarlar orasidan narxi uch baravardan ko'p farq qilgani chiqariladi.
2. Qolganlari buyurtma soni bo'yicha saralanadi. Yuqori uchdan biri "ko'p sotilganlari", qolganlari ikkinchi guruh.
3. Har omilda uchta son turadi: sizda, ko'p sotilganlarining o'rtasi va qolganlarining o'rtasi.
4. Ikki guruh bir-biridan farq qilsa, omil shu bo'limda ahamiyatli deb yoziladi. Farq qilmasa, buni ham aytamiz: "sabab faqat bunda emas".
5. Birinchi ish sifatida bitta omil tanlanadi. Sharhlar soni tanlanmaydi: u buyurtmadan keyin yig'iladi, ya'ni natija.

To'rttadan kam o'xshash yoki ikkitadan kam buyurtma olgani bo'lsa, xulosa chiqarilmaydi. Beshtadan kam sharhli reyting solishtirilmaydi. O'zingiz ko'p sotilganlar qatorida bo'lsangiz, faqat tugagan turlar aytiladi.

Hamma tovar bo'yicha yig'indisi "Raqobatchilar" bo'limida: har omilda nechta tovaringiz orqada, teng va oldinda (`kinStanding`). O'xshashi bor, lekin xulosaga yetmasa, tovarlar jadvalida ularning o'rtadagi narxi va nechta ekani yoziladi.

Bu bog'liqlik, sababning isboti emas. Reklama, qidiruvdagi o'rin va rasm sifati ochiq sahifada ko'rinmaydi.

## Har javobda nima bor

- Bitta gapli xulosa va jadval. Jadval qidiriladi, saralanadi, guruh bo'yicha ajratiladi va tovarlar yonma-yon solishtiriladi.
- 30 kunlik ta'sir so'mda, doim oraliq bilan. Pastki chegara: sotuv 30 foiz kamaysa. Yuqorisi: sotuv o'zgarmasa. Zararli tovarda pastki chegara sotuv to'xtab, faqat zarar yo'qolgani.
- Manbalar, ma'lumot vaqti, ishonch darajasi va taxminlar.
- Excel, CSV va chop etish. Excel faylining ikkinchi varag'ida manba va taxminlar turadi.

Saralash, qidiruv va tanlov sahifa manzilida turadi. Havolani yuborsangiz, xuddi shu ko'rinish ochiladi (o'z do'koningiz ma'lumoti faqat o'zingizga). Kirgan odam ko'rinishni nomlab saqlaydi, bir odamda 30 tagacha.

## Ko'rsatkichlar lug'ati

Har ustun `src/analysis/metrics.ts` ro'yxatidagi bitta ko'rsatkich. Nomi va hisoblanishi bitta joyda yozilgan, shuning uchun "Foyda" hamma jadvalda bir narsani bildiradi. Lug'at saytda ham ochiq: `/tahlil/lugat`.

## Yangi savol qo'shish

1. `src/analysis/types.ts`: `MODULE_IDS` va `GROUPS` ga nom qo'shing.
2. `src/analysis/modules/` ichida fayl oching. U `Context` oladi va `Result` qaytaradi. Kerakli ma'lumot `Context` da bo'lmasa, uni `src/server/analysis-page.ts` va `src/server/back.ts` to'ldiradi.
3. `src/analysis/index.ts` ro'yxatiga qo'shing. Ro'yxatlar mos kelmasa, test yiqiladi.
4. Matnlar, `uz.ts` va `ru.ts` da: `an.q.<nom>` savol, `an.how.<nom>` qanday hisoblangani, `an.<nom>.*` xulosalar. Yangi ustunga `me.<ustun>` va `me.<ustun>.how`.
5. `tests/server/analysis.test.ts` da qo'lda hisoblangan misol bilan tekshiring: to'liq ma'lumot, yarim ma'lumot va bo'sh do'kon.

Uch qoida:

- Ma'lumot yetmasa, raqam o'rniga nima yetishmasligini ayting (`none`).
- Taxmin bo'lsa, `assumptions` ga yozing va ishonchni pasaytiring.
- Manba nomi `src/sources/registry.ts` dagi raqam bo'lsin, shunda u "Manbalar" sahifasiga bog'lanadi.

## Chetdan olib kelish hisobi

Stavkalar `data/tariffs/customs-2026-09-01.json` faylida, manbasi bilan. Boj tovar turiga qarab farq qiladi, bizda o'nta umumiy tur bor. Aniq stavkani kod bo'yicha bojxona vakili aytadi. Ishlab chiqarilgan davlat tasdiqlanmasa, boj ikki barobar olinadi, ekranda buni tanlash mumkin.
