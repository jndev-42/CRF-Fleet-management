'use client';

import { useState } from 'react';
import { Ban, ChevronRight } from 'lucide-react';
import StatusBadge from '@/components/ui/StatusBadge';
import { ROLES } from '@/lib/roles';
import styles from './RoleLegend.module.css';

const ROLE_DESCRIPTIONS = [
    {
        key: 'SUPER_ADMIN', label: 'Super Administrateur',
        description: 'Accès complet à toutes les ULs. Seul rôle pouvant activer/désactiver les modules.',
        permissions: ['Gestion de toutes les ULs (création/suppression)', 'Gestion des utilisateurs globale', 'Activer/désactiver les modules (Menus)', 'Statistiques & exports globaux', 'Gestion des véhicules & inventaire', 'Notifications push'],
    },
    {
        key: 'ADMIN', label: 'Administrateur',
        description: 'Gestion de son UL uniquement. Ne peut pas créer ou supprimer d\'UL.',
        permissions: ['Gestion des utilisateurs de son UL', 'Gestion des droits (limité à son UL)', 'Validation des papiers/permis', 'Modification des paramètres de son UL', 'Gestion des véhicules & inventaire', 'Validation des réservations', 'Alertes flotte (kilométrage, désinfection, usage suspect)', 'Notifications push'],
    },
    {
        key: 'PRESIDENT', label: 'Président',
        description: 'Lecture seule de son UL. Peut valider les papiers et les notes de frais. Ne peut pas créer de note de frais à son nom.',
        permissions: ['Consulter les utilisateurs (lecture)', 'Validation des papiers/permis', 'Validation finale et refus des notes de frais (signature et tampon de l\'UL)', 'Peut signer à la place du responsable d\'activité', 'Consulter les véhicules & missions', 'Validation des réservations et QR des véhicules', 'Notifications des incidents véhicule', 'Consulter l\'inventaire'],
    },
    {
        key: 'TRESORIER', label: 'Trésorier',
        description: 'Gestion de la trésorerie et paiement des notes de frais.',
        permissions: ['Consultation des notes de frais en attente de paiement', 'Indiquer les notes de frais comme payées'],
    },
    {
        key: 'RESPO', label: 'Responsable d\'activité',
        description: 'Première validation des notes de frais de son UL, avant le président.',
        permissions: ['Consultation des notes de frais soumises de son UL', 'Validation et refus des notes de frais (signature « Le responsable »)', 'Aucune validation de ses propres notes de frais'],
    },
    {
        key: 'CADRE', label: 'Cadre',
        description: 'Lecture seule de son UL. Peut valider les papiers des utilisateurs et gérer les réservations, sans gérer les véhicules.',
        permissions: ['Consulter les utilisateurs (lecture)', 'Validation des papiers/permis', 'Consulter les véhicules & missions', 'Validation, annulation et réassignation des réservations', 'Réserver pour un chauffeur ou en « Chauffeur non décidé », sans rôle de conduite', 'Statistiques véhicules', 'Notification des nouvelles demandes de réservation', 'Consulter l\'inventaire', 'Emprunter un véhicule : rôle CHVL ou CHVPSP requis'],
    },
    {
        key: 'RESP_VEHICULE', label: 'Responsable véhicule',
        description: 'Gestion complète des véhicules de son UL, comme un administrateur, sans autre droit d\'administration.',
        permissions: ['Édition, maintenance, checklist, guide et QR des véhicules', 'Connexion constructeur des véhicules', 'Validation des réservations', 'Clôture des trajets et suivi des incidents', 'Notifications véhicule (réservations, incidents, alertes flotte)', 'Statistiques véhicules'],
    },
    {
        key: 'RESP_UNIFORME', label: 'Responsable uniforme',
        description: 'Gestion complète des uniformes de son UL, comme un administrateur, sans autre droit d\'administration.',
        permissions: ['Historique des emprunts, rendus et lavages', 'Suivi des emprunts en cours', 'Gestion du catalogue : articles, tailles, quantités, archivage', 'QR Uniformes de l\'UL'],
    },
    {
        key: 'RESP_INVENTAIRE', label: 'Responsable inventaire',
        description: 'Gestion complète de l\'inventaire de son UL, comme un administrateur, sans autre droit d\'administration.',
        permissions: ['Articles, lots et quantités', 'Gestion des stocks : création, renommage, duplication, suppression', 'Import CSV d\'un stock', 'QR des stocks de l\'UL (régénération)', 'Résumé quotidien des péremptions et des stocks minimum'],
    },
    {
        key: 'RESP_MISSION', label: 'Responsable mission',
        description: 'Suivi des comptes rendus de mission de son UL, comme un administrateur, sans autre droit d\'administration.',
        permissions: ['Lecture de tous les comptes rendus de l\'UL', 'Modification d\'un compte rendu après envoi (historique conservé)', 'Notifications : accident bénévole, incident critique, besoin de suivi'],
    },
    {
        key: 'RESP_COMMUNICATION', label: 'Responsable communication',
        description: 'Récupération des photos de communication des postes de secours de son UL, sans autre droit.',
        permissions: ['Menu Missions › Photos : postes de secours (DPS, PAPS) et leurs photos', 'Téléchargement d\'une photo ou de toutes les photos d\'un poste', 'Aucun accès aux comptes rendus ni aux rapports signés'],
    },
    {
        key: 'CI/RPAPS', label: 'CI / RPAPS',
        description: 'Chargé d\'intervention / Responsable poste de secours.',
        permissions: ['Dépôt et consultation de ses comptes rendus', 'Statistiques & exports'],
    },
    {
        key: 'CHVPSP', label: 'Chauffeur VPSP',
        description: 'Chauffeur VPSP.',
        permissions: ['Réservations VPSP uniquement', 'Statistiques & exports'],
    },
    {
        key: 'CHVL', label: 'Chauffeur VL',
        description: 'Chauffeur véhicule léger.',
        permissions: ['Réservations VL uniquement', 'Statistiques & exports'],
    },
    {
        key: 'INACTIF', label: 'Inactif',
        description: 'Compte inactif. L\'utilisateur n\'a accès à aucune fonctionnalité.',
        permissions: ['Aucun accès', 'Incompatible avec tous les autres rôles'],
    },
];

export default function RoleLegend() {
    const [open, setOpen] = useState(false);

    return (
        <div>
            <button
                type="button"
                className={styles.bascule}
                aria-expanded={open}
                onClick={() => setOpen(v => !v)}
            >
                <ChevronRight size={16} className={open ? styles.ouvert : undefined} aria-hidden="true" />
                Légende des rôles
            </button>

            {open && (
                <div className={styles.grille}>
                    {ROLE_DESCRIPTIONS.map(role => (
                        <div key={role.key} className="detail-card">
                            {role.key === ROLES.INACTIF
                                ? <StatusBadge tone="danger" icon={Ban}>{role.label}</StatusBadge>
                                : <span className="vehicle-type-badge">{role.label}</span>}
                            <p className={styles.description}>{role.description}</p>
                            <ul className={styles.droits}>
                                {role.permissions.map(p => <li key={p}>{p}</li>)}
                            </ul>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
