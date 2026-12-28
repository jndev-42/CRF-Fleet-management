/**
 * Rappels des papiers du chauffeur (N29 à N31 du catalogue) — module pur.
 *
 * Un cycle va du démarrage du délai de 14 jours à la validation ; il est identifié par le compte et
 * sa date de départ, présents dans chaque clé : une expiration ultérieure ouvre donc un nouveau
 * cycle, avec ses propres rappels.
 */
import type { MailNotice } from '@/lib/mail/notices';

/** Rappel avant le blocage. */
export const PAPERS_SOON_DAYS = 3;

/** `expired` : N29 ; `soon` : N30 ; `blocked` : N31. */
export type PapersStage = 'expired' | 'soon' | 'blocked';
const PAPERS_STAGES: readonly PapersStage[] = ['expired', 'soon', 'blocked'];

/** Début commun des clés de ce module dans `ScheduledAlert`. */
export const PAPERS_KEY_PREFIX = 'papers-';

/**
 * Cycle connu du contrôle. Posée avec le démarrage du délai quand c'est lui qui constate
 * l'expiration ; sinon (chauffeur déjà en grâce ou bloqué à la mise en service, nouveau chauffeur)
 * à la première rencontre, en même temps que les rappels dont le jour est déjà passé.
 */
export const papersCycleKey = (userId: string, start: string) => `${PAPERS_KEY_PREFIX}cycle:${userId}:${start}`;

export const papersNoticeKey = (stage: PapersStage, userId: string, start: string) =>
    `${PAPERS_KEY_PREFIX}${stage}:${userId}:${start}`;

/** Toutes les clés d'un cycle. */
export const papersCycleKeys = (userId: string, start: string): string[] =>
    [papersCycleKey(userId, start), ...PAPERS_STAGES.map(stage => papersNoticeKey(stage, userId, start))];

/** Seul rappel vrai aujourd'hui : après un contrôle sauté, un rappel dépassé ne part plus. */
export function papersStage(daysLeft: number): PapersStage {
    if (daysLeft === 0) return 'blocked';
    return daysLeft <= PAPERS_SOON_DAYS ? 'soon' : 'expired';
}

/**
 * Rappels à taire quand le contrôle découvre un cycle démarré sans lui : ceux dont le jour est passé.
 * N29 annonce une expiration constatée par le contrôle : il est toujours tu ici.
 */
export function silencedStages(blockDate: string, daysLeft: number, today: string): PapersStage[] {
    const silenced: PapersStage[] = ['expired'];
    if (daysLeft < PAPERS_SOON_DAYS) silenced.push('soon');
    if (blockDate < today) silenced.push('blocked');
    return silenced;
}

/** Le même contenu sert à l'appli, au push et au mail. */
export function papersNotice(stage: PapersStage, blockDate: string, daysLeft: number): MailNotice {
    switch (stage) {
        case 'expired': return { kind: 'papers-expired', blockDate };
        case 'soon': return { kind: 'papers-block-soon', blockDate, daysLeft };
        case 'blocked': return { kind: 'papers-blocked', blockDate };
    }
}
