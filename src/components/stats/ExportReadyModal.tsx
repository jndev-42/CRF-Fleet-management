'use client';

import { CircleCheck, Download } from 'lucide-react';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import styles from './stats.module.css';

interface ExportReadyModalProps {
  type: 'csv' | 'pdf';
  downloadUrl: string;
  filename: string;
  onClose: () => void;
}

const config = {
  csv: {
    title: 'Votre CSV est prêt !',
    description: 'Le fichier a été généré avec succès.\nCliquez pour le télécharger.',
    label: 'Télécharger le CSV',
  },
  pdf: {
    title: 'Votre PDF est prêt !',
    description: 'Le rapport a été généré avec succès.\nCliquez pour le télécharger.',
    label: 'Télécharger le PDF',
  },
};

export default function ExportReadyModal({ type, downloadUrl, filename, onClose }: ExportReadyModalProps) {
    useEscapeKey(onClose);
  const c = config[type];

  function handleDownload() {
    // Blob URL : window.open() ne préserve pas le nom de fichier —
    // un <a download> déclenché par clic reste fiable cross-browser.
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onClose();
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className={`modal ${styles.dialog}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-ready-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="export-ready-title" className="modal-title">
            <CircleCheck size={18} className={styles.readyIcon} aria-hidden="true" />
            {c.title}
          </h2>
        </div>
        <div className="modal-body">
          <p className={`page-description ${styles.ready}`}>{c.description}</p>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Fermer
          </button>
          <button type="button" className="btn btn-primary" onClick={handleDownload}>
            <Download size={16} aria-hidden="true" />
            {c.label}
          </button>
        </div>
      </div>
    </div>
  );
}
