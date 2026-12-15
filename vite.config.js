import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import path from 'node:path';
import serverFn from './vite-plugins/server-fn.mjs';

const root = import.meta.dirname;

export default defineConfig({
    plugins: [
        serverFn(root),
        tanstackRouter({
            target: 'react',
            routesDirectory: './resources/js/routes',
            generatedRouteTree: './resources/js/routeTree.gen.ts',
            autoCodeSplitting: true,
            // Loaders import query helpers (and through them admin UI + form libs); split them too so the
            // entry chunk only carries the router + layout.
            codeSplittingOptions: { defaultBehavior: [['loader'], ['component'], ['pendingComponent', 'errorComponent', 'notFoundComponent']] },
        }),
        laravel({ input: ['resources/js/main.tsx'], refresh: false }),
        react(),
        tailwindcss(),
    ],
    resolve: {
        alias: [
            { find: '@tanstack/react-start', replacement: path.join(root, 'resources/js/shims/react-start.ts') },
            { find: '@', replacement: path.join(root, 'resources/js') },
        ],
    },
    build: {
        chunkSizeWarningLimit: 900,
        // Module-level zod schemas are pure; let unused ones drop out of chunks that never validate.
        rolldownOptions: { treeshake: { manualPureFunctions: ['z'] } },
    },
    server: { watch: { ignored: ['**/storage/framework/views/**'] } },
});
