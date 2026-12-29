"""Test d'installation isolée, sans réutiliser dist, exemples, le venv ou node_modules."""

import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from urllib.request import urlopen
from urllib.error import HTTPError

ROOT = Path(__file__).resolve().parents[1]
(ROOT / ".cache").mkdir(exist_ok=True)
with tempfile.TemporaryDirectory(dir=ROOT / ".cache") as td:
    dest = Path(td)
    for name in ["config.json", "projet", "requirements.txt"]:
        shutil.copy2(ROOT / name, dest / name)
    for name in ["site", "scripts", "tests"]:
        shutil.copytree(
            ROOT / name,
            dest / name,
            ignore=shutil.ignore_patterns("node_modules", "__pycache__", "atelier"),
        )
    (dest / "prive").mkdir(mode=0o700)
    (dest / "prive/test.csv").write_text("MARQUEUR_CONFIDENTIEL_A_EXCLURE")
    proc = subprocess.Popen(
        ["./projet", "demo"],
        cwd=dest,
        env={**os.environ, "PORT": "0"},
        stdout=subprocess.PIPE,
        text=True,
    )
    try:
        address = next(
            (s.strip() for s in proc.stdout if s.startswith("http://127.0.0.1:")), None
        )
        assert address
        with urlopen(address) as r:
            assert r.status == 200
        for p in (dest / "dist").rglob("*"):
            if p.is_file():
                name = p.relative_to(dest / "dist")
                with urlopen(address + str(name)) as r:
                    content = r.read()
                assert b"MARQUEUR_CONFIDENTIEL_A_EXCLURE" not in content
                assert content == (ROOT / "dist" / name).read_bytes(), name
        for name in (
            "prive/test.csv",
            "../prive/test.csv",
            "%2e%2e/prive/test.csv",
            "config.json",
            "demo.json",
            "exemples/fournisseur.csv",
        ):
            try:
                urlopen(address + name)
                raise AssertionError(name)
            except HTTPError as e:
                assert e.code == 404
        subprocess.run(["./projet", "test"], cwd=dest, check=True)
        print("Installation propre, sortie identique et chemins privés inaccessibles.")
    finally:
        proc.terminate()
        proc.wait(timeout=10)
