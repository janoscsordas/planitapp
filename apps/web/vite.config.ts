import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

export default defineConfig({
  plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react(), tailwindcss()],
  resolve: {
    alias: { "@": new URL("./src", import.meta.url).pathname },
  },
  build: {
    rolldownOptions: {
      output: {
        // Libraries change far less often than the app: in chunks of their own, browsers keep them cached across deploys.
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 3 },
            { name: "tanstack", test: /node_modules[\\/]@tanstack[\\/]/, priority: 2 },
            { name: "vendor", test: /node_modules[\\/](zod|better-auth|@better-fetch|nanostores|hono|sonner|cn)[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    // Same-origin API in dev, mirroring production (where the API serves the built web app itself).
    proxy: {
      "/api": { target: "http://localhost:3000", ws: true },
    },
  },
});
