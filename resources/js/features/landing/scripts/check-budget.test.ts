import { describe, expect, it } from 'vite-plus/test';
import { collectChunks, initialSplit } from './check-budget';

describe('collectChunks', () => {
    it('splits the first paint from the lazy 3D part, without the chat panel', () => {
        const manifest = {
            'resources/js/app.tsx': {
                file: 'a.js',
                isEntry: true,
                imports: ['_shared.js'],
                dynamicImports: ['resources/js/pages/landing/index.tsx'],
            },
            'resources/js/pages/landing/index.tsx': {
                file: 'l.js',
                imports: ['_shared.js'],
                dynamicImports: [
                    'resources/js/features/landing/scene/scene-canvas.tsx',
                    '_chat-panel.js',
                ],
            },
            '_shared.js': { file: 's.js' },
            'resources/js/features/landing/scene/scene-canvas.tsx': {
                file: 'c.js',
                imports: ['_three.js'],
            },
            '_three.js': { file: 't.js' },
            '_chat-panel.js': { file: 'p.js', imports: ['_shared.js'] },
        };

        const { initial, lazy } = collectChunks(manifest, [
            'resources/js/app.tsx',
            'resources/js/pages/landing/index.tsx',
        ]);

        expect([...initial].sort()).toEqual(['a.js', 'l.js', 's.js']);
        expect([...lazy].sort()).toEqual(['c.js', 't.js']);

        const { shell, landing } = initialSplit(manifest);

        expect([...shell].sort()).toEqual(['a.js', 's.js']);
        expect(landing).toEqual(['l.js']);
    });
});
