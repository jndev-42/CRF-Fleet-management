import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import type { RenaultVehicleData } from '@/lib/renault';
import { isDriverRole, isSuperAdmin } from '@/lib/roles';
import { MaintenanceRecord, Vehicle } from './types';

/**
 * Owns all data-fetching for the vehicle detail page: the vehicle entity itself,
 * session/role info, Renault Connect telemetry, and maintenance history.
 */
export function useVehicleDetail(id: string) {
    const router = useRouter();
    const { data: session } = useSession();

    const [vehicle, setVehicle] = useState<Vehicle | null>(null);
    const [renaultData, setRenaultData] = useState<RenaultVehicleData | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadingRenault, setLoadingRenault] = useState(false);
    const [licenseBlocked, setLicenseBlocked] = useState(false);
    const [users, setUsers] = useState<{ id: string, name: string, email: string }[]>([]);
    const [maintenanceRecords, setMaintenanceRecords] = useState<MaintenanceRecord[]>([]);
    const [maintenanceRefreshKey, setMaintenanceRefreshKey] = useState(0);

    const userRoles = session?.user?.roles ?? [];
    const currentUserEmail = session?.user?.email ?? null;
    const currentUserUlId = session?.user?.ulId ?? null;

    useEffect(() => {
        // Papiers du compte connecté, quel que soit son rôle (aucune dispense)
        fetch('/api/me/license-check')
            .then(res => { if (!res.ok) throw new Error(`Erreur HTTP ${res.status}`); return res.json(); })
            .then(data => { if (data.blocked) setLicenseBlocked(true); })
            .catch(console.error);
    }, []);

    /**
     * Fetches the detailed vehicle data from the database.
     * Re-runs whenever the page is refreshed or immediately after modifying a trip.
     */
    const fetchVehicleAbortRef = useRef<AbortController | null>(null);

    const fetchVehicle = useCallback(async () => {
        fetchVehicleAbortRef.current?.abort();
        const controller = new AbortController();
        fetchVehicleAbortRef.current = controller;
        try {
            const res = await fetch(`/api/vehicles/${id}?t=${Date.now()}`, { cache: 'no-store', signal: controller.signal });
            const data = await res.json();
            if (!res.ok) {
                if (res.status === 401) {
                    router.push(`/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`);
                    return;
                }
                throw new Error(data.error || 'Erreur lors de la récupération');
            }
            setVehicle(data);
        } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') return;
            console.error('Erreur:', error);
        } finally {
            if (fetchVehicleAbortRef.current === controller) setLoading(false);
        }
    }, [id, router]);

    useEffect(() => {
        fetchVehicle();
        return () => fetchVehicleAbortRef.current?.abort();
    }, [fetchVehicle]);

    // Candidats « 2ème conducteur » de l'encadré du trajet en cours (seul consommateur).
    // Route dédiée : `GET /api/users` est réservé aux gestionnaires, un chauffeur y
    // recevait un 403 et voyait une liste vide.
    // Véhicule d'une autre UL consulté en lecture seule (vue globale) : la route répond 404 et
    // les actions (2ème conducteur, rafraîchissement Renault d'un trajet) sont désactivées.
    const dtUlIds = session?.user?.dtUlIds;
    const isNeighbour = Boolean(vehicle?.ulId) && Boolean(currentUserUlId)
        && vehicle?.ulId !== currentUserUlId && !dtUlIds?.includes(vehicle?.ulId as string)
        // Véhicule de DT attribué à l'UL de la session : géré comme un véhicule de l'UL.
        && !(currentUserUlId !== 'default' && Boolean(vehicle?.assignedUlId) && vehicle?.assignedUlId === currentUserUlId)
        // Véhicule propre d'une DT : la liste des conducteurs est ouverte à tout chauffeur éligible
        // (et au SUPER_ADMIN), pas à un porteur DT sans rôle de chauffeur hors DT active.
        && !(vehicle?.isDtOwned && (isDriverRole(userRoles) || isSuperAdmin(userRoles)));

    useEffect(() => {
        if (!vehicle?.id || isNeighbour) return;
        fetch(`/api/vehicles/${encodeURIComponent(vehicle.id)}/drivers`)
            .then(res => { if (!res.ok) throw new Error(`Erreur HTTP ${res.status}`); return res.json(); })
            .then(data => { if (data.users) setUsers(data.users); })
            .catch(console.error);
    }, [vehicle?.id, isNeighbour]);

    // Fetch all maintenance records for the vehicle (used for CT/revision calculations)
    const fetchAllMaintenanceRecords = useCallback(async () => {
        const allRecords: MaintenanceRecord[] = [];
        const fetchPage = async (p: number): Promise<void> => {
            const res = await fetch(`/api/vehicles/${id}/maintenance?page=${p}`);
            if (!res.ok) return;
            const data = await res.json();
            allRecords.push(...data.records);
            if (p < data.totalPages) {
                await fetchPage(p + 1);
            }
        };
        await fetchPage(1);
        setMaintenanceRecords(allRecords);
    }, [id]);

    // Toujours chargé pour un véhicule chargé : la carte Entretien peut s'afficher sans MEC
    // (surcharge, suivi pollution) et doit calculer sur le même historique que les Contrôles.
    useEffect(() => {
        if (!vehicle?.id) return;
        fetchAllMaintenanceRecords().catch(console.error);
    }, [fetchAllMaintenanceRecords, vehicle?.id, maintenanceRefreshKey]);

    // Fetch Renault Connect telemetry for connected vehicles (those carrying a CONNECTED
    // VehicleConnection). Tracks the vehicle already fetched in a ref instead of reading
    // renaultData in the guard, so the effect doesn't need its own output as a dependency.
    const fetchedRenaultForVehicleRef = useRef<string | null>(null);
    useEffect(() => {
        if (vehicle?.connection?.status === 'CONNECTED' && vehicle.vin && fetchedRenaultForVehicleRef.current !== vehicle.id) {
            fetchedRenaultForVehicleRef.current = vehicle.id;
            setLoadingRenault(true);
            fetch(`/api/renault/${encodeURIComponent(vehicle.vin)}`)
                .then(r => { if (!r.ok) throw new Error(`Erreur HTTP ${r.status}`); return r.json(); })
                .then(rData => {
                    if (!rData.error) setRenaultData(rData);
                })
                .catch(e => console.error('Failed to get Renault data:', e))
                .finally(() => setLoadingRenault(false));
        }
    }, [vehicle?.id, vehicle?.connection?.status, vehicle?.vin]);

    // Trigger refresh of unvalidated Renault data for completed trips
    useEffect(() => {
        if (!vehicle || isNeighbour) return;
        const unvalidatedTrip = vehicle.trips.find(t => t.checkInAt && t.renaultDataValidated === 0);
        if (!unvalidatedTrip) return;

        fetch(`/api/trips/${unvalidatedTrip.id}/refresh-renault`, { method: 'PATCH' })
            .then(r => { if (!r.ok) throw new Error(`Erreur HTTP ${r.status}`); return r.json(); })
            .then(result => {
                if (result.validated) {
                    fetchVehicle();
                }
            })
            .catch(console.error);
    }, [vehicle, fetchVehicle, isNeighbour]);

    return {
        vehicle,
        setVehicle,
        renaultData,
        setRenaultData,
        loading,
        loadingRenault,
        userRoles,
        currentUserEmail,
        currentUserUlId,
        licenseBlocked,
        users,
        maintenanceRecords,
        fetchVehicle,
        bumpMaintenanceRefresh: () => setMaintenanceRefreshKey(k => k + 1),
    };
}
