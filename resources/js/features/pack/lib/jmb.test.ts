import { expect, it } from 'vite-plus/test';
import { isValidJmb } from './jmb';

it('checks the JMB control digit', () => {
    expect(isValidJmb('0101990210005')).toBe(true);
    expect(isValidJmb('0101990210006')).toBe(false);
    expect(isValidJmb('010199021000')).toBe(false);
    expect(isValidJmb('01019902100a5')).toBe(false);
});
