"""Construction statique à liste fermée. Les données sont toujours régénérées."""

import json
import os
import re
import shutil
import tempfile
from html import escape
from pathlib import Path
from urllib.parse import urlparse
from generate import generate, ROOT, PUBLIC, OUT

SRC = ROOT / "site"
DIST = ROOT / "dist"
ASSETS = [
    "atelier.css", "atelier.js", "robots.txt", "sitemap.xml", "merci.html",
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
    parts = dict(
        marque=escape(marque),
        brand=brand_html,
        nom=escape(cfg["nom"]),
        prenom=escape(prenom),
        simple=str(int(cfg["interventionSimpleHT"])),
        prix=str(cfg["prixHT"]),
        icons=(SRC / "icons.svg").read_text(),
        contact=f'<a class="contact-email" href="mailto:{escape(mail)}">{escape(mail)}</a>' if mail else "",
        booking=f'<a class="text-link" href="{escape(url)}" rel="noreferrer">Choisir un créneau</a>'
        if url
        else "",
        linkedin=f'<a class="text-link profile-link" href="{escape(linkedin)}" target="_blank" rel="noopener noreferrer">Profil LinkedIn</a>'
        if linkedin
        else "",
        legal="".join(
            f"<p><b>{escape(k)}</b><br>{legal_value(v)}</p>"
            for k, v in cfg["mentions"].items() if v
        ),
        policy=f"<p>{escape(cfg['confidentialite'])}</p>"
        if cfg["confidentialite"]
        else "",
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
