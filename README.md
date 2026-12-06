# 🎄 Secret Santa de Noël

Application Secret Santa en français, thémée Noël (neige qui tombe, rouge/vert/or), sans aucune
dépendance externe : un petit serveur Node.js (modules natifs uniquement) + une page web statique.

## ✨ Fonctionnalités

- **Deux catégories de participants**
  - 🧑 **Adultes** : donnent 2 cadeaux (1 à un autre adulte + 1 à un enfant) et en reçoivent 1.
  - 🧸 **Enfants** : reçoivent uniquement 1 cadeau, offert par un adulte.
- **Règles du tirage au sort**
  - Chaque adulte offre exactement 1 cadeau à un autre adulte (jamais à soi-même) et 1 cadeau à un enfant.
  - Chaque enfant reçoit exactement 1 cadeau d'un adulte.
  - Il faut donc **autant d'adultes que d'enfants** (sinon le tirage est refusé avec un message clair).
  - Sans enfant inscrit, le tirage retombe sur le Secret Santa classique entre adultes.
- **Listes de souhaits** : chaque participant (adulte comme enfant) peut ajouter/supprimer ses souhaits.
- **Date et budget personnalisables** : nom de l'événement, date du échange de cadeaux et budget par cadeau,
  modifiables à tout moment et affichés en haut de la page.
- **Tirage au sort sécurisé** : chaque adulte découvre ses deux destinataires et leurs listes de souhaits
  via une fenêtre de révélation.

## ▶️ Lancer l'application

### Mode serveur (recommandé, multi-appareils)

```bash
npm start          # ou : node server.js
# puis ouvrir http://localhost:3000
```

La variable d'environnement `PORT` permet de changer le port (ex. `PORT=8080 npm start`).
Les données sont stockées dans `data.json` (créé automatiquement, ignoré par git) et **partagées entre tous les visiteurs**.

### Mode GitHub Pages (statique)

Le dépôt est aussi déployé automatiquement sur **GitHub Pages** (workflow `.github/workflows/pages.yml`, dossier `public/`).
Sans serveur, l'application fonctionne en mode hors-ligne : mêmes règles de tirage, mais les données sont stockées
dans le `localStorage` du navigateur (par appareil, idéal pour tester ou pour une utilisation sur une seule machine).
Un bandeau 📴 prévient quand ce mode est actif.

## 🗺️ API

| Méthode | Route | Description |
| --- | --- | --- |
| GET | `/api/state` | État complet (paramètres, participants, tirage effectué ?) |
| POST | `/api/participants` | Ajouter un participant `{ name, gives }` (`gives: false` = enfant) |
| DELETE | `/api/participants/:id` | Supprimer un participant (invalide le tirage) |
| PUT | `/api/settings` | Modifier `{ eventName, date, budget }` |
| POST | `/api/participants/:id/wishes` | Ajouter un souhait `{ text }` |
| DELETE | `/api/participants/:id/wishes/:wishId` | Supprimer un souhait |
| POST | `/api/draw` | Lancer le tirage au sort |
| POST | `/api/reset-draw` | Annuler le tirage |
| GET | `/api/assignment/:id` | Révéler le tirage d'un adulte (`{ giver, adult, kid }`) |
