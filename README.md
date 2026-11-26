# Portail de candidature — Formation PATN (CCIAMB)

Application Next.js (React, TypeScript, Tailwind, shadcn/ui) avec une base **MySQL / MariaDB**, une
connexion administrateur propre à l'application et les fichiers stockés sur le disque du serveur.
Aucun service externe n'est nécessaire.

## Pages

- Public : accueil, actualités, galerie, candidature, contact.
- Administration (`/admin`) : suivi des candidatures (statut, ZIP, export CSV), actualités, galerie, réglages
  (période d'appel, coordonnées, villes, spécialités, résultats) et comptes administrateurs.

## Démarrer en local

1. Créez une base MySQL / MariaDB et importez [`db/schema.sql`](db/schema.sql).
2. Copiez [`.env.example`](.env.example) en `.env.local` et renseignez-le.
3. `pnpm install` puis `pnpm dev`.

## Structure utile

| Dossier | Contenu |
|---|---|
| `app/` | pages, Server Actions, routes d'envoi et de service des fichiers (`app/api`) |
| `components/` | interface (`ui/` = shadcn, `site/` = pages publiques, `admin/` = administration) |
| `lib/` | base de données (`db.ts`), session et mots de passe, stockage des fichiers, validation |
| `db/` | schéma SQL |
| `scripts/` | construction du paquet de déploiement |

## Mettre en ligne

Voir [DEPLOYMENT.md](DEPLOYMENT.md) (hébergement Node.js + MySQL type PlanetHoster N0C).
