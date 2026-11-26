#!/usr/bin/env sh
# Construit le paquet de déploiement : un dossier `deploy/` (et une archive) à envoyer sur le serveur.
# À lancer sous Linux (GitHub Actions, WSL, Docker) : le paquet contient des modules propres au système.
set -eu

pnpm build

rm -rf deploy
mkdir -p deploy
cp -r .next/standalone/. deploy/
mkdir -p deploy/.next
cp -r .next/static deploy/.next/static
if [ -d public ]; then cp -r public deploy/public; fi
cp db/schema.sql deploy/schema.sql

if command -v zip >/dev/null 2>&1; then
  (cd deploy && zip -qr ../patn-deploy.zip .)
  echo "Paquet prêt : patn-deploy.zip"
else
  tar -czf patn-deploy.tar.gz -C deploy .
  echo "Paquet prêt : patn-deploy.tar.gz"
fi
