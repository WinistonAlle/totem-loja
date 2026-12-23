import react from "@vitejs/plugin-react-swc";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  server: { host: "127.0.0.1", port: 4174, strictPort: true },
  plugins: [
    react(),
    VitePWA({
      injectRegister: "auto",
      registerType: "autoUpdate",
      devOptions: { enabled: false },
      manifest: {
        name: "Totem Gostinho Mineiro",
        short_name: "Totem GM",
        description: "Autoatendimento da loja Gostinho Mineiro",
        lang: "pt-BR",
        theme_color: "#d3160f",
        background_color: "#d3160f",
        display: "fullscreen",
        start_url: "/",
        scope: "/",
        icons: [
          { src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "/pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "/pwa-512x512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        clientsClaim: true,
        skipWaiting: true,
        cleanupOutdatedCaches: true,
        navigateFallback: "/index.html",
        // As fotos leves vão junto: o cardápio abre inteiro mesmo com a rede ruim.
        globPatterns: ["**/*.{js,css,html,woff2,webp,ico}"],
        globIgnores: ["**/Admin-*", "fotos/*-g.webp"],
        runtimeCaching: [{
          urlPattern: /\/fotos\/.*-g\.webp$/,
          handler: "CacheFirst",
          options: { cacheName: "fotos-grandes", expiration: { maxEntries: 200, maxAgeSeconds: 30 * 86400 }, cacheableResponse: { statuses: [200] } },
        }, {
          urlPattern: /\/storage\/v1\/object\/public\//,
          handler: "CacheFirst",
          options: { cacheName: "fotos-do-banco", expiration: { maxEntries: 60, maxAgeSeconds: 30 * 86400 }, cacheableResponse: { statuses: [0, 200] } },
        }],
      },
    }),
  ],
});
