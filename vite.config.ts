import inertia from '@inertiajs/vite';
import { wayfinder } from '@laravel/vite-plugin-wayfinder';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import laravel from 'laravel-vite-plugin';
import { fontsource } from 'laravel-vite-plugin/fonts';
import type { Plugin } from 'vite';
import { defineConfig, lazyPlugins } from 'vite-plus';

const WOFF_FACE = /@font-face \{[^}]*format\("woff"\)[^}]*\}\s*/g;

/**
 * The fonts plugin writes each unicode range twice, a woff2 face and then a
 * woff face. With two faces of the same range the browser takes the last
 * one, so every visitor downloaded the larger woff. Every supported browser
 * reads woff2: drop the woff faces and their files from the build (the
 * fonts CSS is inlined into the page from the manifest).
 */
function woff2Only(): Plugin {
    return {
        name: 'voltis:woff2-only',
        apply: 'build',
        enforce: 'post',
        generateBundle(_, bundle) {
            for (const [name, chunk] of Object.entries(bundle)) {
                if (chunk.type !== 'asset') {
                    continue;
                }

                if (name.endsWith('.woff')) {
                    delete bundle[name];
                } else if (/fonts-[^/]*\.css$/.test(name)) {
                    chunk.source = String(chunk.source).replace(WOFF_FACE, '');
                } else if (name === 'fonts-manifest.json') {
                    const manifest = JSON.parse(String(chunk.source)) as {
                        style: { familyStyles: Record<string, string> };
                    };
                    const styles = manifest.style.familyStyles;

                    for (const alias of Object.keys(styles)) {
                        styles[alias] = styles[alias].replace(WOFF_FACE, '');
                    }

                    chunk.source = JSON.stringify(manifest, null, 2);
                }
            }
        },
    };
}

export default defineConfig({
    plugins: lazyPlugins(() => [
        laravel({
            input: ['resources/css/app.css', 'resources/js/app.tsx'],
            refresh: true,
            fonts: [
                fontsource('Bricolage Grotesque', {
                    alias: 'display',
                    weights: [500, 600, 700],
                    subsets: ['latin', 'latin-ext'],
                    preload: false,
                    fallbacks: ['ui-sans-serif', 'system-ui', 'sans-serif'],
                }),
                fontsource('IBM Plex Sans', {
                    alias: 'sans',
                    weights: [400, 500, 600],
                    subsets: ['latin', 'latin-ext'],
                    preload: false,
                    fallbacks: ['ui-sans-serif', 'system-ui', 'sans-serif'],
                }),
                fontsource('IBM Plex Mono', {
                    alias: 'mono',
                    weights: [400, 500],
                    subsets: ['latin', 'latin-ext'],
                    preload: false,
                    fallbacks: ['ui-monospace', 'monospace'],
                }),
            ],
        }),
        woff2Only(),
        inertia(),
        react({ compiler: true }),
        tailwindcss(),
        wayfinder({
            formVariants: true,
        }),
    ]),
    test: {
        environment: 'jsdom',
        include: ['resources/js/**/*.test.{ts,tsx}'],
        setupFiles: ['resources/js/test/setup.ts'],
    },
    server: {
        watch: {
            ignored: [
                '**/.agents/**',
                '**/.claude/**',
                '**/.cursor/**',
                '**/.junie/**',
                '**/vendor/**',
            ],
        },
    },
    lint: {
        ignorePatterns: [
            'vendor/**',
            'node_modules/**',
            'public/**',
            'bootstrap/ssr/**',
            'scripts/**',
            'tailwind.config.js',
            'resources/js/actions/**',
            'resources/js/components/ui/*',
            'resources/js/routes/**',
            'resources/js/wayfinder/**',
        ],
        options: {
            denyWarnings: true,
            typeAware: true,
        },
    },
    fmt: {
        printWidth: 80,
        tabWidth: 4,
        singleQuote: true,
        semi: true,
        singleAttributePerLine: false,
        htmlWhitespaceSensitivity: 'css',
        ignorePatterns: [
            '.github/**',
            'composer.json',
            'database/seeders/data/**',
            'docs/**',
            'scripts/**',
            'tests/Fixtures/**',
            'resources/js/components/ui/*',
            'resources/views/mail/*',
        ],
        sortTailwindcss: {
            functions: ['clsx', 'cn', 'cva'],
            stylesheet: 'resources/css/app.css',
        },
    },
});
