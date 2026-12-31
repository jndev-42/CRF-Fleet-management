'use client';

import React, { useState } from 'react';
import { CircleX, Pencil, X } from 'lucide-react';
import styles from './modals.module.css';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';

interface EditMaintenanceEventModalProps {
  event: {
    id: string;
    /**
     * UUID du véhicule — utilisé pour construire l'URL. `Vehicle.name` n'a PAS de
     * contrainte UNIQUE : deux ULs peuvent toutes deux posséder un « VSAV 01 », et
     * la route résoudrait alors un véhicule arbitraire (403/404 intermittents).
     */
    vehicleId: string;
    /** Affichage uniquement. */
    vehicleName: string;
    startDate: string;
    endDate: string | null;
    reason: string;
  };
  onClose: () => void;
  onSuccess: () => void;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Préremplissage UTC → heure LOCALE.
 *
 * `PutInMaintenanceModal` fait l'opération inverse au submit
 * (`new Date(`${date}T${time}:00`).toISOString()`) : l'aller est local → UTC,
 * le retour doit donc être UTC → local. On lit les composantes via
 * `getFullYear`/`getMonth`/`getDate`/`getHours`/`getMinutes`, JAMAIS via
 * `toISOString().split('T')` qui afficherait le mauvais jour.
 *
 * Conséquence assumée (ce n'est pas un bug) : un événement créé depuis une saisie
 * date-seule et stocké `…T00:00:00.000Z` se préremplit à 02:00 en `Europe/Paris`.
 * Le round-trip reste stable.
 */
function splitLocal(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

/**
 * Modification d'un événement de maintenance depuis le calendrier véhicule.
 * `VehicleCalendar` n'a pas de toaster : les erreurs serveur (dont le 409
 * « maintenance terminée ») sont affichées dans un état local.
 */
export default function EditMaintenanceEventModal({
  event,
  onClose,
  onSuccess,
}: EditMaintenanceEventModalProps) {
  useEscapeKey(onClose);

  const initialStart = splitLocal(event.startDate);
  const initialEnd = event.endDate ? splitLocal(event.endDate) : null;

  const [startDate, setStartDate] = useState<string>(initialStart.date);
  const [startTime, setStartTime] = useState<string>(initialStart.time);
  const [endDate, setEndDate] = useState<string>(initialEnd ? initialEnd.date : '');
  const [endTime, setEndTime] = useState<string>(initialEnd ? initialEnd.time : '23:59');
  // Case cochée ssi la maintenance n'a pas de date de fin en base.
  const [isEndDateUnknown, setIsEndDateUnknown] = useState<boolean>(event.endDate === null);
  const [reason, setReason] = useState<string>(event.reason);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!startDate) {
      setError('Veuillez saisir une date de début.');
      return;
    }

    if (!reason.trim()) {
      setError('Veuillez indiquer la raison de la maintenance.');
      return;
    }

    setSubmitting(true);
    try {
      const startDateISO = new Date(`${startDate}T${startTime || '00:00'}:00`).toISOString();

      let endDateISO: string | null = null;
      if (!isEndDateUnknown && endDate) {
        endDateISO = new Date(`${endDate}T${endTime || '23:59'}:00`).toISOString();
      }

      const res = await fetch(
        `/api/vehicles/${encodeURIComponent(event.vehicleId)}/maintenance-events/${encodeURIComponent(event.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            startDate: startDateISO,
            endDate: endDateISO,
            reason: reason.trim(),
          }),
        },
      );

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Erreur lors de la modification de la maintenance');
      }

      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1000 }}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-maintenance-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="edit-maintenance-title" className="modal-title">
            <Pencil size={18} aria-hidden="true" />
            Modifier la maintenance
          </h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Fermer la modale">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <p className={styles.texte}>
              Véhicule : <strong>{event.vehicleName}</strong>
            </p>
            {error && (
              <div role="alert" className={`alerte danger ${styles.message}`}>
                <CircleX size={18} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {/* Start Date & Time */}
            <div className="form-group">
              <label
                htmlFor="edit-maintenance-start-date"
                className="form-label"
              >
                Début de la maintenance <span className={styles.obligatoire}>*</span>
              </label>
              <div className={styles.horaire}>
                <input
                  id="edit-maintenance-start-date"
                  type="date"
                  className="form-input"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
                <select
                  className="form-select"
                  aria-label="Heure de début"
                  value={startTime.split(':')[0] || '00'}
                  onChange={(e) => {
                    const m = startTime.split(':')[1] || '00';
                    setStartTime(`${e.target.value}:${m}`);
                  }}
                  required
                >
                  {Array.from({ length: 24 }, (_, i) => {
                    const h = i.toString().padStart(2, '0');
                    return <option key={h} value={h}>{h} h</option>;
                  })}
                </select>
                <select
                  className="form-select"
                  aria-label="Minutes de début"
                  value={startTime.split(':')[1] || '00'}
                  onChange={(e) => {
                    const h = startTime.split(':')[0] || '00';
                    setStartTime(`${h}:${e.target.value}`);
                  }}
                  required
                >
                  {Array.from({ length: 60 }, (_, i) => {
                    const m = i.toString().padStart(2, '0');
                    return <option key={m} value={m}>{m} min</option>;
                  })}
                </select>
              </div>
            </div>

            {/* End Date & Time & Checkbox */}
            <div className="form-group">
              <div className={styles.libelleEtCase}>
                <label htmlFor="edit-maintenance-end-date" className="form-label">
                  Fin de la maintenance
                </label>
                <label className={styles.caseSimple}>
                  <input
                    type="checkbox"
                    checked={isEndDateUnknown}
                    onChange={(e) => {
                      setIsEndDateUnknown(e.target.checked);
                      if (e.target.checked) setEndDate('');
                    }}
                  />
                  <span>Date de fin inconnue</span>
                </label>
              </div>
              <div className={styles.horaire}>
                <input
                  id="edit-maintenance-end-date"
                  type="date"
                  className="form-input"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  disabled={isEndDateUnknown}
                  min={startDate}
                />
                <select
                  className="form-select"
                  aria-label="Heure de fin"
                  value={endTime.split(':')[0] || '23'}
                  onChange={(e) => {
                    const m = endTime.split(':')[1] || '59';
                    setEndTime(`${e.target.value}:${m}`);
                  }}
                  disabled={isEndDateUnknown}
                >
                  {Array.from({ length: 24 }, (_, i) => {
                    const h = i.toString().padStart(2, '0');
                    return <option key={h} value={h}>{h} h</option>;
                  })}
                </select>
                <select
                  className="form-select"
                  aria-label="Minutes de fin"
                  value={endTime.split(':')[1] || '59'}
                  onChange={(e) => {
                    const h = endTime.split(':')[0] || '23';
                    setEndTime(`${h}:${e.target.value}`);
                  }}
                  disabled={isEndDateUnknown}
                >
                  {Array.from({ length: 60 }, (_, i) => {
                    const m = i.toString().padStart(2, '0');
                    return <option key={m} value={m}>{m} min</option>;
                  })}
                </select>
              </div>
            </div>

            {/* Reason */}
            <div className="form-group">
              <label
                htmlFor="edit-maintenance-reason"
                className="form-label"
              >
                Raison / Motif de la maintenance <span className={styles.obligatoire}>*</span>
              </label>
              <textarea
                id="edit-maintenance-reason"
                className="form-textarea"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex: Révision périodique, panne d'embrayage, contrôle technique..."
                required
              />
            </div>
          </div>
          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Annuler
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? 'Enregistrement...' : 'Enregistrer les modifications'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
