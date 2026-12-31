'use client';

import React, { useState } from 'react';
import { Wrench, X } from 'lucide-react';
import styles from './modals.module.css';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';

interface PutInMaintenanceModalProps {
  vehicleName: string;
  onClose: () => void;
  onSuccess: () => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export default function PutInMaintenanceModal({
  vehicleName,
  onClose,
  onSuccess,
  showToast,
}: PutInMaintenanceModalProps) {
    useEscapeKey(onClose);
  const now = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  const todayDateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const currentTimeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

  const [startDate, setStartDate] = useState<string>(todayDateStr);
  const [startTime, setStartTime] = useState<string>(currentTimeStr);
  const [endDate, setEndDate] = useState<string>('');
  const [endTime, setEndTime] = useState<string>('23:59');
  const [isEndDateUnknown, setIsEndDateUnknown] = useState<boolean>(false);
  const [reason, setReason] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!startDate) {
      showToast('Veuillez saisir une date de début.', 'error');
      return;
    }

    if (!reason.trim()) {
      showToast('Veuillez indiquer la raison de la maintenance.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const startDateTimeStr = `${startDate}T${startTime || '00:00'}:00`;
      const startDateISO = new Date(startDateTimeStr).toISOString();

      let endDateISO: string | null = null;
      if (!isEndDateUnknown && endDate) {
        const endDateTimeStr = `${endDate}T${endTime || '23:59'}:00`;
        endDateISO = new Date(endDateTimeStr).toISOString();
      }

      const res = await fetch(`/api/vehicles/${encodeURIComponent(vehicleName)}/maintenance-events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startDate: startDateISO,
          endDate: endDateISO,
          reason: reason.trim(),
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Erreur lors de la mise en maintenance');
      }

      showToast('Véhicule mis en maintenance avec succès', 'success');
      onSuccess();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur réseau';
      showToast(msg, 'error');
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
        aria-labelledby="put-in-maintenance-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="put-in-maintenance-title" className="modal-title">
            <Wrench size={18} aria-hidden="true" />
            Mettre en maintenance
          </h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Fermer">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <p className={styles.texte}>
              Véhicule : <strong>{vehicleName}</strong>
            </p>
            {/* Start Date & Time */}
            <div className="form-group">
              <label className="form-label">
                Début de la maintenance <span className={styles.obligatoire}>*</span>
              </label>
              <div className={styles.horaire}>
                <input
                  type="date"
                  className="form-input"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
                <select
                  className="form-select"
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
                <label className="form-label">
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
                  type="date"
                  className="form-input"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  disabled={isEndDateUnknown}
                  min={startDate}
                />
                <select
                  className="form-select"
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
              <label className="form-label">
                Raison / Motif de la maintenance <span className={styles.obligatoire}>*</span>
              </label>
              <textarea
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
              {submitting ? 'Enregistrement...' : 'Mettre en maintenance'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
