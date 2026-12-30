# FluxExact · Automatisation pour TPE et PME

La page présente trois ateliers interactifs sur données fictives. La version de production de départ est conservée au tag Git `sauvegarde-avant-ateliers-0a3c119`. La branche locale `ateliers-pme` sert à la validation.

## Découvrir le site sur Mac

Depuis GitHub, cloner le dépôt dans un nouveau dossier, puis y exécuter `./projet demo`. La compilation génère `dist/`. Le dossier de travail sur le Bureau est déjà prêt.

Double-cliquer sur **Ouvrir le site.command** dans le Finder. Le lanceur reconstruit les exemples et ouvre la page locale dans Safari. Pour consulter directement la livraison, ouvrir [dist/index.html](dist/index.html). Garder le dossier `dist` entier à côté de la page.

Pour la prévisualisation HTTP, utiliser Terminal.

```sh
cd "$HOME/Desktop/Site SaaS"
./projet demo
```

Ouvrir [la démo](http://127.0.0.1:4173/) sur le même Mac. Le serveur écoute exclusivement sur la boucle locale. Arrêt avec Ctrl C dans le terminal qui l’a lancé. Si le port est déjà utilisé, ouvrir la prévisualisation existante ou choisir `PORT=4174 ./projet demo` et ouvrir [le port 4174](http://127.0.0.1:4174/).

**Parcours conseillé** — Lancez le nettoyage, filtrez les cas « À arbitrer », puis acceptez un rapprochement. Passez au contrôle de facturation pour simuler une correction. Le tableau de bord permet ensuite de comparer une catégorie ou un produit sur la période choisie. « J’aimerais un outil similaire » présélectionne la prestation dans le formulaire.

## Fichiers utiles

| Emplacement | Contenu |
|---|---|
| [exemples/controle-novembre-2026.xlsx](exemples/controle-novembre-2026.xlsx) | Synthèse, Écarts, Rejets, Détail et Note de décision |
| [exemples/fournisseur.csv](exemples/fournisseur.csv) | 65 opérations en CSV français |
| [exemples/prefacturation.xlsx](exemples/prefacturation.xlsx) | 64 lignes de préfacturation |
| [exemples/correspondance.json](exemples/correspondance.json) | Noms de colonnes et conditions de vente synthétiques |
| [exemples/demo.json](exemples/demo.json) | Rapport machine initial et modification recalculée par Python |
| [DEMO-90-SECONDES.md](DEMO-90-SECONDES.md) | Texte et gestes pour un premier rendez-vous |
| [captures](captures) | Vues bureau et mobile, contrôles et compte rendu des tests |
| [config.json](config.json) | Nom, tarif, courriel public, réservation et informations à compléter |
| [site](site) | Page, CSS, JS, polices locales, licences, icônes et visuel social |
| [scripts](scripts) | Moteur Python, modèles Excel, compilation et serveur statique |
| [tests](tests) | Tests Python et parcours Playwright |
| `prive/` | Espace local pour les données et rapports d’une mission. Exclu de Git et du serveur |

## Lancer, reconstruire et tester

Le site compilé fonctionne sans serveur applicatif ni dépendance distante. Le moteur utilise Python 3.12 sur ce Mac. Au premier lancement sur un autre Mac, `./projet` crée un environnement virtuel et installe les versions de [requirements.txt](requirements.txt) via `uv`, ou à défaut `python3 -m venv` et pip. Une installation sans cache nécessite une connexion. La page utilise Newsreader pour les titres et Inter pour le texte courant. Caveat sert uniquement aux annotations et au nom manuscrit. Les trois polices sont locales, avec leurs licences SIL Open Font License 1.1 dans `site/fonts`.

Exécuter les commandes depuis le dossier du projet. Les sorties de `dist/` et les exemples nommés ci-dessus sont régénérés. Modifier les sources, conserver ailleurs tout travail personnel.

| Commande | Effet |
|---|---|
| `./projet exemples` | Régénère les deux fichiers, les conditions, le JSON et le classeur de contrôle |
| `./projet build` | Régénère les données dans un dossier temporaire puis construit les quinze fichiers autorisés de `dist/` |
| `./projet servir` | Sert la version déjà compilée |
| `./projet demo` | Construit puis démarre la prévisualisation |
| `./projet test` | Exécute les tests Python avec unittest |
| `python3 tests/propre.py` | Crée une installation isolée, lance le site, compare les fichiers servis et vérifie l’exclusion du privé |
| `npm test` | Lance le serveur de test sur un port libre, parcourt les deux navigateurs et actualise les captures |

Node.js est utile pour la recette navigateur et la reconstruction du visuel social. La livraison a été testée avec Node 24 et Playwright 1.66.1. Sur une machine neuve, préparer ces outils avant la recette.

```sh
cd "$HOME/Desktop/Site SaaS"
./projet build
npm ci
npx playwright install chromium webkit
npm test
```

Après modification du tarif ou de l’identité, reconstruire aussi la carte de partage de 1 200 × 630 px à partir de la page locale.

```sh
./projet build
node tests/partage.mjs
./projet build
```

## Les contrôles métier

La graine est 202611. Le générateur crée 59 dossiers conformes et les cas ci-dessous. L’écart signé en centimes représente le montant attendu à la vente moins la préfacturation. Le coût d’achat sert de contexte et une marge normale est admise.

| Dossier | Source et préfacturation | Décision |
|---|---|---|
| 1 · AB-00421 | Tarif de vente et préfacturation | 2 € HT de différence à examiner |
| 61 · AB-00481 · CL-0017 | L62 des deux fichiers. Achat de 12 pour 158,40 € HT. Prévision de 10 pour 185,00 € HT. Vente mensuelle à 18,50 € HT | (12 − 10) × 18,50 € = 37,00 € HT d’exposition théorique. Chercher une licence interne, une gratuité ou un forfait |
| 62 · AB-00482 | L63 des deux fichiers. 10 au 30 novembre inclus, 21 jours sur 30, 60 € HT par mois | 42 € attendus contre 60 € prévus. Excédent potentiel de 18 € HT. Vérifier la convention |
| 63 · AB-00483 | Fournisseur L64, sans contrepartie | Vérifier le rattachement au compte. Aucun montant déduit |
| 64 · AB-00484 | Fournisseur L65, préfacturation L64 et L65 | Un seul doublon potentiel. Vérifier un fractionnement |
| Hors dossier | Fournisseur L66, sans référence exploitable | Compléter la source puis relancer |

Les 128 lignes du Détail et le rejet retracent les 129 lignes d’origine. Aucun solde ni total d’économies ne mélange les deux sens. La simulation remplace les 10 unités et les 185 € par 12 unités et 222 € dans une copie temporaire. Le même moteur recalcule les dossiers. Seuls le dossier modifié et les nouveaux compteurs sont ajoutés au JSON public intégré dans le script. Les fichiers d’origine restent intacts.

## Exécuter le moteur seul

Le CLI est indépendant du site. Il accepte uniquement des chemins sous `prive/`. Utiliser un nouveau dossier de sortie à chaque exécution. Le premier essai ci-dessous fait travailler le moteur sur une copie des exemples. Il ne concerne aucun client.

```sh
cd "$HOME/Desktop/Site SaaS"
./projet exemples
essai=$(mktemp -d "$PWD/prive/essai.XXXXXX")
cp exemples/fournisseur.csv exemples/prefacturation.xlsx exemples/correspondance.json "$essai/"
.venv/bin/python scripts/reconcile_exports.py \
  --fournisseur "$essai/fournisseur.csv" \
  --prefacturation "$essai/prefacturation.xlsx" \
  --mapping "$essai/correspondance.json" \
  --sortie "$essai/resultat"
open "$essai/resultat"
```

Les résultats s’appellent `controle.xlsx` et `controle.json`. Le moteur ne consigne pas le contenu des lignes dans le terminal. En cas d’échec, vérifier l’emplacement, les extensions, les en-têtes, le JSON et le nom du dossier de sortie. Les problèmes de champs individuels sont détaillés dans Rejets.

### Correspondance des colonnes

Partir du [modèle sans tarifs](scripts/mapping.json) pour une nouvelle mission. Créer une copie de travail sous `prive/`. Les clés internes du JSON restent stables. Les chaînes de droite reproduisent exactement les en-têtes des exports.

| Clé | CSV fournisseur | XLSX préfacturation | Règle |
|---|---|---|---|
| id | N° opération | Ligne | Identifiant texte, zéros conservés |
| account | Compte final | Code client | Code commun exact |
| ref | Réf. abonnement | Contrat | Référence texte obligatoire |
| offer | Produit | Service | Offre commune exacte |
| month | Période | Mois facturé | MM/AAAA |
| start | Du | Début | JJ/MM/AAAA ou date native Excel |
| end | Au | Fin | Même mois, jour de fin inclus |
| qty | Licences actives | Qté prévue | Entier positif ou nul |
| amount | Coût total HT | Total HT | Montant de la ligne, en euros HT |

Le fournisseur est lu en UTF-8 avec ou sans BOM, séparateur point-virgule. Le XLSX doit avoir une feuille de valeurs et les en-têtes en première ligne. Les codes Excel numériques ambigus sont rejetés, de même que les dates hors période et les lignes contenant une erreur ou une formule Excel. Les cellules de texte dangereuses sont neutralisées à l’écriture. Les macros et les liaisons externes de classeur ne sont pas exécutées. Le contrôle ne lit aucun logiciel client.

**Conditions de vente** — Le tableau `terms` décrit les tarifs par compte, référence, offre et mois. Exemple d’entrée pour le dossier 61.

```json
{
  "account": "CL-0017",
  "ref": "AB-00481",
  "offer": "Bureau Équipe",
  "month": "11/2026",
  "monthly": "18,50",
  "rule": "calendar"
}
```

Le regroupement se fait avant tout rapprochement. Les espaces extérieurs et les représentations Unicode équivalentes sont normalisés. Aucun rapprochement par similitude. Les doublons sont examinés d’abord, puis les contreparties, les dates, les conditions, les quantités et les montants. Une condition absente laisse le montant à confirmer. Les tarifs concurrents pour une même clé rendent le paramétrage ambigu et interrompent le contrôle.

Le tarif de vente est mensuel et unitaire, exprimé au centime. La convention `calendar` applique le nombre de jours calendaires actifs, bornes incluses, divisé par le nombre réel de jours du mois. Decimal et l’arrondi commercial au centime sont appliqués au total de ligne. Les séparateurs décimaux français, les espaces et les espaces insécables sont traités. Le JSON contient les montants en centimes entiers.

**Limites de la version** — Les avoirs négatifs, périodes couvrant plusieurs mois, remises complexes, autres devises et tarifs par paliers demandent une adaptation. Les limites de lecture sont de 16 Mo par fichier, 64 Mo décompressés pour le XLSX et 50 000 lignes de données par source. Ce sont des garde-fous de lecture. La recette porte sur le jeu synthétique. Le temps de traitement de gros volumes reste à évaluer.

Le classeur restitue le contrôle à la date d’exécution. La synthèse contient des formules Excel, mais changer une donnée manuellement dans Détail ne relance pas le moteur. Pour une nouvelle clôture, mettre à jour les deux sources et les règles, puis relancer le CLI.

### Architecture

- `scripts/inputs.py` lit, valide et normalise. `checks.py` rapproche et qualifie. `generate.py` produit le jeu et la copie corrigée.
- `scripts/workbook.py` remplit les modèles Excel de `scripts/modeles/` en Open XML, ajoute les filtres et volets figés et rouvre les valeurs avec openpyxl. Les modèles proviennent de `scripts/atelier/modeles.mjs`, un outil de conception pour le runtime Codex avec Artifact Tool. Les modèles nécessaires sont fournis, la génération habituelle est autonome.
- `scripts/build.py` génère l’HTML et intègre le JSON issu des seuls exemples dans `demo.js`. Aucun parcours de répertoire privé. `scripts/serve.py` sert uniquement les fichiers autorisés sur 127.0.0.1.
- `site/atelier.js` crée le fichier de commandes fictives et le registre de ventes et de stock. Les filtres, exports et indicateurs utilisent les mêmes lignes. Le nettoyage conserve les lignes incomplètes pour examen. Le stock est celui du dernier mois sélectionné. Les commandes de cet exemple sont mono-produit. La comparaison utilise une période de même durée, avec un historique 2025.
- `site/app.js` gère les contrôles de facturation et leurs sources. Les simulations dans la page sont temporaires. Le rapport Excel reflète la clôture initiale.

## Recette et publication

Les [captures et résultats](captures/ateliers) couvrent Chromium et WebKit sur des fenêtres de 360, 390, 768, 1024, 1440 et 1920 pixels. Les essais du formulaire utilisent des réponses HTTP contrôlées. La réception dans la boîte professionnelle doit être testée sur Netlify.

Les tarifs proposés dans `config.json` sont 49 € HT pour un fichier simple, 149 € HT pour une automatisation et un devis spécifique pour un outil. Le contrôle de facturation conserve son périmètre à 149 € HT. Valider ces tarifs avant publication.

### Configurer les demandes de contact

1. Dans le projet FluxExact sur Netlify, ouvrir **Forms**, puis **Enable form detection**.
2. Une fois la publication autorisée, déployer la branche validée avec la commande et le dossier de sortie du fichier `netlify.toml`. Vérifier que le formulaire **demande** figure sous **Forms**.
3. Dans **Project configuration → Notifications → Emails and webhooks → Form submission notifications**, ajouter une notification e-mail pour **demande** à l’adresse de contact de `config.json`.
4. Envoyer un message de recette convenu sur le site hébergé. Vérifier la soumission dans **Forms → demande** puis l’arrivée de la notification dans la messagerie, y compris les indésirables. Une réponse HTTP valide confirme la prise en charge côté site. La livraison de l’e-mail dépend de la notification.
5. Contrôler les mentions professionnelles et la durée de conservation des demandes selon les pratiques effectivement retenues. Le formulaire ne demande aucune pièce jointe.

Le champ leurre sert à filtrer les robots. Le formulaire conserve la saisie lors d’une erreur et l’adresse e-mail reste accessible. En local, le message précise que la demande n’est pas envoyée.

Le badge présent sur la version publique est injecté par Netlify. L’option **Powered by Netlify badge** dépend du forfait et de la date de création de l’équipe. Utiliser le réglage officiel du projet lorsque disponible. [Documentation Netlify](https://docs.netlify.com/manage/projects/powered-by-netlify-badge/).
