'use client';

import React, { useState } from 'react';
import { ChevronDown, CircleCheck, X } from 'lucide-react';
import type { ConsoleLogEntry, NetworkLogEntry } from '@/lib/bugReportLogger';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import ReportTypeSelector, { type ReportType } from './ReportTypeSelector';

interface BugReportModalProps {
  consoleLogs: ConsoleLogEntry[];
  networkLogs: NetworkLogEntry[];
  onClose: () => void;
}

/** Adresse de la page, sans le jeton des liens de désinscription : il permet de couper les mails d'un compte. */
function reportedUrl(): string {
  const url = new URL(window.location.href);
  if (url.searchParams.has('token')) url.searchParams.set('token', 'xxx');
  return url.toString();
}

export default function BugReportModal({ consoleLogs, networkLogs, onClose }: BugReportModalProps) {
    useEscapeKey(onClose);
  const [type, setType] = useState<ReportType>('bug');
  const isFeature = type === 'feature';
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logsExpanded, setLogsExpanded] = useState(false);

  const logsText = consoleLogs.map(l => `[${l.timestamp}] [${l.level.toUpperCase()}] ${l.message}`).join('\n');
  const networkText = networkLogs.map(n => `[${n.timestamp}] ${n.method} ${n.url} → ${n.status ?? 'ERR'} (${n.duration}ms)`).join('\n');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/bugs/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Une demande d'évolution n'emporte aucune trace (ni logs, ni réseau, ni navigateur).
        body: JSON.stringify(isFeature
          ? { type, title, description, pageUrl: reportedUrl() }
          : {
              type,
              title,
              description,
              logs: logsText,
              networkLogs: networkText,
              userAgent: navigator.userAgent,
              pageUrl: reportedUrl(),
            }),
      });
      if (res.ok) {
        setSubmitted(true);
      } else {
        const data = await res.json() as { error?: string };
        setError(data.error || (isFeature ? 'Erreur lors de l\'envoi de la demande' : 'Erreur lors de l\'envoi du rapport'));
      }
    } catch {
      setError('Erreur de connexion');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 400 }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="bug-report-title"
           onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="bug-report-title" className="modal-title">
            {isFeature ? "Proposer une évolution" : 'Signaler un bug'}
          </h2>
          <button className="modal-close" onClick={onClose} aria-label="Fermer la modale"><X size={20} aria-hidden="true" /></button>
        </div>

        {submitted ? (
          <div className="modal-body" style={{ textAlign: 'center', padding: '40px 24px' }}>
            <CircleCheck size={48} aria-hidden="true" style={{ color: 'var(--succes-texte)', margin: '0 auto 16px' }} />
            <p style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: 8 }}>
              {isFeature ? 'Demande envoyée !' : 'Rapport envoyé !'}
            </p>
            <p style={{ color: 'var(--text-secondary)', marginBottom: 24 }}>
              {isFeature ? 'Merci pour votre proposition. Un ticket a été créé.' : 'Merci pour votre signalement. Un ticket a été créé.'}
            </p>
            <button className="btn btn-primary" onClick={onClose}>Fermer</button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="modal-body">
              <ReportTypeSelector value={type} onChange={setType} disabled={submitting} />
              <div className="form-group">
                <label className="form-label" htmlFor="bug-title">Titre <span style={{ color: 'var(--danger-texte)' }}>*</span></label>
                <input
                  id="bug-title"
                  className="form-input"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder={isFeature ? "Résumé de l'évolution en une ligne" : 'Résumé du problème en une ligne'}
                  maxLength={200}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="bug-description">Description</label>
                <textarea
                  id="bug-description"
                  className="form-textarea"
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder={isFeature
                    ? 'Besoin, contexte, comportement souhaité...'
                    : 'Étapes pour reproduire, comportement attendu vs observé...'}
                  rows={5}
                  maxLength={5000}
                  style={{ resize: 'vertical' }}
                />
              </div>

              {!isFeature && <div style={{ marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => setLogsExpanded(v => !v)}
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4,
                    fontFamily: 'inherit', fontSize: 14, minHeight: 44, padding: '4px 0',
                  }}
                >
                  <ChevronDown size={14} aria-hidden="true" style={{ transform: logsExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                  Logs techniques ({consoleLogs.length} console, {networkLogs.length} réseau)
                </button>
                {logsExpanded && (
                  <pre style={{
                    marginTop: 8,
                    padding: '10px 12px',
                    background: 'var(--bg-tertiary)',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    maxHeight: 200,
                    overflow: 'auto',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-all',
                  }}>
                    {logsText || '(aucun log console)'}
                    {'\n\n--- Réseau ---\n'}
                    {networkText || '(aucune requête)'}
                  </pre>
                )}
              </div>}

              {error && (
                <p style={{ color: 'var(--error-text)', fontSize: '0.875rem', marginTop: 8 }}>{error}</p>
              )}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
                Annuler
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting || !title.trim()}>
                {submitting ? 'Envoi...' : isFeature ? 'Envoyer la demande' : 'Envoyer le rapport'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
