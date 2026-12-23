import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import NextAuth from "next-auth";
import { getToken, type JWT } from "next-auth/jwt";
import { authConfig } from "./auth.config";
import {
    DEMO_COOKIE_NAME,
    DEMO_COOKIE_VALUE,
    DEMO_READ_ONLY_ERROR,
    DEMO_REQUEST_HEADER,
    isApiPath,
    isDemoBlockedRequest,
    isDemoDbConfigured,
    isDemoEligibleApi,
} from "./lib/demo/readOnly";
import { getDemoClient } from "./lib/demo/server";
import { prodDb } from "./lib/db";
import { isDtAllowedApi, isDtAllowedPage } from "./lib/dt/guard";
import { canSeeFeatureMenu } from "./lib/menuVisibility";
import { MCP_ASSERTION_HEADER, verifyMcpAssertion } from "./lib/mcp/assertion";
import { loadMcpPrincipal } from "./lib/mcp/tokens";
import { resolveSessionRoles } from "./lib/session-roles";
import {
    disabledFeatureMessage,
    featureForApiPath,
    featureForPagePath,
    type UlOptionalFeature,
} from "./lib/ul-features";
import { getGlobalMenuVisibility, getUlFeatures } from "./lib/ul-features.server";

const authProxy = NextAuth(authConfig).auth;

const SESSION_COOKIE = /(?:^|;\s*)(__Secure-)?authjs\.session-token(?:\.\d+)?=/;

/**
 * Décode le JWT NextAuth depuis les cookies de la requête, ou `null` si absent/illisible.
 * Factorisé pour éviter un double décodage entre la garde DT et la garde fonctionnalités d'UL.
 */
async function getSessionToken(req: NextRequest): Promise<JWT | null> {
    const match = SESSION_COOKIE.exec(req.headers.get("cookie") ?? "");
    if (!match) return null;
    try {
        return await getToken({
            req,
            secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
            secureCookie: Boolean(match[1]),
        });
    } catch {
        return null;
    }
}

/**
 * Garde fonctionnalités par UL + visibilité globale `MenuSetting` (intersection ET logique).
 * Exécutée uniquement sur les préfixes des 4 modules optionnels (`expenses`, `missions`,
 * `inventory`, `uniforms`), jamais sur Véhicules.
 */
async function ulFeatureGuard(
    req: NextRequest,
    isApi: boolean,
    isDemo: boolean,
    feature: UlOptionalFeature,
    token: JWT | null,
): Promise<NextResponse | null> {
    let ulId: string | null = null;
    let userId: string | null = null;
    let roles: string[] = [];
    let isDevSession = false;

    if (token) {
        ulId = typeof token.ulId === "string" ? token.ulId : null;
        userId = typeof token.userId === "string" ? token.userId : null;
        roles = Array.isArray(token.roles) ? (token.roles as string[]) : [];
        const tokenEmail = typeof token.email === "string"
            ? token.email
            : (typeof token.originalEmail === "string" ? token.originalEmail : null);
        isDevSession = Boolean(tokenEmail?.endsWith("@dev.local"));
    } else if (isApi) {
        const assertion = req.headers.get(MCP_ASSERTION_HEADER);
        const claims = verifyMcpAssertion(assertion);
        if (claims) {
            try {
                const principal = await loadMcpPrincipal(claims.tokenId, claims.userId);
                if (principal) {
                    ulId = principal.ulId;
                    userId = principal.userId;
                    roles = principal.roles;
                }
            } catch {
                return null;
            }
        }
    }

    // Sans UL ni identifiant résolu (ex. requête non authentifiée), la route gère elle-même.
    if (!ulId && !userId && !isDevSession) return null;

    const client = isDemo && isDemoDbConfigured() ? (getDemoClient() ?? prodDb) : prodDb;

    try {
        const [ulFeatures, visibility] = await Promise.all([
            ulId && ulId !== "default" ? getUlFeatures(ulId, client) : Promise.resolve(null),
            getGlobalMenuVisibility(feature, client),
        ]);

        if (ulFeatures && !ulFeatures[feature]) {
            return isApi
                ? NextResponse.json({ error: disabledFeatureMessage(feature) }, { status: 403 })
                : NextResponse.redirect(new URL("/vehicles", req.nextUrl));
        }

        let effectiveRoles = roles;
        if (!isDevSession && (visibility === "admin_only" || visibility === "super_admin_only") && userId) {
            effectiveRoles = await resolveSessionRoles(client, userId, ulId);
        }

        if (!canSeeFeatureMenu(feature, visibility, effectiveRoles)) {
            return isApi
                ? NextResponse.json({ error: "Fonctionnalité non autorisée" }, { status: 403 })
                : NextResponse.redirect(new URL("/vehicles", req.nextUrl));
        }
    } catch {
        // Erreur transitoire de lecture : laisser la route gérer plutôt que casser en 500 dans le proxy.
        return null;
    }

    return null;
}

/**
 * Pages : authentification NextAuth inchangée.
 * API : en mode démo (cookie), les écritures à effet externe (R2, Renault,
 * Web Push) sont refusées (403) ; les autres vont à la base démo (`src/lib/db.ts`).
 * Base démo non configurée : toute écriture non exemptée est refusée (garde-fou).
 * Les requêtes démo transmises reçoivent l'en-tête `x-crf-demo: 1` (lu par
 * `isDemoRequest()`), jamais les API QR publiques ni l'authentification.
 * Le proxy tourne sous Node (Next 16) : `process.env` y est lu à chaque requête.
 * Sinon la requête passe sans toucher à l'authentification (chaque route la gère).
 */
export default function proxy(req: NextRequest, ctx: unknown) {
    const { pathname } = req.nextUrl;
    const hasCookie = SESSION_COOKIE.test(req.headers.get("cookie") ?? "");

    if (isApiPath(pathname)) {
        const isDemo = req.cookies.get(DEMO_COOKIE_NAME)?.value === DEMO_COOKIE_VALUE;
        if (isDemo && isDemoBlockedRequest(pathname, req.method, isDemoDbConfigured())) {
            return NextResponse.json({ error: DEMO_READ_ONLY_ERROR, demo: true }, { status: 403 });
        }
        // Seul le proxy décide qu'une requête est démo : l'en-tête est toujours retiré
        // puis reposé si le cookie est là et que la route n'est ni QR ni auth.
        const headers = new Headers(req.headers);
        headers.delete(DEMO_REQUEST_HEADER);
        if (isDemo && isDemoEligibleApi(pathname)) headers.set(DEMO_REQUEST_HEADER, "1");
        const next = () => NextResponse.next({ request: { headers } });

        const dtAllowed = isDtAllowedApi(pathname, req.method, req.nextUrl.search);
        const feature = featureForApiPath(pathname);
        const hasMcp = Boolean(req.headers.get(MCP_ASSERTION_HEADER));

        // Chemin rapide synchrone : routes Véhicules ou requêtes sans session ni assertion MCP.
        if ((!hasCookie || dtAllowed) && (!feature || (!hasCookie && !hasMcp))) {
            return next();
        }

        return (async () => {
            const token = hasCookie ? await getSessionToken(req) : null;
            if (!dtAllowed && token?.dtId) {
                return NextResponse.json({ error: "Non disponible depuis une direction territoriale" }, { status: 403 });
            }
            if (feature) {
                const blocked = await ulFeatureGuard(req, true, isDemo, feature, token);
                if (blocked) return blocked;
            }
            return next();
        })();
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- signature NextAuth (NextMiddleware) non exportée ; on délègue telle quelle
    const delegate = () => (authProxy as any)(req, ctx);
    const dtAllowed = isDtAllowedPage(pathname);
    const feature = featureForPagePath(pathname);

    if (!hasCookie || (dtAllowed && !feature)) return delegate();

    return (async () => {
        const token = await getSessionToken(req);
        if (!dtAllowed && token?.dtId) {
            return NextResponse.redirect(new URL("/vehicles", req.nextUrl));
        }
        if (feature) {
            const isDemo = req.cookies.get(DEMO_COOKIE_NAME)?.value === DEMO_COOKIE_VALUE;
            const blocked = await ulFeatureGuard(req, false, isDemo, feature, token);
            if (blocked) return blocked;
        }
        return delegate();
    })();
}

export const config = {
    // https://nextjs.org/docs/app/building-your-application/routing/middleware#matcher
    matcher: ['/api/:path*', '/((?!api|_next/static|_next/image|.*\\.png$).*)'],
};
