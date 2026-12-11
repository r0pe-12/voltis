import { afterEach, expect, it, vi } from 'vite-plus/test';
import { filledForm } from '../test/fixtures';
import { clearDraft, loadDraft, saveDraft } from './draft-storage';

afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
});

it('never writes the JMB into the draft', () => {
    const form = filledForm();

    expect(saveDraft('a1', form)).toBe(true);
    const raw = localStorage.getItem('voltis-pack-draft:a1')!;
    expect(raw).not.toContain('0101990210005');
    expect(raw).toContain('Đurović');
    expect(loadDraft('a1')?.personal.jmb).toBe('');
    expect(loadDraft('a1')?.personal.lastName).toBe('Đurović');
    expect(form.personal.jmb).toBe('0101990210005');
});

it('survives a broken or blocked storage', () => {
    localStorage.setItem('voltis-pack-draft:a1', '{');
    expect(loadDraft('a1')).toBeNull();

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('QuotaExceededError');
    });
    expect(saveDraft('a1', filledForm())).toBe(false);
});

it('clears the draft', () => {
    saveDraft('a1', filledForm());
    clearDraft('a1');

    expect(localStorage.getItem('voltis-pack-draft:a1')).toBeNull();
});
