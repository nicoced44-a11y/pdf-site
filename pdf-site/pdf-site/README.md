# PDF Site - Version Finale
Site minimal pour uploader, lire en ligne, classer automatiquement par catégorie et permettre le téléchargement public.

## Installation
1. Copier le dossier sur ton serveur ou VPS.
2. `npm install`
3. `node server.js`
4. Ouvrir `http://localhost:3000`

## Notes
- Les fichiers uploadés sont stockés dans `/uploads`.
- L'index se trouve dans `index.json` et les catégories dans `categories.json`.
- Pour une recherche à grande échelle, utilise Meilisearch / ElasticSearch.

