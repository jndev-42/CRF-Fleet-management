'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { X } from 'lucide-react';
import UserCombobox from '@/components/ui/UserCombobox';
import { EXTERNAL_VEHICLES } from '@/lib/mission-supplies';
import type { MissionFormData } from '../MissionWizard';
import styles from '../MissionWizard.module.css';

interface Vehicle {
    id: string;
    name: string;
    type: string | null;
}

interface Driver {
    id: string;
    name: string | null;
    email: string;
    roles: string[];
    ulIds?: string[];
}

/** Sources des listes véhicules / chauffeurs. */
export interface CrewEndpoints {
    vehicles: string;
    drivers: string;
}

/**
 * Par défaut (`/missions/new`) : véhicules de l'UL de la session, chauffeurs via la route
 * des rédacteurs de rapports. Jamais `GET /api/users` : il est réservé aux gestionnaires
 * et la liste serait vide pour un CI/RPAPS.
 */
const DEFAULT_CREW_ENDPOINTS: CrewEndpoints = {
    vehicles: '/api/vehicles',
    drivers: '/api/missions/drivers',
};

/** Valeur déjà enregistrée (mode édition), avec son libellé lisible et son type éventuel. */
export interface StoredCrewOption {
    id: string;
    name: string;
    type?: string | null;
}

interface Step2Props {
    data: MissionFormData;
    onChange: (patch: Partial<MissionFormData>) => void;
    currentUserId?: string;
    currentUserName?: string;
    endpoints?: CrewEndpoints;
    /** Mode édition : véhicules / conducteurs enregistrés. S'ils manquent aux listes
     *  chargées (autre UL, liste refusée), ils restent affichés et conservés jusqu'à
     *  retrait explicite. */
    stored?: { vehicles?: StoredCrewOption[]; drivers?: StoredCrewOption[] };
}

export default function Step2Vehicle({ data, onChange, currentUserId, currentUserName, endpoints = DEFAULT_CREW_ENDPOINTS, stored }: Step2Props) {
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const { data: session } = useSession();
    const activeUlId = session?.user?.ulId;
    const [drivers, setDrivers] = useState<Driver[]>([]);
    // Primitives en dépendance : un objet `endpoints` recréé à chaque rendu relancerait l'effet.
    const { vehicles: vehiclesEndpoint, drivers: driversEndpoint } = endpoints;

    useEffect(() => {
        async function load() {
            try {
                const [vRes, dRes] = await Promise.all([
                    fetch(vehiclesEndpoint),
                    fetch(driversEndpoint),
                ]);
                if (vRes.ok) {
                    const vData = await vRes.json();
                    setVehicles(Array.isArray(vData) ? vData : vData.vehicles ?? []);
                }
                if (dRes.ok) {
                    const dData = await dRes.json();
                    setDrivers(dData.users ?? []);
                }
            } catch (e) {
                console.error('Erreur chargement véhicules/chauffeurs', e);
            }
        }
        load();
    }, [vehiclesEndpoint, driversEndpoint]);

    const volunteersRequired = !data.pegass_ok;

    function isVehicleVpsp(id: string): boolean {
        if (id === 'EXTERNAL_VPSP') return true;
        if (id in EXTERNAL_VEHICLES) return EXTERNAL_VEHICLES[id].type.toUpperCase() === 'VPSP';
        const found = vehicles.find(v => v.id === id);
        if (found) return found.type?.toUpperCase() === 'VPSP';
        const storedFound = stored?.vehicles?.find(v => v.id === id);
        if (storedFound) return storedFound.type?.toUpperCase() === 'VPSP';
        return false;
    }

    const allSelectedAreVpsp = data.vehicle_ids.length > 0 && data.vehicle_ids.every(isVehicleVpsp);

    const currentUserIsVPSP = drivers.find(d => d.id === currentUserId)?.roles.includes('CHVPSP') ?? false;
    const showCurrentUserOption = Boolean(
        currentUserId
        && !data.driver_ids.includes(currentUserId)
        && (!allSelectedAreVpsp || currentUserIsVPSP),
    );

    const visibleDrivers = drivers
        .filter(d => d.id !== currentUserId)
        .filter(d => !data.driver_ids.includes(d.id))
        .filter(d => !allSelectedAreVpsp || d.roles.includes('CHVPSP'));

    // Options déjà enregistrées mais absentes des listes courantes : reproposables si retirées.
    const availableStoredVehicles = (stored?.vehicles ?? []).filter(
        sv => !data.vehicle_ids.includes(sv.id)
            && !vehicles.some(v => v.id === sv.id)
            && !(sv.id in EXTERNAL_VEHICLES),
    );
    const availableFleetVehicles = vehicles.filter(v => !data.vehicle_ids.includes(v.id));
    const availableExternalVehicles = Object.entries(EXTERNAL_VEHICLES).filter(([id]) => !data.vehicle_ids.includes(id));

    const availableStoredDrivers = (stored?.drivers ?? []).filter(
        sd => !data.driver_ids.includes(sd.id)
            && !visibleDrivers.some(d => d.id === sd.id)
            && !(showCurrentUserOption && currentUserId === sd.id),
    );

    const me = currentUserId ? drivers.find(d => d.id === currentUserId) : undefined;
    const comboUsers = [
        ...availableStoredDrivers.map(sd => ({ id: sd.id, name: sd.name, email: '' })),
        ...(showCurrentUserOption && currentUserId
            ? [{ id: currentUserId, name: `Moi (${currentUserName ?? 'moi'})`, email: me?.email ?? '', ulIds: me?.ulIds ?? (activeUlId && activeUlId !== 'default' ? [activeUlId] : undefined) }]
            : []),
        ...visibleDrivers,
    ];

    function filterDriversForVpsp(driverIds: string[]): string[] {
        return driverIds.filter(did => {
            const known = drivers.find(d => d.id === did);
            if (known) return known.roles.includes('CHVPSP');
            if (did === currentUserId) return currentUserIsVPSP;
            // Absent de la liste courante (ex. chauffeur enregistré hors UL) : conservé jusqu'à retrait explicite.
            return true;
        });
    }

    function handleAddVehicle(id: string) {
        if (!id || data.vehicle_ids.includes(id)) return;
        const nextVehicles = [...data.vehicle_ids, id];
        const nextAllVpsp = nextVehicles.length > 0 && nextVehicles.every(isVehicleVpsp);
        if (nextAllVpsp) {
            onChange({ vehicle_ids: nextVehicles, driver_ids: filterDriversForVpsp(data.driver_ids) });
        } else {
            onChange({ vehicle_ids: nextVehicles });
        }
    }

    function handleRemoveVehicle(id: string) {
        const nextVehicles = data.vehicle_ids.filter(v => v !== id);
        const nextAllVpsp = nextVehicles.length > 0 && nextVehicles.every(isVehicleVpsp);
        if (nextAllVpsp) {
            onChange({ vehicle_ids: nextVehicles, driver_ids: filterDriversForVpsp(data.driver_ids) });
        } else {
            onChange({ vehicle_ids: nextVehicles });
        }
    }

    function handleAddDriver(id: string) {
        if (!id || data.driver_ids.includes(id)) return;
        onChange({ driver_ids: [...data.driver_ids, id] });
    }

    function handleRemoveDriver(id: string) {
        onChange({ driver_ids: data.driver_ids.filter(d => d !== id) });
    }

    function vehicleLabel(id: string): string {
        const found = vehicles.find(v => v.id === id);
        if (found) return `${found.name}${found.type ? ` (${found.type})` : ''}`;
        if (id in EXTERNAL_VEHICLES) return EXTERNAL_VEHICLES[id].name;
        const storedFound = stored?.vehicles?.find(v => v.id === id);
        if (storedFound) return storedFound.name;
        return id;
    }

    function driverLabel(id: string): string {
        if (id === currentUserId) return `Moi (${currentUserName ?? 'moi'})`;
        const found = drivers.find(d => d.id === id);
        if (found) return found.name || found.email;
        const storedFound = stored?.drivers?.find(d => d.id === id);
        if (storedFound) return storedFound.name;
        return id;
    }

    return (
        <div className={styles.stepContent}>
            <h2 className={styles.stepTitle}>Véhicule et équipage</h2>

            <div className="form-group">
                <label className="form-label" htmlFor="vehicle_id">Véhicules utilisés</label>
                {data.vehicle_ids.length > 0 && (
                    <ul className={styles.crewChips} aria-label="Véhicules sélectionnés">
                        {data.vehicle_ids.map(id => {
                            const label = vehicleLabel(id);
                            return (
                                <li key={id} className={styles.crewChip}>
                                    <span>{label}</span>
                                    <button
                                        type="button"
                                        className={styles.crewChipRemove}
                                        onClick={() => handleRemoveVehicle(id)}
                                        aria-label={`Retirer ${label}`}
                                    >
                                        <X size={14} aria-hidden="true" />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
                <select
                    id="vehicle_id"
                    className="form-input"
                    value=""
                    onChange={e => handleAddVehicle(e.target.value)}
                >
                    <option value="">— Ajouter un véhicule —</option>
                    {availableStoredVehicles.map(sv => (
                        <option key={sv.id} value={sv.id}>{sv.name}</option>
                    ))}
                    {availableFleetVehicles.map(v => (
                        <option key={v.id} value={v.id}>{v.name}{v.type ? ` (${v.type})` : ''}</option>
                    ))}
                    {availableExternalVehicles.map(([id, info]) => (
                        <option key={id} value={id}>{info.name}</option>
                    ))}
                </select>
            </div>

            <div className="form-group">
                <label className="form-label" htmlFor="driver_id">Chauffeurs</label>
                {data.driver_ids.length > 0 && (
                    <ul className={styles.crewChips} aria-label="Chauffeurs sélectionnés">
                        {data.driver_ids.map(id => {
                            const label = driverLabel(id);
                            return (
                                <li key={id} className={styles.crewChip}>
                                    <span>{label}</span>
                                    <button
                                        type="button"
                                        className={styles.crewChipRemove}
                                        onClick={() => handleRemoveDriver(id)}
                                        aria-label={`Retirer ${label}`}
                                    >
                                        <X size={14} aria-hidden="true" />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
                <UserCombobox
                    id="driver_id"
                    users={comboUsers}
                    value=""
                    onChange={handleAddDriver}
                    hideDefault
                    emptyLabel="— Ajouter un chauffeur —"
                />
            </div>

            <div className="form-group">
                <label className="form-label">Inscriptions Pegass à jour ?</label>
                <div className={styles.toggleRow}>
                    <button
                        type="button"
                        className={`${styles.toggleBtn} ${data.pegass_ok ? styles.toggleBtnActive : ''}`}
                        onClick={() => onChange({ pegass_ok: true })}
                    >
                        Oui
                    </button>
                    <button
                        type="button"
                        className={`${styles.toggleBtn} ${!data.pegass_ok ? styles.toggleBtnActive : ''}`}
                        onClick={() => onChange({ pegass_ok: false })}
                    >
                        Non
                    </button>
                </div>
            </div>

            <div className="form-group">
                <label className="form-label" htmlFor="volunteers">
                    Bénévoles présents{volunteersRequired ? ' *' : ''}
                </label>
                <textarea
                    id="volunteers"
                    className="form-input"
                    value={data.volunteers}
                    onChange={e => onChange({ volunteers: e.target.value })}
                    rows={3}
                    placeholder="Ex : Moi, Marie Dupont, Jean Martin"
                />
                <span className={styles.fieldHint}>
                    {volunteersRequired
                        ? 'Requis car inscriptions Pegass non à jour.'
                        : 'Optionnel.'}
                </span>
            </div>
        </div>
    );
}
