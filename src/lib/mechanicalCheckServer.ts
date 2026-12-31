/**
 * Vérification mécanique mensuelle par véhicule — accès base & notifications (serveur uniquement).
 */
import type { Client, Row, Transaction } from '@libsql/client';
import { db } from '@/lib/db';
import { ROLES } from '@/lib/roles';
import {
    freezeMechanicalCheckItems,
    parisMonth,
    parseMechanicalCheckItems,
    type MechanicalCheckItemInput,
    type MechanicalCheckMonthStatus,
    type MechanicalCheckRecord,
    type MechanicalCheckStage,
    type MechanicalCheckSummary,
} from '@/lib/mechanicalCheck';

type SqlExecutor = Pick<Client, 'execute'> | Pick<Transaction, 'execute'>;

function rowToRecord(row: Row): MechanicalCheckRecord {
    return {
        id: String(row.id),
        vehicleId: String(row.vehicleId),
        tripId: row.tripId ? String(row.tripId) : null,
        month: String(row.month),
        status: row.status === 'SKIPPED' ? 'SKIPPED' : 'COMPLETED',
        stage: (row.stage === 'CHECKOUT' || row.stage === 'DURING_TRIP' || row.stage === 'CHECKIN')
            ? row.stage
            : 'CHECKIN',
        performedByName: row.performedByName ? String(row.performedByName) : null,
        performedAt: String(row.performedAt),
        items: parseMechanicalCheckItems(row.items),
        hasIssues: Number(row.hasIssues ?? 0) === 1,
        hasUnresolvedIssues: Number(row.hasUnresolvedIssues ?? 0) === 1,
        skipReason: row.skipReason ? String(row.skipReason) : null,
    };
}

/**
 * Retourne `true` si la vérification mécanique mensuelle est due pour ce véhicule
 * sur le mois calendaire courant (Europe/Paris).
 * Une entrée `SKIPPED` est tracée dans l'historique mais ne valide pas le mois.
 */
export async function isMechanicalCheckDue(
    client: SqlExecutor,
    vehicleId: string,
    enabled: boolean,
    now: Date = new Date(),
): Promise<boolean> {
    if (!enabled) return false;
    const month = parisMonth(now);
    const res = await client.execute({
        sql: `SELECT 1 FROM "VehicleMechanicalCheck"
              WHERE vehicleId = ? AND month = ? AND status = 'COMPLETED'
              LIMIT 1`,
        args: [vehicleId, month],
    });
    return res.rows.length === 0;
}

/**
 * Retourne `true` si la sortie possède déjà une vérification mécanique `COMPLETED`
 * (ex. réalisée au départ ou en cours de sortie avant un changement de mois).
 */
export async function hasCompletedMechanicalCheckForTrip(
    client: SqlExecutor,
    tripId: string,
): Promise<boolean> {
    const res = await client.execute({
        sql: `SELECT 1 FROM "VehicleMechanicalCheck"
              WHERE tripId = ? AND status = 'COMPLETED'
              LIMIT 1`,
        args: [tripId],
    });
    return res.rows.length > 0;
}

/** Statut mensuel et compteurs pour la carte véhicule, le formulaire d'emprunt et le QR. */
export async function getVehicleMechanicalCheckStatus(
    vehicleId: string,
    enabled: boolean,
    now: Date = new Date(),
): Promise<MechanicalCheckMonthStatus> {
    const month = parisMonth(now);
    const [monthRes, countRes] = await Promise.all([
        db.execute({
            sql: `SELECT performedAt, hasIssues, hasUnresolvedIssues
                  FROM "VehicleMechanicalCheck"
                  WHERE vehicleId = ? AND month = ? AND status = 'COMPLETED'
                  ORDER BY performedAt DESC
                  LIMIT 1`,
            args: [vehicleId, month],
        }),
        db.execute({
            sql: `SELECT COUNT(*) AS cnt FROM "VehicleMechanicalCheck" WHERE vehicleId = ?`,
            args: [vehicleId],
        }),
    ]);

    const completed = monthRes.rows[0] ?? null;
    const totalCount = Number(countRes.rows[0]?.cnt ?? 0);

    return {
        enabled,
        month,
        due: enabled && completed === null,
        completedAt: completed ? String(completed.performedAt) : null,
        hasIssues: completed ? Number(completed.hasIssues ?? 0) === 1 : false,
        hasUnresolvedIssues: completed ? Number(completed.hasUnresolvedIssues ?? 0) === 1 : false,
        totalCount,
    };
}

/** Historique complet des vérifications mécaniques d'un véhicule (du plus récent au plus ancien). */
export async function listVehicleMechanicalChecks(vehicleId: string): Promise<MechanicalCheckRecord[]> {
    const res = await db.execute({
        sql: `SELECT * FROM "VehicleMechanicalCheck"
              WHERE vehicleId = ?
              ORDER BY performedAt DESC, createdAt DESC`,
        args: [vehicleId],
    });
    return res.rows.map(rowToRecord);
}

/** Vérification mécanique liée à une sortie (la plus récente si plusieurs), ou `null`. */
export async function getTripMechanicalCheck(tripId: string): Promise<MechanicalCheckRecord | null> {
    const res = await db.execute({
        sql: `SELECT * FROM "VehicleMechanicalCheck"
              WHERE tripId = ?
              ORDER BY performedAt DESC, createdAt DESC
              LIMIT 1`,
        args: [tripId],
    });
    return res.rows.length > 0 ? rowToRecord(res.rows[0]) : null;
}

/**
 * Charge en une seule requête (sans N+1) la vérification mécanique liée à chaque sortie demandée.
 * Retourne une Map `tripId -> MechanicalCheckRecord`.
 */
export async function getTripsMechanicalChecks(tripIds: string[]): Promise<Map<string, MechanicalCheckRecord>> {
    const result = new Map<string, MechanicalCheckRecord>();
    const uniqueIds = Array.from(new Set(tripIds.filter(Boolean)));
    if (uniqueIds.length === 0) return result;

    const placeholders = uniqueIds.map(() => '?').join(', ');
    const res = await db.execute({
        sql: `SELECT * FROM "VehicleMechanicalCheck"
              WHERE tripId IN (${placeholders})
              ORDER BY performedAt DESC, createdAt DESC`,
        args: uniqueIds,
    });
    for (const row of res.rows) {
        const tripId = row.tripId ? String(row.tripId) : null;
        if (tripId && !result.has(tripId)) {
            result.set(tripId, rowToRecord(row));
        }
    }
    return result;
}

/** Charge en une requête le résumé mécanique de toutes les sorties d'un véhicule (pour le carnet de bord). */
export async function getVehicleTripMechanicalSummaries(vehicleId: string): Promise<Map<string, MechanicalCheckSummary>> {
    const result = new Map<string, MechanicalCheckSummary>();
    const res = await db.execute({
        sql: `SELECT tripId, status, hasIssues, hasUnresolvedIssues
              FROM "VehicleMechanicalCheck"
              WHERE vehicleId = ? AND tripId IS NOT NULL
              ORDER BY performedAt DESC, createdAt DESC`,
        args: [vehicleId],
    });
    for (const row of res.rows) {
        const tripId = row.tripId ? String(row.tripId) : null;
        if (tripId && !result.has(tripId)) {
            result.set(tripId, {
                status: row.status === 'SKIPPED' ? 'SKIPPED' : 'COMPLETED',
                hasIssues: Number(row.hasIssues ?? 0) === 1,
                hasUnresolvedIssues: Number(row.hasUnresolvedIssues ?? 0) === 1,
            });
        }
    }
    return result;
}

export class MechanicalCheckAlreadyCompletedError extends Error {
    constructor(message = 'Une vérification mécanique a déjà été effectuée pour cette sortie ou ce mois.') {
        super(message);
        this.name = 'MechanicalCheckAlreadyCompletedError';
    }
}

export type InsertMechanicalCheckParams =
    | {
        mode: 'COMPLETED';
        vehicleId: string;
        tripId: string | null;
        stage: MechanicalCheckStage;
        performedById: string | null;
        performedByName: string | null;
        items: MechanicalCheckItemInput[];
        now?: Date;
    }
    | {
        mode: 'SKIPPED';
        vehicleId: string;
        tripId: string | null;
        stage: 'CHECKIN';
        performedById: string | null;
        performedByName: string | null;
        reason: string;
        now?: Date;
    };

/**
 * Insère une vérification mécanique (`COMPLETED` ou `SKIPPED`) dans une transaction.
 * Vérifie en mode `COMPLETED` qu'aucune vérification `COMPLETED` n'existe déjà pour la sortie
 * (ou pour ce véhicule sur le mois courant) afin d'éviter les doublons concurrents.
 */
export async function insertMechanicalCheck(
    tx: SqlExecutor,
    params: InsertMechanicalCheckParams,
): Promise<MechanicalCheckRecord> {
    const now = params.now ?? new Date();
    const performedAt = now.toISOString();
    const month = parisMonth(now);
    const id = crypto.randomUUID();

    if (params.mode === 'COMPLETED') {
        if (params.tripId) {
            const existingTrip = await tx.execute({
                sql: `SELECT 1 FROM "VehicleMechanicalCheck"
                      WHERE tripId = ? AND status = 'COMPLETED'
                      LIMIT 1`,
                args: [params.tripId],
            });
            if (existingTrip.rows.length > 0) {
                throw new MechanicalCheckAlreadyCompletedError('Une vérification mécanique a déjà été effectuée pour cette sortie.');
            }
        }
        const existingMonth = await tx.execute({
            sql: `SELECT 1 FROM "VehicleMechanicalCheck"
                  WHERE vehicleId = ? AND month = ? AND status = 'COMPLETED'
                  LIMIT 1`,
            args: [params.vehicleId, month],
        });
        if (existingMonth.rows.length > 0) {
            throw new MechanicalCheckAlreadyCompletedError('Une vérification mécanique a déjà été effectuée ce mois-ci pour ce véhicule.');
        }

        const frozen = freezeMechanicalCheckItems(params.items);
        await tx.execute({
            sql: `INSERT INTO "VehicleMechanicalCheck" (
                    id, vehicleId, tripId, month, status, stage,
                    performedById, performedByName, performedAt,
                    items, hasIssues, hasUnresolvedIssues, skipReason, createdAt
                  ) VALUES (?, ?, ?, ?, 'COMPLETED', ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
            args: [
                id,
                params.vehicleId,
                params.tripId,
                month,
                params.stage,
                params.performedById,
                params.performedByName,
                performedAt,
                JSON.stringify(frozen.items),
                frozen.hasIssues ? 1 : 0,
                frozen.hasUnresolvedIssues ? 1 : 0,
                performedAt,
            ],
        });

        return {
            id,
            vehicleId: params.vehicleId,
            tripId: params.tripId,
            month,
            status: 'COMPLETED',
            stage: params.stage,
            performedByName: params.performedByName,
            performedAt,
            items: frozen.items,
            hasIssues: frozen.hasIssues,
            hasUnresolvedIssues: frozen.hasUnresolvedIssues,
            skipReason: null,
        };
    }

    const reason = params.reason.trim();
    await tx.execute({
        sql: `INSERT INTO "VehicleMechanicalCheck" (
                id, vehicleId, tripId, month, status, stage,
                performedById, performedByName, performedAt,
                items, hasIssues, hasUnresolvedIssues, skipReason, createdAt
              ) VALUES (?, ?, ?, ?, 'SKIPPED', 'CHECKIN', ?, ?, ?, NULL, 0, 0, ?, ?)`,
        args: [
            id,
            params.vehicleId,
            params.tripId,
            month,
            params.performedById,
            params.performedByName,
            performedAt,
            reason,
            performedAt,
        ],
    });

    return {
        id,
        vehicleId: params.vehicleId,
        tripId: params.tripId,
        month,
        status: 'SKIPPED',
        stage: 'CHECKIN',
        performedByName: params.performedByName,
        performedAt,
        items: [],
        hasIssues: false,
        hasUnresolvedIssues: false,
        skipReason: reason,
    };
}

/**
 * Envoie la notification (appli, push, mail) après commit si nécessaire :
 * - `COMPLETED` avec `hasIssues === true` → N43 (`mechanical-check-issues`)
 * - `SKIPPED` → N44 (`mechanical-check-skipped`)
 * - `COMPLETED` tout `OK` → aucun envoi
 * Non bloquant : toute erreur est journalisée sans propager.
 */
export async function sendMechanicalCheckNotification(params: {
    check: MechanicalCheckRecord;
    vehicleName: string;
    vehicleUlId: string | null;
    excludeUserId?: string;
}): Promise<void> {
    const { check, vehicleName, vehicleUlId, excludeUserId } = params;
    if (check.status === 'COMPLETED' && !check.hasIssues) {
        return;
    }

    const vName = vehicleName || 'Véhicule inconnu';
    const url = `/vehicles/${encodeURIComponent(vName)}`;
    const ulId = vehicleUlId || 'ul-paris-18';

    try {
        const { sendPushNotification } = await import('@/lib/push');

        if (check.status === 'SKIPPED') {
            await sendPushNotification({
                roles: [ROLES.PRESIDENT, ROLES.RESP_VEHICULE],
                headings: {
                    en: `Vérification mécanique non effectuée : ${vName}`,
                    fr: `Vérification mécanique non effectuée : ${vName}`,
                },
                contents: {
                    en: `La vérification mécanique mensuelle de ${vName} n'a pas été effectuée au retour.`,
                    fr: `La vérification mécanique mensuelle de ${vName} n'a pas été effectuée au retour.`,
                },
                mail: { kind: 'mechanical-check-skipped', vehicle: vName },
                url,
                ulId,
                excludeUserId,
            });
            return;
        }

        const issueCount = check.items.filter(i => i.status !== 'OK').length;
        const unresolvedCount = check.items.filter(i => i.status === 'UNRESOLVED').length;
        const detailSummary = unresolvedCount > 0
            ? `${issueCount} point${issueCount > 1 ? 's' : ''} en problème (dont ${unresolvedCount} non corrigé${unresolvedCount > 1 ? 's' : ''})`
            : `${issueCount} problème${issueCount > 1 ? 's' : ''} corrigé${issueCount > 1 ? 's' : ''}`;

        await sendPushNotification({
            roles: [ROLES.PRESIDENT, ROLES.RESP_VEHICULE],
            headings: {
                en: `Vérification mécanique : problème signalé sur ${vName}`,
                fr: `Vérification mécanique : problème signalé sur ${vName}`,
            },
            contents: {
                en: `La vérification mécanique mensuelle de ${vName} signale ${detailSummary}.`,
                fr: `La vérification mécanique mensuelle de ${vName} signale ${detailSummary}.`,
            },
            mail: { kind: 'mechanical-check-issues', vehicle: vName },
            url,
            ulId,
            excludeUserId,
        });
    } catch (error) {
        console.error('Erreur lors de l\'envoi de la notification de vérification mécanique:', error);
    }
}
