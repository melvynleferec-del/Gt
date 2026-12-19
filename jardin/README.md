# Mon petit jardin 🌱

Une petite app pour téléphone où tu sèmes des graines et tu t'en occupes comme dans la vraie vie.
**Tout pousse en vrai temps réel**, même quand l'app est fermée : un radis met environ 25 jours, une tomate cerise près de 3 mois.

Elle s'installe sur l'écran d'accueil (Android et iPhone) et marche même sans réseau.

## Les graines

| Graine | Germination | Récolte | Place préférée | Nuisibles |
|---|---|---|---|---|
| Cresson | 1 à 2 jours | ≈ 8 jours | Mi-ombre | aucun |
| Radis | ≈ 4 jours | ≈ 25 jours | Plein soleil | limaces |
| Laitue | ≈ 5 jours | ≈ 50 jours | Mi-ombre | limaces |
| Basilic | ≈ 7 jours | ≈ 45 jours, puis il repousse | Plein soleil | pucerons |
| Tournesol | ≈ 8 jours | fleur ouverte vers 75 jours | Plein soleil | pucerons |
| Tomate cerise | ≈ 7 jours | ≈ 85 jours, puis elle redonne | Plein soleil | pucerons |

## Prendre soin des plantes

- **L'eau** : la terre sèche petit à petit, plus vite le jour, au soleil et quand la plante est grande. Trop sèche, la plante fane ; détrempée, ses racines pourrissent.
- **La lumière** : chaque pot peut être mis au plein soleil, à la mi-ombre ou à l'ombre. Mal placée, la plante pousse lentement. Le ciel de l'app suit le vrai jour et la vraie nuit (calés sur la France), et l'app passe en mode nuit quand il fait nuit dehors.
- **L'engrais** : dès les premières vraies feuilles, il fait pousser 25 % plus vite pendant 10 jours. Trop tôt, ou moins de 7 jours après le précédent, il brûle les racines.
- **Les nuisibles** : les pucerons arrivent le jour et se multiplient, les limaces sortent la nuit. On les enlève en les touchant sur la plante.
- **La santé** : une plante oubliée fane, puis meurt au bout de quelques jours. Bien soignée, elle reprend des forces.

Quand tu reviens après une absence, l'app te dit ce qui s'est passé (germination, soif, pucerons…) et ce qu'il faut faire.

## Installer l'app sur ton téléphone

1. Mets le dépôt en ligne avec GitHub Pages : **Settings → Pages → Source : Deploy from a branch**, choisis la branche et le dossier `/ (root)`.
2. L'app est alors à l'adresse `https://<ton-pseudo>.github.io/<nom-du-dépôt>/jardin/`.
3. Sur **Android** (Chrome) : ouvre l'adresse, puis menu **⋮ → Installer l'application** (ou le bouton « Installer l'app » de l'onglet Graines).
4. Sur **iPhone** (Safari) : ouvre l'adresse, touche **Partager → Sur l'écran d'accueil**.

Le jardin est enregistré sur le téléphone. L'onglet Récoltes permet de copier un code de sauvegarde pour le retrouver sur un autre appareil.

## Mode démo

Pour voir les plantes pousser vite, ajoute `?vitesse=3600` à l'adresse : une seconde devient une heure (`?vitesse=86400` : une seconde = un jour).
Le mode démo utilise un jardin à part : ton vrai jardin n'est pas touché.

## Tester sur ton ordinateur

Depuis la racine du dépôt :

```bash
python3 -m http.server 8000
```

Puis ouvre http://localhost:8000/jardin/ (avec `?vitesse=3600` pour la démo).

Les tests de la simulation se lancent avec Node.js :

```bash
node --test jardin/tests/sim.test.mjs
```

## Les fichiers

- `index.html` et `style.css` : la page et son style.
- `app.js` : l'interface (le jardin, la fiche de chaque plante, les graines, les récoltes, la sauvegarde).
- `sim.js` : la simulation en temps réel (la terre qui sèche, la croissance, la santé, les nuisibles, le jour et la nuit).
- `species.js` : les graines et leurs réglages (durées, besoin en eau, lumière…). C'est ici qu'on ajoute une nouvelle graine.
- `draw.js` : les dessins des pots et des plantes, qui grandissent un peu chaque minute.
- `sw.js` et `manifest.webmanifest` : ce qui permet d'installer l'app et de l'ouvrir sans réseau. Change `VERSION` dans `sw.js` après chaque modification pour que les téléphones prennent la nouvelle version.
- `icons/` : les icônes de l'app.

## Idées pour la suite

- Des notifications pour prévenir quand une plante a soif (il faudrait un petit serveur).
- La météo du jour qui change l'arrosage (pluie, canicule).
- De nouvelles graines : fraisier, menthe, haricot, citrouille…
- Récolter des graines sur les plantes pour les ressemer.
