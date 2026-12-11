import { describe, expect, it } from 'vite-plus/test';
import { skyAt } from './sky';

describe('sky', () => {
    it('takes the colours of the chapter', () => {
        expect(skyAt(0.36)).toMatchObject({
            top: '#0A1220',
            bottom: '#1B2740',
        });
    });

    it('blends into the next chapter over the last 20 % of a range', () => {
        // The blend into chapter 2 is almost done.
        expect(skyAt(0.11999999)).toMatchObject({
            top: '#1B2740',
            bottom: '#6C7FA0',
        });
    });
});
