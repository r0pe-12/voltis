import { describe, expect, it } from 'vite-plus/test';
import { detectRenderMode } from './render-mode';

const ok = {
    reducedMotion: false,
    webgl: true,
    cores: 8,
    memory: 8,
    saveData: false,
};

describe('detectRenderMode', () => {
    it('runs the scene on a capable device', () => {
        expect(detectRenderMode(ok)).toBe('scene');
    });

    it('is static with reduced motion', () => {
        expect(detectRenderMode({ ...ok, reducedMotion: true })).toBe('static');
    });

    it('is static without WebGL', () => {
        expect(detectRenderMode({ ...ok, webgl: false })).toBe('static');
    });

    it('is static on a weak device: few cores and little memory', () => {
        expect(detectRenderMode({ ...ok, cores: 4, memory: 4 })).toBe('static');
        expect(detectRenderMode({ ...ok, cores: 2, memory: 2 })).toBe('static');
    });

    it('runs the scene when only one of cores and memory is low or unknown', () => {
        expect(detectRenderMode({ ...ok, cores: 4, memory: 8 })).toBe('scene');
        expect(detectRenderMode({ ...ok, cores: 4, memory: undefined })).toBe(
            'scene',
        );
        expect(detectRenderMode({ ...ok, cores: undefined, memory: 4 })).toBe(
            'scene',
        );
        expect(detectRenderMode({ reducedMotion: false, webgl: true })).toBe(
            'scene',
        );
    });

    it('is static when the visitor saves data', () => {
        expect(detectRenderMode({ ...ok, saveData: true })).toBe('static');
    });
});
