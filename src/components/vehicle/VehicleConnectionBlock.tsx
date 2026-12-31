import React from 'react';
import { Link2, Pencil, RefreshCw, TriangleAlert, Unlink } from 'lucide-react';
import type { RenaultVehicleData } from '@/lib/renault';
import type { Vehicle } from '@/app/vehicles/[id]/types';
import { canManageVehicles, isSuperAdmin } from '@/lib/roles';
import RenaultConnectBlock from './RenaultConnectBlock';

interface VehicleConnectionBlockProps {
    vehicle: Vehicle;
    renaultData: RenaultVehicleData | null;
    loadingRenault: boolean;
    userRoles: string[];
    currentUserUlId: string | null;
    /** Ouvre `ConnectVehicleModal` — monté par la page, pas par ce bloc. */
    onConnect: (mode: 'connect' | 'edit') => void;
    onDisconnect: () => void;
}

/**
 * Trois états de la connexion marque d'un véhicule : absente, en erreur, active.
 *
 * Le statut est écrit au grain du credential : un `BrandAuthError` fait basculer en
 * « Erreur » tous les véhicules de l'UL partageant le même compte constructeur, et le
 * premier succès les remet tous en `CONNECTED`. Reconnecter un véhicule répare donc
 * visiblement toute l'UL.
 */
export default function VehicleConnectionBlock({
    vehicle,
    renaultData,
    loadingRenault,
    userRoles,
    currentUserUlId,
    onConnect,
    onDisconnect,
}: VehicleConnectionBlockProps) {
    // Jamais dérivé de la présence de `connection` : la vue DT traverse plusieurs ULs et
    // renvoie `connection` pour des véhicules que l'appelant n'administre pas.
    const canManage = isSuperAdmin(userRoles)
        || (canManageVehicles(userRoles) && currentUserUlId === vehicle.ulId);

    const connection = vehicle.connection;

    if (connection == null) {
        if (!canManage) return null;
        return (
            <div style={{ marginBottom: 24 }}>
                <button className="btn btn-secondary" onClick={() => onConnect('connect')}>
                    <Link2 size={16} aria-hidden="true" />
                    Connecter le véhicule
                </button>
            </div>
        );
    }

    if (connection.status === 'ERROR') {
        return (
            <div role="alert" className="alerte danger" style={{ marginBottom: 24, padding: 16 }}>
                <TriangleAlert size={20} aria-hidden="true" />
                <div>
                    <div style={{ fontWeight: 600 }}>Connexion au compte constructeur interrompue</div>
                    {connection.lastError && <div style={{ marginTop: 4 }}>{connection.lastError}</div>}
                    {canManage && (
                        <button className="btn btn-secondary" style={{ marginTop: 12 }} onClick={() => onConnect('edit')}>
                            <RefreshCw size={16} aria-hidden="true" />
                            Reconnecter
                        </button>
                    )}
                </div>
            </div>
        );
    }

    return (
        <>
            <RenaultConnectBlock renaultData={renaultData} loadingRenault={loadingRenault} />
            {canManage && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 24 }}>
                    <button className="btn btn-secondary" onClick={() => onConnect('edit')}>
                        <Pencil size={16} aria-hidden="true" />
                        Modifier
                    </button>
                    <button className="btn btn-secondary" onClick={onDisconnect}>
                        <Unlink size={16} aria-hidden="true" />
                        Déconnecter
                    </button>
                </div>
            )}
        </>
    );
}
