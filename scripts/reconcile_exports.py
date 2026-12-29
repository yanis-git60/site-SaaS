"""Commande locale. Tous les chemins sont confinés au répertoire privé."""

import argparse
import json
import os
from pathlib import Path
from checks import reconcile
from workbook import ROOT, save, report


def private(path):
    base = ROOT / "prive"
    p = Path(path).resolve()
    if base.is_symlink() or not p.is_relative_to(base):
        raise ValueError
    return p


def main():
    parser = argparse.ArgumentParser(
        description="Contrôle CSV et XLSX sous prive/ uniquement"
    )
    parser.add_argument("--fournisseur", required=True)
    parser.add_argument("--prefacturation", required=True)
    parser.add_argument("--mapping", required=True)
    parser.add_argument(
        "--sortie", required=True, help="Nouveau sous-dossier de prive/"
    )
    args = parser.parse_args()
    os.umask(0o077)
    try:
        dest = private(args.sortie)
        result = reconcile(
            private(args.fournisseur),
            private(args.prefacturation),
            private(args.mapping),
        )
        dest.mkdir(parents=True, exist_ok=False)
        save(dest / "controle.xlsx", report(result, False), "controle")
        (dest / "controle.json").write_text(
            json.dumps(result, ensure_ascii=False, indent=2) + "\n"
        )
    except FileExistsError:
        parser.exit(2, "Le dossier de sortie existe déjà. Choisissez un nouveau nom.\n")
    except Exception:
        parser.exit(
            2,
            "Contrôle interrompu. Vérifiez les chemins sous prive/, les formats, les en-têtes et les règles.\n",
        )
    print("Classeur vérifié et JSON créés dans le dossier privé indiqué.")


if __name__ == "__main__":
    main()
