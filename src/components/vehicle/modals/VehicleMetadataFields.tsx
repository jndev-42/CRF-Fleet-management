import React from 'react';
import { INSURANCE_OPTIONS } from '@/lib/vehicleTypes';

export interface VehicleMetadataValues {
    brand: string;
    model: string;
    seats: string;
    insurance: string;
    bausSerialNumber: string;
    test: string;
}

export const EMPTY_VEHICLE_METADATA: VehicleMetadataValues = {
    brand: '',
    model: '',
    seats: '',
    insurance: '',
    bausSerialNumber: '',
    test: '',
};

interface VehicleMetadataFieldsProps {
    values: VehicleMetadataValues;
    onChange: (patch: Partial<VehicleMetadataValues>) => void;
    /** Le N° Série BAUS n'est proposé que pour un VPSP. */
    isVpsp: boolean;
}

/** Corps API des métadonnées : champ vide → `null`, BAUS seulement pour un VPSP. */
export function metadataPayload(values: VehicleMetadataValues, isVpsp: boolean) {
    const seats = values.seats.trim() === '' ? null : Number(values.seats);
    return {
        brand: values.brand.trim() || null,
        model: values.model.trim() || null,
        seats: seats === null || Number.isNaN(seats) ? null : seats,
        insurance: values.insurance || null,
        bausSerialNumber: isVpsp ? values.bausSerialNumber.trim() || null : null,
        test: values.test.trim() || null,
    };
}

/** Champs Marque / Modèle / Places / Assurance / N° Série BAUS des modales Ajouter et Éditer. */
export default function VehicleMetadataFields({ values, onChange, isVpsp }: VehicleMetadataFieldsProps) {
    return (
        <>
            <div className="form-row">
                <div className="form-group">
                    <label className="form-label" htmlFor="vehicle-brand">Marque</label>
                    <input
                        id="vehicle-brand"
                        className="form-input"
                        maxLength={80}
                        placeholder="ex: Renault"
                        value={values.brand}
                        onChange={(e) => onChange({ brand: e.target.value })}
                    />
                </div>
                <div className="form-group">
                    <label className="form-label" htmlFor="vehicle-model">Modèle</label>
                    <input
                        id="vehicle-model"
                        className="form-input"
                        maxLength={120}
                        placeholder="ex: Master"
                        value={values.model}
                        onChange={(e) => onChange({ model: e.target.value })}
                    />
                </div>
            </div>
            <div className="form-row">
                <div className="form-group">
                    <label className="form-label" htmlFor="vehicle-seats">Nombre de places</label>
                    <input
                        id="vehicle-seats"
                        type="number"
                        min="0"
                        max="99"
                        step="1"
                        className="form-input"
                        value={values.seats}
                        onChange={(e) => onChange({ seats: e.target.value })}
                    />
                </div>
                <div className="form-group">
                    <label className="form-label" htmlFor="vehicle-insurance">Assurance</label>
                    <select
                        id="vehicle-insurance"
                        className="form-select"
                        value={values.insurance}
                        onChange={(e) => onChange({ insurance: e.target.value })}
                    >
                        <option value="">Non renseignée</option>
                        {INSURANCE_OPTIONS.map((option) => (
                            <option key={option} value={option}>{option}</option>
                        ))}
                    </select>
                </div>
            </div>
            {isVpsp && (
                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label" htmlFor="vehicle-baus">N° Série BAUS</label>
                        <input
                            id="vehicle-baus"
                            className="form-input"
                            maxLength={64}
                            value={values.bausSerialNumber}
                            onChange={(e) => onChange({ bausSerialNumber: e.target.value })}
                        />
                    </div>
                </div>
            )}
            <div className="form-row">
                <div className="form-group">
                    <label className="form-label" htmlFor="vehicle-test">Test</label>
                    <input
                        id="vehicle-test"
                        className="form-input"
                        maxLength={255}
                        value={values.test}
                        onChange={(e) => onChange({ test: e.target.value })}
                    />
                </div>
            </div>
        </>
    );
}
