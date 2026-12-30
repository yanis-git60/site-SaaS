"""Graine et cas imposés. Aucun chemin d'entrée utilisateur."""

from pathlib import Path
import tempfile
import json
import random
import csv
from decimal import Decimal
from checks import reconcile
from inputs import KEY, cents
from workbook import ROOT, source, save, report

OUT = ROOT / "exemples"
CSV = "fournisseur.csv"
XLSX = "prefacturation.xlsx"
REPORT = "controle-novembre-2026.xlsx"
PUBLIC = (CSV, XLSX, REPORT)
CONFIG = "correspondance.json"


def fr(n):
    return f"{Decimal(n) / 100:.2f}".replace(".", ",")


def sample():
    conf = json.loads((ROOT / "scripts/mapping.json").read_text())
    rng = random.Random(202611)
    suppliers = []
    sales = []

    def add(i, account, offer, qty, cost, price, start=1, end=30):
        if i == 1:
            start, end = 1, 30
        ref = f"AB-{420 + i:05}" if i != 65 else ""
        common = [f"CL-{account:04}", ref, offer, "11/2026"]
        period = [f"{start:02}/11/2026", f"{end:02}/11/2026"]

        def amount(count, rate):
            return cents(Decimal(count * rate * (end - start + 1)) / 3000)

        suppliers.append([f"F-{i:05}", *common, *period, qty, fr(amount(qty, cost))])
        if i in (63, 65):
            return
        conf["terms"].append(dict(zip(KEY, common), monthly=fr(price), rule="calendar"))
        units = 10 if i == 61 else qty
        total = (price if i == 62 else amount(units, price)) / 100
        if i == 1:
            total -= 2  # Prix prévu inférieur au tarif convenu.
        for _ in range(2 if i == 64 else 1):
            sales.append([f"V-{len(sales) + 1:05}", *common, *period, units, total])

    for i in range(1, 61):
        offer, cost, price = rng.choice(
            [
                ("Bureau Équipe", 1320, 1850),
                ("Sauvegarde Pro", 4200, 6000),
                ("Accès distant", 730, 1190),
                ("Courrier Plus", 480, 790),
            ]
        )
        add(
            i,
            rng.randrange(1, 17),
            offer,
            rng.randrange(1, 48),
            cost,
            price,
            rng.choice([1, 1, 1, 5, 8, 15]),
            rng.choice([25, 30, 30, 30]),
        )
    add(61, 17, "Bureau Équipe", 12, 1320, 1850)
    add(62, 8, "Sauvegarde Pro", 1, 4200, 6000, 10)
    add(63, 12, "Accès distant", 4, 730, None)
    add(64, 21, "Courrier Plus", 6, 480, 790)
    add(65, 9, "Bureau Équipe", 3, 1320, None)
    return conf, suppliers, sales


def generate(folder=OUT):
    folder.mkdir(exist_ok=True, parents=True)
    for name in (*PUBLIC, CONFIG, "demo.json"):
        if (folder / name).is_symlink():
            raise ValueError("Lien symbolique refusé")
    conf, suppliers, sales = sample()
    (folder / CONFIG).write_text(json.dumps(conf, ensure_ascii=False, indent=2) + "\n")
    with (folder / CSV).open("w", newline="", encoding="utf-8-sig") as f:
        csv.writer(f, delimiter=";").writerows(
            [list(conf["supplier"].values()), *suppliers]
        )

    def run(where):
        save(where / XLSX, source(list(conf["sales"].values()), sales), "ventes")
        return reconcile(folder / CSV, where / XLSX, folder / CONFIG)

    initial = run(folder)
    save(folder / REPORT, report(initial, True), "controle")
    # Recalcul intégral depuis une nouvelle copie de la préfacturation.
    with tempfile.TemporaryDirectory(dir=folder) as temp:
        main = initial["cases"][60]
        sales[60][-2:] = [main["supplier"][0]["qty"], main["expected"] / 100]
        corrected = run(Path(temp))
    if list(initial["counts"].values()) != [65, 64, 64, 59, 5, 1] or list(
        corrected["counts"].values()
    ) != [65, 64, 64, 60, 4, 1]:
        raise ValueError("Jeu de référence invalide")
    if [d["delta"] for d in initial["cases"][60:]] != [3700, -1800, None, None]:
        raise ValueError("Montants invalides")
    assert [d for d in initial["cases"] if d != main] == [
        d for d in corrected["cases"] if d["number"] != main["number"]
    ]
    initial["simulation"] = dict(
        counts=corrected["counts"], case=corrected["cases"][60]
    )
    (folder / "demo.json").write_text(
        json.dumps(initial, ensure_ascii=False, indent=2) + "\n"
    )
    return initial


if __name__ == "__main__":
    print(generate()["counts"])
