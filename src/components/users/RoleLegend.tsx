'use client';

import { useState } from 'react';

const ROLE_DESCRIPTIONS = [
    {
        key: 'SUPER_ADMIN', label: 'Super Administrateur', color: '#dc2626',
        bgColor: 'rgba(220, 38, 38, 0.08)', borderColor: 'rgba(220, 38, 38, 0.35)',
        description: 'Accès complet à toutes les ULs. Seul rôle pouvant activer/désactiver les modules.',
        permissions: ['Gestion de toutes les ULs (création/suppression)', 'Gestion des utilisateurs globale', 'Activer/désactiver les modules (Menus)', 'Statistiques & exports globaux', 'Gestion des véhicules & inventaire', 'Notifications push'],
    },
    {
        key: 'ADMIN', label: 'Administrateur', color: '#ef4444',
        bgColor: 'rgba(239, 68, 68, 0.08)', borderColor: 'rgba(239, 68, 68, 0.25)',
        description: 'Gestion de son UL uniquement. Ne peut pas créer ou supprimer d\'UL.',
        permissions: ['Gestion des utilisateurs de son UL', 'Gestion des droits (limité à son UL)', 'Validation des papiers/permis', 'Modification des paramètres de son UL', 'Gestion des véhicules & inventaire', 'Validation des réservations', 'Alertes flotte (kilométrage, désinfection, usage suspect)', 'Notifications push'],
    },
    {
        key: 'PRESIDENT', label: 'Président', color: '#f97316',
        bgColor: 'rgba(249, 115, 22, 0.08)', borderColor: 'rgba(249, 115, 22, 0.25)',
        description: 'Lecture seule de son UL. Peut valider les papiers et les notes de frais. Ne peut pas créer de note de frais à son nom.',
        permissions: ['Consulter les utilisateurs (lecture)', 'Validation des papiers/permis', 'Validation finale et refus des notes de frais (signature et tampon de l\'UL)', 'Peut signer à la place du responsable d\'activité', 'Consulter les véhicules & missions', 'Validation des réservations et QR des véhicules', 'Notifications des incidents véhicule', 'Consulter l\'inventaire'],
    },
    {
        key: 'TRESORIER', label: 'Trésorier', color: '#10b981',
        bgColor: 'rgba(16, 185, 129, 0.08)', borderColor: 'rgba(16, 185, 129, 0.25)',
        description: 'Gestion de la trésorerie et paiement des notes de frais.',
        permissions: ['Consultation des notes de frais en attente de paiement', 'Indiquer les notes de frais comme payées'],
    },
    {
        key: 'RESPO', label: 'Responsable d\'activité', color: '#0ea5e9',
        bgColor: 'rgba(14, 165, 233, 0.08)', borderColor: 'rgba(14, 165, 233, 0.25)',
        description: 'Première validation des notes de frais de son UL, avant le président.',
        permissions: ['Consultation des notes de frais soumises de son UL', 'Validation et refus des notes de frais (signature « Le responsable »)', 'Aucune validation de ses propres notes de frais'],
    },
    {
        key: 'CADRE', label: 'Cadre', color: '#eab308',
        bgColor: 'rgba(234, 179, 8, 0.08)', borderColor: 'rgba(234, 179, 8, 0.25)',
        description: 'Lecture seule de son UL. Peut valider les papiers des utilisateurs et gérer les réservations, sans gérer les véhicules.',
        permissions: ['Consulter les utilisateurs (lecture)', 'Validation des papiers/permis', 'Consulter les véhicules & missions', 'Validation, annulation et réassignation des réservations', 'Réserver pour un chauffeur ou en « Chauffeur non décidé », sans rôle de conduite', 'Statistiques véhicules', 'Notification des nouvelles demandes de réservation', 'Consulter l\'inventaire', 'Emprunter un véhicule : rôle CHVL ou CHVPSP requis'],
    },
    {
        key: 'RESP_VEHICULE', label: 'Responsable véhicule', color: '#14b8a6',
        bgColor: 'rgba(20, 184, 166, 0.08)', borderColor: 'rgba(20, 184, 166, 0.25)',
        description: 'Gestion complète des véhicules de son UL, comme un administrateur, sans autre droit d\'administration.',
        permissions: ['Édition, maintenance, checklist, guide et QR des véhicules', 'Connexion constructeur des véhicules', 'Validation des réservations', 'Clôture des trajets et suivi des incidents', 'Notifications véhicule (réservations, incidents, alertes flotte)', 'Statistiques véhicules'],
    },
    {
        key: 'RESP_UNIFORME', label: 'Responsable uniforme', color: '#d946ef',
        bgColor: 'rgba(217, 70, 239, 0.08)', borderColor: 'rgba(217, 70, 239, 0.25)',
        description: 'Gestion complète des uniformes de son UL, comme un administrateur, sans autre droit d\'administration.',
        permissions: ['Historique des emprunts, rendus et lavages', 'Suivi des emprunts en cours', 'Gestion du catalogue : articles, tailles, quantités, archivage', 'QR Uniformes de l\'UL'],
    },
    {
        key: 'RESP_INVENTAIRE', label: 'Responsable inventaire', color: '#84cc16',
        bgColor: 'rgba(132, 204, 22, 0.08)', borderColor: 'rgba(132, 204, 22, 0.25)',
        description: 'Gestion complète de l\'inventaire de son UL, comme un administrateur, sans autre droit d\'administration.',
        permissions: ['Articles, lots et quantités', 'Gestion des stocks : création, renommage, duplication, suppression', 'Import CSV d\'un stock', 'QR des stocks de l\'UL (régénération)', 'Résumé quotidien des péremptions et des stocks minimum'],
    },
    {
        key: 'RESP_MISSION', label: 'Responsable mission', color: '#e11d48',
        bgColor: 'rgba(225, 29, 72, 0.08)', borderColor: 'rgba(225, 29, 72, 0.25)',
        description: 'Suivi des comptes rendus de mission de son UL, comme un administrateur, sans autre droit d\'administration.',
        permissions: ['Lecture de tous les comptes rendus de l\'UL', 'Modification d\'un compte rendu après envoi (historique conservé)', 'Notifications : accident bénévole, incident critique, besoin de suivi'],
    },
    {
        key: 'RESP_COMMUNICATION', label: 'Responsable communication', color: '#6366f1',
        bgColor: 'rgba(99, 102, 241, 0.08)', borderColor: 'rgba(99, 102, 241, 0.25)',
        description: 'Récupération des photos de communication des postes de secours de son UL, sans autre droit.',
        permissions: ['Menu Missions › Photos : postes de secours (DPS, PAPS) et leurs photos', 'Téléchargement d\'une photo ou de toutes les photos d\'un poste', 'Aucun accès aux comptes rendus ni aux rapports signés'],
    },
    {
        key: 'CI/RPAPS', label: 'CI / RPAPS', color: '#0ea5e9',
        bgColor: 'rgba(14, 165, 233, 0.08)', borderColor: 'rgba(14, 165, 233, 0.25)',
        description: 'Chargé d\'intervention / Responsable poste de secours.',
        permissions: ['Dépôt et consultation de ses comptes rendus', 'Statistiques & exports'],
    },
    {
        key: 'CHVPSP', label: 'Chauffeur VPSP', color: '#8b5cf6',
        bgColor: 'rgba(139, 92, 246, 0.08)', borderColor: 'rgba(139, 92, 246, 0.25)',
        description: 'Chauffeur VPSP.',
        permissions: ['Réservations VPSP uniquement', 'Statistiques & exports'],
    },
    {
        key: 'CHVL', label: 'Chauffeur VL', color: '#3b82f6',
        bgColor: 'rgba(59, 130, 246, 0.08)', borderColor: 'rgba(59, 130, 246, 0.25)',
        description: 'Chauffeur véhicule léger.',
        permissions: ['Réservations VL uniquement', 'Statistiques & exports'],
    },
    {
        key: 'INACTIF', label: 'Inactif', color: '#6b7280',
        bgColor: 'rgba(107, 114, 128, 0.08)', borderColor: 'rgba(107, 114, 128, 0.25)',
        description: 'Compte inactif. L\'utilisateur n\'a accès à aucune fonctionnalité.',
        permissions: ['Aucun accès', '⚠️ Incompatible avec tous les autres rôles'],
    },
];

export default function RoleLegend() {
    const [open, setOpen] = useState(false);

    return (
        <div style={{ marginBottom: 16 }}>
            <button
                type="button"
                onClick={() => setOpen(v => !v)}
                style={{
                    background: 'none', border: 'none', padding: '4px 0',
                    cursor: 'pointer', fontSize: 13,
                    color: 'var(--text-secondary)',
                    display: 'flex', alignItems: 'center', gap: 6,
                }}
            >
                <span style={{
                    transition: 'transform 0.2s', display: 'inline-block',
                    transform: open ? 'rotate(90deg)' : 'rotate(0deg)',
                }}>▶</span>
                ℹ️ Légende des rôles
            </button>

            {open && (
                <div style={{
                    marginTop: 12, padding: 16,
                    background: 'rgba(59, 130, 246, 0.05)',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid rgba(59, 130, 246, 0.2)',
                }}>
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                        gap: 12,
                    }}>
                        {ROLE_DESCRIPTIONS.map(role => (
                            <div key={role.key} style={{
                                background: role.bgColor,
                                border: `1px solid ${role.borderColor}`,
                                borderRadius: 'var(--radius-sm)',
                                padding: '10px 12px',
                            }}>
                                <span style={{
                                    display: 'inline-block',
                                    background: role.bgColor,
                                    border: `1px solid ${role.borderColor}`,
                                    borderRadius: '100px',
                                    padding: '2px 10px',
                                    fontSize: 12, fontWeight: 600,
                                    color: role.color,
                                    marginBottom: 6,
                                }}>
                                    {role.label}
                                </span>
                                <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 6px' }}>
                                    {role.description}
                                </p>
                                <ul style={{ margin: 0, paddingLeft: 14, fontSize: 11, color: 'var(--text-muted)', lineHeight: '1.6' }}>
                                    {role.permissions.map(p => <li key={p}>{p}</li>)}
                                </ul>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
