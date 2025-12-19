import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { fileURLToPath } from "url";

// Fix __dirname in ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  plugins: [
    react(),
    tailwindcss()
  ],
  build: {
    outDir: "dist",
    rollupOptions: {
      input: {
        popup: path.resolve(__dirname, "index.html"),
        background: path.resolve(__dirname, "src/background.js"),
        content: path.resolve(__dirname, "src/content.js")
      },
      output: {
        entryFileNames: (chunk) => {
          return chunk.name === "popup"
            ? "assets/[name].js"
            : "[name].js";
        }
      }
    }
  }
});
