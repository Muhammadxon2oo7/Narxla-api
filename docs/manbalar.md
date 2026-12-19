# Narxlar qayerdan olinadi

Dasturda to'rt xil narx bor: do'konlarda topilgani, siz kuzatadigan raqobatchiniki, o'zingizniki va ochiq davlat ma'lumoti. Shu ma'lumotning sotuvchi uchun yozilgani saytda ham turadi: `/manbalar`.

Har manbaning huquqiy holati bitta joyda: [registry.ts](../src/sources/registry.ts). Sahifa ham, yig'uvchi ham o'sha ro'yxatdan o'qiydi, shuning uchun hujjat bilan kod farq qilib qolmaydi.

| Rang | Ma'nosi | Kod nima qiladi |
| --- | --- | --- |
| Yashil | Shartlari o'qilgan, avtomatik o'qishni taqiqlovchi band topilmagan yoki ochiq litsenziya bor | Yoqilgan |
| Sariq | Shart noaniq yoki o'qib bo'lmadi | O'chiq. Faqat server egasi `SOURCES_ON` ga yozsa ishlaydi |
| Qizil | Taqiq bor, sayt to'sgan yoki yopilgan | Ulagich yozilmagan, sozlama ham yoqmaydi |

Rang dastur mualliflarining bahosi, yuridik xulosa emas. Yurist tasdiqlashi kerak.

## Do'konlarda topilgan narx

Yig'uvchi alohida jarayon: `npm run yigish`. U o'n bitta manbani o'qiydi: Uzum Market, Asaxiy, Olcha, MediaPark, Alif Shop, OpenShop, Brandstore, Radius, CreditAsia, Maxcom va GoPharm (dorixona).

1. Haftada bir marta do'kon qidiruv tizimlari uchun chiqargan sayt xaritasi o'qiladi. Undan faqat manzillar olinadi.
2. Tovar nomi shu manzillar ichidan qidiriladi. Bitta tovar uchun bitta do'konda ko'pi bilan uchta sahifa ochiladi.
3. Sahifadagi schema.org yozuvidan nom, narx va bor-yo'qligi olinadi. Narx sahifaning ko'rinadigan matnida ham topilsa, "tasdiqlangan" deb belgilanadi.
4. Topilgan narx kuniga bir marta qayta o'qiladi. O'zgarmagan sahifani sayt qayta yubormaydi (`If-None-Match`, `If-Modified-Since`).

### Uzum Market

Manba sariq: foydalanish shartlarida avtomatik o'qish haqida aniq gap yo'q. Yoqish qarorini egasi 2026-12-19 da bergan, sahifada ham shunday yozilgan. O'qiladigani faqat Uzumning o'zi ochiq e'lon qilgani:

1. Sayt xaritasidagi tovar manzillari, haftada bir marta. Bitta tovarning turlari bitta sahifa hisoblanadi.
2. Nomi mos kelgan tovar sahifasi, kuniga bir martadan ko'p emas. Sahifada hamma turi, narxi, sotuvchisi, sotuvda borligi va sharhlar soni bor, har turi alohida saqlanadi.
3. O'sha sahifada xaridorga ko'rinadigan talab: jami buyurtma, shu hafta olganlar soni va reyting. Uzum 10 tadan keyin aniq son yozmaydi: "900+" kamida 900 deb saqlanadi va ekranda ham "900+" bo'lib turadi. Haftalik son hamma tovarda yo'q, yozilmagani nol emas, noma'lum. Sonlar kunma-kun ham yoziladi.

Sayt sahifani ko'rsatishdan oldin har mehmonga cookie beradi. U faqat shu yurishda xotirada turadi, bazaga yozilmaydi. Akkaunt, token va kirish talab qilinmaydi, yig'uvchi o'zini o'z nomi bilan tanishtiradi.

Olinadigan narx sotuvchi qo'ygan oddiy narx. Uzum o'z kartasi yoki aksiyasi uchun beradigan qo'shimcha chegirma ekranda pastroq narx ko'rsatishi mumkin.

O'z do'koningizdagi tovar raqobatchi bo'lib chiqmaydi. Ikki sotuvchi ikki raqobatchi sanaladi. Qo'lda qo'shilgan Uzum raqobatchisining narxi ham shu yo'l bilan yangilanadi.

#### O'z sahifangiz va o'xshash tovarlar

Uzum do'koni kalit bilan ulangan bo'lsa, tovar raqami bo'yicha uning ochiq sahifasi ham topiladi. Navbatda faqat raqam turadi, egasi kimligi yozilmaydi.

- O'z sahifasi kuniga bir marta o'qiladi: buyurtma soni, shu haftadagi xaridor, reyting, sharh, rasmlar soni va turlar. Birinchi rasmning manzili ham yoziladi, faylning o'zi ko'chirilmaydi: ekranda rasm Uzumning o'z serveridan ochiladi.
- O'xshashlari sayt xaritasidan qidiriladi. Bo'limi bir xil bo'lishi va nomida tur so'zi mos kelishi kerak. Kim uchun ekani (ayol, erkak, bola) yoki nima uchun ekani (poyabzal, noutbuk) boshqa bo'lsa, olinmaydi. Qoidalar `src/collect/peers.ts` da.
- Bitta tovarga kuniga ko'pi bilan 6 ta yangi sahifa ochiladi, 12 ta o'xshash yetadi. Topilganlari uch kunda bir yangilanadi.
- Uzum birinchi buyurtmagacha sonni ham, sharhni ham yozmaydi. Sahifa to'liq o'qilgan va ikkalasi ham bo'lmasa, buyurtma nol deb olinadi.
- O'xshash tovar "aynan shu tovar" emas: tavsiya narxga kirmaydi va ekranda shunday yozilgan.

### Sayt serverga javob bermasa

Uzum, Asaxiy, Olcha va MediaPark xorijdagi serverga javob bermaydi, oddiy internetda esa ochiladi. Bunday manbani egasining kompyuteri o'qiydi: o'sha dastur, o'sha qoidalar. Serverdan tovar nomlari, raqobatchi havolalari va Uzumdagi tovar raqamlari olinadi, serverga faqat topilgani qaytadi.

```
yigish -- navbat            serverda: qidiriladigan nomlar va havolalar
yigish -- navbat-ol         kompyuterda: shu ro'yxatni oladi
yigish -- bir uzum,asaxiy   kompyuterda: bir marta yuradi
yigish -- tez uzum,asaxiy   kompyuterda: faqat yangi qo'shilgan tovarlar
yigish -- topilgan uzum     kompyuterda: topilgan narxlar
yigish -- topilgan-ol       serverda: ularni yozadi
```

Serverda `COLLECT_ELSEWHERE=uzum,asaxiy,olcha,mediapark,maxcom` yoziladi: yig'uvchi bu saytlarga o'zi so'rov yubormaydi.

### Ko'rib chiqilgan, lekin ulanmagani

| Sayt | Sababi |
| --- | --- |
| OLX, Birbir, Wildberries | So'rovni rad etadi (403, 498) |
| Texnopark | Sayt qoidasi hamma dasturga yopiq |
| Texnomart | Manzilida tovar nomi yo'q |
| Terra Pro | Kiyim nomi umumiy ("Брюки"), aynan shu tovarni topib bo'lmaydi |
| Apteka.uz | Mashina yozuvida narx yo'q |
| Korzinka, Makro, Ishonch | Saytida tovar sahifasi yo'q |

Qoidalar, hammasi testda:

- Faqat GET. Kalit va kirish belgisi yuborilmaydi. Cookie faqat Uzumda, sayt har mehmonga beradigani. Ro'yxatda yo'q manzilga so'rov chiqmaydi, yo'naltirilsa ham.
- `robots.txt` har ishga tushishda o'qiladi. U ochilmasa, hamma narsa yopiq deb olinadi.
- Bitta do'konga so'rovlar orasi kamida 3 soniya, kunlik chegara bor.
- Sayt 401, 403, 429 yoki odamligini tekshirish sahifasini qaytarsa, manba to'xtaydi. Boshqa yo'l qidirilmaydi, uni faqat odam qayta yoqadi.
- Ketma-ket beshta sahifa kutilgan shaklda bo'lmasa ham to'xtaydi: sayt tuzilishi o'zgargan.
- Yig'uvchida asosiy baza, sirlar va foydalanuvchilar yo'q. Unga faqat tovar nomlari va sotuvchi o'zi bergan havolalar o'tadi, kimniki ekani yozilmaydi.

| Nima | Qayerda |
| --- | --- |
| Bitta manbani o'chirish | `SOURCES_OFF=olcha` |
| Hammasini to'xtatish | `docker compose stop yiguvchi` |
| Holatini ko'rish | `npm run yigish -- holat` |
| To'xtagan manbani qayta yoqish | `npm run yigish -- yoq olcha` |

### Nomi har xil yozilsa

Nomda tanish brend va raqam bo'lsa, o'zi yetarli. Aks holda (masalan "ayfon 15 pro 256") nom Groq xizmatida aniqlanadi va ikkala nom bilan qidiriladi. Kalit `GROQ_API_KEY` da, bo'sh bo'lsa bu qism o'chiq. Bitta so'rovda 12 tagacha nom, kuniga 90 tagacha so'rov. Model nomni tushunadi, topilgan sahifa aynan shu tovar ekanini esa baribir pastdagi qoida hal qiladi.

### Aynan shu tovarmi

Do'kondagi nom sotuvchi yozgan nomga aynan to'g'ri kelmaydi. Qoida 0 dan 100 gacha ball beradi ([same.ts](../src/core/same.ts)): 80 va undan yuqorisi "aynan shu", 60 dan 79 gacha "o'xshash". Hisobga faqat birinchisi kiradi. "Aynan shu" deyish uchun model belgisi mos kelishi shart, umumiy nom ("ayollar ko'ylagi") hech qachon unga yetmaydi.

| O'lchov, 2026-12-19 | Juftlar | "Aynan shu" to'g'ri chiqqani | Bir xil juftlarning topilgani |
| --- | --- | --- | --- |
| Birinchi ko'r sinov: qoida bu juftlarni ko'rmagan | 124 | 92,9% | 83,2% |
| Ikkinchi ko'r sinov, birinchisidagi xatolar tuzatilgach | 138 | 89,3% | 94,3% |
| Hamma xato tuzatilgach, hamma to'plam birga | 600 | 100% | 98% |

Oxirgi qator qoidani aynan shu juftlarga qarab tuzatgandan keyin olingan, shuning uchun unga tayanmang. Yangi tovarda kutiladigan natija ko'r sinovlarniki: 100 tadan 90 tasi atrofida. Ikkinchi sinovda nomzodlar qoidadan mustaqil tanlangan. Sahifasi umuman ochilmagan tovarlar bu foizlarga kirmaydi, noaniq juftlar chiqarib tashlangan. Belgini bitta tekshiruvchi qo'ygan, ikkinchi odam tekshirmagan.

Oltin to'plam: [juftlar.json](../tests/gold/juftlar.json). Aniqlik 98 foizdan tushsa, test yiqiladi.

## Raqobatchi narxi

Kimni kuzatishni sotuvchi aytadi. Narx to'rt yo'l bilan keladi: kengaytma (ikki xil ishlaydi), havola, jadval va ma'lumot xizmati.

| Yo'l | Qanday | Avtomatikmi |
| --- | --- | --- |
| Brauzer kengaytmasi, Uzum | Odam tovar sahifasini ochadi, kuzatuvdagi tovar narxi sahifadagi schema.org yozuvidan olinadi | Sahifa ochilganda o'zi |
| Brauzer kengaytmasi, boshqa do'kon | Odam sahifada Narxla belgisini bosadi. schema.org, `product:price` meta teglari yoki `itemprop` o'qiladi | Bir bosish |
| Havola | Saytda yoki botda havola va narx yoziladi | Qo'lda |
| Jadval | Hamma tovar va raqobatchilar bitta faylda yuklab olinadi, to'ldirib qaytariladi | Qo'lda, birdaniga ko'p |
| Ma'lumot xizmati | Shartnoma va kalit bo'lsa, kuniga bir marta so'raladi | Ha, odatda o'chiq |

Kengaytma qoidalari:

- Boshqa saytlarga doimiy ruxsat so'ramaydi. `activeTab` faqat belgi bosilgan paytda va faqat ochiq turgan varaqqa yetadi.
- Narx so'mda ekani yozilgan bo'lsagina olinadi. Boshqa valyuta, bir nechta tovar yoki shubhali son bo'lsa, narx bo'sh qoladi va odam o'zi yozadi. Bunda manba ham "siz yozgan" deb saqlanadi.
- Kuzatuvda yo'q sahifa haqida serverga hech narsa ketmaydi.

3 kundan eski narxga qarab tavsiya berilmaydi. Eski jadval qayta yuklansa, narxi o'zgarmagan qatorning sanasi yangilanmaydi.

## O'z narxi

- **Uzum:** sotuvchilar uchun ochilgan rasmiy API. U faqat o'z do'koningizni ko'rsatadi, boshqa sotuvchi narxini bermaydi. Uchta o'qish manzili: do'konlar, tovarlar, sotuvlar. Yozish yo'li yopiq ([xavfsizlik](xavfsizlik.md)).
- **Boshqa marketlar:** Excel yoki CSV jadval.

## Bozor narxi: ochiq davlat ma'lumoti

Manba: O'zbekiston Statistika qo'mitasi, [siat.stat.uz](https://siat.stat.uz), litsenziya [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

| Ko'rsatkich | Raqami | Nima beradi | Olingan qismi |
| --- | --- | --- | --- |
| Tovar va xizmatlar bo'yicha iste'mol narxlari indeksi | 4585 | Narx o'tgan oyga nisbatan necha foiz o'zgargani | 440 ta kod, 24 oy |
| Savdo do'konlaridagi o'rtacha narxlar | 1329 | So'mdagi o'rtacha narx | 41 ta mahsulot, 24 oy |

Dastur bilan kelgan nusxa 2026-12-19 da olingan, oxirgi oy 2026-yil noyabr. Server kuniga bir marta manba yangilangan-yangilanmaganini so'raydi, jadvalni esa faqat yangilangan bo'lsa yuklaydi.

**Qanday ishlatiladi.** Uzumning 5 186 toifasidan 668 tasi nomi aniq mos kelgan tovar turiga bog'langan ([map.ts](../src/market/map.ts)). Mos turi bo'lmasa, umumiy nooziq-ovqat yoki oziq-ovqat o'zgarishi ko'rsatiladi va shunday ekani yoziladi.

**12 oylik o'zgarish** 12 ta oylik indeksning ko'paytmasi, 0,1 foizgacha yaxlitlanadi. Bitta oyi yo'q bo'lsa, hisoblanmaydi.

**Tavsiya narxga kirmaydi.** Indeks bir oy kechikib chiqadi va mamlakat bo'yicha o'rtacha, aniq bir tovarning narxi emas. U faqat fon: raqobatchi va xarajat muhimroq.

**Manba yiqilsa.** Javob shakli tekshiriladi, qiymat chegarasi bor. Xato bo'lsa, oldingi nusxa qoladi, ekranda o'sha nusxaning oyi yozilgan turadi.

## Valyuta kursi

Markaziy bank, [cbu.uz](https://cbu.uz/ru/arkhiv-kursov-valyut/veb-masteram/). Ishlab chiquvchilar uchun ochilgan manzil, kuniga bir marta so'raladi. Oxirgi 13 oy boshidagi kurslar saqlanadi.

## Komissiya, yetkazish, soliq

Ochiq tariflar, sanasi va havolasi bilan: [hisob.md](hisob.md#manbalar).

## Ko'rib chiqilgan, lekin ishlatilmagan

| Manba | Nega yo'q |
| --- | --- |
| data.egov.uz dagi narx to'plamlari | Anchadan beri yangilanmagan |
| Kassa cheklari bo'yicha ochiq xizmat | 2022-yil oktabrda to'xtagan |
| OLX, Wildberries, Glotr sahifalarini avtomatik o'qish | Shartlari taqiqlaydi yoki sayt to'sadi. Himoyani chetlab o'tmaymiz. Har birining sababi reestrda |
| Uzumning qidiruvi va ichki manzillari | `robots.txt` da yopiq, begona dasturga rad javobi qaytaradi. O'zimizni Uzumning o'z sayti deb ko'rsatmaymiz |
| narxtahlil.uz | Shartlari avtomatik o'qishni taqiqlaydi |
| narx.stat.uz ichki manzili | `robots.txt` yopgan. Qo'mitadan yozma ruxsat so'rash kerak |
| Begona do'konning sotuv soni | Rasmiy manbasi yo'q. Taxminni fakt qilib ko'rsatmaymiz |
