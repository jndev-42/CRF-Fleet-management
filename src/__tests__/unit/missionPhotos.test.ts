import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ db: { execute: vi.fn() } }));

import { normalizeSearch, missionPhotosQuerySchema } from '@/lib/missions/photos';
import { zipFileName } from '@/lib/missions/downloadPhotosZip';
import { formatPostHours, formatPostDate } from '@/app/missions/photos/PhotoPostsList';
import { canViewMissionPhotos, canManageMissionReports, ROLES, MANAGEABLE_ROLES, ROLE_LABELS } from '@/lib/roles';

describe('normalizeSearch', () => {
    it('retire accents, casse et espaces superflus', () => {
        expect(normalizeSearch('  Fête   de l\'ÉTÉ ')).toBe('fete de l\'ete');
    });
});

describe('missionPhotosQuerySchema', () => {
    it('applique les valeurs par défaut', () => {
        expect(missionPhotosQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
    });

    it('accepte une période valide', () => {
        expect(missionPhotosQuerySchema.safeParse({ from: '2026-01-01', to: '2026-01-01' }).success).toBe(true);
    });

    it('refuse une période inversée', () => {
        expect(missionPhotosQuerySchema.safeParse({ from: '2026-02-01', to: '2026-01-01' }).success).toBe(false);
    });
});

describe('zipFileName', () => {
    it('remplace les caractères interdits', () => {
        expect(zipFileName('DPS: Paris/Nord?', '2026-10-12')).toBe('DPS Paris Nord - 2026-10-12.zip');
    });

    it('nom de repli si vide', () => {
        expect(zipFileName('  ', '2026-10-12')).toBe('poste - 2026-10-12.zip');
    });
});

describe('formatPostHours / formatPostDate', () => {
    it('formate les horaires', () => {
        expect(formatPostHours('08:00', '14:30')).toBe('08:00 – 14:30');
        expect(formatPostHours('08:00', null)).toBe('à partir de 08:00');
        expect(formatPostHours(null, '14:30')).toBe('jusqu\'à 14:30');
        expect(formatPostHours(null, null)).toBe('Horaires non renseignés');
    });

    it('lit la date en date civile', () => {
        expect(formatPostDate('2026-10-12')).toBe('lundi 12 octobre 2026');
        expect(formatPostDate('invalide')).toBe('invalide');
    });
});

describe('RESP_COMMUNICATION', () => {
    it('est déclaré, gérable et libellé', () => {
        expect(ROLES.RESP_COMMUNICATION).toBe('RESP_COMMUNICATION');
        expect(MANAGEABLE_ROLES).toContain('RESP_COMMUNICATION');
        expect(ROLE_LABELS.RESP_COMMUNICATION).toBe('Responsable communication');
    });

    it('canViewMissionPhotos : gestionnaires, président, cadre, responsables mission et communication', () => {
        for (const role of ['SUPER_ADMIN', 'ADMIN', 'PRESIDENT', 'CADRE', 'RESP_MISSION', 'RESP_COMMUNICATION']) {
            expect(canViewMissionPhotos([role])).toBe(true);
        }
        for (const role of ['CHVL', 'CHVPSP', 'CI/RPAPS', 'TRESORIER', 'RESPO', 'RESP_VEHICULE', 'DT']) {
            expect(canViewMissionPhotos([role])).toBe(false);
        }
    });

    it('INACTIF bloque tout', () => {
        expect(canViewMissionPhotos(['RESP_COMMUNICATION', 'INACTIF'])).toBe(false);
    });

    it('ne gère pas les comptes rendus', () => {
        expect(canManageMissionReports(['RESP_COMMUNICATION'])).toBe(false);
    });
});
