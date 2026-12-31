import { useState } from 'react';
import Link from 'next/link';
import { BookOpen, ClipboardList, Trash2 } from 'lucide-react';
import { canManageVehicles } from '@/lib/roles';
import PhotoViewer from '@/components/PhotoViewer';
import TripItem from '@/components/vehicle/TripItem';
import type { Trip, Vehicle } from './types';
import Pagination from '@/components/Pagination';

const TRIPS_PER_PAGE = 3;

interface TripHistoryListProps {
    vehicle: Vehicle;
    userRoles: string[];
    /** Carnet de bord complet : gestionnaire du véhicule seulement. */
    showLogbook?: boolean;
    onClearHistory: () => Promise<void>;
    onDeleteTrip: (tripId: string) => Promise<void>;
    onEditCheckOut: (trip: Trip) => void;
}

export default function TripHistoryList({
    vehicle,
    userRoles,
    showLogbook = false,
    onClearHistory,
    onDeleteTrip,
    onEditCheckOut,
}: TripHistoryListProps) {
    const [tripsPage, setTripsPage] = useState(1);
    const [viewingPhotosFolderId, setViewingPhotosFolderId] = useState<string | null>(null);

    return (
        <>
            <div className="section-header">
                <h2 className="section-title">Historique des sorties</h2>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {showLogbook && (
                        <Link href={`/vehicles/${encodeURIComponent(vehicle.id)}/carnet`} className="btn btn-secondary btn-sm">
                            <BookOpen size={16} aria-hidden="true" />
                            Carnet de bord
                        </Link>
                    )}
                    {canManageVehicles(userRoles) && vehicle.trips.length > 0 && (
                        <button
                            className="btn btn-danger btn-sm"
                            onClick={async () => {
                                if (window.confirm("Voulez-vous vraiment effacer TOUT l'historique de ce véhicule ? Cette action est irréversible.")) {
                                    await onClearHistory();
                                }
                            }}
                        >
                            <Trash2 size={16} aria-hidden="true" />
                            Vider
                        </button>
                    )}
                </div>
            </div>

            {vehicle.trips.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-state-icon"><ClipboardList size={32} aria-hidden="true" /></div>
                    <div className="empty-state-title">Aucune sortie enregistrée</div>
                </div>
            ) : (() => {
                const totalPages = Math.ceil(vehicle.trips.length / TRIPS_PER_PAGE);
                const visibleTrips = vehicle.trips.slice(
                    (tripsPage - 1) * TRIPS_PER_PAGE,
                    tripsPage * TRIPS_PER_PAGE
                );
                return (
                    <>
                        <ul role="list" aria-label="Historique des sorties" className="trip-list" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                            {visibleTrips.map((trip) => (
                                <li key={trip.id}>
                                    <TripItem
                                        trip={trip}
                                        vehicle={vehicle}
                                        userRoles={userRoles}
                                        onDelete={async (tripId: string) => {
                                            if (window.confirm("Voulez-vous vraiment supprimer cette sortie de l'historique ?")) {
                                                await onDeleteTrip(tripId);
                                                // Stay on previous page if current page becomes empty after deletion
                                                setTripsPage(p => Math.min(p, Math.ceil((vehicle.trips.length - 1) / TRIPS_PER_PAGE)));
                                            }
                                        }}
                                        onViewPhotos={(folderId: string) => setViewingPhotosFolderId(folderId)}
                                        onEditCheckOut={(tripToEdit) => onEditCheckOut(tripToEdit)}
                                    />
                                </li>
                            ))}
                        </ul>
                        {totalPages > 1 && (
                            <div style={{ marginTop: 16 }}>
                                <Pagination label="Pagination de l'historique" page={tripsPage} totalPages={totalPages} onChange={setTripsPage} />
                            </div>
                        )}
                    </>
                );
            })()}

            {viewingPhotosFolderId && (
                <PhotoViewer
                    driveFolderId={viewingPhotosFolderId}
                    onClose={() => setViewingPhotosFolderId(null)}
                />
            )}
        </>
    );
}
