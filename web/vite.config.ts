import { defineConfig } from "vite";
import preact from "@preact/preset-vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ command }) => {
  const base = process.env.VITE_BASE_PATH || (command === "build" ? "/Estante/" : "/");

  return {
    base,
    plugins: [
      preact(),
      VitePWA({
        registerType: "autoUpdate",
        includeAssets: ["icon.svg", "apple-touch-icon.png", "icon-192.png", "icon-512.png"],
        manifest: {
          name: "Estante — Gerenciador de Leituras",
          short_name: "Estante",
          description:
            "Gerenciador pessoal de leituras offline-first, compatível com Estante Android e Desktop.",
          theme_color: "#14100E",
          background_color: "#14100E",
          display: "standalone",
          orientation: "portrait",
          start_url: base,
          scope: base,
          lang: "pt-BR",
          icons: [
            {
              src: "icon-192.png",
              sizes: "192x192",
              type: "image/png",
            },
            {
              src: "icon-512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any maskable",
            },
          ],
        },
        workbox: {
          globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/.*\.(?:png|jpg|jpeg|webp|gif)(?:\?.*)?$/i,
              handler: "CacheFirst",
              options: {
                cacheName: "estante-book-covers-v1",
                expiration: {
                  maxEntries: 250,
                  maxAgeSeconds: 60 * 60 * 24 * 60,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
      }),
    ],
  };
});
