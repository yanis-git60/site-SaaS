"""Les écarts sont calculés en centimes. Le signe positif signifie attendu > prévu."""

import calendar
from collections import defaultdict
from decimal import Decimal
from inputs import SIDES, KEY, key, read, mapping, cents


def money(n):
    return f"{Decimal(n) / 100:.2f}".replace(".", ",") + " €"


def assess(d, price):
    a, b = (d[s] for s in SIDES)
    d.update(price=price, expected=None, delta=None, direction="À confirmer")

    def result(kind, label, rule, formula, reason, question):
        d.update(
            kind=kind,
            label=label,
            rule=rule,
            formula=formula,
            reason=reason,
            question=question,
            status="Conforme" if kind == "ok" else "À vérifier",
        )

    counts = f"{len(a)} ligne{'s' if len(a) != 1 else ''} fournisseur · {len(b)} ligne{'s' if len(b) != 1 else ''} de préfacturation"
    if max(len(a), len(b)) > 1:
        return result(
            "duplicate",
            "Doublon potentiel",
            "Une seule ligne par compte, abonnement, offre et mois dans chaque fichier.",
            counts,
            "Plusieurs lignes partagent la même clé. Je les garde ensemble, sans additionner les montants.",
            "Ces lignes correspondent-elles à un fractionnement prévu au contrat ?",
        )
    if not a or not b:
        return result(
            "missing",
            "Préfacturation absente" if not b else "Achat absent",
            "Chaque ligne doit avoir une contrepartie sur la même clé.",
            counts + " · Montant à confirmer",
            "Aucune contrepartie exacte. Un contrat affecté à un autre compte pourrait l’expliquer.",
            "À quel compte ce contrat est-il rattaché ce mois-ci ?",
        )
    x, y = a[0], b[0]
    if (x["start"], x["end"]) != (y["start"], y["end"]):
        return result(
            "dates",
            "Dates différentes",
            "Les périodes de service doivent coïncider.",
            f"{x['start']} – {x['end']} et {y['start']} – {y['end']}",
            "Les deux lignes ne couvrent pas les mêmes jours.",
            "Quelle période le contrat prévoit-il ?",
        )
    m, year = map(int, d["month"].split("/"))
    days = calendar.monthrange(year, m)[1]
    active = int(x["end"][:2]) - int(x["start"][:2]) + 1
    diff = x["qty"] - y["qty"]
    d.update(active=active, days=days, diff=diff)
    if price is None:
        return result(
            "unknown",
            "Tarif à confirmer",
            "Seul le prix de vente convenu permet de chiffrer un écart.",
            f"{x['qty']} − {y['qty']} = {diff} unité(s) · À confirmer",
            "La règle de vente manque.",
            "Quel tarif et quelle convention de calcul appliquer ?",
        )
    expected = cents(Decimal(x["qty"] * price * active) / days / 100)
    delta = expected - y["amount"]
    d.update(
        expected=expected,
        delta=delta,
        direction="Prévu inférieur"
        if delta > 0
        else "Prévu supérieur"
        if delta < 0
        else "Montant conforme",
    )
    rate = money(price)
    rule = f"Je compare les quantités sur la même période, au tarif de vente de {rate} HT par licence et par mois."
    expr = f"{x['qty']} × {rate}"
    if active < days:
        rule = f"Le contrat prévoit un prorata au jour calendaire, du {x['start']} au {x['end']} inclus, sur {days} jours."
        expr = (
            f"{active}/{days} × " + (f"{x['qty']} × " if x["qty"] != 1 else "") + rate
        )
    calc = expr + " = " + money(expected) + " HT"
    if diff:
        if active == days and delta == diff * price:
            calc = f"({x['qty']} − {y['qty']}) × {rate} = {money(delta)} HT"
        else:
            calc = f"{x['qty']} − {y['qty']} = {diff} unité(s) · {calc} attendus · {money(y['amount'])} HT prévus"
        return result(
            "quantity",
            "Écart de quantité",
            rule,
            calc,
            "Une licence interne, une gratuité ou un forfait pourrait expliquer la différence.",
            f"Les {abs(diff)} licences d’écart sont-elles couvertes par un accord particulier ?"
            if abs(diff) > 1
            else "Cette licence est-elle couverte par un accord particulier ?",
        )
    if delta:
        return result(
            "prorata" if active < days else "amount",
            "Prorata" if active < days else "Montant différent",
            rule,
            calc + f" attendus · {money(y['amount'])} HT prévus",
            f"La préfacturation dépasse le montant attendu de {money(-delta)} HT."
            if delta < 0
            else f"Le montant prévu est inférieur de {money(delta)} HT au montant attendu.",
            "Le contrat prévoit-il un mois entier ou seulement les jours actifs ?"
            if active < days
            else "Une remise est-elle prévue ?",
        )
    return result(
        "ok",
        "Conforme",
        rule,
        calc + " · Écart de 0,00 €",
        "Les dates, les quantités et le montant prévu concordent avec la règle de vente.",
        "Une exception contractuelle reste-t-elle à prendre en compte ?",
    )


def reconcile(supplier, sales, config):
    fields, prices = mapping(config)
    groups = defaultdict(lambda: {"supplier": [], "sales": []})
    rejects = []
    counts = {}
    for side, path in zip(SIDES, (supplier, sales)):
        counts[side] = 0
        for row in read(path, side, fields[side]):
            counts[side] += 1
            if "reason" in row:
                rejects.append(row)
            else:
                groups[key(row)][side].append(row)
        if not counts[side]:
            raise ValueError("Source vide")
    cases = []
    for n, (k, group) in enumerate(groups.items(), 1):
        d = dict(zip(KEY, k), **group, number=n)
        assess(d, prices.get(k))
        cases.append(d)
    ok = sum(d["kind"] == "ok" for d in cases)
    counts.update(
        total=len(cases), ok=ok, review=len(cases) - ok, rejected=len(rejects)
    )
    return dict(
        counts=counts, cases=cases, rejects=rejects, files=[supplier.name, sales.name]
    )
