import type { NextAuthConfig } from "next-auth";

/**
 * Configuration edge-safe : pas d'import de @libsql/client ni de Node.js natif.
 * Utilisé uniquement par le middleware (Edge Runtime).
 * Les callbacks nécessitant la DB (jwt, session, signIn) restent dans auth.ts.
 */
export const authConfig: NextAuthConfig = {
    pages: {
        signIn: "/login",
        error: "/login",
    },
    providers: [],
    callbacks: {
        authorized({ auth, request: { nextUrl } }) {
            const isLoggedIn = !!auth?.user;
            const pathname = nextUrl.pathname;

            // Public assets and auth APIs are always allowed
            const isPublicAsset = pathname.startsWith('/icons') ||
                                 pathname.startsWith('/manifest.json') ||
                                 pathname === '/sw.js' ||
                                 pathname.startsWith('/crf-logo.svg') ||
                                 pathname.startsWith('/seasons') ||
                                 pathname.startsWith('/_next');
            const isApiAuthRoute = pathname.startsWith('/api/auth');

            if (isPublicAsset || isApiAuthRoute) return true;

            const isLoginRoute = pathname === '/login';
            const isInactifRoute = pathname === '/inactif';
            const isLegalRoute = pathname === '/mentions-legales';
            // Le jeton du lien fait foi : ouverte sans session, comme avec un compte INACTIF.
            const isUnsubscribeRoute = pathname === '/desinscription-mails';

            if (isLoginRoute || isLegalRoute || isUnsubscribeRoute) {
                if (isLoggedIn && isLoginRoute) return Response.redirect(new URL('/', nextUrl));
                return true;
            }

            if (!isLoggedIn) return false; // Redirect to login

            // Inactive user handling (logic from legacy proxy.ts)
            const roles = (auth?.user?.roles as string[] | undefined) ?? [];
            // INACTIF est dominant : il suffit de le porter (cf. `isInactive` dans
            // src/lib/roles.ts, non importable ici — la config doit rester edge-safe).
            const isInactif = roles.some(r => r === 'INACTIF');

            if (isInactif && !isInactifRoute) {
                return Response.redirect(new URL('/inactif', nextUrl));
            }

            if (!isInactif && isInactifRoute) {
                 return Response.redirect(new URL('/', nextUrl));
            }

            return true;
        },
    },
};
