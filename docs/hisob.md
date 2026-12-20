# Hisob qanday ishlaydi

## Formula

Bitta sotuvdan qoladigan pul:

```
foyda = (1 - w) × (P × (1 - k) - L)   Uzum to'laydigan pul
        - a × P - t × P                reklama va soliq
        - C - O                        tovarning o'zi va boshqa xarajat
        - r / (1 - r) × (Lr + u × C)   qaytgan tovarlar ulushi
        - C × m × kun / 30             band turgan pul
```

| Belgi | Ma'nosi | Odatiy qiymat |
| --- | --- | --- |
| P | sotuv narxi | |
| C | bittasini qanchaga olgani | odam kiritadi |
| k | Uzum komissiyasi | toifa jadvalidan, 1% dan 35% gacha |
| L | yetkazish puli | 5 250 so'm va har keyingi litrga 250, ko'pi bilan 50 000 |
| w | pulni tez yechish haqi | 0% (2 haftada), 1%, 1,5%, 2,5% |
| a | reklamaga ketadigan ulush | 5%, taxmin |
| t | soliq | YaTT va o'zini o'zi band qilgan 1%, MChJ 4% |
| r | qaytish ulushi | 5%, taxmin |
| Lr | bitta qaytish xarajati | bitta yetkazish puliga teng, taxmin |
| u | qaytganining yaroqsiz qismi | 0 |
| m, kun | band turgan pulning oylik narxi | 0, ekranda so'ralmaydi |
| O | qadoq va boshqa xarajat | 0 |

**Eng past narx** foyda nolga teng bo'ladigan narx. 100 so'mga yuqoriga yaxlitlanadi.
**Tavsiya narx** foyda narxning 20 foiziga teng bo'ladigan eng arzon narx. Foizni odam o'zgartiradi.
**Foyda kam** holati: foyda narxning 5 foizidan oz.

## Uzumdan boshqa market

Formula o'sha, faqat k va L ni egasi yozadi: shartnomadagi foiz va bitta sotuvdan olinadigan yetkazish haqi. Jadvaldagi tovarning o'z komissiyasi yoki yetkazish haqi bo'lsa, o'sha ustun turadi. Pulni yechish haqi olinmaydi, u Uzum qoidasi: boshqa marketda shunday haq bo'lsa, komissiyaga qo'shib yoziladi.

## 30 kunlik summa

Har tovarning 30 kunda sotilgan soni hozirgi narx va hozirgi xarajatga ko'paytiriladi. Bu o'tgan oyning buxgalteriyasi emas: narx oy ichida o'zgargan bo'lsa, farq qiladi. Shuning uchun summa minggacha yaxlitlanadi va yonida "taxminan" turadi. Tannarxi yozilmagan tovarning sotuvi qo'shilmaydi, nechta sotuv kirmagani aytiladi.

## Misol

Ayollar ko'ylagi: 50 000 so'mga olingan, komissiya 25,5%, hajmi 4 litr, YaTT, reklama 5%, 100 tadan 5 tasi qaytadi.

- Narxga bog'liq ulush: 25,5% + 5% + 1% = 31,5%. Sotuvchida narxning 68,5 foizi qoladi.
- Bog'liq bo'lmagan xarajat: 50 000 + 6 000 + 5/95 × 6 000 = 56 315,8 so'm.
- Eng past narx: 56 315,8 / 0,685 = 82 212,8, yuqoriga yaxlitlansa **82 300 so'm**.
- Tavsiya narx: 56 315,8 / (0,685 - 0,20) = 116 115,0, yaxlitlansa **116 200 so'm**.

## Qaytish nega r / (1 - r)

100 ta jo'natib 5 tasi qaytsa, sotuv 95 ta bo'ladi. Beshta qaytishning xarajatini shu 95 ta sotuv ko'taradi, 100 tasi emas. Shuning uchun har sotuvga 5/95 tushadi.

## Aniqlik

- Pul butun so'mda, foiz yuzdan bir foiz birligida saqlanadi. Kasr sonlar (float) ishlatilmaydi, oraliq hisob `BigInt` kasrlarda boradi.
- Ekrandagi xarajatlar ro'yxati va foyda yig'indisi narxga so'migacha teng.
- 13 ta misol alohida Python dasturida, boshqa usulda hisoblangan: 10 000 ta jo'natma bittalab sanab chiqilgan. Natijalar so'migacha mos ([make_golden.py](../tests/golden/make_golden.py)).
- Tasodifiy kirishlar bilan xossalar tekshiriladi: narx oshsa foyda kamaymaydi, eng past narxda zarar yo'q, undan 100 so'm pastda zarar bor.

## Taxminlar ochiq ko'rsatiladi

Odam aytmagan qiymat yonida "taxmin" yozuvi turadi. Eng past narx ostida oraliq beriladi: reklama 0% dan 10% gacha, qaytish 0% dan 15% gacha, hajm 1 litrdan 12 litrgacha bo'lsa, natija qayerdan qayergacha siljishi.

Do'kon ulanganda Uzumdagi haqiqiy sotuvlar taxmin o'rnini egallaydi: olingan komissiya, yetkazish puli, qaytish ulushi (kamida 20 ta jo'natma bo'lsa). Har raqam yonida qayerdan olingani yoziladi.

## Manbalar

| Nima | Manba | Amal qiladi | Tekshirilgan |
| --- | --- | --- | --- |
| Komissiya, 5 186 toifa | [Uzum jadvali](https://docs.google.com/spreadsheets/d/1J9EQEJqZcF3eRS4nLLAjR0M8jcb0QabZGFpfIP_mpRU) | 2026-10-19 | 2026-12-19 |
| Yetkazish, pul yechish | [Uzum sotuvchi qo'llanmasi](https://seller.uzum.uz/manual/) | 2026-06-01 | 2026-12-19 |
| Aylanma soliq | [Soliq kodeksi, 467-modda](https://lex.uz/docs/4674902) | 2026-01-01 | 2026-12-19 |

Bozor narxlari hisobga kirmaydi, faqat solishtirish uchun ko'rsatiladi: [manbalar.md](manbalar.md).

Tariflar `data/tariffs` da, har versiya o'z sanasi bilan alohida faylda. Yangi tarif chiqsa, yangi fayl qo'shiladi, eskisi o'zgarmaydi.

## Nima kirmagan

- 60 kundan ortiq turgan tovarni saqlash puli, jarimalar
- ijtimoiy soliq, ijara, ish haqi kabi oylik xarajatlar
- QQS to'lovchilar hisobi
- aksiyada sotuv qancha oshishi. Buni bashorat qilmaymiz, faqat "necha barobar ko'p sotish kerak"ni aytamiz

## O'xshash tovarlardan chiqadigan narx

Kuzatuvdagi raqobatchi bo'lmasa ishlaydi. Kod: `src/core/worth.ts`.

1. O'xshash tovarlar olinadi: 7 kundan eski bo'lmagan, sotuvda turgan, narxi uch baravardan ko'p farq qilmaydigan. Kamida 4 ta bo'lishi kerak.
2. Shu narxlarning o'rtasi (mediana) asos bo'ladi. Har tovar bitta ovoz, og'irlik yo'q: ro'yxat ekranda ochiladi va o'rtani qo'lda tekshirsa bo'ladi.
3. Reyting qo'shiladi: `narx = o'rtasi * e^(0,32 * (sizning reyting - ularning o'rtasi))`. Ikkala tomonda ham kamida 5 ta sharh bo'lishi kerak. Natija arzonroq chorak va qimmatroq chorak orasidan chiqmaydi.

### Nega faqat reyting

Omillar taxmin qilinmagan, bozorda o'lchangan. 2026-12-20 da Uzumning 1 648 ta sahifasidan 80 ta o'xshash tovarlar guruhi tuzildi. Guruh ichida narx va belgi guruh o'rtachasidan farqi bilan olindi. Oraliq guruhlarni 1 000 marta qayta tanlab topilgan. Qayta o'lchash: `npm run omil`.

| Belgi | Og'ish | 95 foizlik oraliq | O'lchov | Nimani bildiradi |
| --- | --- | --- | --- | --- |
| Reyting, 1 ball | +0,320 | +0,113 dan +0,563 gacha | 292 | 0,1 ball baland tovar o'rtacha 3 foiz qimmat |
| Jami buyurtma | -0,084 | -0,102 dan -0,066 gacha | 781 | Ko'p sotilgani arzonroq |
| Sharhlar | -0,090 | -0,114 dan -0,069 gacha | 781 | Sharhi ko'pi arzonroq |
| Shu haftadagi xaridorlar | -0,116 | -0,159 dan -0,073 gacha | 781 | Xaridori ko'pi arzonroq |
| Rasmlar | -0,015 | -0,021 dan -0,008 gacha | 781 | Rasmi ko'pi arzonroq |
| Rang va o'lchamlar | -0,136 | -0,189 dan -0,084 gacha | 781 | Turi ko'pi arzonroq |

Buyurtma, sharh va xaridor soni logarifmda olingan. Narxni ko'taradigan yagona belgi reyting, shuning uchun hisobga faqat u kiradi. Qolganlari "Siz va raqobatchi" bo'limida son bo'lib turadi, so'mga aylantirilmaydi. Qoldiq ham narxga qo'shilmaydi, necha kunga yetishi yoziladi.

Bu bog'lanish, sabab emas: reytingni ko'tarish narxni albatta ko'taradi degani emas. Reyting oralig'i keng, chunki besh va undan ko'p sharhli tovar kam.

### Qaysi tovar o'xshash

Nomdan tovar turi, kim uchunligi va nima uchunligi olinadi (`unlike`, `src/collect/seek.ts`). Biri mos kelmasa, tovar chiqarib tashlanadi: noutbuk sumkasi ayollar sumkasiga, kattalar krossovkasi bolalarnikiga o'lchov emas. Nomidan qidirib topilganida yozilmagani ham shubha hisoblanadi.

Aniqligi qoidalar yozilgach, ularni yozishda qaralmagan 200 ta tasodifiy juftlikda ko'z bilan tekshirilgan: 190 tasi to'g'ri, 95 foiz (95 foizlik oraliq 91 dan 97 gacha). Xatolarning ko'pi bir xil turdagi tovarning boshqa modeli yoki uzunligi.

Tannarx ma'lum bo'lsa, natija eng past narxdan tushmaydi va xohlagan foyda tomonga suriladi, lekin oraliqdan chiqmaydi. Hozirgi narxdan farqi 5 foizdan kam bo'lsa, "o'zgartirmang" deyiladi. Bir kunda 15 foizdan ko'p o'zgartirish aytilmaydi, tannarx yozilmagan tovarda ham.

Kuzatuvda bir nechta raqobatchi bo'lsa, asos eng arzoni bo'ladi. Tovarning reytingi o'xshashlarinikidan baland bo'lsa, narx o'lchangan farqqa ko'tariladi, lekin raqobatchilarning o'rtasidan oshmaydi.
