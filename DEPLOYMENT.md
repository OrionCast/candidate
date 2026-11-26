# Déploiement sur PlanetHoster (panneau N0C)

Ce guide met en ligne le portail sur un hébergement Node.js + MySQL, sans aucun service externe :
base MySQL, comptes administrateurs et fichiers sont tous sur votre serveur.

> Ce guide n'a pas pu être essayé sur votre compte N0C. Les points qui dépendent de l'hébergeur
> sont signalés ; en cas de doute, le support PlanetHoster (ou votre revendeur) peut les confirmer.

## Ce qu'il faut avoir

- Une application **Node.js** (version 20 ou plus récente) dans le panneau : *Langages → Node.js*.
- Une base **MySQL / MariaDB** : *Bases de données → MySQL*.
- Environ **1 Go de mémoire** pour le processus et un disque inscriptible pour les fichiers envoyés.

## 1. Préparer la base de données

1. Dans *Bases de données → MySQL*, créez une base (par exemple `patn`) et un utilisateur ayant tous les droits dessus.
   Notez le nom exact de la base et de l'utilisateur (l'hébergeur y ajoute souvent un préfixe).
2. Ouvrez **phpMyAdmin**, sélectionnez la base, onglet **Importer**, choisissez le fichier
   [`db/schema.sql`](db/schema.sql) puis validez.
   Le script peut être rejoué sans danger : il ne recrée pas ce qui existe déjà.

## 2. Obtenir le paquet de déploiement

Le paquet doit être construit **sous Linux** : un paquet construit sous Windows est incomplet.

- **Avec GitHub** (recommandé) : onglet *Actions* du dépôt → *Paquet de déploiement* → dernière exécution →
  téléchargez l'artefact `patn-deploy`. Il contient `patn-deploy.zip`.
  Le paquet est reconstruit automatiquement à chaque mise à jour de la branche `main`.
- **En local** : sous Linux ou WSL, `sh scripts/make-package.sh` produit `patn-deploy.zip`.

## 3. Envoyer le paquet sur le serveur

Dans le *Gestionnaire de fichiers* du panneau :

1. Créez le dossier de l'application, par exemple `patn-app`, et envoyez-y `patn-deploy.zip`, puis extrayez-le.
   Le dossier doit contenir directement `server.js`, `node_modules`, `.next`…
2. Créez un dossier **à côté** (pas dedans) pour les fichiers des candidats, par exemple `patn-storage`.
   Ainsi, une mise à jour du site ne touche jamais aux documents déjà reçus.

## 4. Créer l'application Node.js

*Langages → Node.js → Créer* :

| Champ | Valeur |
|---|---|
| Version | la plus récente proposée (20 ou plus) |
| Répertoire d'application | `patn-app` |
| Domaine / URL | un sous-domaine dédié, par exemple `candidature.cciamb-cnia.cg` (à créer d'abord dans *Domaines*) |
| Fichier de démarrage | `server.js` |
| Mode | Production |

Ajoutez ensuite les **variables d'environnement** de l'application (les valeurs de [.env.example](.env.example)) :

| Variable | Valeur |
|---|---|
| `DB_HOST` | `localhost` (ou l'hôte indiqué par le panneau) |
| `DB_USER`, `DB_PASSWORD`, `DB_NAME` | ceux de l'étape 1 |
| `SESSION_SECRET` | une longue clé aléatoire (voir ci-dessous) |
| `STORAGE_DIR` | chemin complet du dossier `patn-storage`, par exemple `/home/votre-compte/patn-storage` |
| `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD` | le premier compte administrateur |
| `DB_POOL` | `2` si l'hébergeur limite le nombre de connexions |

Pour générer `SESSION_SECRET` : `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.

Démarrez (ou redémarrez) l'application.

## 5. Premier démarrage

1. Ouvrez `https://candidature.cciamb-cnia.cg/admin/login` et connectez-vous avec le compte
   `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD`. Le compte est créé à ce premier essai.
2. **Supprimez ensuite `ADMIN_BOOTSTRAP_EMAIL` et `ADMIN_BOOTSTRAP_PASSWORD`** des variables, puis redémarrez.
   Les comptes se gèrent désormais depuis l'onglet *Réglages → Administrateurs*.
3. Vérifiez : une candidature de test (avec photo), son apparition dans l'admin, le téléchargement du ZIP,
   la publication d'une actualité et d'une photo de galerie.
4. Dans *Réglages*, ajustez les dates de l'appel, les coordonnées et les villes. L'interrupteur
   « Fermer le formulaire en dehors de la période » est désactivé par défaut.

## Mettre à jour le site

1. Téléchargez le nouveau paquet (étape 2).
2. Dans `patn-app`, supprimez l'ancien contenu et extrayez le nouveau. **Ne touchez pas à `patn-storage`.**
3. Si `db/schema.sql` a changé, importez-le de nouveau dans phpMyAdmin.
4. Redémarrez l'application.

## Sauvegardes

À faire régulièrement (et avant chaque mise à jour) :

- **Base de données** : phpMyAdmin → *Exporter*.
- **Fichiers** : copie du dossier `patn-storage`.

Les pièces d'identité sont des données sensibles : stockez les sauvegardes dans un endroit protégé.

## En cas de problème

| Symptôme | Piste |
|---|---|
| « Base de données non configurée » | variables `DB_*` manquantes ou fausses |
| « SESSION_SECRET manquant » | `SESSION_SECRET` absent ou de moins de 32 caractères |
| Impossible de rester connecté en admin | le site doit être servi en **https** ; sinon `SESSION_COOKIE_SECURE=false` (test uniquement) |
| « Les fichiers envoyés sont trop volumineux » | le serveur web de l'hébergeur limite la taille des envois : demandez au support de l'autoriser à **au moins 130 Mo** (4 documents de 30 Mo + une photo) |
| Erreur de connexion MySQL « too many connections » | baissez `DB_POOL` à `1` ou `2` |
| Les anciennes données ont disparu après une mise à jour | `STORAGE_DIR` pointait dans le dossier de l'application : déplacez-le à côté |

## Développer en local

1. Installez MySQL ou MariaDB (XAMPP convient), créez une base et importez `db/schema.sql`.
2. Copiez `.env.example` en `.env.local` et renseignez-le (`SESSION_COOKIE_SECURE=false` en http).
3. `pnpm install`, puis `pnpm dev` (par exemple `pnpm dev -p 3001`).
