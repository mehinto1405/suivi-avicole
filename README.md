# Suivi avicole

Prototype de suivi à distance d'une exploitation de poules pondeuses. Toutes les données sont fictives.

**Voir le prototype : https://mehinto1405.github.io/suivi-avicole/**

Chaque modification envoyée sur la branche `main` met la page à jour automatiquement.

| Fichier | Rôle |
| --- | --- |
| `engine.js` | Règles métier : indicateurs, alertes à quatre niveaux, délai d'attente, marge |
| `data.js` | Données d'exemple et reprise des anciennes sauvegardes |
| `app.js` | Écrans et actions des cinq rôles |
| `charts.js` | Courbes |
| `app.css` | Présentation |
| `jspdf.umd.min.js` | Bibliothèque jsPDF 2.5.1, pour les rapports PDF |
| `tests/` | Tests des règles métier : `node --test` |
