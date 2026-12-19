# Tir au Canyon 🎯

> Ce dépôt contient aussi **Mon petit jardin** 🌱, une app pour téléphone où l'on fait pousser des plantes en vrai temps réel : voir [`jardin/`](jardin/README.md).

Un petit jeu de tir sur cibles en réalité virtuelle, pour **Meta Quest** (testé pour le Quest 2), fait en **WebXR** avec [three.js](https://threejs.org).
Il marche aussi sans casque, à la souris ou au doigt.

Tu as 60 secondes pour toucher un maximum de cibles dans un canyon au coucher du soleil.

| Où tu touches | Points |
|---|---|
| Centre doré | 100 |
| Anneaux | 50 ou 25 |
| Petite cible dorée (rapide) | 250 |

**Combo :** toutes les 3 touches d'affilée, le multiplicateur monte (x2, x3, jusqu'à x4). Un tir dans le vide le remet à zéro.

## Jouer avec le Quest

1. Le jeu doit être en ligne en **HTTPS** (le WebXR l'exige), par exemple avec GitHub Pages (voir plus bas).
2. Dans le casque, ouvre le **navigateur Meta Quest** et va à l'adresse du jeu.
3. Clique sur **« Entrer en VR »**.
4. Vise le panneau en bois et appuie sur la **gâchette** pour lancer la partie.

Les deux manettes sont des pistolets : tu peux tirer avec les deux mains.

## Jouer sans casque

Ouvre la page sur un ordinateur ou un téléphone, clique sur **« Jouer sans casque »**, puis vise et clique (ou tape du doigt) sur les cibles.

## Mettre le jeu en ligne avec GitHub Pages

Sur GitHub : **Settings → Pages → Source : Deploy from a branch**, choisis la branche du jeu et le dossier `/ (root)`.
Au bout d'une minute, le jeu est disponible à `https://<ton-pseudo>.github.io/<nom-du-dépôt>/`.

## Tester sur ton ordinateur

```bash
python3 -m http.server 8000
```

Puis ouvre http://localhost:8000.

## Les fichiers

- `index.html` : la page et le menu.
- `game.js` : tout le jeu (décor, cibles, tir, score, sons, VR). Les réglages sont en haut du fichier : `ROUND` règle la durée d'une partie, par exemple.
- `vendor/three.module.min.js` : la bibliothèque three.js (licence MIT), embarquée pour que le jeu marche sans dépendre d'un autre site.

## Idées pour la suite

- Des ennemis qui avancent vers toi, ou des bouteilles à faire exploser.
- Plusieurs niveaux, avec un décor différent à chaque niveau.
- Un tableau des meilleurs scores.
- Recharger son arme en la pointant vers le bas.
