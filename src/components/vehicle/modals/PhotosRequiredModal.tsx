'use client';

import React from 'react';
import { Camera } from 'lucide-react';
import styles from './PhotosRequiredModal.module.css';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';

interface PhotosRequiredModalProps {
  /** Retour au formulaire : le sélecteur de photos est mis en avant. */
  onTakePhotos: () => void;
  /** Dérogation : l'opération continue sans photo (tracée sur la sortie). */
  onContinue: () => void;
  /** Moment concerné : prise (« depart », défaut) ou retour du véhicule. */
  stage?: 'depart' | 'retour';
}

/** Avertit qu'aucune photo n'a été jointe alors que l'UL les exige ; une dérogation reste possible. */
export default function PhotosRequiredModal({ onTakePhotos, onContinue, stage = 'depart' }: PhotosRequiredModalProps) {
  useEscapeKey(onTakePhotos);

  return (
    <div className={`modal-overlay ${styles.overlay}`} onClick={onTakePhotos}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-photos-required-title"
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="modal-photos-required-title" className="modal-title"><Camera size={18} aria-hidden="true" />Photos obligatoires</h2>
        </div>
        <div className="modal-body">
          <p className={styles.text}>
            {stage === 'retour'
              ? 'Votre unité locale demande au minimum 4 photos au retour du véhicule : avant, arrière, côté gauche et côté droit. Aucune photo n\'a été ajoutée.'
              : 'Votre unité locale demande au minimum 4 photos avant le départ : avant, arrière, côté gauche et côté droit. Aucune photo n\'a été ajoutée.'}
          </p>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onContinue}>
            Continuer sans photo
          </button>
          <button type="button" className="btn btn-primary" onClick={onTakePhotos}>
            Prendre des photos
          </button>
        </div>
      </div>
    </div>
  );
}
