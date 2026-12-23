import type { Session } from 'next-auth';
import { db } from '@/lib/db';
import { canViewIncident, type IncidentViewer } from '@/lib/incidentAccess';
import { dayOf, parseParisLocal, parseUtc } from '@/lib/logbook/time';
import { buildAttention, type AttentionAppointment, type AttentionIncident, type AttentionResponse, type AttentionUl } from './attention';
import { CONTROL_TYPES, parisDay, type ControlType } from './controls';
import { controlScopeSql, loadControlSources, type ControlScope } from './controlsStore';
import { DOSSIER_STATUSES, isDossierActive, type DossierStatus } from './dossiers';
import { INCIDENT_SOURCE_TYPE } from './incidentDossiers';

/**
 * Lectures de la vue « Points d'attention » — **serveur uniquement**, aucune écriture.
 *
 * Le périmètre DT lit le suivi technique d'autres UL : seuls y passent l'incident, le statut de
 * son dossier et la date de rendez-vous. Ne jamais y ajouter contenu de dossier, tâche, note,
 * pièce jointe ou contact. Nombre de requêtes indépendant du nombre de véhicules et d'UL.
 */

const placeholders = (values: readonly unknown[]) => values.map(() => '?').join(', ');

async function loadAppointments(scope: ControlScope): Promise<AttentionAppointment[]> {
    const { sql, args } = controlScopeSql('v', scope);
    const res = await db.execute({
        sql: `SELECT a.vehicleId, a.controlType, a.appointmentDate
              FROM "FleetControlAppointment" a JOIN "Vehicle" v ON v.id = a.vehicleId
              WHERE ${sql} AND a.controlType IN (${placeholders(CONTROL_TYPES)})`,
        args: [...args, ...CONTROL_TYPES],
    });
    return res.rows.map(r => ({
        vehicleId: String(r.vehicleId),
        controlType: String(r.controlType) as ControlType,
        appointmentDate: String(r.appointmentDate).slice(0, 10),
    }));
}

/** Déclarations envoyées dont le dossier, joint par sa source (il peut appartenir à l'UL attributaire), n'est pas clos. */
async function loadIncidents(scope: ControlScope, viewer: IncidentViewer): Promise<{ vehicleId: string; incident: AttentionIncident }[]> {
    const { sql, args } = controlScopeSql('v', scope);
    const active = DOSSIER_STATUSES.filter(isDossierActive);
    const res = await db.execute({
        sql: `SELECT ir.id, ir.vehicleId, ir.userId, ir.type, ir.status, ir.occurredAt, ir.createdAt, ir.location,
                     v.ulId AS vehicleUlId, v.assignedUlId AS vehicleAssignedUlId, d.status AS dossierStatus
              FROM "IncidentReport" ir
              JOIN "Vehicle" v ON v.id = ir.vehicleId
              JOIN "FleetDossier" d ON d.sourceType = ? AND d.sourceId = ir.id
              WHERE ${sql} AND ir.status = 'SUBMITTED' AND d.status IN (${placeholders(active)})`,
        args: [INCIDENT_SOURCE_TYPE, ...args, ...active],
    });
    return res.rows.flatMap(r => {
        const visible = canViewIncident(viewer, {
            authorId: String(r.userId),
            vehicleUlId: r.vehicleUlId ? String(r.vehicleUlId) : null,
            vehicleAssignedUlId: r.vehicleAssignedUlId ? String(r.vehicleAssignedUlId) : null,
            status: String(r.status),
        });
        if (!visible) return [];
        const occurred = parseParisLocal(r.occurredAt as string | null);
        const at = occurred ?? parseUtc(r.createdAt as string | null);
        return [{
            vehicleId: String(r.vehicleId),
            incident: {
                kind: 'INCIDENT' as const,
                level: 2 as const,
                id: String(r.id),
                type: r.type ? String(r.type) : null,
                at: at === null ? null : new Date(at).toISOString(),
                day: at === null ? null : dayOf(at),
                dayIsDeclaration: occurred === null,
                location: r.location ? String(r.location) : null,
                dossierStatus: String(r.dossierStatus) as DossierStatus,
            },
        }];
    });
}

/** UL de la DT proposées au filtre ; `ownUlIds` : UL d'appui, qui porte les véhicules propres. */
async function loadDtUls(dtUlIds: readonly string[]): Promise<{ uls: AttentionUl[]; ownUlIds: Set<string> }> {
    const res = await db.execute({
        sql: `SELECT id, name, isDtStructure FROM "UniteLocale" WHERE id IN (${placeholders(dtUlIds)})`,
        args: [...dtUlIds],
    });
    const isOwn = (r: (typeof res.rows)[number]) => Number(r.isDtStructure) === 1;
    return {
        uls: res.rows.filter(r => !isOwn(r)).map(r => ({ id: String(r.id), name: String(r.name) }))
            .sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true })),
        ownUlIds: new Set(res.rows.filter(isOwn).map(r => String(r.id))),
    };
}

/** Points d'attention du périmètre de la session : sa DT active, sinon son UL active (`ulId`, déjà vérifiée). */
export async function loadAttention(user: Session['user'], ulId: string, today: string = parisDay()): Promise<AttentionResponse> {
    const dtUlIds = user.dtId ? (user.dtUlIds?.length ? user.dtUlIds : [ulId]) : null;
    const scope: ControlScope = dtUlIds ? { dtUlIds } : { ulId };
    const [{ vehicles, records }, appointments, incidents, dt] = await Promise.all([
        loadControlSources(scope),
        loadAppointments(scope),
        loadIncidents(scope, { userId: user.id, ulId, dtUlIds, roles: user.roles || [] }),
        dtUlIds ? loadDtUls(dtUlIds) : null,
    ]);
    return {
        today,
        scope: dt ? 'dt' : 'ul',
        uls: dt?.uls ?? [],
        vehicles: buildAttention({
            vehicles: vehicles.map(v => ({
                ...v,
                owner: dt ? { ulId: v.ulId && dt.ownUlIds.has(v.ulId) ? null : v.ulId, assignedUlId: v.assignedUlId } : null,
            })),
            records, appointments, incidents,
        }, today),
    };
}
