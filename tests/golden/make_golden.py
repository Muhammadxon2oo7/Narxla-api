"""Mustaqil hisob: src/core dagi kodga qaramasdan, jo'natilgan 1000 ta tovarni bittalab sanab chiqadi.

Formula emas, oddiy buxgalteriya: nechta sotildi, nechta qaytdi, kim qancha oldi.
Ishga tushirish: python3 tests/golden/make_golden.py
"""
import json, math, pathlib
from fractions import Fraction as F

BASE = dict(cost=50000, commission=2550, logistics=6000, ads=500, tax=100, returns=0, returnCost=0,
            unsellable=0, payoutFee=0, other=0, capitalMonthly=0, capitalDays=0)

def per_sale(i, price):
    shipped = F(10_000)
    back = shipped * F(i["returns"], 10_000)
    sold = shipped - back
    revenue = sold * price
    uzum_takes = revenue * F(i["commission"], 10_000) + sold * i["logistics"]
    on_balance = revenue - uzum_takes
    cash = on_balance - on_balance * F(i["payoutFee"], 10_000)
    cash -= revenue * F(i["ads"], 10_000)
    cash -= revenue * F(i["tax"], 10_000)
    cash -= sold * i["cost"] + sold * i["other"]
    cash -= back * i["returnCost"] + back * F(i["unsellable"], 10_000) * i["cost"]
    cash -= sold * i["cost"] * F(i["capitalMonthly"], 10_000) * F(i["capitalDays"], 30)
    return cash / sold

def lowest(i, margin=F(0), top=999_999_000):
    """Narxlarni 100 so'mdan ko'tarib, birinchi mosini topadi."""
    ok = lambda p: per_sale(i, p) >= margin * p
    if not ok(top): return None
    lo, hi = 0, top // 100
    while lo < hi:
        mid = (lo + hi) // 2
        if ok(mid * 100): hi = mid
        else: lo = mid + 1
    return lo * 100

cases = [
    ("ko'ylak, 25,5% komissiya, YaTT 1%", {}, 116100),
    ("xuddi shu ko'ylak, MChJ 4%", dict(tax=400), 123800),
    ("shapka, 30% komissiya", dict(cost=18000, commission=3000, logistics=5250), 45000),
    ("termos, 25%, 100 tadan 8 tasi qaytadi", dict(cost=62000, commission=2500, returns=800, returnCost=6000), 139000),
    ("telefon, 7%, reklamasiz", dict(cost=2_300_000, commission=700, logistics=5500, ads=0), 2_790_000),
    ("pul har kuni yechiladi, 1,5%", dict(payoutFee=150), 116100),
    ("shoshilinch yechish 2,5% va qadoq 1 200", dict(payoutFee=250, other=1200), 119900),
    ("qaytganning 30 foizi yaroqsiz", dict(returns=1500, returnCost=6000, unsellable=3000), 129900),
    ("qarzga olingan tovar, oyiga 3%, 45 kun", dict(capitalMonthly=300, capitalDays=45), 120000),
    ("o'lchami kiritilmagan tovar, 50 000 yetkazish", dict(logistics=50000), 116100),
    ("eng past komissiya 1%", dict(commission=100), 79000),
    ("foizlar yig'indisi 100% dan oshadi", dict(commission=3500, ads=6500), 100000),
    ("hammasi birga", dict(cost=83700, commission=2150, logistics=7250, ads=700, tax=400, returns=1100,
                            returnCost=4300, unsellable=1500, payoutFee=100, other=900, capitalMonthly=250, capitalDays=37), 189900),
]
out = []
for name, change, price in cases:
    i = {**BASE, **change}
    p = per_sale(i, price)
    out.append(dict(name=name, inputs=i, price=price, profit=math.floor(p), floor=lowest(i), forMargin20=lowest(i, F(1, 5))))
path = pathlib.Path(__file__).with_name("golden.json")
path.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
for o in out: print(o["name"], "|", o["price"], o["profit"], "|", o["floor"], o["forMargin20"])
