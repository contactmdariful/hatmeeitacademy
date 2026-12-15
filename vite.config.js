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
    build: { chunkSizeWarningLimit: 900 },
    server: { watch: { ignored: ['**/storage/framework/views/**'] } },
});
