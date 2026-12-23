/**
 * Où partent les mails, selon l'environnement — sans accès base ni réseau.
 *
 * Les bases de preview et de dev contiennent les vraies adresses : un vrai destinataire n'est
 * joint que si TOUT désigne la production. Le moindre doute bascule en `test`, jamais l'inverse.
 * `src/lib/env.ts` ne convient pas ici : son `isProd` est vrai par défaut.
 */

/** `real` : aux destinataires ; `test` : à la seule adresse de test ; `off` : rien ne part. */
export type MailMode = 'real' | 'test' | 'off';

export interface MailEnv {
    NODE_ENV?: string;
    VERCEL_ENV?: string;
    NEXT_PUBLIC_APP_ENV?: string;
    VERCEL_PROJECT_PRODUCTION_URL?: string;
    VERCEL_URL?: string;
}

/** Seule adresse jointe hors production. */
export const TEST_RECIPIENT = 'jeannoel.durand@croix-rouge.fr';

export function mailMode(env: MailEnv): MailMode {
    if (env.NODE_ENV === 'test') return 'off';
    const isProduction = env.VERCEL_ENV === 'production'
        && env.NODE_ENV === 'production'
        && env.NEXT_PUBLIC_APP_ENV !== 'preview';
    return isProduction ? 'real' : 'test';
}

/** Lecture littérale : `NEXT_PUBLIC_*` et `NODE_ENV` sont figés à la compilation par Next. */
export function currentMailEnv(): MailEnv {
    return {
        NODE_ENV: process.env.NODE_ENV,
        VERCEL_ENV: process.env.VERCEL_ENV,
        NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
        VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
        VERCEL_URL: process.env.VERCEL_URL,
    };
}

/** Une notification de tâche planifiée ne sort pas de l'appli hors production : ni mail, ni push. */
export function staysInApp(origin: 'action' | 'scheduled', env: MailEnv): boolean {
    return origin === 'scheduled' && mailMode(env) === 'test';
}

/** Origine des liens, tirée de l'environnement et jamais de la requête (en-tête Host forgé). */
export function mailOrigin(env: MailEnv): string {
    if (mailMode(env) === 'real' && env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
    if (env.VERCEL_URL) return `https://${env.VERCEL_URL}`;
    return 'http://localhost:3000';
}
