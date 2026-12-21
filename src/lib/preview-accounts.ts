/**
 * Comptes de test préchargés pour l'environnement preview.
 * Ces utilisateurs doivent exister dans la base de données preview
 * (voir scripts/seed-preview-users.ts, logique dans src/lib/previewSeed.ts).
 *
 * Le domaine @preview.local est reconnu par auth.ts comme un domaine
 * interne (comme @dev.local) pour bypasser la vérification @croix-rouge.fr.
 */

export const PREVIEW_ACCOUNTS = [
    {
        key: 'preview-superadmin',
        email: 'preview-superadmin@preview.local',
        name: 'Super Admin Preview',
        badge: 'S.ADMIN',
        color: '#dc2626',
        label: 'Super Admin',
    },
    {
        key: 'preview-admin',
        email: 'preview-admin@preview.local',
        name: 'Admin Preview',
        badge: 'ADMIN',
        color: '#ef4444',
        label: 'Admin',
    },
    {
        key: 'preview-president',
        email: 'preview-president@preview.local',
        name: 'Président Preview',
        badge: 'PRESIDENT',
        color: '#f97316',
        label: 'Président',
    },
    {
        key: 'preview-tresorier',
        email: 'preview-tresorier@preview.local',
        name: 'Trésorier Preview',
        badge: 'TRESORIER',
        color: '#10b981',
        label: 'Trésorier',
    },
    {
        key: 'preview-respo',
        email: 'preview-respo@preview.local',
        name: 'Responsable Preview',
        badge: 'RESPO',
        color: '#0ea5e9',
        label: 'Responsable',
    },
    {
        key: 'preview-cadre',
        email: 'preview-cadre@preview.local',
        name: 'Cadre Preview',
        badge: 'CADRE',
        color: '#eab308',
        label: 'Cadre',
    },
    {
        key: 'preview-resp-vehicule',
        email: 'preview-resp-vehicule@preview.local',
        name: 'Resp. Véhicule Preview',
        badge: 'RESP_VEH',
        color: '#14b8a6',
        label: 'Resp. véhicule',
    },
    {
        key: 'preview-resp-uniforme',
        email: 'preview-resp-uniforme@preview.local',
        name: 'Resp. Uniforme Preview',
        badge: 'RESP_UNI',
        color: '#d946ef',
        label: 'Resp. uniforme',
    },
    {
        key: 'preview-resp-inventaire',
        email: 'preview-resp-inventaire@preview.local',
        name: 'Resp. Inventaire Preview',
        badge: 'RESP_INV',
        color: '#84cc16',
        label: 'Resp. inventaire',
    },
    {
        key: 'preview-resp-mission',
        email: 'preview-resp-mission@preview.local',
        name: 'Resp. Mission Preview',
        badge: 'RESP_MIS',
        color: '#e11d48',
        label: 'Resp. mission',
    },
    {
        key: 'preview-resp-communication',
        email: 'preview-resp-communication@preview.local',
        name: 'Resp. Communication Preview',
        badge: 'RESP_COM',
        color: '#6366f1',
        label: 'Resp. communication',
    },
    {
        key: 'preview-chvl',
        email: 'preview-chvl@preview.local',
        name: 'Chauffeur Preview',
        badge: 'CHVL',
        color: '#3b82f6',
        label: 'Chauffeur',
    },
    {
        key: 'preview-ci',
        email: 'preview-ci@preview.local',
        name: 'CI/RPAPS Preview',
        badge: 'CI/RPAPS',
        color: '#8b5cf6',
        label: 'CI/RPAPS',
    },
    {
        key: 'preview-inactif',
        email: 'preview-inactif@preview.local',
        name: 'Inactif Preview',
        badge: 'INACTIF',
        color: '#6b7280',
        label: 'Inactif',
    },
] as const;

export type PreviewAccountKey = (typeof PREVIEW_ACCOUNTS)[number]['key'];
