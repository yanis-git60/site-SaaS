"""Schémas des feuilles et alimentation des modèles Excel hors ligne."""

from datetime import datetime
from pathlib import Path
import json
import os
import subprocess
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from xml.etree import ElementTree as ET
from openpyxl import load_workbook
from inputs import SIDES

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / "scripts/modeles"
NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
ET.register_namespace("", NS)


def tab(name, title, columns, widths, rows, formats=None, height=34):
    return dict(
        name=name,
        title=title,
        headers=columns,
        widths=widths,
        rows=rows,
        formats=formats or {},
        height=height,
    )


def source(headers, rows):
    return [
        tab(
            "Préfacturation",
            "",
            headers,
            [115, 144, 140, 225, 166, 135, 135, 150, 155],
            rows,
            {
                "F": "date",
                "G": "date",
                "I": "money",
                "A": "code",
                "B": "code",
                "C": "code",
            },
        )
    ]


def ref(d):
    return " · ".join(f"{r['file']} L{r['line']}" for side in SIDES for r in d[side])


def euro(n):
    return None if n is None else n / 100


def report(data, fake):
    c = data["counts"]
    cases = data["cases"]
    issues = [d for d in cases if d["kind"] != "ok"]
    title = "Exemple fictif   /   Novembre 2026" if fake else "Contrôle local"
    detail = []
    for d in cases:
        for i, s in enumerate(SIDES):
            for r in d[s]:
                detail.append(
                    [
                        d["number"],
                        d["ref"],
                        d["account"],
                        d["label"],
                        d["offer"],
                        d["month"],
                        ["Fournisseur", "Préfacturation"][i],
                        r["id"],
                        r["line"],
                        r["start"],
                        r["end"],
                        r["qty"],
                        euro(r["amount"]),
                        euro(d["price"]),
                        r["file"],
                        d["formula"],
                        d["question"],
                    ]
                )

    def formula(f, n):
        return dict(formula="=" + f, value=n)

    # Une seule ligne par clé dans Écarts. Les lignes brutes du Détail ne sont jamais sommées.
    last = max(5, len(issues) + 4)
    review = formula(f"COUNT('Écarts'!A5:A{last})", len(issues))
    rejected = formula(
        f"COUNT('Rejets'!B5:B{max(5, c['rejected'] + 4)})", c["rejected"]
    )
    summary = [
        [
            "Dossiers contrôlés",
            c["total"],
            "Une clé par compte, abonnement, offre et mois.",
        ],
        [
            "Conformes",
            formula("B5-B7", c["ok"]),
            "Dates, quantités et montant conformes à la règle de vente.",
        ],
        [
            "À vérifier",
            review,
            "Ouvrez Écarts et validez les exceptions avant facturation.",
        ],
        [
            "Rejets hors dossiers",
            rejected,
            "Complétez la source avant de relancer le contrôle.",
        ],
        ["Lignes fournisseur", c["supplier"], data["files"][0]],
        ["Lignes de préfacturation", c["sales"], data["files"][1]],
    ]
    for sign, label, note in [
        (
            "Prévu inférieur",
            "Prévu inférieur à l’attendu",
            "Exposition théorique HT. Vérifiez les gratuités et les forfaits.",
        ),
        (
            "Prévu supérieur",
            "Prévu supérieur à l’attendu",
            "Excédent potentiel HT. Vérifiez les règles du contrat.",
        ),
    ]:
        value = sum(abs(d["delta"]) for d in issues if d["direction"] == sign) / 100
        summary.append(
            [
                label,
                formula(
                    f"""SUMIFS('Écarts'!G5:G{last},'Écarts'!F5:F{last},"{sign}")""",
                    value,
                ),
                note,
            ]
        )
    summary += [
        [
            "Montants à confirmer",
            formula(
                f"""COUNTIFS('Écarts'!F5:F{last},"À confirmer")""",
                sum(d["delta"] is None for d in issues),
            ),
            "Dossiers sans valorisation fiable. Les rejets restent à part.",
        ],
        [
            "Décision",
            "À valider",
            "Traitez les deux sens séparément. Aucun gain n’est garanti.",
        ],
    ]
    return [
        tab(
            "Synthèse",
            f"Contrôle de facturation   /   {title}",
            ["Périmètre", "Résultat", "Lecture du contrôle"],
            [265, 156, 535],
            summary,
            {"B11": "money", "B12": "money"},
            48,
        ),
        tab(
            "Écarts",
            "Dossiers à vérifier   /   " + title,
            [
                "Dossier",
                "Abonnement",
                "Compte",
                "Motif",
                "Calcul",
                "Sens",
                "Écart HT",
                "Sources",
                "Règle",
                "Question à poser",
                "Offre",
                "Période",
            ],
            [106, 151, 134, 211, 345, 181, 137, 284, 360, 360, 221, 130],
            [
                [
                    d["number"],
                    d["ref"],
                    d["account"],
                    d["label"],
                    d["formula"],
                    d["direction"],
                    euro(abs(d["delta"])) if d["delta"] is not None else None,
                    ref(d),
                    d["rule"],
                    d["question"],
                    d["offer"],
                    d["month"],
                ]
                for d in issues
            ],
            {"B": "code", "C": "code", "G": "money"},
            96,
        ),
        tab(
            "Rejets",
            "Lignes hors dossiers   /   " + title,
            [
                "Fichier",
                "Ligne",
                "Identifiant",
                "Compte",
                "Motif de rejet",
                "Suite à donner",
                "Offre",
                "Abonnement",
            ],
            [248, 97, 145, 130, 280, 318, 202, 180],
            [
                [
                    r["file"],
                    r["line"],
                    r.get("id"),
                    r.get("account"),
                    r["reason"],
                    r["question"],
                    r.get("offer"),
                    r.get("ref"),
                ]
                for r in data["rejects"]
            ],
            {"C": "code", "D": "code", "H": "code"},
            76,
        ),
        tab(
            "Détail",
            "Lignes retenues   /   " + title,
            [
                "Dossier",
                "Abonnement",
                "Compte",
                "Contrôle",
                "Offre",
                "Mois",
                "Source",
                "Identifiant",
                "Ligne",
                "Début",
                "Fin",
                "Quantité",
                "Total HT",
                "Vente / mois HT",
                "Fichier",
                "Calcul du dossier",
                "À valider",
            ],
            [
                108,
                154,
                130,
                213,
                218,
                122,
                166,
                140,
                100,
                132,
                132,
                119,
                144,
                178,
                250,
                415,
                410,
            ],
            detail,
            {
                "B": "code",
                "C": "code",
                "H": "code",
                "J": "date",
                "K": "date",
                "M": "money",
                "N": "money",
            },
            54,
        ),
        tab(
            "Note de décision",
            "Décisions avant clôture   /   " + title,
            [
                "Abonnement",
                "Point à trancher",
                "Explication possible",
                "Question au responsable",
                "Décision du client",
            ],
            [152, 211, 355, 360, 220],
            [[d["ref"], d["label"], d["reason"], d["question"], None] for d in issues],
            {"A": "code"},
            100,
        ),
    ]


def cell_value(v, fmt):
    if v is not None and fmt == "date":
        return (datetime.strptime(v, "%d/%m/%Y") - datetime(1899, 12, 30)).days
    return v


def safe(v):
    if isinstance(v, str) and v.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + v
    return v


def grid(t):
    header = 4 if t["title"] else 1
    rows = (
        (
            [
                [t["title"]],
                [
                    "Écart HT en valeur absolue. Consultez le sens avant de décider."
                    if t["name"] == "Écarts"
                    else "Un écart appelle une vérification. La décision et les modifications restent de votre ressort."
                    if t["name"] == "Note de décision"
                    else None
                ],
                [],
            ]
            if t["title"]
            else []
        )
        + [t["headers"]]
        + t["rows"]
    )
    return header, rows


def render_sheet(xml, t):
    # Le modèle fournit la mise en page. On reproduit les lignes et leurs styles
    # pour des volumes variables, puis on fixe les volets et la plage de filtre.
    root = ET.fromstring(xml)
    ns = "{" + NS + "}"
    sheet = root.find(ns + "sheetData")
    styles = {c.attrib["r"]: c.get("s") for c in sheet.iter(ns + "c")}
    header, rows = grid(t)
    h = {int(r.attrib["r"]): r.get("ht") for r in sheet}
    sheet.clear()
    for i, vals in enumerate(rows, 1):
        template = (
            i
            if t["name"] == "Synthèse" or i <= header
            else header + 1 + (i - header - 1) % 2
        )
        row = ET.SubElement(sheet, ns + "row", r=str(i))
        if h.get(template):
            row.attrib.update(ht=h[template], customHeight="1")
        for j, value in enumerate(vals):
            col = chr(65 + j)
            coord = f"{col}{i}"
            cell = ET.SubElement(row, ns + "c", r=coord)
            style = styles.get(f"{col}{template}") or styles.get(f"{col}{header + 1}")
            if style:
                cell.set("s", style)
            if value is None:
                continue
            if isinstance(value, dict):
                ET.SubElement(cell, ns + "f").text = value["formula"][1:]
                value = value["value"]
            if i > header:
                value = cell_value(value, t["formats"].get(col))
            if isinstance(value, str):
                cell.set("t", "inlineStr")
                ET.SubElement(ET.SubElement(cell, ns + "is"), ns + "t").text = safe(
                    value
                )
            else:
                ET.SubElement(cell, ns + "v").text = str(value)
    end = chr(64 + len(t["headers"])) + str(len(rows))
    dimension = root.find(ns + "dimension")
    if dimension is not None:
        dimension.set("ref", "A1:" + end)
    if t["name"] != "Synthèse":
        view = root.find(ns + "sheetViews")
        if view is None:
            view = ET.Element(ns + "sheetViews")
            root.insert(0, view)
        view.clear()
        v = ET.SubElement(view, ns + "sheetView", workbookViewId="0", showGridLines="0")
        fixed = 2 if t["name"] in ("Écarts", "Détail") else 1
        ET.SubElement(
            v,
            ns + "pane",
            xSplit=str(fixed),
            ySplit=str(header),
            state="frozen",
            activePane="bottomRight",
            topLeftCell=chr(65 + fixed) + str(header + 1),
        )
        if len(rows) > header:
            root.insert(
                list(root).index(sheet) + 1,
                ET.Element(ns + "autoFilter", ref=f"A{header}:" + end),
            )
    return ET.tostring(root, encoding="utf-8", xml_declaration=True)


def save(path, tabs, model):
    template = MODELS / (model + ".xlsx")
    if os.environ.get("REFAIRE_MODELES") == "1" and path.parent == ROOT / "exemples":
        # Atelier de conception optionnel, uniquement pour le jeu synthétique.
        if not path.resolve().is_relative_to(ROOT / "exemples"):
            raise ValueError
        subprocess.run(
            [
                os.environ["NODE_ATELIER"],
                ROOT / "scripts/atelier/modeles.mjs",
                template,
            ],
            input=json.dumps(tabs).encode(),
            check=True,
        )
    with ZipFile(template) as src, ZipFile(path, "w") as dest:
        sheets = {f"xl/worksheets/sheet{i}.xml": t for i, t in enumerate(tabs, 1)}
        for filename in src.namelist():
            content = src.read(filename)
            if filename in sheets:
                content = render_sheet(content, sheets[filename])
            elif filename == "xl/sharedStrings.xml":
                content = f'<sst xmlns="{NS}" count="0" uniqueCount="0"/>'.encode()
            dest.writestr(
                ZipInfo(filename, (2026, 11, 30, 0, 0, 0)),
                content,
                compress_type=ZIP_DEFLATED,
            )
    book = load_workbook(path, data_only=True, keep_links=False)
    try:
        if book.sheetnames != [t["name"] for t in tabs]:
            raise ValueError("Onglets incorrects")
        for ws, t in zip(book, tabs):
            header, rows = grid(t)
            if ws.max_row != len(rows) or (
                ws.title != "Synthèse"
                and (not ws.freeze_panes or (t["rows"] and not ws.auto_filter.ref))
            ):
                raise ValueError("Dimensions ou filtres invalides")
            for i, vals in enumerate(rows, 1):
                for j, v in enumerate(vals, 1):
                    actual = ws.cell(i, j).value
                    if isinstance(actual, datetime):
                        actual = actual.strftime("%d/%m/%Y")
                    if actual != (v["value"] if isinstance(v, dict) else safe(v)):
                        raise ValueError("Valeur non reproduite")
    finally:
        book.close()
