import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vite-plus/test';
import { ClickHint } from './click-hint';

describe('ClickHint', () => {
    it('invites a click on a building', () => {
        render(<ClickHint visible isMobile={false} />);

        expect(
            screen.getByText('Klikni na zgradu da procijeniš njen krov'),
        ).toBeInTheDocument();
    });

    it('invites a tap on a phone', () => {
        render(<ClickHint visible isMobile />);

        expect(
            screen.getByText('Dodirni zgradu da procijeniš njen krov'),
        ).toBeInTheDocument();
    });
});
