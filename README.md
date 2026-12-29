# Contrôle de facturation de Yanis Remmache

Une mission de rapprochement à 149 € HT, en paiement unique. Le site et les fichiers fournis utilisent uniquement des données fictives de novembre 2026.

![Aperçu de la comparaison](site/partage.png)

## Découvrir le site sur Mac

Depuis GitHub, cloner le dépôt dans un nouveau dossier, puis y exécuter `./projet demo`. La compilation génère `dist/`. Le dossier de travail sur le Bureau est déjà prêt.

Double-cliquer sur **Ouvrir le site.command** dans le Finder. Le lanceur reconstruit les exemples et ouvre la page locale dans Safari. Pour consulter directement la livraison, ouvrir [dist/index.html](dist/index.html). Garder le dossier `dist` entier à côté de la page.

Pour la prévisualisation HTTP, utiliser Terminal.

```sh
cd "$HOME/Desktop/Site SaaS"
./projet demo
```

Ouvrir [la démo](http://127.0.0.1:4173/) sur le même Mac. Le serveur écoute exclusivement sur la boucle locale. Arrêt avec Ctrl C dans le terminal qui l’a lancé. Si le port est déjà utilisé, ouvrir la prévisualisation existante ou choisir `PORT=4174 ./projet demo` et ouvrir [le port 4174](http://127.0.0.1:4174/).

**Parcours conseillé** — Cliquer sur « Explorer l’exemple », comparer la ligne 62, marquer le dossier puis simuler la correction. Annuler, ouvrir les autres écarts et afficher « Rapport Excel ». Les statuts sont temporaires. Fermer puis rouvrir le message préserve vos modifications dans l’onglet tant que les deux champs de départ restent identiques. Recharger la page ou utiliser « Réinitialiser » pour retrouver l’état d’origine. Les téléchargements correspondent toujours à la clôture initiale.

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

La graine est 202611. Le générateur crée 60 dossiers conformes et les cas ci-dessous. L’écart signé en centimes représente le montant attendu à la vente moins la préfacturation. Le coût d’achat sert de contexte et une marge normale est admise.

| Dossier | Source et préfacturation | Décision |
|---|---|---|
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
- Les ancres sont `#demo`, `#fichiers`, `#prestation`, `#tarif`, `#questions` et `#contact`. Le texte, la première comparaison et les téléchargements restent disponibles sans JavaScript.
- Les événements DOM `controle:ouverture`, `controle:examen`, `controle:telechargement` et `controle:preparation` sont sans données personnelles et sans transmission. Ils signalent des interactions. Ils ne mesurent ni rendez-vous reçu ni vente.

## Recette réalisée

Les [résultats navigateur](captures/recette.json) et les captures sont locaux. Les largeurs testées sont 1440, 1366, 1024, 768, 390 et 360 px, dans Chromium et WebKit. Les essais couvrent les filtres, les cas, la correction et son annulation, les statuts, les onglets, les FAQ, la navigation clavier, le focus, Échap, la réduction des animations, le contact, les liens locaux et les téléchargements. La copie a été vérifiée dans Chromium. La sélection manuelle a été testée dans les deux moteurs. Les options de courriel et de réservation ont été vérifiées en mémoire sans ouvrir les liens externes.

- 18 tests Python. Reconstruction isolée réussie. Contrôle du classeur par réouverture et vérification de la synthèse après recalcul avec Artifact Tool.
- 12 parcours navigateur, 180 contrôles de disposition et 36 téléchargements comparés octet par octet. Aucun débordement horizontal de la page, aucune erreur de console ni requête externe observée dans ces parcours.
- 10 analyses axe-core sur cinq états en 1440 et 390 px, sans violation détectée pour les règles WCAG 2.0 et 2.1 A/AA exécutées. Les contrastes mesurés dans Chromium et WebKit sont de 13,58 pour 1 sur le titre, 6,91 pour 1 sur le texte courant, 8,41 pour 1 sur le bouton principal et l’annotation manuscrite, 7,18 pour 1 sur la mention d’exposition.
- Les essais utilisent des tailles de fenêtre simulées. Il reste à essayer un iPhone physique, VoiceOver et Microsoft Excel natif. Aucun audit complet d’accessibilité ni test de conversion commerciale n’a été réalisé.

## Avant toute diffusion publique

1. Confirmer le nom, le prix et une adresse professionnelle dans `config.json`. Le champ `rendezVous` accepte un lien HTTPS facultatif. En l’état, le visiteur prépare puis copie son message. Aucun envoi ne part du site.
2. Renseigner les mentions de l’éditeur, le statut, l’immatriculation applicable, le siège, la direction de publication et l’hébergeur. Compléter le texte de confidentialité selon les outils et traitements réellement utilisés. Faire vérifier ces éléments avant diffusion.
3. Définir avec le client le transfert, les accès et la conservation. Le dossier ignoré par Git ne garantit ni chiffrement ni absence de synchronisation du Bureau par macOS. Vérifier les réglages de stockage avant toute donnée réelle.
4. Après validation, choisir l’hébergement et l’URL. Mettre à jour les métadonnées de partage avec les URL absolues, vérifier la carte et les liens, retirer la directive `noindex` de la page uniquement lorsque l’indexation est souhaitée. Le serveur de prévisualisation conserve son propre en-tête de non-indexation.
5. Relancer la recette et ne transférer que le contenu contrôlé de `dist/`. Conserver hors ligne les scripts, notes, captures et dossiers de travail.
