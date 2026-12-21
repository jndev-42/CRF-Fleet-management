import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';

const update = vi.fn().mockResolvedValue(null);
let sessionState: { data: unknown; status: string };
vi.mock('next-auth/react', () => ({ useSession: () => ({ ...sessionState, update }) }));

import UlAutoAssign from '@/components/UlAutoAssign';

const reload = vi.fn();
beforeEach(() => {
    vi.restoreAllMocks();
    update.mockClear();
    reload.mockClear();
    Object.defineProperty(window, 'location', { value: { reload }, writable: true });
});

describe('UlAutoAssign', () => {
    it('ne fait rien sans drapeau', () => {
        sessionState = { status: 'authenticated', data: { user: { ulLookupPending: false } } };
        const f = vi.spyOn(global, 'fetch');
        render(<UlAutoAssign />);
        expect(f).not.toHaveBeenCalled();
    });

    it('appelle la route, lève le drapeau et recharge si rattaché', async () => {
        sessionState = { status: 'authenticated', data: { user: { ulLookupPending: true } } };
        const f = vi.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({ assigned: true })));
        render(<UlAutoAssign />);
        await waitFor(() => expect(reload).toHaveBeenCalled());
        expect(f).toHaveBeenCalledTimes(1);
        expect(update).toHaveBeenCalledWith({ ulLookupDone: true });
    });

    it('ne recharge pas en cas d\'échec mais lève le drapeau', async () => {
        sessionState = { status: 'authenticated', data: { user: { ulLookupPending: true } } };
        vi.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({ assigned: false })));
        render(<UlAutoAssign />);
        await waitFor(() => expect(update).toHaveBeenCalledWith({ ulLookupDone: true }));
        expect(reload).not.toHaveBeenCalled();
    });
});
