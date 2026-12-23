import { describe, it, expect } from 'vitest';
import { isDtAllowedApi, isDtAllowedPage } from '@/lib/dt/guard';

describe('isDtAllowedApi — liste blanche véhicules', () => {
    it.each([
        ['/api/vehicles', 'GET'], ['/api/vehicles/VL1/maintenance', 'POST'], ['/api/vehicles/calendar', 'GET'],
        ['/api/trips', 'POST'], ['/api/trips/t1/checkin', 'PATCH'], ['/api/reservations/r1', 'DELETE'],
        ['/api/checklist/i1', 'PATCH'], ['/api/fleet-tracking/tasks', 'POST'], ['/api/incidents/i1', 'GET'],
        ['/api/renault/VIN', 'GET'], ['/api/brand-credentials', 'GET'], ['/api/media/upload', 'POST'],
        ['/api/notifications', 'GET'], ['/api/push/subscriptions', 'POST'], ['/api/me/license-check', 'GET'],
        ['/api/auth/session', 'POST'], ['/api/dt', 'GET'], ['/api/me/mail-preferences', 'PATCH'], ['/api/mail-unsubscribe', 'POST'], ['/api/stats', 'GET'], ['/api/stats/trips', 'GET'], ['/api/stats/csv', 'POST'], ['/api/stats/pdf', 'POST'], ['/api/qr/token/checkout', 'POST'], ['/api/qr-ul/t/mission-report', 'POST'], ['/api/qr-uniforms/t', 'GET'], ['/api/qr-stock/t', 'GET'],
    ])('autorise %s %s', (path, method) => {
        expect(isDtAllowedApi(path, method)).toBe(true);
    });

    it.each([
        '/api/expenses', '/api/expenses/e1', '/api/inventory/items', '/api/uniforms/items', '/api/missions',
        '/api/referentiel/search', '/api/users', '/api/stats/expenses', '/api/stats/expenses/csv', '/api/stats/expenses/pdf', '/api/stats/other', '/api/audit-logs', '/api/audit-logs/mail-counts', '/api/mcp',
        '/api/vehiclesx', '/api/dtx', '/api/mail-unsubscribe/x',
    ])('refuse %s', (path) => {
        expect(isDtAllowedApi(path, 'GET')).toBe(false);
    });

    it('UL, thèmes, menus : lecture seule', () => {
        for (const p of ['/api/ul', '/api/themes/active', '/api/settings/menus']) {
            expect(isDtAllowedApi(p, 'GET')).toBe(true);
            expect(isDtAllowedApi(p, 'HEAD')).toBe(true);
            expect(isDtAllowedApi(p, 'POST')).toBe(false);
            expect(isDtAllowedApi(p, 'PATCH')).toBe(false);
            expect(isDtAllowedApi(p, 'DELETE')).toBe(false);
        }
        expect(isDtAllowedApi('/api/settings/themes', 'GET')).toBe(false);
    });
});

describe('isDtAllowedApi — GET /api/users', () => {
    it('autorisé avec vehicleType ou drivers (listes de chauffeurs des modales véhicule)', () => {
        expect(isDtAllowedApi('/api/users', 'GET', '?vehicleType=VL')).toBe(true);
        expect(isDtAllowedApi('/api/users', 'GET', '?drivers=true')).toBe(true);
    });

    it('refusé sans ces paramètres, et pour toute écriture', () => {
        expect(isDtAllowedApi('/api/users', 'GET', '')).toBe(false);
        expect(isDtAllowedApi('/api/users', 'GET', '?role=ADMIN')).toBe(false);
        expect(isDtAllowedApi('/api/users', 'POST', '?vehicleType=VL')).toBe(false);
        expect(isDtAllowedApi('/api/users/x@y.fr', 'GET', '?vehicleType=VL')).toBe(false);
    });
});

describe('isDtAllowedPage', () => {
    it.each(['/vehicles', '/vehicles/VL186', '/login', '/inactif', '/mentions-legales', '/desinscription-mails', '/aide', '/qr/abc', '/qr-ul/t', '/qr-uniforms/t', '/qr-stock/t', '/stats', '/icons/a.png', '/manifest.json', '/sw.js'])(
        'autorise %s', (path) => expect(isDtAllowedPage(path)).toBe(true));

    it.each(['/', '/expenses', '/statsx', '/inventory', '/uniforms', '/missions', '/users', '/vehiclesx'])(
        'refuse %s', (path) => expect(isDtAllowedPage(path)).toBe(false));
});
