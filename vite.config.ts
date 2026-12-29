import { fileURLToPath } from "node:url";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

const src = (path: string) => fileURLToPath(new URL(`src/${path}`, import.meta.url));

export default defineConfig(({ mode }) => {
  // The process: a single file for Node.js.
  if (mode === "logic") {
    return {
      ssr: { noExternal: true },
      build: {
        ssr: src("logic/main.ts"),
        target: "node22",
        outDir: "dist",
        emptyOutDir: false,
        rolldownOptions: { output: { entryFileNames: "main.js" } },
      },
    };
  }
  // The pages, and the modules of the elements that come with the editor.
  return {
    root: "src",
    base: "./",
    plugins: [svelte()],
    build: {
      target: "es2022",
      outDir: "../dist/web",
      emptyOutDir: true,
      license: { fileName: "licenses/code.md" },
      modulePreload: { polyfill: false },
      rolldownOptions: {
        // The app gives the SDK that matches its version.
        external: ["@bakingcore/sdk"],
        preserveEntrySignatures: "strict",
        input: {
          scene: src("scene.html"),
          editor: src("editor.html"),
          "elements/text": src("elements/text.ts"),
          "elements/image": src("elements/image.ts"),
          "elements/shape": src("elements/shape.ts"),
        },
        output: {
          paths: { "@bakingcore/sdk": "/sdk.js" },
          entryFileNames: ({ name }) =>
            name.startsWith("elements/") ? "[name].js" : "assets/[name]-[hash].js",
        },
      },
    },
  };
});
