"""Construction statique à liste fermée. Les données sont toujours régénérées."""

import json
import os
import re
import shutil
import tempfile
from html import escape
from pathlib import Path
from urllib.parse import quote, urlparse
from generate import generate, ROOT, PUBLIC, OUT
from checks import money

SRC = ROOT / "site"
DIST = ROOT / "dist"
ASSETS = [
    "signe.svg",
    "style.css",
    "partage.png",
    "portrait.jpg",
    "fonts/inter.woff2",
    "fonts/newsreader.woff2",
    "fonts/italique.woff2",
    "fonts/notes.woff2",
    *(f"fonts/{name}-LICENSE.txt" for name in ("newsreader", "inter", "caveat")),
]
ALLOW = set(ASSETS + list(PUBLIC) + ["demo.js", "index.html"])


def file_icon(kind):
    return f"""<svg class="fileicon {kind}" viewBox="0 0 24 28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">
      <path d="M2 1.5h13l7 7v18H2zM15 2v7h7"/>
      <path d="M6 13h12v9H6zM11 13v9m-5-4.5h12" stroke-width="1.25"/></svg>"""


RING = """<svg class="ink-circle" aria-hidden="true" viewBox="0 0 77 55" preserveAspectRatio="none">
<path d="M57 7C26-1 1 17 5 33c3 14 33 19 53 10 18-8 19-25 4-33C51 4 35 4 26 6m6 43c19 3 40-7 41-20"/>
</svg>"""


def preview(data, d, slug):
    dup = d["kind"] == "duplicate"
    pro = d["kind"] == "prorata"
    sim = slug == "simulation"
    result = (
        "Quantités conformes"
        if sim
        else "Doublon potentiel"
        if dup
        else "Prorata à vérifier"
        if pro
        else f"{d['diff']} licences à vérifier"
    )
    hint = (
        "Simulation · Aucun fichier modifié"
        if sim
        else "Fractionnement à confirmer"
        if dup
        else ("Excédent potentiel" if pro else "Exposition théorique")
        + f" <b>{money(abs(d['delta']))} HT</b>"
    )
    explanation = d["rule"] if pro else d["reason"]
    if dup:
        missing = next(c for c in data["cases"] if c["kind"] == "missing" and not c["sales"])
        explanation += (
            f" La référence {missing['ref']} manque dans la préfacturation. "
            f"C’est pourquoi {d['ref']} apparaît dès la ligne {d['sales'][0]['line']} "
            f"dans ce fichier, puis à la ligne {d['sales'][1]['line']}."
        )
    sheets = ""
    for side, name, ext in [
        ("supplier", "Fournisseur", "CSV"),
        ("sales", "Préfacturation", "XLSX"),
    ]:
        raw = sorted(
            [r for c in data["cases"] for r in c[side]]
            + [r for r in data["rejects"] if r["side"] == side],
            key=lambda r: r["line"],
        )
        target = d[side]
        # End the prorata excerpt before the missing reference shifts the two files.
        offset = 4 if pro else 3
        idx = max(0, min(target[0]["line"] - offset, len(raw) - 3))
        rows = ""
        for r in raw[idx : idx + 3]:
            act = r["line"] in [t["line"] for t in target]
            if act and sim:
                r = target[0]
            val = (
                (
                    money(r["amount"])
                    if side == "sales"
                    else f"{int(r['end'][:2]) - int(r['start'][:2]) + 1} j"
                )
                if pro
                else r["qty"]
            )
            rows += f"""<tr class="{"marked" if act else "near"}"><td>{r["line"]}</td><td><code>{r.get("ref", "—")}</code></td><td><span>{val}{RING if act else ""}</span></td></tr>"""
        label = ("Durée" if side == "supplier" else "Total HT") if pro else "Qté"
        sheets += f'''<div class="sheet"><div class="sheet-name">{file_icon(side)}{name}<small>.{ext.lower()}</small></div>
        <table aria-label="{name} {ext}"><thead><tr><th><span class="sr">Ligne</span></th><th>Abonnement</th><th>{label}</th></tr></thead><tbody>{rows}</tbody></table></div>'''
    return f'''<div data-preview="{slug}" {"" if slug == "quantity" else "hidden"} class="example">
        <div class="sheets">{sheets}</div>
        <div class="mark-note">
           <svg class="tail left" viewBox="0 0 96 53" aria-hidden="true"><path d="M1 1q14 41 92 42m-11-8 11 8-13 7"/></svg>
           <strong>{result}</strong>
           <svg class="tail right" viewBox="0 0 96 53" aria-hidden="true"><path d="M1 1q9 42 90 43m-13-9 13 9-14 6"/></svg>
        </div>
        <details class="verdict">
        <summary><span class="hint">{hint}</span>
        <span class="explain">{"Voir le calcul" if sim else "Comprendre l’écart"}{{{{i-down}}}}</span></summary>
        <div class="breakdown"><b>{d["formula"]}</b><p>{explanation}</p><a class="text-link" href="#demo" data-show="{d["number"]}">Ouvrir ce dossier</a></div>
        </details></div>'''


def legal_value(v):
    if v.startswith("https://") and urlparse(v).hostname:
        u = escape(v)
        return f'<a class="text-link" href="{u}" target="_blank" rel="noopener noreferrer">{u}</a>'
    return escape(v)


def html(data, cfg):
    mail = cfg["email"].strip()
    url = cfg["rendezVous"].strip()
    linkedin = cfg.get("linkedin", "").strip()
    if mail and not re.fullmatch(r"[\w.+-]+@[\w.-]+\.\w+", mail):
        raise ValueError("Adresse professionnelle incorrecte")
    if url and (urlparse(url).scheme != "https" or not urlparse(url).hostname):
        raise ValueError("URL HTTPS requise")
    if linkedin and (urlparse(linkedin).scheme != "https" or not urlparse(linkedin).hostname):
        raise ValueError("URL LinkedIn HTTPS requise")
    if type(cfg["prixHT"]) is not int or cfg["prixHT"] <= 0:
        raise ValueError("Tarif invalide")
    marque = cfg.get("marque", cfg["nom"]).strip() or cfg["nom"]
    brand_html = (
        '<span class="brand-word">Flux<em>Exact</em></span>'
        if marque == "FluxExact"
        else f'<span class="brand-word">{escape(marque)}</span>'
    )
    prenom = cfg["nom"].split()[0]
    default_subject = f"Démo de 15 minutes · {marque}"
    default_body = (
        f"Bonjour {prenom},\n\n"
        "Je souhaite voir une démonstration de 15 minutes du contrôle de facturation sur des données fictives.\n\n"
        "Quelles sont vos disponibilités ?\n\n"
        "Merci et à bientôt."
    )
    mailto_href = (
        f"mailto:{mail}?subject={quote(default_subject, safe='')}&body={quote(default_body, safe='')}"
        if mail
        else ""
    )
    parts = dict(
        marque=escape(marque),
        brand=brand_html,
        nom=escape(cfg["nom"]),
        prenom=escape(prenom),
        prix=str(cfg["prixHT"]),
        icons=(SRC / "icons.svg").read_text(),
        contact=f'<a class="contact-email" href="mailto:{escape(mail)}">{escape(mail)}</a>' if mail else "",
        booking=f'<a class="text-link" href="{escape(url)}" rel="noreferrer">Choisir un créneau</a>'
        if url
        else "",
        linkedin=f'<a class="text-link profile-link" href="{escape(linkedin)}" target="_blank" rel="noopener noreferrer">Profil LinkedIn</a>'
        if linkedin
        else "",
        email=f'<a class="btn" id="mail" href="{escape(mailto_href)}" data-address="{escape(mail)}">Ouvrir ma messagerie</a>'
        if mail
        else "",
        legal="".join(
            f"<p><b>{escape(k)}</b><br>{legal_value(v)}</p>"
            for k, v in cfg["mentions"].items() if v
        ),
        policy=f"<p>{escape(cfg['confidentialite'])}</p>"
        if cfg["confidentialite"]
        else "",
        previews="".join(
            preview(data, next(c for c in data["cases"] if c["kind"] == kind), kind)
            for kind in ("quantity", "duplicate", "prorata")
        )
        + preview(data, data["simulation"]["case"], "simulation"),
        **data["counts"],
    )
    page = (SRC / "index.html").read_text()
    for k, v in parts.items():
        page = page.replace("{{" + k + "}}", str(v))
    page = re.sub(
        r"{{(i-\w+)}}",
        r'<svg aria-hidden="true" class="icon"><use href="#\1"/></svg>',
        page,
    )
    if "{{" in page:
        raise ValueError("Champ non renseigné")
    return page


def build():
    if OUT.is_symlink() or DIST.is_symlink() or SRC.is_symlink():
        raise ValueError("Lien symbolique refusé")
    cfg = json.loads((ROOT / "config.json").read_text())
    with tempfile.TemporaryDirectory(dir=ROOT) as temp:
        base = Path(temp)
        result = generate(base)
        OUT.mkdir(exist_ok=True)
        for f in base.iterdir():
            if (OUT / f.name).is_symlink():
                raise ValueError
            shutil.copyfile(f, OUT / f.name)
        stage = base / "statique"
        stage.mkdir()
        (stage / "fonts").mkdir()
        for name in PUBLIC:
            shutil.copyfile(base / name, stage / name)
        for name in ASSETS:
            p = SRC / name
            if not p.resolve().is_relative_to(SRC):
                raise ValueError
            shutil.copyfile(p, stage / name)
        (stage / "index.html").write_text(html(result, cfg))
        info = json.dumps(result, ensure_ascii=False, separators=(",", ":"))
        js = (SRC / "app.js").read_text()
        (stage / "demo.js").write_text(
            '(()=>{ "use strict"; const data=' + info + ";\n" + js + "\n})();\n"
        )
        assert {
            str(p.relative_to(stage)) for p in stage.rglob("*") if p.is_file()
        } == ALLOW
        if DIST.exists():
            if not (os.environ.get("NETLIFY") or os.environ.get("CI")):
                unexpected = [
                    str(p.relative_to(DIST))
                    for p in DIST.rglob("*")
                    if p.is_symlink()
                    or (
                        p.is_file()
                        and str(p.relative_to(DIST))
                        not in ALLOW | {".DS_Store", "fonts/.DS_Store"}
                    )
                ]
                if unexpected:
                    raise ValueError(
                        f"Fichier inattendu dans dist ({', '.join(unexpected)}). Déplacez-le avant la compilation."
                    )
            shutil.rmtree(DIST)
        stage.rename(DIST)
    print(f"Version locale prête · {len(ALLOW)} fichiers autorisés")


if __name__ == "__main__":
    build()
