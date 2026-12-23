/**
 * Garde « DT active » : une session dont la DT est active n'a accès qu'aux véhicules
 * (liste, fiche, calendrier, réservations, trajets, suivi technique, incidents, connexion
 * constructeur, médias véhicule) et au strict nécessaire de l'interface (notifications, push,
 * profil, authentification, DT/UL en lecture, thèmes, paramètres de menu en lecture).
 * Toute autre route API répond 403, toute autre page est redirigée vers `/vehicles`.
 *
 * Les écrans publics par jeton (`/api/qr*`, `/qr*`) ne dépendent pas de la session et restent ouverts.
 *
 * Module pur, sans import Node : utilisé par `src/proxy.ts`. Les routes `/api/qr*` (jeton
 * public, hors session) et les écrans publics ne sont pas concernés.
 */

/** Préfixes d'API ouverts à une session DT, toutes méthodes confondues. */
const DT_API_PREFIXES = [
    '/api/vehicles',
    '/api/trips',
    '/api/reservations',
    '/api/checklist',
    '/api/fleet-tracking',
    '/api/incidents',
    '/api/renault',
    '/api/brand-credentials',
    '/api/media',
    '/api/notifications',
    '/api/push',
    '/api/me',
    '/api/auth',
    '/api/dt',
    '/api/qr',
    '/api/qr-ul',
    '/api/qr-uniforms',
    '/api/qr-stock',
    '/api/bugs/report',
] as const;

/**
 * Statistiques véhicules (CAP-7) : routes exactes, jamais `/api/stats/expenses/**` (frais).
 * Désinscription des mails : route publique à jeton, hors session.
 */
const DT_API_EXACT = ['/api/mail-unsubscribe', '/api/stats', '/api/stats/trips', '/api/stats/csv', '/api/stats/pdf'] as const;

/** Lectures seules ouvertes à une session DT (habillage de l'interface, sans donnée de module). */
const DT_API_READ_PREFIXES = [
    '/api/ul',
    '/api/themes',
    '/api/settings/menus',
    '/api/banners',
    '/api/changelog',
    '/api/demo/status',
] as const;

/** Pages ouvertes en plus de `/vehicles/**` (écrans d'accès et pages publiques). */
const DT_PAGE_PREFIXES = ['/vehicles', '/stats', '/login', '/inactif', '/mentions-legales', '/desinscription-mails', '/aide', '/qr', '/qr-ul', '/qr-uniforms', '/qr-stock'] as const;

function startsWithSegment(pathname: string, prefix: string): boolean {
    return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** Vrai si la route API reste accessible quand la DT est active. */
export function isDtAllowedApi(pathname: string, method: string | undefined | null, search = ''): boolean {
    if (DT_API_PREFIXES.some(p => startsWithSegment(pathname, p))) return true;
    if ((DT_API_EXACT as readonly string[]).includes(pathname)) return true;
    const m = (method || 'GET').toUpperCase();
    if (m !== 'GET' && m !== 'HEAD') return false;
    // Listes de chauffeurs des modales de réservation / prise / retour (`?vehicleType=` ou `?drivers=`).
    if (pathname === '/api/users') {
        const params = new URLSearchParams(search);
        return params.has('vehicleType') || params.has('drivers');
    }
    return DT_API_READ_PREFIXES.some(p => startsWithSegment(pathname, p));
}

/** Ressource statique publique (icônes, manifeste, service worker, images) : jamais redirigée. */
function isPublicAsset(pathname: string): boolean {
    return /\.[a-z0-9]+$/i.test(pathname)
        || pathname.startsWith('/icons')
        || pathname.startsWith('/seasons')
        || pathname.startsWith('/_next');
}

/** Vrai si la page reste accessible quand la DT est active. */
export function isDtAllowedPage(pathname: string): boolean {
    return isPublicAsset(pathname) || DT_PAGE_PREFIXES.some(p => startsWithSegment(pathname, p));
}
