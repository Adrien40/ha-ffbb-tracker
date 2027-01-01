# FFBB Tracker - Journal des modifications

Toutes les modifications notables du projet sont documentées dans ce fichier.
Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/).

## [1.5.0] — 2027-01-01

# 🏀🏀🏀🏀🏀🏀🏀🏀🏀🏀

### ✨ Nouveautés
- **Carte Lovelace intégrée** : la carte **FFBB Tracker Card** est désormais livrée directement dans l'intégration (`custom_components/ffbb_tracker/www/`) et enregistrée automatiquement dans vos ressources Lovelace (avec gestion automatique du cache lors des mises à jour). Une seule installation fournit désormais l'intégration et la carte, sous un numéro de version unique (`1.5.0`).
- **Transition douce pour les utilisateurs existants** : si vous aviez déjà installé le dépôt séparé `ha-ffbb-tracker-card`, une alerte non bloquante dans **Paramètres > Système > Corrections** vous invite à le désinstaller sans rien perdre sur vos tableaux de bord.

# 🏀🏀🏀🏀🏀🏀🏀🏀🏀🏀

## [1.1.1] — 2026-12-09

# 🏀🏀🏀🏀🏀🏀🏀🏀🏀🏀

### 🔧 Modifications
- **Version minimale de Home Assistant relevée à 2026.7.0** (2026.3.0 en 1.0.0, 2026.6.0 en 1.1.0). Home Assistant 2026.7.0 corrige une faille XSS dans la carte Statistics Graph ([CVE-2026-91130](https://github.com/advisories/GHSA-wx4m-69m9-gx3m)), l'intégration l'exige donc désormais. Mettez Home Assistant à jour avant d'installer cette version de l'intégration.

### 🐛 Corrections
- Les fenêtres de réparation (changement de saison, changement de phase) affichent désormais le nom personnalisé de l'équipe, comme l'alerte elle-même, au lieu du nom officiel FFBB.

# 🏀🏀🏀🏀🏀🏀🏀🏀🏀🏀

## [1.1.0] — 2026-12-08

# 🏀🏀🏀🏀🏀🏀🏀🏀🏀🏀

### ✨ Nouveautés
- **Nom personnalisé de l'équipe (`custom_team_name`)** : nom d'affichage optionnel réglable dès l'ajout de l'équipe et dans les options de l'intégration. Se propage automatiquement au nouveau capteur `Équipe`, aux attributs de poule, au calendrier, au classement, aux services et à `ha-ffbb-tracker-card`, tout en conservant le nom officiel FFBB pour l'appareil.
- **Nouveau capteur `Équipe` (`sensor.*_equipe`)** : expose le nom d'affichage actif en état et les attributs `official_name`, `custom_name`, `competition` et `engagement_id` pour vos cartes et automatisations.

### 🙏 Remerciements
- Merci à [@developpeurbox](https://github.com/developpeurbox) pour l'issue [#3](https://github.com/Adrien40/ha-ffbb-tracker/issues/3) !

# 🏀🏀🏀🏀🏀🏀🏀🏀🏀🏀

## [1.0.0] — 2026-12-02

# 🏀🏀🏀🏀🏀🏀🏀🏀🏀🏀

### ✨ Nouveautés
- Première version stable.

# 🏀🏀🏀🏀🏀🏀🏀🏀🏀🏀
