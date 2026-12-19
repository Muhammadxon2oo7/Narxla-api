# Narxlar qayerdan olinadi

Dasturda uch xil narx bor. Shu ma'lumotning sotuvchi uchun yozilgani saytda ham turadi: `/manbalar`.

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

- **Uzum:** sotuvchilar uchun ochilgan rasmiy API. Uchta o'qish manzili: do'konlar, tovarlar, sotuvlar. Yozish yo'li yopiq ([xavfsizlik](xavfsizlik.md)).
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

## Komissiya, yetkazish, soliq

Ochiq tariflar, sanasi va havolasi bilan: [hisob.md](hisob.md#manbalar).

## Ko'rib chiqilgan, lekin ishlatilmagan

| Manba | Nega yo'q |
| --- | --- |
| data.egov.uz dagi narx to'plamlari | Anchadan beri yangilanmagan |
| Kassa cheklari bo'yicha ochiq xizmat | 2022-yil oktabrda to'xtagan |
| Do'konlarni robot bilan aylanib chiqish | Saytlar buni cheklaydi. Himoyani chetlab o'tmaymiz |
| Begona do'konning sotuv soni | Rasmiy manbasi yo'q. Taxminni fakt qilib ko'rsatmaymiz |
