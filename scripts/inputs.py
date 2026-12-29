"""Lecture seule. Aucune formule, macro ou liaison n'est évaluée."""

import csv
import json
import re
import unicodedata
from datetime import datetime, date
from decimal import Decimal, ROUND_HALF_UP
from zipfile import ZipFile
from openpyxl import load_workbook

KEY = ("account", "ref", "offer", "month")
FIELDS = ("id", *KEY, "start", "end", "qty", "amount")
NAMES = dict(
    zip(
        FIELDS,
        (
            "Identifiant",
            "Compte",
            "Abonnement",
            "Offre",
            "Mois",
            "Début",
            "Fin",
            "Quantité",
            "Montant",
        ),
    )
)
SIDES = ("supplier", "sales")


class Missing(ValueError):
    pass


def clean(v):
    if v is None:
        raise Missing
    s = unicodedata.normalize("NFC", str(v)).strip()
    if s.lower() in ("", "null", "n/a", "néant", "nan", "none", "#n/a", "—", "-"):
        raise Missing
    if len(s) > 160 or re.search(r"[\x00-\x1f]", s):
        raise ValueError
    return s


def number(v):
    s = clean(v).replace("\xa0", " ").replace("\u202f", " ").removesuffix("€").rstrip()
    if not re.fullmatch(r"(?:\d{1,3}(?: \d{3})+|\d{1,10})(?:[.,]\d{1,6})?", s):
        raise ValueError
    n = Decimal(s.replace(" ", "").replace(",", "."))
    if n > 9999999999:
        raise ValueError
    return n


def cents(v):
    return int((v * 100).quantize(Decimal(1), rounding=ROUND_HALF_UP))


def normal(k, v):
    s = clean(v)
    if k == "month":
        if not re.fullmatch(r"\d{2}/\d{4}", s):
            raise ValueError
        m = datetime.strptime(s, "%m/%Y")
        if m.year < 1901:
            raise ValueError
    elif k in ("start", "end"):
        if isinstance(v, datetime) and v.time() != datetime.min.time():
            raise ValueError
        if isinstance(v, date):
            return v.strftime("%d/%m/%Y")
        s = datetime.strptime(s, "%d/%m/%Y").strftime("%d/%m/%Y")
    elif k == "qty":
        n = number(v)
        if n != int(n) or n > 1000000:
            raise ValueError
        return int(n)
    elif k == "amount":
        return cents(number(v))
    elif not isinstance(v, str):
        # Un code Excel numérique peut avoir perdu ses zéros.
        raise ValueError
    return s


def key(r):
    return tuple(r[k] for k in KEY)


def mapping(path):
    conf = json.loads(path.read_text(encoding="utf-8-sig"))
    prices = {}
    for side in SIDES:
        fields = conf[side]
        if set(fields) != set(FIELDS) or len(set(fields.values())) != len(FIELDS):
            raise ValueError("Correspondance de colonnes invalide")
    for item in conf.get("terms", []):
        k = tuple(normal(f, item[f]) for f in KEY)
        if k in prices or item["rule"] != "calendar":
            raise ValueError("Condition ambiguë")
        p = number(item["monthly"])
        if p * 100 != cents(p):
            raise ValueError("Tarif au centime requis")
        prices[k] = cents(p)
    return conf, prices


def rows(path, side):
    if path.stat().st_size > 16_000_000:
        raise ValueError("Taille non prise en charge")
    if side == "supplier":
        if path.suffix.lower() != ".csv":
            raise ValueError
        with path.open(encoding="utf-8-sig", newline="") as f:
            reader = csv.reader(f, delimiter=";", strict=True)
            while True:
                line = reader.line_num + 1
                row = next(reader, None)
                if row is None:
                    return
                if row:
                    yield line, row
    else:
        if path.suffix.lower() != ".xlsx":
            raise ValueError
        with ZipFile(path) as z:
            if sum(i.file_size for i in z.infolist()) > 64_000_000 or any(
                n.lower().endswith(".bin") or "externallinks/" in n.lower()
                for n in z.namelist()
            ):
                raise ValueError("Contenu XLSX non admis")
        book = load_workbook(
            path, read_only=True, keep_links=False, data_only=False, keep_vba=False
        )
        try:
            if len(book.worksheets) != 1:
                raise ValueError("Un seul onglet attendu")
            ws = book.worksheets[0]
            ws.reset_dimensions()
            for n, row in enumerate(ws.iter_rows(), 1):
                values = [c.value for c in row]
                if any(v is not None for v in values):
                    if any(c.data_type in ("f", "e") for c in row):
                        yield n, None
                    else:
                        yield n, values
        finally:
            book.close()


def read(path, side, fields):
    it = rows(path, side)
    _, headers = next(it, (0, None))
    if not headers:
        raise ValueError("En-têtes absents")
    headers = [str(v).strip() for v in headers]
    if any(headers.count(h) != 1 for h in fields.values()):
        raise ValueError("Colonne absente ou répétée")
    cols = {k: headers.index(v) for k, v in fields.items()}
    for n, raw in it:
        if n > 50001:
            raise ValueError("Trop de lignes")
        row = {"side": side, "file": path.name, "line": n}
        problems = []
        if raw is None:
            problems.append("Formule ou erreur Excel à remplacer par une valeur")
        elif len(raw) > len(headers) or (
            side == "supplier" and len(raw) != len(headers)
        ):
            problems.append("Nombre de colonnes incorrect")
        else:
            for field, idx in cols.items():
                try:
                    row[field] = normal(field, raw[idx] if idx < len(raw) else None)
                except Missing:
                    problems.append(
                        NAMES[field]
                        + " manquant"
                        + ("e" if field in ("offer", "qty", "end") else "")
                    )
                except ValueError:
                    problems.append(NAMES[field] + " au format incertain")
            if not problems and (
                row["start"][3:] != row["month"]
                or row["end"][3:] != row["month"]
                or int(row["start"][:2]) > int(row["end"][:2])
            ):
                problems.append("Dates hors période ou inversées")
        if problems:
            row.update(
                reason=" · ".join(problems),
                question="Compléter la ligne à la source puis relancer le contrôle.",
            )
        yield row
