import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // Sortie autonome : un dossier prêt à être envoyé sur le serveur Node.js de l'hébergeur.
  output: "standalone",
  images: {
    // Pas d'optimisation côté serveur (elle demande la bibliothèque native « sharp »).
    // Les photos sont réduites dans le navigateur avant l'envoi.
    unoptimized: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
}

export default nextConfig
