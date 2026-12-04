# MuséArcade — Le Musée des réussites de l’Humanité (2006 → 2046) en casse-briques 3D

**MuséArcade** revisite le classique casse-briques en 3D pour le défi **« Casse-site » (Site breaker)** de **Capgemini**, en s'appuyant directement sur le sujet national de la **Nuit de l'Info 2026** (*Le Musée des réussites de l'Humanité, de 2006 à 2046*).

Le projet réunit deux expériences complémentaires :

1. **Une galerie interactive du Musée 2046** : 24 avancées majeures réparties sur 20 années clés (de 2007 à 2046) et 10 domaines scientifiques ou sociétaux, consultables sous forme de fiches détaillées (avec sources Wikipédia pour les découvertes réelles jusqu'en 2026, et récits clairement identifiés comme *« Souvenirs du futur / Fiction »* après 2026).
2. **Un casse-site d'arcade en 3D** : au lancement d'une partie, la page d'accueil plonge vers la caméra et chaque année devient **une page web reconstruite dans l'espace 3D** où tout se détruit — barre de navigation, étiquettes de catégorie, mots du titre un par un, paragraphes d'histoire, bouton d'action et modèle 3D de l'invention découpé en fragments.

---

## Sommaire

- [Aperçu des fonctionnalités](#aperçu-des-fonctionnalités)
- [Technologies utilisées](#technologies-utilisées)
- [Lancer le projet](#lancer-le-projet)
- [Structure des fichiers](#structure-des-fichiers)
- [Architecture](#architecture)
- [Mécaniques de jeu](#mécaniques-de-jeu)
- [Modèles 3D procéduraux et effets](#modèles-3d-procéduraux-et-effets)
- [Langues et accessibilité](#langues-et-accessibilité)
- [Données enregistrées dans le navigateur](#données-enregistrées-dans-le-navigateur)

---

## Aperçu des fonctionnalités

| Partie | Description |
|---|---|
| **Accueil & Musée** | Anneau 3D de reliques en arrière-plan (*attract mode*), sélection directe du mode de jeu, grille des 20 années jouables et ouverture des fiches complètes de chaque invention |
| **Fiches d'exposition** | Fenêtre modale (`<dialog>`) présentant l'histoire complète, les auteurs, le lieu, le lien Wikipédia (découvertes réelles) et la navigation vers les réalisations liées |
| **Pages-niveaux 3D** | 1 année = 1 niveau mis en page comme un site web 3D (barre de navigation, carte 3D découpée en grille 3×3, tags, titre mot à mot, texte, bouton, auteurs) |
| **Destruction physique** | Les briques de texte se déchirent en éclats irréguliers qui tombent sous la gravité ; les morceaux de reliques 3D se détachent jusqu'à l'onde de choc finale |
| **4 modes de jeu** | **Histoire** (2007 → 2046), **Infini** (boucle accélérée), **Rush** (contre-la-montre), **Zen** (vies illimitées) |
| **6 bonus (capsules)** | Multi-balle, Raquette large, Ralenti, Boule de feu, Balle guidée, Vie bonus |
| **3 langues (dont RTL)** | Français, anglais et arabe (interface et mise en page 3D des niveaux inversées de droite à gauche) |

---

## Technologies utilisées

| Technologie | Rôle |
|---|---|
| **Next.js 14** (App Router) | Framework React, rendu, découpage du bundle et déploiement |
| **React 18** | Page d'accueil, fiches du musée, HUD, menus de réglages, pause et résultats |
| **TypeScript 5** | Typage statique de l'ensemble du projet |
| **Three.js 0.187** | Scène 3D, reliques procédurales, découpe par plans de clipping WebGL, post-traitement (`UnrealBloomPass`, `RGBShiftShader`) |
| **GSAP 3.15** | Transitions de plongée caméra, carte d'année en voxels 3D et rebonds élastiques |
| **Web Audio API** | Synthèse sonore temps réel (aucun fichier audio externe) |
| **CSS & Tailwind Base** | Design sombre néon (*Epilogue* + *JetBrains Mono*), animations d'interface |
| **Vercel** | Configuration d'hébergement (`vercel.json`) |

Aucune base de données ni serveur externe : tout fonctionne côté navigateur.

---

## Lancer le projet

Prérequis : **Node.js 18.17+** et `npm`.

```bash
npm install
npm run dev
```

L'application est accessible sur `http://localhost:3000`.

Build et lancement de production :

```bash
npm run build
npm start
```

Vérification des types TypeScript :

```bash
npx tsc --noEmit -p .
```

---

## Structure des fichiers

```text
app/
  layout.tsx             Métadonnées « MuséArcade », polices Epilogue & JetBrains Mono
  page.tsx               Point d'entrée client : état de la langue (FR / EN / AR) et direction LTR/RTL
  globals.css            Styles de la page d'accueil, de la grille des années et des fiches du musée
  game.css               Styles du HUD, de la carte voxel d'année, des bonus actifs et des modales

components/
  HomePage.tsx           Page d'accueil du musée : navigation, modes, grille des années, légende des bonus
  ExhibitSheet.tsx       Fiche détaillée (<dialog>) d'une découverte ou fiction du musée
  GameEngine.tsx         Orchestration du jeu : HUD, carte d'année en voxels 3D, entrées clavier/souris/tactile, menus
  yearArena.ts           Moteur 3D Three.js : génération des pages-niveaux, physique 2D sur plan z=0, reliques, éclats
  PowerIcon.tsx          Rendu SVG unifié des icônes de bonus
  LanguageSelect.tsx     Sélecteur de langue EN / FR / AR
  sound.ts               Synthétiseur Web Audio (raquette, casse, combo, bonus, transition, perte de balle)

lib/
  museum.ts              Données trilingues des 4 salles (2006–2046), 10 catégories et 24 inventions
  powers.ts              Définition des 6 bonus et des 4 modes de jeu
  i18n.ts                Traductions trilingues de l'accueil, du HUD et des écrans du jeu

public/
  musearcade.svg         Icône du projet
```

---

## Architecture

### Superposition Accueil + Arène 3D

`GameEngine.tsx` monte en permanence le canevas WebGL (`yearArena.ts`, importé dynamiquement) sous l'interface :

- **Mode `idle` / `setup` (Accueil)** : l'arène tourne en arrière-plan (*attract mode*) avec un tunnel d'anneaux néon, un champ d'étoiles et un carrousel des 10 reliques 3D tout en laissant la page HTML (`HomePage.tsx`) entièrement navigable et accessible.
- **Plongée vers une année (`leaveSite` + `travel`)** : au clic sur *« Lancer la partie »* (ou sur une année précise), la page HTML zoome vers l'avant et s'efface pendant que la caméra traverse l'anneau 3D. Une **carte d'année en cubes voxels 3D** (`YearCard`) s'assemble dans le vide, puis se fissure et s'effondre comme une brique avant l'apparition de la page 3D de l'année.
- **Mise en page adaptative des briques (`plan` & `buildLevel`)** : pour chaque année, le moteur compose dynamiquement une page web 3D (1 ou 2 colonnes, image à côté ou au-dessus, sens LTR ou RTL) à l'échelle optimale afin de toujours préserver une zone de réaction confortable au-dessus de la raquette.

---

## Mécaniques de jeu

### Commandes

| Action | Souris / Tactile | Clavier |
|---|---|---|
| Déplacer la raquette | Déplacer la souris ou glisser le doigt | `←` `→` ou `A` / `D` |
| Lancer la balle | Clic / toucher l'écran | `Espace`, `Entrée` ou `↑` |
| Passer à l'année suivante (dès 70 % détruit) | Bouton « Année suivante » du HUD | `N` |
| Pause / Reprise | Bouton pause du HUD | `Échap` ou `P` (`Espace` pour reprendre) |
| Démarrage / Relance rapide | Bouton principal | `F` |
| Raccourci démonstration jury (destruction en chaîne) | — | `Maj + N` (`Shift + N`) |

### Modes de jeu

| Mode | Règle |
|---|---|
| **Histoire** (`story`) | Traverser les 20 années dans l'ordre, de 2007 à 2046 (ou depuis l'année choisie sur l'accueil) |
| **Infini** (`endless`) | Les années bouclent indéfiniment avec une vitesse accrue à chaque tour (+12 % par tour) |
| **Rush** (`rush`) | Départ avec 90 secondes : chaque année franchie ajoute +20 s, une balle perdue retire 5 s |
| **Zen** (`zen`) | Vies illimitées (`∞`) pour explorer et tout briser à son rythme |

### Niveaux de difficulté

| Difficulté | Vitesse de la balle | Taille de la raquette | Particularité |
|---|---|---|---|
| **Tranquille** (`Chill`) | × 0,80 | × 1,35 | Idéal pour découvrir les expositions |
| **Normal** | × 1,00 | × 1,00 | Équilibrage standard |
| **Chaos** | × 1,22 | × 0,78 | Les rangées de briques dérivent latéralement |

### Portail des 70 %, combos et score

- **Combos** : enchaîner les briques sans retoucher la raquette applique un multiplicateur `×2` (dès 3 coups), `×3` (dès 5 coups) et `×5` (dès 8 coups).
- **Portail à 70 %** : dès que 70 % des briques d'une année sont détruites, le passage vers l'année suivante s'ouvre (`N`, bonus `+250 × niveau`). Détruire **100 %** de la page déclenche automatiquement la transition avec un bonus **PARFAIT** (`+600 × niveau`).

### Les 6 bonus

Chaque modèle 3D d'invention entièrement brisé lâche une capsule (et certaines briques de texte également, selon un tirage sans doublon immédiat) :

| Bonus | Durée | Effet |
|---|---|---|
| **Multi-balle** | Immédiat | Divise la balle en trois (jusqu'à 8 balles simultanées) |
| **Raquette large** | 12 s | Élargit la raquette de 50 % |
| **Ralenti** | 10 s | Réduit la vitesse des balles de 38 % |
| **Boule de feu** | 7 s | Traverse toutes les briques de texte et de reliques sans rebondir |
| **Balle guidée** | 10 s | Courbe la trajectoire montante de la balle vers la brique la plus proche |
| **Vie bonus** | Immédiat | Ajoute +1 vie en réserve (ou +10 s en mode Rush) |

---

## Modèles 3D procéduraux et effets

- **10 reliques 3D générées en code** (`relic` dans `yearArena.ts`), une par catégorie du musée : planète annelée (*Astronomie*), orbitales atomiques (*Physique*), fusée (*Espace*), double hélice d'ADN (*Biotechnologies*), icosaèdre neuronal (*IA*), gélule (*Médecine*), éclair extrudé (*Énergie*), éolienne animée (*Climat*), arbre low-poly (*Nature*) et globe connecté (*Société*).
- **Découpe dynamique en 3×3 (`splitModel`)** : chaque modèle est cloné dans les cellules occupées d'une grille 3×3 et découpé par 4 plans de clipping locaux (`THREE.Plane`) qui suivent le fragment lorsqu'il oscille puis tombe.
- **Post-traitement et audio** : halo lumineux (`UnrealBloomPass`), aberration chromatique dynamique lors des plongées et de la destruction complète d'une invention (`RGBShiftShader`), et effets sonores synthétisés à la volée (`sound.ts`).

---

## Langues et accessibilité

- **Français, Anglais et Arabe (`dir="rtl"`)** : l'interface HTML comme l'algorithme de mise en page 3D des niveaux (`opts.rtl`) s'adaptent automatiquement au sens de lecture.
- **Réduction des mouvements (`prefers-reduced-motion`)** : désactive les plongées rapides, secousses d'écran, aberrations chromatiques et oscillations superflues tout en préservant l'intégralité du gameplay.
- **Navigation clavier et lecteurs d'écran** : modales sémantiques (`<dialog>` et `role="dialog"`), annonces `role="status"`, gestion de l'attribut `inert` sur l'accueil pendant une partie, pause automatique au changement d'onglet, et repli visuel propre (`data-nogl`) si WebGL est indisponible.

---

## Données enregistrées dans le navigateur

Tout est conservé localement dans `localStorage` :

| Clé | Contenu |
|---|---|
| `casse-settings` | Préférences du joueur (mode, difficulté, vies, fréquence des bonus, tremblement, son) |
| `casse-best-story` | Meilleur score en mode Histoire |
| `casse-best-endless` | Meilleur score en mode Infini |
| `casse-best-rush` | Meilleur score en mode Rush |
| `casse-best-zen` | Meilleur score en mode Zen |
