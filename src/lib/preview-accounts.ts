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
        label: 'Super Admin',
    },
    {
        key: 'preview-admin',
        email: 'preview-admin@preview.local',
        name: 'Admin Preview',
        label: 'Admin',
    },
    {
        key: 'preview-president',
        email: 'preview-president@preview.local',
        name: 'Président Preview',
        label: 'Président',
    },
    {
        key: 'preview-tresorier',
        email: 'preview-tresorier@preview.local',
        name: 'Trésorier Preview',
        label: 'Trésorier',
    },
    {
        key: 'preview-respo',
        email: 'preview-respo@preview.local',
        name: 'Responsable Preview',
        label: 'Responsable',
    },
    {
        key: 'preview-cadre',
        email: 'preview-cadre@preview.local',
        name: 'Cadre Preview',
        label: 'Cadre',
    },
    {
        key: 'preview-resp-vehicule',
        email: 'preview-resp-vehicule@preview.local',
        name: 'Resp. Véhicule Preview',
        label: 'Resp. véhicule',
    },
    {
        key: 'preview-resp-uniforme',
        email: 'preview-resp-uniforme@preview.local',
        name: 'Resp. Uniforme Preview',
        label: 'Resp. uniforme',
    },
    {
        key: 'preview-resp-inventaire',
        email: 'preview-resp-inventaire@preview.local',
        name: 'Resp. Inventaire Preview',
        label: 'Resp. inventaire',
    },
    {
        key: 'preview-resp-mission',
        email: 'preview-resp-mission@preview.local',
        name: 'Resp. Mission Preview',
        label: 'Resp. mission',
    },
    {
        key: 'preview-resp-communication',
        email: 'preview-resp-communication@preview.local',
        name: 'Resp. Communication Preview',
        label: 'Resp. communication',
    },
    {
        key: 'preview-chvl',
        email: 'preview-chvl@preview.local',
        name: 'Chauffeur Preview',
        label: 'Chauffeur',
    },
    {
        key: 'preview-ci',
        email: 'preview-ci@preview.local',
        name: 'CI/RPAPS Preview',
        label: 'CI/RPAPS',
    },
    {
        key: 'preview-inactif',
        email: 'preview-inactif@preview.local',
        name: 'Inactif Preview',
        label: 'Inactif',
    },
] as const;

export type PreviewAccountKey = (typeof PREVIEW_ACCOUNTS)[number]['key'];
