# Tuzilish va qarorlar

## Sxema

```mermaid
flowchart LR
  odam([Sotuvchi]) --> sayt[Sayt va Mini App]
  odam --> bot[Telegram bot]
  sayt --> yadro[Hisob yadrosi]
  bot --> yadro
  yadro --> tarif[(Tarif fayllari)]
  sayt --> baza[(SQLite)]
  bot --> baza
  vaqt[Davriy ish, har daqiqa] --> sync[Do'konni o'qish]
  sync --> mijoz[Faqat o'qiydigan mijoz]
  mijoz --> tosiq{{Jarayon to'sig'i}}
  tosiq -->|GET, 3 ta manzil| uzum[Uzum Seller API]
  sync --> baza
  jadval([Excel yoki CSV]) --> sayt
  vaqt --> bot
  dokonlar[Ochiq do'kon sahifalari] -->|faqat GET| yig[Narx yig'uvchi, alohida jarayon]
  yig --> bozor[(Bozor bazasi)]
  bozor --> sayt
```

Sayt, bot va davriy ish bitta jarayon. Narx yig'uvchi alohida: uning bazasi boshqa, sirlarga yo'li yo'q. Xohlansa, saytning o'zi alohida turadi (16-qaror). Kod qayerda:

| Papka | Ichida |
| --- | --- |
| `src/core` | Hisob. Tashqi dunyoni bilmaydi: baza, tarmoq, vaqt yo'q |
| `src/tariffs` | Tariflar va toifa qidiruvi |
| `src/uzum` | Uzum bilan gaplashadigan yagona joy |
| `src/sources` | Manbalar reestri: huquqiy holat, usul, yoqilgan-yoqilmagani |
| `src/collect` | Narx yig'uvchi: tarmoq eshigi, do'konlar, o'z bazasi |
| `src/market` | Davlat statistikasi va valyuta kursi |
| `src/sync` | O'qilganini bazaga yozish, ogohlantirish yaratish |
| `src/bot` | Suhbat mantig'i va Telegram ulanishi alohida |
| `src/server`, `app` | Sessiya, shifrlash, sahifalar |
| `src/ui` | Ekran qismlari |

## Qarorlar

**1. Narxni o'zgartirmaymiz, faqat maslahat beramiz.**
Avtomatik narx tez ko'rinadi, lekin bitta xato sotuvchining pulini yo'qotadi va ishonchni qaytarib bo'lmaydi. Muqobil: tasdiq tugmasi bilan yozish. Rad etildi, chunki yozish yo'li bor dasturda xato ham, o'g'irlangan hisob ham narxni buza oladi. Yo'l bo'lmasa, buni isbotlash mumkin.
Narxi: odam narxni Uzum kabinetida o'zi qo'yadi. Shuning uchun nusxalash tugmasi bor.

**2. Avval hisob, ro'yxatdan o'tish keyin.**
Birinchi natija uchun hisob ham, kalit ham so'ralmaydi. Sotuvchi foydani ko'rgandan keyingina do'konini ulaydi.

**3. Ikki savol, qolgani taxmin.**
To'liq hisobga o'ndan ortiq raqam kerak. Hammasini so'rasak, odam ketib qoladi. Ikki savol so'raymiz, qolganini taxmin qilamiz va buni yashirmaymiz: "taxmin" yozuvi va natija oralig'i doim ko'rinadi.

**4. Rang faqat uch holatda.**
Yashil, sariq, qizil boshqa joyda ishlatilmaydi. Ekranda rang ko'rinsa, u doim foyda haqida gapiradi. Rangni ajratmaydigan odam uchun shakl ham bor: nuqta chiziq ustida, yaqinida yoki ostida.

**5. SQLite, alohida baza serveri emas.**
Bir jarayon, bir fayl, zaxira nusxa olish oson. Muqobil: PostgreSQL. Bir nechta server kerak bo'lganda o'tiladi. Cheklovi: dasturning ikkinchi nusxasini yonma-yon ishga tushirib bo'lmaydi.

**6. Bot odatda long polling bilan ishlaydi.**
Webhook uchun tashqi manzil kerak, long polling esa istalgan kompyuterda darrov ishlaydi. Yuklama oshsa, webhook'ga o'tish faqat `src/boot.ts` ni o'zgartiradi.

**7. Suhbat tugmalari ma'lumotni o'zida olib yuradi.**
Tugmada toifa va tannarx yozilgan. Bir kun oldingi xabardagi tugma bosilsa ham to'g'ri javob chiqadi va saqlanadigan holat deyarli qolmaydi.

**8. Raqobatchi narxini sotuvchining o'zi olib keladi.**
Uzumning rasmiy API'si boshqa sotuvchi narxini bermaydi, saytning o'zi serverdan avtomatik o'qishni bloklaydi. Biz bu himoyani aylanib o'tmaymiz. Narx to'rt yo'ldan keladi:

- sotuvchi raqobatchi sahifasini o'zi ochadi, brauzer kengaytmasi shu sahifadagi narxni yozib qo'yadi;
- sotuvchi havola va narxni saytda yoki botda yozadi;
- ko'p bo'lsa, hammasini bitta jadvalda yuklaydi;
- pullik ma'lumot xizmati. Odatda o'chiq, egasi kalit va yozma ruxsat olgandan keyin yoqadi.

Boshqa do'konlarda kengaytma sahifani faqat belgisi bosilganda o'qiydi: hamma saytga doimiy ruxsat so'rash ishonchga zarar.
Kengaytma faqat kuzatuvdagi tovar narxini yuboradi, boshqa ochilgan sahifalar haqida hech narsa yubormaydi. 3 kundan eski narxga qarab tavsiya berilmaydi.

**9. Hisob va tavsiyada sun'iy intellekt ishlatilmaydi.** (Nomni aniqlash bundan mustasno: 29-qaror.)
Bu yerda hamma javob arifmetika va qoidadan chiqadi: bir xil kirish doim bir xil natija beradi va uni tushuntirib bo'ladi. Narx va do'kon ma'lumoti tashqi xizmatga ketmaydi.

**10. Narx tarixi ulangan kundan boshlanadi.**
Uzum API'si eski narxlarni bermaydi. Shuning uchun yetishmagan kunlar bo'lsa, "mos" deb emas, "hozircha mos, 30 kundan shunchasi ko'rilgan" deb yozamiz.

**11. Bitta matn, ikki yozuv.**
Kirill matni lotindan avtomatik chiqadi va test bilan tekshiriladi. Ikki nusxa qo'lda yuritilsa, bir kun kelib biri eskirib qoladi.

**12. Tashqi skript yo'q.**
Telegram'ning sahifa skripti ham yuklanmaydi: kirish ma'lumoti manzildan olinadi, imzo serverda tekshiriladi. Shu tufayli qat'iy skript siyosati (CSP) ishlaydi.

**13. Boshqa marketlar jadvaldan kiradi.**
Har marketning o'z API'si, kaliti va shartnomasi bor. Hammasini birdan ulash o'rniga hamma marketda bor narsa olindi: tovarlar jadvali. Ustunlar nomidan topiladi, topilmasa odam ko'rsatadi, saqlashdan oldin nechta tovar o'qilgani ko'rinadi. Fayl o'zi saqlanmaydi.
Narxi: yangilash qo'lda. Biror marketga talab ko'p bo'lsa, o'sha market uchun avtomatik o'qish qo'shiladi, hisob va ekran o'zgarmaydi.

**14. Ekran savolga javob beradi, jadval ko'rsatmaydi.**
Do'kon sahifasining tepasida nima qilish kerakligi turadi: ko'pi bilan to'rtta ish, eng ko'p pul yo'qotayotgani birinchi. Tahlil uch savoldan iborat: qancha qoladi, pul qayerga ketadi, qaysi tovar keltiradi. Qolgan raqamlar yig'ilgan bo'limlarda, yopiq turganda ham javobi o'ng tomonda ko'rinadi.

**15. Bir tovarning turlari bitta qatorda.**
O'n xil o'lchamli ko'ylak o'nta qator bo'lsa, muhim tovar ko'rinmay qoladi. Turlar yig'iladi, bittasi zararda bo'lsa butun qator zarar belgisini oladi.

**16. Sayt va server ajralishi mumkin, kod bitta.**
Bazaga tegadigan hamma ish `src/server/back.ts` da. Sahifalar uni `src/server/api.ts` orqali chaqiradi: `BACKEND_URL` bo'lmasa to'g'ridan-to'g'ri, bo'lsa himoyalangan `/api/ichki` orqali. Kirmagan odamning sahifalari serverga umuman bormaydi, shuning uchun server to'xtasa ham hisob va namuna do'kon ishlaydi.
Muqobil: ikkita alohida loyiha. Unda turlar va matnlar ikki joyda takrorlanadi. Narxi: kirgan odamning har sahifasi bitta qo'shimcha so'rov. Brauzer sinovlari ikkala holatda ham o'tkaziladi (`AJRAT=1 npm run e2e`), saytga esa ataylab yaroqsiz baza yo'li beriladi.
Serverning o'zini o'rnatmoqchi bo'lgan odam uchun shu kodning server qismi alohida ham chiqariladi: [Narxla-api](https://github.com/Muhammadxon2oo7/Narxla-api). U shu repodan olinadi, shuning uchun ikkalasi farq qilib qolmaydi.

**17. Bozor narxi ochiq davlat bazasidan, faqat fon sifatida.**
Statistika qo'mitasining oylik indeksi va o'rtacha narxlari olinadi ([manbalar.md](manbalar.md)). Nusxa dastur bilan birga keladi, shuning uchun manba yoki tarmoq yo'q bo'lsa ham bo'lim ishlaydi. Tavsiyaga qo'shilmaydi: o'rtacha raqam aniq bir tovarning narxini aytib bera olmaydi.
Muqobil: savdo saytlarini yoppasiga o'qish. Ruxsatsiz va beqaror, shuning uchun olinmadi.

**18. Javob qayerdan chiqqani ochiq turadi.**
Teskari hisobda faqat "17 700 so'mga oling" deyilsa, odam uni tovarning bozordagi narxi deb o'ylaydi. Shuning uchun sotuv narxidan nima ayrilgani javobning ostida yig'ilmasdan ko'rinadi. Qadoq o'lchami yozilmagan tovarda ham narxni ko'tarish tavsiya qilinmaydi: avval o'lcham yozilsin, shunda ortiqcha yetkazish haqi yo'qoladi.

**19. Bosh sahifa forma bilan emas, misol bilan boshlanadi.**
Avval birinchi ekranda hisob formasi turardi: kirgan odam bu nima va kim uchun ekanini bilmasdan savollarga javob berishi kerak edi. Endi bitta tovarning narx o'qi ko'rsatiladi: bozordagi do'konlar, taxminan qo'yilgan qimmat va arzon narx, tavsiya va zarar hududi. Asosiy va'da bozorga qarab narx qo'yish, foyda hisobi esa tavsiyani zarardan saqlaydi. Hamma son namuna do'konning o'z hisobidan chiqadi, matnga yozib qo'yilmagan. Hisoblash `/kalkulyator` da, eski ulashilgan havolalar o'sha yerga o'tadi. Kirmagan odamning menyusida bo'sh turadigan bo'limlar yo'q.

**20. Narx yig'uvchi alohida jarayon va alohida baza.**
Tashqi saytlarning javobi ishonchsiz ma'lumot. Yig'uvchi buzilsa yoki aldansa ham sotuvchi kaliti, tannarxi va akkauntiga yo'li yo'q. Ikki tomon faqat bozor bazasi orqali gaplashadi: u yoqqa tovar nomi, bu yoqqa narx o'tadi.
Muqobil: asosiy dastur ichidagi vazifa. Soddaroq, lekin bitta xato hammasiga tegadi.

**21. Huquqiy holat kodda, hujjatda emas.**
Manba yashil bo'lmasa, yig'uvchi unga so'rov yubormaydi. Sariq manbani faqat server egasi yoqadi, qizilini hech kim. "Manbalar" sahifasi ham shu ro'yxatdan chiqadi.

**22. Tahlil savollardan iborat, har savol alohida modul.**
Avval bitta uzun sahifada hamma ko'rsatkich bor edi: sotuvchi qaysi biri o'ziga kerakligini bilmasdi. Endi u savolni tanlaydi. Modullarning kirishi va chiqishi bir xil, yangi savol qo'shilganda saralash, fayl, lug'at va saqlash o'zi ishlaydi ([tahlil.md](tahlil.md)).
Muqobil: tayyor tahlil dasturi ulash. U qulay jadval beradi, lekin sotuvchi nimani so'rashni o'zi bilishi kerak bo'lardi.

**23. Ko'rinish holati sahifa manzilida.**
Qidiruv, saralash va tanlov manzilda turadi. Shuning uchun havola yuborish, saqlash va yuklab olish bitta narsaga tayanadi: fayl ekranda ko'ringan jadvalning o'zi. Bazada faqat nom va manzil saqlanadi, manzil sayt ichidagi tahlil sahifasi ekani tekshiriladi.

**24. Excel faylini o'zimiz yozamiz.**
Kerak bo'lgani matn va raqam, formula va rang emas. Bir necha o'n qator kod kifoya qildi, kutubxona qo'shilmadi. Kataklar formula sifatida yozilmaydi, begona nom ichidagi "=" ishga tushmaydi.

**25. Namuna do'konda raqobatchilar haqiqiy.**
Avval hamma narsa o'ylab topilgan edi va mahsulot o'yinchoqdek ko'rinardi. Endi olti ochiq do'kondan 2026-yil 19-dekabrda o'qilgan narxlar turadi, har birining havolasi va vaqti bor (`data/demo/`). Sotuvchining narxi, tannarxi va savdosi namuna ekani har sahifada yozilgan. Kuzatuvda o'zgarish bo'lmasa, yo'q deymiz. Tarix qayerdan olinishi 32-qarorda.
Sinovlar uchun hamma holati bor o'ylab topilgan do'kon `tests/fixtures/` da qoldi, u saytga chiqmaydi.

**26. Bosh sahifa pul bilan boshlanadi, ishlar uchtadan oshmaydi.**
Birinchi gap zarar, qimmat turgan va ko'tarsa bo'ladigan tovarlardan qaysi birida ko'p pul turganini aytadi. Summa 30 kunlik savdodan chiqadi, savdo noma'lum bo'lsa summa yozilmaydi. Narxni tushirish tavsiyasi yonida avvalgi foyda uchun necha barobar ko'p sotish kerakligi turadi. U uch va undan ko'p bo'lsa, narx nusxalashga berilmaydi, tushirmagan ma'qul deyiladi. Bu qoida tavsiyaning o'zida, shuning uchun ro'yxat, jadval, tovar sahifasi va bot bir xil javob beradi. Sotuvchi raqobatchidan allaqachon arzon bo'lsa, yana tushirish tavsiya qilinmaydi.

**27. Tezkor qidiruv brauzerning o'z oynasida.**
Ctrl+K yoki tepadagi tugma ochadi, bo'lim, tovar, saqlangan jadval va savollarni nomi bilan topadi. `dialog` fokusni o'zi ushlaydi, shuning uchun kutubxona qo'shilmadi. Kodi birinchi ochilganda yuklanadi. Kuniga ko'p ochiladigan narsa bo'lgani uchun harakati yo'q. Bitta harfli tugmalar ishlatilmaydi: ular ovoz bilan boshqaradigan odamga xalaqit beradi.

**28. Uzum narxi ochiq sahifadan, qidiruvidan emas.**
Uzumning ichki qidiruvi begona dasturga rad javobi beradi. Undan o'zini Uzumning o'z sayti deb tanishtirib o'tish mumkin, lekin bu aldash va istalgan kuni to'xtaydi. O'rniga Uzum qidiruv tizimlari uchun o'zi e'lon qilgan tovar ro'yxati va sahifalari o'qiladi. Bu sekinroq, evaziga yashiradigan narsa yo'q va sahifadagi mashina uchun yozuv barqaror. Serverdan o'qib bo'lmasligi haqidagi avvalgi xulosa o'z kuchida: xorijdagi serverga javob kelmaydi, shuning uchun yig'ish oddiy internetdagi kompyuterda yuradi.

**29. Tushunarsiz yozilgan nomni til modeli aniqlaydi, narxni emas.**
Sotuvchi "ayfon 15 pro 256" yoki "самсунг а16" deb yozadi, do'kon sahifasida esa "Apple iPhone 15 Pro 256GB" turadi. Brendi va raqami tushunarli nomga model kerak emas, qolganini Groq aniqlaydi. Javob tekshirilmasdan olinmaydi: odam yozmagan raqam qo'shilsa, brend almashsa yoki tanish bo'lmasa, nom o'z holicha qoladi. Aniqlangan nom ekranda ko'rsatiladi. Groq'ga faqat nom ketadi, narx, do'kon va egasi yuborilmaydi. Har nom bir marta so'raladi, kalit bo'lmasa dastur avvalgidek ishlaydi.

**30. Yangi tovar navbat kutmaydi.**
Yig'uvchi to'liq yurishni to'rt soatda bir qiladi, lekin har 20 soniyada yangi nom bor-yo'qligiga qaraydi va faqat uni qidiradi. So'rovlar orasidagi oraliq va kunlik chegara o'zgarmaydi.

**31. Umumiy sahifa grafikdan boshlanadi, gapdan emas.**
Avval tepada uzun gap turardi va odam uni o'qimasdan o'tib ketardi. Endi foyda, savdo va sotuv soni kunma-kun chiziladi, yonida oldingi davrga nisbatan o'sish turadi. Ustun shu kunning o'zi, yashil chiziq 7 kunlik o'rtacha: bitta yaxshi yoki yomon kun yo'nalishni buzib ko'rsatmaydi. O'sish kunlik o'rtachadan olinadi, oldingi davrning kamida beshdan to'rt qismi o'qilmagan bo'lsa umuman yozilmaydi. 30 kunda 10 tadan kam sotilgan tovarda kichik chiziq chizilmaydi, chunki u tasodifni yo'nalish qilib ko'rsatardi.

**32. Namuna do'kon to'la va narxlari yangilanib turadi.**
Namunada 40 ta tovar va 163 ta haqiqiy taklif bor. Bazada shu sahifaning yangi narxi bo'lsa, namuna o'sha narxni va uning kunlik tarixini oladi, bo'lmasa dastur bilan kelgan narx o'z vaqti bilan qoladi. Raqobatchi narxining tarixi 2026-yil 19-dekabrdan yig'ila boshlagan, undan oldingisi o'ylab topilmaydi. Sotuvchining narxi, tannarxi va savdosi namuna, ekranda shunday yozilgan.

**33. Do'kon yaratish uchun ikkita maydon yetadi.**
Nom va narx yozilsa, tovar saqlanadi va bozordagi narxi qidirila boshlaydi. Toifa nomdan o'zi topiladi, odam uni almashtira oladi. Toifa topilmasa ham saqlash to'xtamaydi: foyda hisobi keyin so'raladi. Tannarx, market, yetkazish va qo'lda yoziladigan raqobatchilar ixtiyoriy.

**34. Saytga Telegram orqali kiriladi, parol yo'q.**
Do'konini botda ulagan odam saytni ochganda namunani ko'rardi: brauzer uni tanimasdi va kirish tugmasi ham yo'q edi. Endi tepada "Kirish" bor. Sahifada ikki xonali raqam chiqadi, odam botda uchta raqamdan o'shani tanlaydi va sahifa o'zi ochiladi. Begona yuborgan havolani bosgan odam raqamni bilmaydi, xato tanlansa so'rov bekor bo'ladi. So'rov 5 daqiqa yashaydi va bir marta ishlaydi.
Muqobil: Telegramning tayyor kirish tugmasi. U tashqi skript yuklaydi va telefon raqamini so'raydi.

**35. Sotilgan son kimniki bo'lsa, o'sha manbadan olinadi.**
O'z do'koningizda 30 kunlik, kunlik va jami sotuv Uzum kabinetidan aniq o'qiladi. Raqobatchida faqat uning sahifasida yozilgan buyurtma soni bor, u 10 tadan keyin quyi chegara. Ikkalasi bitta ustunga qo'shilmaydi va buyurtmadan kunlik sotuv taxmin qilinmaydi.

**36. Tannarx yozilmagan do'konda foyda emas, savdo ko'rsatiladi.**
Kalit bilan ulangan do'konda sotuv bor, tannarx esa ko'pincha yo'q. Sotuvning yarmidan ko'pi tannarxsiz bo'lsa, grafik savdodan boshlanadi, ro'yxatda eng ko'p sotilgani tepada turadi va nechta sotuv foydaga kirmagani yoziladi.

**37. Bitta do'kon bir vaqtda bir marta o'qiladi.**
Do'kon ulangan payt va daqiqalik navbat bitta eshikdan o'tadi. O'qilayotgan do'kon ikkinchi marta so'ralmaydi.

**38. Brendsiz tovar o'xshashlari bilan solishtiriladi.**
Sharf, paypoq yoki krossovkada model raqami yo'q, aynan shu tovarni topib bo'lmaydi. Ko'p sotuvchida tovarlarning hammasi shunday va tahlil bo'sh qolardi. Endi o'sha bo'limdagi o'xshash tovarlar olinadi, har joyda "o'xshashlari" deb yoziladi. Tavsiya narx qanday chiqishi 45-qarorda.

**39. Kabinetdagi shubhali xarid narxi hisobga kirmaydi.**
Uzum kabinetidagi xarid narxi ko'pincha tasodifiy son: sotuv narxidan baland yoki 1 so'm. Undan chiqqan "zarar" yolg'on bo'ladi. Bunday son ekranda ko'rsatiladi, sotuvchi tasdiqlasa yoki o'zi yozsa, hisob boshlanadi.

**40. Tannarx yozilmasa ham savdo ko'rinadi.**
Sotuvning yarmidan ko'pida tannarx bo'lmasa, "Savdo" bo'limi foydani emas, tushumni ko'rsatadi: qaysi tovardan kelyapti, jami qancha sotilgan, nechtasi qaytgan. Ishonchsiz tannarx bilan avval chiqqan "zarar" xabari bazada qoladi, lekin ko'rsatilmaydi va yuborilmaydi.

**41. Tovar va raqobatchi rasmi bilan yonma-yon turadi.**
Sotuvchi jadvaldagi songa emas, xaridor ko'radigan narsaga qarab o'ylaydi. Tovar sahifasida ikkala tovarning rasmi chetda, narxi, buyurtmasi, sharhi va rasm soni o'rtada turadi. Ro'yxatdan boshqa raqobatchi tanlanadi. Rasm Uzumning o'z manzilidan ko'rsatiladi, bizda nusxasi saqlanmaydi.

**42. Raqobatga tegishli hamma narsa bitta joyda.**
Avval u "Tahlil", "Raqobatchilar" va tovar sahifasiga bo'lingan edi. Endi "Raqobatchilar" uch qismdan iborat: o'xshash tovarlar, kuzatuvdagilar va do'konlar. "Tahlil"da savollar va savdo qoldi. Javobi yo'q va kam so'raladigan savollar yopiq turadi.

**43. Hali ishlamaydigan narsa bosh sahifada ko'rsatilmaydi.**
Marketlarga joylash rejasi jadvali olib tashlandi, o'rnida ishlaydigan solishtirish turibdi. Reja haqida savollar qismida bitta javob bor.

**44. Do'kon ulanmasa ham tovar hamma do'kondan qidiriladi.**
Odam faqat tovar nomini yozadi. Nomdan tovar turi aniqlanadi (o'z lug'atimiz, u bilmasa Groq) va ruscha so'z bilan ulangan hamma do'konning ro'yxatidan qidiriladi. Tur so'zi boshqa bo'lsa yoki tovar boshqa odamga mo'ljallangan bo'lsa, o'xshash hisoblanmaydi. Qidiruv uch daqiqalik bo'laklarda yuradi: yangi yozilgan tovar katta do'kon ortida kutib qolmaydi.

**45. Tavsiya narx bozordagi o'rindan chiqadi.**
Avval tavsiya uchun raqobatchini qo'lda tanlash shart edi. Endi kamida 4 ta o'xshash tovar topilsa, ularning narx oralig'i va tovarning reytingi, sharhi, buyurtmasi, rasmi, turlari hamda qoldig'i bo'yicha narx chiqadi. Har omil necha so'm qo'shgani yozib qo'yiladi. Og'irliklarni o'zimiz tanlaganmiz, ular `docs/hisob.md` da. Kuzatuvdagi raqobatchi bo'lsa, u birinchi asos bo'lib qoladi.

**46. Tannarx yozilmagan tovarga ham bozor narxi aytiladi.**
Yonida zarar chegarasi tekshirilmagani yoziladi. Tannarx yozilgach, tavsiya eng past narxdan tushmaydi.

**47. Modeli aniq tovar faqat o'z modeli bilan solishtiriladi.**
Telefon, quloqchin, televizor kabi tovarda boshqa modelning narxi o'lchov emas. Shu modelning 4 ta taklifi topilmasa, bozor narxi aytilmaydi.

**48. Sotuvdan olingan sahifa saytning buzilgani emas.**
Do'kon eski tovarni sotuvdan oladi, sahifasini esa ro'yxatda qoldiradi. Bunday sahifada nom bor, narx yo'q. U "mos emas" deb yozib qo'yiladi va qayta ochilmaydi. Narxi ma'lum sahifalarda taklif ketma-ket besh marta yo'qolsa, sayt shakli o'zgargan deb olinadi va manba to'xtaydi.

**49. Ko'p buyurtma arzonlik natijasi bo'lishi mumkin.**
Haqiqiy do'konda bozordan ikki baravar arzon tovarga, buyurtmasi ko'p deb, bozordan ham qimmat narx chiqqan edi. Endi bozordan arzon tovarda ko'p buyurtma, sharh va haftalik xaridor narxni ko'tarmaydi, ekranda shunday yoziladi. Tannarxsiz tovarda ham kunlik 15 foiz chegarasi ishlaydi.

**50. Narxga faqat o'lchangan omil qo'shiladi.**
45 va 49-qarorlardagi og'irliklarni o'zimiz tanlagan edik. Bozorda o'lchaganda ular tasdiqlanmadi: buyurtmasi, sharhi, rasmi va turi ko'p tovar qimmat emas, arzonroq ekan. Faqat reyting narx bilan birga yuradi. Endi asos o'xshash tovarlarning oddiy o'rtasi, unga faqat reyting qo'shiladi. Sonlari `docs/hisob.md` da, qayta o'lchash `npm run omil`.

**51. O'xshash tovarga shubha bo'lsa, u olinmaydi.**
Ishlab turgan do'konda 763 ta juftlikni birma-bir ko'rdik: 124 tasi boshqa tovar edi. Ayollar sumkasiga asbob sumkasi, kiprik patchiga tarmoq kabeli tushib qolgan. Endi turi, kim uchunligi va nima uchunligi mos kelishi shart. Yangi tasodifiy namunada 200 tadan 190 tasi to'g'ri chiqdi. Ba'zi tovarda o'xshashlar kamaydi, 4 tadan kam qolsa narx aytilmaydi.

**52. Narx yonida manbasi turadi.**
Qaysi do'kondan nechta tovar olingani, har birining narxi, sanasi va havolasi ochiladi. Qidirilib, o'xshashi chiqmagan do'konlar ham yoziladi. O'lchanmagan xarajat (reklama, qaytish, yetkazish) foydaning yonida "taxminiy" deb nomi bilan turadi. Sozlamada o'z soningizni yozsangiz, bu belgi yo'qoladi.

## Tezlik

2026-12-19, ishlab chiqish kompyuterida, yig'ilgan (production) holatda o'lchangan.

| Nima | Maqsad | O'lchandi |
| --- | --- | --- |
| Botda `/calc` javobini tayyorlash | 200 ms | 200 ms dan tez, testda qat'iy chegara |
| Sahifani serverda tayyorlash | | o'rtacha 4 dan 5 ms gacha |
| Toifa qidiruvi | | 2 ms |
| Telefonda asosiy matn chiqishi (4G, 4 barobar sekin protsessor) | 2,5 s | 0,55 s |
| Sahifa siljishi (CLS) | 0,1 | 0,02 dan kam |
| Narx chizig'ini surish, kadr | 16,7 ms | o'rtacha 16,6, eng sekini 25 ms |
| Yuklanadigan hajm | | 227 dan 243 KB gacha |

Telegram serverigacha bo'lgan yo'l bu o'lchovga kirmagan.
