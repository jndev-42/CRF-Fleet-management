import React, { useState } from 'react';
import { Pencil, StickyNote } from 'lucide-react';
import { canManageVehicles } from '@/lib/roles';
import { Vehicle } from '@/app/vehicles/[id]/types';

interface VehicleNotesProps {
    vehicle: Vehicle;
    userRoles: string[];
    onSaveNotes: (notes: string) => Promise<void>;
}

/**
 * Component for reading and editing arbitrary text notes pertaining to a vehicle.
 */
export default function VehicleNotes({ vehicle, userRoles, onSaveNotes }: VehicleNotesProps) {
    const [isEditingNotes, setIsEditingNotes] = useState(false);
    const [editNotesValue, setEditNotesValue] = useState(vehicle.notes || '');

    const handleSave = async () => {
        await onSaveNotes(editNotesValue);
        setIsEditingNotes(false);
    };

    return (
        <div className="detail-card" style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                <h2 className="detail-card-title" style={{ margin: 0 }}>
                    <StickyNote size={16} aria-hidden="true" />
                    Notes
                </h2>
                {canManageVehicles(userRoles) && !isEditingNotes && (
                    <button
                        onClick={() => {
                            setEditNotesValue(vehicle.notes || '');
                            setIsEditingNotes(true);
                        }}
                        className="btn btn-secondary btn-sm"
                    >
                        <Pencil size={16} aria-hidden="true" />
                        Éditer
                    </button>
                )}
            </div>
            {isEditingNotes ? (
                <div>
                    <textarea
                        className="form-textarea"
                        value={editNotesValue}
                        onChange={(e) => setEditNotesValue(e.target.value)}
                        rows={4}
                        placeholder="Saisissez des informations sur le véhicule..."
                        style={{ marginBottom: 12 }}
                    />
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                        <button
                            className="btn btn-secondary"
                            onClick={() => setIsEditingNotes(false)}
                        >
                            Annuler
                        </button>
                        <button
                            className="btn btn-success"
                            onClick={handleSave}
                        >
                            Sauvegarder
                        </button>
                    </div>
                </div>
            ) : (
                <div style={{ color: vehicle.notes ? 'var(--encre)' : 'var(--gris)', fontSize: 14 }}>
                    {vehicle.notes ? (
                        <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{vehicle.notes}</div>
                    ) : 'Aucune note pour ce véhicule.'}
                </div>
            )}
        </div>
    );
}
