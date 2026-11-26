-- Portail de candidature : schéma MySQL / MariaDB (utf8mb4).
--
-- À importer UNE fois, dans phpMyAdmin (onglet « Importer », ou « SQL » en collant le contenu),
-- après avoir sélectionné la base du projet. Le script est rejouable sans danger : il ne
-- recrée pas ce qui existe déjà et n'ajoute les contenus de départ que dans les tables vides.
--
-- Toutes les dates sont stockées en UTC. Aucun mot de passe n'est créé ici : le premier compte
-- administrateur est créé au premier démarrage à partir des variables ADMIN_BOOTSTRAP_*.

SET NAMES utf8mb4;

-- ───────────── Administrateurs ─────────────
CREATE TABLE IF NOT EXISTS admins (
  id            CHAR(36)     NOT NULL,
  email         VARCHAR(180) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  active        TINYINT(1)   NOT NULL DEFAULT 1,
  created_at    DATETIME(3)  NOT NULL,
  last_login_at DATETIME(3)  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY admins_email_unique (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Limite de fréquence (tentatives de connexion, dépôts) : clés hachées, purgées automatiquement.
CREATE TABLE IF NOT EXISTS rate_events (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  kind       VARCHAR(30)     NOT NULL,
  rkey       CHAR(64)        NOT NULL,
  created_at DATETIME(3)     NOT NULL,
  PRIMARY KEY (id),
  KEY rate_events_lookup (kind, rkey, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────── Candidatures ─────────────
CREATE TABLE IF NOT EXISTS candidates (
  id              CHAR(36)     NOT NULL,
  ref             VARCHAR(32)  NOT NULL,
  full_name       VARCHAR(140) NOT NULL,
  email           VARCHAR(180) NULL,
  phone           VARCHAR(30)  NOT NULL,
  city            VARCHAR(100) NOT NULL,
  address         VARCHAR(255) NOT NULL,
  date_of_birth   DATE         NULL,
  place_of_birth  VARCHAR(120) NULL,
  bac_type        VARCHAR(10)  NULL,
  bac_year        SMALLINT     NULL,
  specialty       VARCHAR(100) NULL,
  photo_file      VARCHAR(255) NULL,
  id_file         VARCHAR(255) NOT NULL,
  diploma_file    VARCHAR(255) NOT NULL,
  cv_file         VARCHAR(255) NOT NULL,
  motivation_file VARCHAR(255) NOT NULL,
  status          ENUM('pending', 'accepted', 'rejected') NOT NULL DEFAULT 'pending',
  created_at      DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY candidates_ref_unique (ref),
  KEY candidates_city_idx (city),
  KEY candidates_status_idx (status),
  KEY candidates_created_idx (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────── Villes et spécialités proposées sur le formulaire ─────────────
-- La collation _ci rend l'unicité insensible à la casse et aux accents.
CREATE TABLE IF NOT EXISTS cities (
  id         CHAR(36)     NOT NULL,
  name       VARCHAR(100) NOT NULL,
  active     TINYINT(1)   NOT NULL DEFAULT 1,
  created_at DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY cities_name_unique (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS specialties (
  id         CHAR(36)     NOT NULL,
  name       VARCHAR(100) NOT NULL,
  active     TINYINT(1)   NOT NULL DEFAULT 1,
  created_at DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY specialties_name_unique (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────── Publication des résultats (une seule ligne) ─────────────
CREATE TABLE IF NOT EXISTS publication (
  id         TINYINT UNSIGNED NOT NULL,
  content    TEXT             NOT NULL,
  pdf_file   VARCHAR(255)     NULL,
  updated_at DATETIME(3)      NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────── Réglages du site (une seule ligne) ─────────────
CREATE TABLE IF NOT EXISTS site_settings (
  id              TINYINT UNSIGNED NOT NULL,
  apply_opens_at  DATETIME(3)      NULL,
  apply_closes_at DATETIME(3)      NULL,
  enforce_window  TINYINT(1)       NOT NULL DEFAULT 0,
  places_count    INT UNSIGNED     NOT NULL DEFAULT 300,
  phone_primary   VARCHAR(40)      NOT NULL DEFAULT '',
  phone_secondary VARCHAR(40)      NOT NULL DEFAULT '',
  contact_email   VARCHAR(180)     NOT NULL DEFAULT '',
  address         VARCHAR(255)     NOT NULL DEFAULT '',
  updated_at      DATETIME(3)      NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────── Actualités ─────────────
CREATE TABLE IF NOT EXISTS news (
  id           CHAR(36)     NOT NULL,
  title        VARCHAR(200) NOT NULL,
  body         TEXT         NOT NULL,
  category     ENUM('Guides pratiques', 'Conseils', 'Suivi des dossiers') NOT NULL,
  badge        VARCHAR(40)  NOT NULL DEFAULT 'Information',
  tone         ENUM('info', 'warning', 'danger') NOT NULL DEFAULT 'info',
  kicker       VARCHAR(80)  NOT NULL DEFAULT '',
  link_label   VARCHAR(80)  NOT NULL DEFAULT '',
  link_href    VARCHAR(300) NOT NULL DEFAULT '',
  meta         VARCHAR(80)  NOT NULL DEFAULT '',
  published    TINYINT(1)   NOT NULL DEFAULT 1,
  published_at DATETIME(3)  NOT NULL,
  created_at   DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  KEY news_published_idx (published, published_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ───────────── Galerie ─────────────
CREATE TABLE IF NOT EXISTS gallery_items (
  id           CHAR(36)     NOT NULL,
  category     ENUM('formation', 'atelier', 'evenement', 'campus') NOT NULL,
  title        VARCHAR(200) NOT NULL,
  place        VARCHAR(120) NOT NULL DEFAULT '',
  size         ENUM('wide', 'tall') NULL,
  image_path   VARCHAR(255) NULL,
  external_url VARCHAR(500) NULL,
  published    TINYINT(1)   NOT NULL DEFAULT 1,
  sort_order   INT          NOT NULL DEFAULT 0,
  created_at   DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  KEY gallery_order_idx (sort_order, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ═════════════ Contenus de départ ═════════════

INSERT IGNORE INTO publication (id, content, pdf_file, updated_at)
VALUES (1, 'Les résultats ne sont pas encore publiés.', NULL, UTC_TIMESTAMP(3));

-- Appel du 23 novembre au 6 décembre 2026 (heure de Brazzaville, UTC+1), non imposé par défaut.
INSERT IGNORE INTO site_settings
  (id, apply_opens_at, apply_closes_at, enforce_window, places_count, phone_primary, phone_secondary, contact_email, address, updated_at)
VALUES
  (1, '2026-11-22 23:00:00.000', '2026-12-06 22:59:59.000', 0, 300,
   '+242 06 895 32 75', '+242 05 745 89 42', 'formationpatn@cciamb-cnia.cg',
   '92 Avenue Amilcar CABRAL, Centre-ville, Brazzaville', UTC_TIMESTAMP(3));

INSERT IGNORE INTO cities (id, name, active, created_at) VALUES
  (UUID(), 'Brazzaville', 1, UTC_TIMESTAMP(3)),
  (UUID(), 'Pointe-Noire', 1, UTC_TIMESTAMP(3));

INSERT IGNORE INTO specialties (id, name, active, created_at) VALUES
  (UUID(), 'Infrastructure Réseaux et Connectivité', 1, UTC_TIMESTAMP(3)),
  (UUID(), 'Infrastructure Cloud', 1, UTC_TIMESTAMP(3));

-- Actualités d'illustration (uniquement si la table est vide)
INSERT INTO news (id, title, body, category, badge, tone, kicker, link_label, link_href, meta, published, published_at, created_at)
SELECT UUID(), t.title, t.body, t.category, t.badge, t.tone, t.kicker, t.link_label, t.link_href, t.meta, 1,
       DATE_SUB(UTC_TIMESTAMP(3), INTERVAL t.ord MINUTE), UTC_TIMESTAMP(3)
FROM (
  SELECT 0 AS ord,
         'Comment bien préparer et structurer son dossier de candidature ?' AS title,
         'Avant de valider votre formulaire en ligne, vérifiez l''exactitude de vos coordonnées personnelles, la validité de votre pièce d''identité nationale et la numérisation complète de vos diplômes requis.' AS body,
         'Guides pratiques' AS category, 'Information pratique' AS badge, 'info' AS tone, 'Candidature en ligne' AS kicker,
         'Accéder au formulaire de dépôt' AS link_label, '/candidature' AS link_href, 'Temps de lecture : 3 min' AS meta
  UNION ALL
  SELECT 1, 'Vérifiez la lisibilité et le format de vos pièces jointes',
         'Les documents flous ou incomplets peuvent entraîner un retard dans le traitement de votre demande. Assurez-vous d''utiliser le format PDF ou JPG et de ne pas dépasser la taille maximale tolérée.',
         'Conseils', 'À retenir', 'warning', 'Conseil aux candidats',
         'Voir les consignes requises', '/candidature', 'Documents requis'
  UNION ALL
  SELECT 2, 'Conservez précieusement votre code de référence',
         'Dès la confirmation de votre dépôt, un numéro d''enregistrement unique vous est attribué. Ce code est obligatoire pour effectuer tout suivi ou adresser une demande d''assistance.',
         'Suivi des dossiers', 'Important', 'danger', 'Après soumission',
         'Obtenir de l''aide / Contact', '/contact', 'Suivi dossier'
) AS t
WHERE NOT EXISTS (SELECT 1 FROM news);

-- Photos d'illustration de la galerie (uniquement si la table est vide)
INSERT INTO gallery_items (id, category, title, place, size, external_url, published, sort_order, created_at)
SELECT UUID(), g.category, g.title, g.place, g.size, g.external_url, 1, g.sort_order, UTC_TIMESTAMP(3)
FROM (
  SELECT 1 AS sort_order, 'formation' AS category, 'Session d''ouverture — Promotion 2026' AS title, 'Brazzaville · CCIAMB' AS place, 'wide' AS size, 'https://images.unsplash.com/photo-1517048676732-d65bc937f952' AS external_url
  UNION ALL SELECT 2, 'atelier', 'Atelier pratique — Administration réseau', 'Configuration et sécurité', 'tall', 'https://images.unsplash.com/photo-1531482615713-2afd69097998'
  UNION ALL SELECT 3, 'campus', 'Campus numérique — Salle de formation', 'Pointe-Noire', NULL, 'https://images.unsplash.com/photo-1497366216548-37526070297c'
  UNION ALL SELECT 4, 'formation', 'Travail collaboratif entre apprenants', 'Projets en équipe', NULL, 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f'
  UNION ALL SELECT 5, 'evenement', 'Cérémonie de lancement officiel', 'Autorités et partenaires', 'wide', 'https://images.unsplash.com/photo-1540575467063-178a50c2df87'
  UNION ALL SELECT 6, 'atelier', 'Atelier Cloud — Virtualisation', 'AWS · Azure · GCP', NULL, 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3'
  UNION ALL SELECT 7, 'campus', 'Espace de travail collaboratif', 'Salles équipées', NULL, 'https://images.unsplash.com/photo-1524178232363-1fb2b075b655'
  UNION ALL SELECT 8, 'formation', 'Session de mentorat avec les formateurs', 'Accompagnement personnalisé', NULL, 'https://images.unsplash.com/photo-1522071820081-009f0129c71c'
  UNION ALL SELECT 9, 'evenement', 'Remise des attestations', 'Cérémonie de clôture', NULL, 'https://images.unsplash.com/photo-1505373877841-8d25f7d46678'
  UNION ALL SELECT 10, 'atelier', 'Atelier de résolution de problèmes', 'Cas pratiques', NULL, 'https://images.unsplash.com/photo-1552664730-d307ca884978'
  UNION ALL SELECT 11, 'campus', 'Vue extérieure du campus', 'Brazzaville', NULL, 'https://images.unsplash.com/photo-1562774053-701939374585'
  UNION ALL SELECT 12, 'formation', 'Travaux pratiques sur machines', 'Laboratoire informatique', NULL, 'https://images.unsplash.com/photo-1498050108023-c5249f4df085'
) AS g
WHERE NOT EXISTS (SELECT 1 FROM gallery_items);
