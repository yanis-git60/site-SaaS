import sys
import json
import unittest
from pathlib import Path
import tempfile
import subprocess
from decimal import Decimal
from zipfile import ZipFile
from openpyxl import load_workbook

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from generate import generate, CSV, XLSX, REPORT, CONFIG, ROOT
from checks import reconcile, assess
from inputs import number, normal, cents, Missing, mapping, read
from workbook import report, save
from reconcile_exports import private


class Controle(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.folder = Path(cls.tmp.name)
        cls.data = generate(cls.folder)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def setUp(self):
        self.r = json.loads(json.dumps(self.data))
        self.main, self.partial, self.absent, self.double = self.r["cases"][-4:]

    def test_trace(self):
        self.assertEqual(
            self.r["counts"],
            dict(supplier=65, sales=64, total=64, ok=59, review=5, rejected=1),
        )
        for side, n in [("supplier", 65), ("sales", 64)]:
            seq = [r["line"] for d in self.r["cases"] for r in d[side]]
            seq.extend(r["line"] for r in self.r["rejects"] if r["side"] == side)
            self.assertEqual(sorted(seq), list(range(2, n + 2)))

    def test_ref(self):
        d = self.main
        self.assertEqual(
            (d["account"], d["ref"], d["price"], d["delta"]),
            ("CL-0017", "AB-00481", 1850, 3700),
        )
        self.assertEqual(d["sales"][0]["amount"], 18500)
        self.assertEqual(d["supplier"][0]["amount"], 15840)
        self.assertEqual(d["formula"], "(12 − 10) × 18,50 € = 37,00 € HT")
        self.assertTrue(all(d["kind"] == "ok" for d in self.r["cases"][1:60]))
        self.assertEqual(self.r["cases"][0]["kind"], "amount")

    def test_prorata(self):
        d = self.partial
        self.assertEqual(
            (d["active"], d["days"], d["expected"], d["delta"]), (21, 30, 4200, -1800)
        )

    def test_missing(self):
        self.assertEqual(self.absent["kind"], "missing")
        self.assertIsNone(self.absent["delta"])
        self.assertEqual(self.r["rejects"][0]["reason"], "Abonnement manquant")
        assess(self.main, None)
        self.assertEqual(self.main["direction"], "À confirmer")
        self.assertIsNone(self.main["expected"])

    def test_double(self):
        d = self.double
        self.assertEqual(len(set(x["id"] for x in d["sales"])), 2)
        d["supplier"] *= 3
        assess(d, 100)
        self.assertEqual(d["kind"], "duplicate")
        self.assertIsNone(d["delta"])

    def test_dates(self):
        self.main["sales"][0]["start"] = "02/11/2026"
        assess(self.main, 1850)
        self.assertEqual(self.main["kind"], "dates")
        with self.assertRaises(ValueError):
            normal("start", "31/11/2026")

    def test_amount(self):
        self.main["sales"][0]["qty"] = 12
        assess(self.main, 1850)
        self.assertEqual(self.main["kind"], "amount")

    def test_simulation(self):
        d = self.r["simulation"]
        self.assertEqual(
            d["counts"],
            dict(supplier=65, sales=64, total=64, ok=60, review=4, rejected=1),
        )
        self.assertEqual(d["case"]["delta"], 0)
        self.assertEqual(d["case"]["sales"][0]["amount"], 22200)
        self.assertEqual(d["case"]["kind"], "ok")

    def test_formats(self):
        self.assertEqual(number("1\u202f352,40\xa0€"), Decimal("1352.40"))
        self.assertEqual(cents(number("0,005")), 1)
        self.assertEqual(normal("ref", " 0008 "), "0008")
        for v in [None, "N/A", ""]:
            with self.assertRaises(Missing):
                normal("ref", v)
        for k, v in [
            ("qty", "1,5"),
            ("amount", "1,2.1"),
            ("amount", "12 34"),
            ("ref", 8),
        ]:
            with self.assertRaises(ValueError):
                normal(k, v)

    def test_invalid(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "vide.csv"
            p.write_text("a;b;c\n")
            with self.assertRaises(ValueError):
                reconcile(p, self.folder / XLSX, self.folder / CONFIG)
            q = p.with_suffix(".xlsx")
            q.write_bytes(b"pas un classeur")
            with self.assertRaises(Exception):
                reconcile(self.folder / CSV, q, self.folder / CONFIG)

    def test_safety(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "test.xlsx"
            self.main["ref"] = "=1+2"
            self.main["account"] = "@SUM(1)"
            save(p, report(self.r, False), "controle")
            wb = load_workbook(p)
            self.assertEqual(wb["Écarts"]["B5"].data_type, "s")
            self.assertEqual(wb["Écarts"]["C5"].data_type, "s")
            self.assertFalse(
                any(
                    c.data_type == "f"
                    for ws in wb.worksheets[1:]
                    for row in ws
                    for c in row
                )
            )
            wb.close()
            # Une formule en entrée rend la ligne entière incertaine.
            with ZipFile(self.folder / XLSX) as src, ZipFile(p, "w") as dst:
                for n in src.namelist():
                    b = src.read(n)
                    if n.endswith("sheet1.xml"):
                        b = b.replace(b"<v>10</v>", b"<f>5+5</f><v>10</v>")
                    dst.writestr(n, b)
            conf, _ = mapping(self.folder / CONFIG)
            self.assertIn(
                "Formule", list(read(p, "sales", conf["sales"]))[60]["reason"]
            )

    def test_no_fuzzy(self):
        p = self.folder / "test.csv"
        p.write_text(
            (self.folder / CSV)
            .read_text()
            .replace("AB-00481", "AB-0048I")
            .replace(";12;158,40", ";1,5;158,40")
        )
        r = reconcile(p, self.folder / XLSX, self.folder / CONFIG)
        self.assertTrue(any("incertain" in x["reason"] for x in r["rejects"]))
        p.write_text((self.folder / CSV).read_text().replace("AB-00481", "AB-0048I"))
        r = reconcile(p, self.folder / XLSX, self.folder / CONFIG)
        self.assertEqual(r["counts"]["total"], 65)
        self.assertEqual(sum(d["kind"] == "missing" for d in r["cases"]), 3)

    def test_private_cli(self):
        with self.assertRaises(ValueError):
            private(ROOT / "prive/../dist")
        with tempfile.TemporaryDirectory(dir=ROOT / "prive") as td:
            p = Path(td)
            for name in (CSV, XLSX, CONFIG):
                (p / name).write_bytes((self.folder / name).read_bytes())
            cmd = [
                sys.executable,
                ROOT / "scripts/reconcile_exports.py",
                "--fournisseur",
                p / CSV,
                "--prefacturation",
                p / XLSX,
                "--mapping",
                p / CONFIG,
                "--sortie",
                p / "resultat",
            ]
            self.assertNotIn(b"AB-", subprocess.check_output(cmd))
            self.assertTrue((p / "resultat/controle.xlsx").exists())
            self.assertEqual(
                json.loads((p / "resultat/controle.json").read_text())["counts"],
                self.data["counts"],
            )
            self.assertNotEqual(subprocess.run(cmd, capture_output=True).returncode, 0)

    def test_workbook(self):
        wb = load_workbook(self.folder / REPORT, data_only=True)
        self.assertEqual(
            [wb["Synthèse"][f"B{i}"].value for i in range(5, 14)],
            [64, 59, 5, 1, 65, 64, 39, 18, 2],
        )
        self.assertEqual(wb["Détail"].max_row, 132)
        self.assertEqual(wb["Écarts"].auto_filter.ref, "A4:L9")
        self.assertEqual(wb["Détail"].freeze_panes, "C5")
        self.assertEqual(
            wb["Détail"]["J5"].value.day,
            int(self.r["cases"][0]["supplier"][0]["start"][:2]),
        )
        wb.close()

    def test_stable(self):
        with tempfile.TemporaryDirectory() as tmp:
            generate(Path(tmp))
            for name in (CSV, XLSX, REPORT, "demo.json"):
                self.assertEqual(
                    (Path(tmp) / name).read_bytes(), (self.folder / name).read_bytes()
                )

    def test_isolation(self):
        from build import html

        config = json.loads((ROOT / "config.json").read_text())
        config.update(email="", rendezVous="")
        page = html(self.r, config)
        self.assertNotIn("mailto:", page)
        self.assertNotIn("data-address", page)
        self.assertNotIn("iframe", page)
        for key, bad in (
            ("rendezVous", "javascript:alert(1)"),
            ("email", "ligne\ninvalide"),
            ("prixHT", -1),
        ):
            with self.assertRaises(ValueError):
                html(self.r, dict(config, **{key: bad}))

    def test_legal_and_contact(self):
        from build import html

        config = json.loads((ROOT / "config.json").read_text())
        page = html(self.r, config)
        for expected in (
            "Flux<em>Exact</em>",
            "Yanis Remmache — Entrepreneur individuel (EI)",
            "104508015",
            "10450801500013",
            "6201Z — Programmation informatique",
            "https://www.societe.com/societe/104508015-104508015.html",
            "https://www.linkedin.com/in/yanis-remmache",
            "./portrait.jpg",
            "Netlify",
            "mailto:yanis.remmache04@gmail.com",
            "Aucun fichier client",
        ):
            self.assertIn(expected, page)
        for forbidden in (
            "À compléter",
            "Siège professionnel",
        ):
            self.assertNotIn(forbidden, page)
        self.assertNotRegex(
            json.dumps(config["mentions"], ensure_ascii=False),
            r"\b\d{5}\s+[A-ZÉÈÊ]",
        )

    def test_no_exception(self):
        self.r["cases"] = self.r["cases"][1:60]
        self.r["rejects"] = []
        self.r["counts"].update(
            supplier=59, sales=59, total=59, ok=59, review=0, rejected=0
        )
        p = self.folder / "sans-ecart.xlsx"
        save(p, report(self.r, False), "controle")
        wb = load_workbook(p, data_only=True)
        self.assertEqual(
            [wb["Synthèse"][f"B{i}"].value for i in [6, 7, 8, 11, 12, 13]],
            [59, 0, 0, 0, 0, 0],
        )
        wb.close()

    def test_terms(self):
        terms = json.loads((self.folder / CONFIG).read_text())
        terms["terms"].append(terms["terms"][0])
        bad = self.folder / "ambigu.json"
        bad.write_text(json.dumps(terms))
        with self.assertRaises(ValueError):
            mapping(bad)
