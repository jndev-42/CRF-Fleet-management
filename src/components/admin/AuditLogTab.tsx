'use client';

import { useState } from 'react';
import { CircleCheck, CircleX, RefreshCw, TriangleAlert } from 'lucide-react';
import StatusBadge from '@/components/ui/StatusBadge';
import Pagination from '@/components/Pagination';
import MailCounts from './MailCounts';
import { AUDIT_PAGE_SIZE, useAuditLog } from './useAuditLog';
import styles from './AuditLogTab.module.css';

export interface AuditLogEntry {
    id: string;
    createdAt: string;
    actorEmail: string | null;
    actorName: string | null;
    impersonatedEmail: string | null;
    method: string;
    path: string;
    action: string;
    entityType: string | null;
    entityId: string | null;
    status: number;
    ip: string | null;
    /** `MCP · <nom du jeton>` pour une action faite par une IA via le serveur MCP. */
    via: string | null;
}

interface AuditLogTabProps {
    /** Liste des utilisateurs déjà chargée par la page Administration (sélecteur de personne). */
    users: { email: string; name: string | null }[];
}

function formatDate(iso: string): string {
    return new Date(iso).toLocaleString('fr-FR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
}

function resourceLabel(entry: AuditLogEntry): string {
    if (entry.entityType && entry.entityId) return `${entry.entityType}/${entry.entityId}`;
    return entry.entityType ?? entry.path;
}

const MCP_VIA_PREFIX = 'MCP · ';

/** Nom du jeton d'une action faite via le serveur MCP, `null` pour une action du navigateur. */
function mcpTokenName(entry: AuditLogEntry): string | null {
    if (!entry.via?.startsWith(MCP_VIA_PREFIX)) return null;
    return entry.via.slice(MCP_VIA_PREFIX.length);
}

function summary(page: number, total: number): string {
    const first = (page - 1) * AUDIT_PAGE_SIZE + 1;
    const last = Math.min(page * AUDIT_PAGE_SIZE, total);
    return `${first} à ${last} sur ${total} événement${total > 1 ? 's' : ''}`;
}

/** Onglet SUPER_ADMIN : compteur de mails, puis derniers événements du journal d'audit, filtrables par personne. */
export default function AuditLogTab({ users }: AuditLogTabProps) {
    const { entries, page, total, totalPages, userEmail, loading, error, setPage, setUserEmail, refresh } = useAuditLog();
    const [mailCountsKey, setMailCountsKey] = useState(0);

    const sortedUsers = [...users].sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email, 'fr'));

    return (
        <section className={styles.container}>
            <MailCounts refreshKey={mailCountsKey} />

            <div className={styles.toolbar}>
                <label className={styles.filterLabel} htmlFor="audit-user-filter">Personne</label>
                <select
                    id="audit-user-filter"
                    className={`form-select ${styles.filterSelect}`}
                    value={userEmail}
                    onChange={e => setUserEmail(e.target.value)}
                >
                    <option value="">Toutes les personnes</option>
                    {sortedUsers.map(u => (
                        <option key={u.email} value={u.email.toLowerCase()}>
                            {u.name ? `${u.name} (${u.email})` : u.email}
                        </option>
                    ))}
                </select>
                <button
                    type="button"
                    className={`btn btn-secondary ${styles.refresh}`}
                    onClick={() => { refresh(); setMailCountsKey(k => k + 1); }}
                    disabled={loading}
                    title="Afficher les événements arrivés depuis l'ouverture de la liste"
                >
                    <RefreshCw size={16} aria-hidden="true" />
                    Actualiser
                </button>
            </div>

            <p className={styles.help}>
                Connexions et modifications des 30 derniers jours, la plus récente en haut.
            </p>

            {error && (
                <div className="alerte danger" role="alert">
                    <TriangleAlert size={18} aria-hidden="true" />
                    <span>{error}</span>
                </div>
            )}

            <div className={styles.tableWrapper}>
                <table className={styles.table}>
                    <thead>
                        <tr>
                            <th scope="col">Date</th>
                            <th scope="col">Auteur</th>
                            <th scope="col">Action</th>
                            <th scope="col">Ressource</th>
                            <th scope="col">Résultat</th>
                        </tr>
                    </thead>
                    <tbody>
                        {entries.map(entry => {
                            const failed = entry.status >= 400;
                            const tokenName = mcpTokenName(entry);
                            return (
                                <tr key={entry.id}>
                                    <td className={styles.date}>{formatDate(entry.createdAt)}</td>
                                    <td>
                                        <div className={styles.actor}>{entry.actorName || entry.actorEmail || 'Anonyme'}</div>
                                        {entry.actorName && entry.actorEmail && (
                                            <div className={styles.meta}>{entry.actorEmail}</div>
                                        )}
                                        {entry.impersonatedEmail && (
                                            <div className={styles.meta}>en tant que {entry.impersonatedEmail}</div>
                                        )}
                                        {tokenName !== null && (
                                            <div className={styles.meta}>
                                                <span className="vehicle-type-badge" title="Action faite par une IA via le serveur MCP">MCP</span>
                                                {' '}jeton « {tokenName} »
                                            </div>
                                        )}
                                    </td>
                                    <td>{entry.action}</td>
                                    <td className={styles.resource} title={`${entry.method} ${entry.path}${entry.ip ? ` · IP ${entry.ip}` : ''}`}>{resourceLabel(entry)}</td>
                                    <td>
                                        <StatusBadge
                                            tone={failed ? 'danger' : 'succes'}
                                            icon={failed ? CircleX : CircleCheck}
                                            title={failed ? 'Refusée ou en erreur' : 'Réussie'}
                                        >
                                            {`${failed ? 'Échec' : 'OK'} · ${entry.status}`}
                                        </StatusBadge>
                                    </td>
                                </tr>
                            );
                        })}
                        {!loading && entries.length === 0 && !error && (
                            <tr>
                                <td colSpan={5} className={styles.empty}>Aucun événement sur la période.</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {loading && <div className={styles.meta}>Chargement…</div>}

            {total > 0 && (
                <Pagination
                    label="Pagination du journal d'audit"
                    page={page}
                    totalPages={totalPages}
                    onChange={setPage}
                    summary={summary(page, total)}
                    extended
                />
            )}
        </section>
    );
}
