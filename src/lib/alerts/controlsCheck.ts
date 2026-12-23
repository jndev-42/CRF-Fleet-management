/**
 * Résumé quotidien des contrôles proches ou dépassés, un par UL (serveur uniquement), appelé par
 * `/api/cron/daily-alerts`. Chaque UL est lue par le chargement de l'onglet Contrôles.
 */
import { db } from '@/lib/db';
import { CONTROLS_TAB_URL, type ControlRow } from '@/lib/fleetTracking/controls';
import { loadUlControls } from '@/lib/fleetTracking/controlsStore';
import { ROLES } from '@/lib/roles';
import { getErrorMessage } from '@/lib/utils/error';
import {
    buildControlsDigestMessage,
    controlCycleKeys,
    CONTROLS_DIGEST_TITLE,
    detectControlAlerts,
    isAlertedControl,
    staleOverdueKeys,
    toControlsDigest,
} from './controls';
import { claimKeys, deleteKeys } from './store';

const DIGEST_ROLES: string[] = [ROLES.ADMIN, ROLES.RESP_VEHICULE];

interface NotifiedUl {
    id: string;
    name: string | null;
    vehicleIds: Set<string>;
}

/**
 * UL prévenue pour chaque véhicule, une seule : celle à qui sa DT l'a attribué, sinon la sienne.
 * L'onglet d'une DT montre aussi ses véhicules attribués : sans ce partage, ils partiraient deux fois.
 */
async function loadNotifiedUls(): Promise<NotifiedUl[]> {
    const res = await db.execute(`
        SELECT v.id, COALESCE(assigned.id, v.ulId) AS ulId, COALESCE(assigned.name, own.name) AS ulName
        FROM "Vehicle" v
        LEFT JOIN "UniteLocale" assigned ON assigned.id = v.assignedUlId
        LEFT JOIN "UniteLocale" own ON own.id = v.ulId
        WHERE COALESCE(assigned.id, v.ulId, 'default') != 'default'
    `);
    const uls = new Map<string, NotifiedUl>();
    for (const row of res.rows) {
        const id = String(row.ulId);
        const ul = uls.get(id) ?? { id, name: row.ulName ? String(row.ulName) : null, vehicleIds: new Set<string>() };
        ul.vehicleIds.add(String(row.id));
        uls.set(id, ul);
    }
    return Array.from(uls.values());
}

export interface ControlsCheck {
    digests: number;
    /** Clés des échéances en cours, à ne pas purger. */
    activeKeys: Set<string>;
    /** `false` si une UL n'a pas pu être lue : `activeKeys` est alors incomplet. */
    complete: boolean;
}

/** Résumé d'une UL. `true` si un envoi a eu lieu ; un échec libère les clés pour le contrôle suivant, puis lève. */
async function sendUlDigest(ul: NotifiedUl, rows: ControlRow[], today: string, sentKeys: ReadonlySet<string>): Promise<boolean> {
    await deleteKeys(staleOverdueKeys(rows, today, sentKeys));

    const alerts = detectControlAlerts(rows, today, sentKeys);
    if (alerts.length === 0) return false;
    const { findMailRecipients, findRoleRecipients, sendPushNotification } = await import('@/lib/push');
    // Personne à prévenir : rien n'est marqué, l'alerte partira quand l'UL aura un responsable.
    if ((await findRoleRecipients(DIGEST_ROLES, ul.id)).length === 0
        && (await findMailRecipients('controls-digest', DIGEST_ROLES, ul.id)).length === 0) return false;
    const claimed = new Set(await claimKeys(alerts.map(a => a.key)));
    if (claimed.size === 0) return false;
    const digest = toControlsDigest(alerts.filter(a => claimed.has(a.key)));
    const title = ul.name ? `${CONTROLS_DIGEST_TITLE} (${ul.name})` : CONTROLS_DIGEST_TITLE;
    const message = buildControlsDigestMessage(digest);
    let delivered = false;
    try {
        delivered = await sendPushNotification({
            roles: DIGEST_ROLES,
            headings: { fr: title, en: title },
            contents: { fr: message, en: message },
            mail: { kind: 'controls-digest', digest },
            url: CONTROLS_TAB_URL,
            ulId: ul.id,
        });
    } finally {
        if (!delivered) await deleteKeys(Array.from(claimed));
    }
    if (!delivered) throw new Error('envoi en échec, nouvel essai au prochain contrôle');
    return true;
}

export async function sendControlsDigests(today: string, sentKeys: ReadonlySet<string>): Promise<ControlsCheck> {
    const check: ControlsCheck = { digests: 0, activeKeys: new Set(), complete: true };
    // Isolation par UL : une erreur n'empêche pas les autres.
    for (const ul of await loadNotifiedUls()) {
        let read = false;
        try {
            const rows = (await loadUlControls(ul.id, today))
                .filter(row => isAlertedControl(row) && ul.vehicleIds.has(row.vehicle.id));
            rows.flatMap(controlCycleKeys).forEach(key => check.activeKeys.add(key));
            read = true;
            if (await sendUlDigest(ul, rows, today, sentKeys)) check.digests++;
        } catch (e: unknown) {
            if (!read) check.complete = false;
            console.error('[daily-alerts] contrôles ignorés', ul.id, getErrorMessage(e));
        }
    }
    return check;
}
