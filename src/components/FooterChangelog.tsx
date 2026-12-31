'use client';

import React, { useState, useEffect, ComponentType } from 'react';
import { CircleX, FileText, X } from 'lucide-react';
import { stripEmoji } from '@/lib/stripEmoji';
import styles from './FooterChangelog.module.css';

// Détecte si le navigateur supporte les named capture groups (ES2018)
// Non supporté sur iOS 12 Safari — react-markdown en dépend via micromark
function supportsModernRegex(): boolean {
    try {
        new RegExp('(?<test>a)');
        return true;
    } catch {
        return false;
    }
}

// Renderer de secours pour les navigateurs anciens (iOS 12)
function SimpleMarkdown({ content }: { content: string }) {
    const lines = content.split('\n');
    const elements: React.ReactNode[] = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];
        if (line.startsWith('### ')) {
            elements.push(<h3 key={i}>{line.slice(4)}</h3>);
        } else if (line.startsWith('## ')) {
            elements.push(<h2 key={i}>{line.slice(3)}</h2>);
        } else if (line.startsWith('# ')) {
            elements.push(<h1 key={i}>{line.slice(2)}</h1>);
        } else if (line.startsWith('- ') || line.startsWith('* ')) {
            elements.push(<li key={i}>{line.slice(2)}</li>);
        } else if (line.trim() === '') {
            elements.push(<br key={i} />);
        } else {
            elements.push(<p key={i}>{line}</p>);
        }
        i++;
    }
    return <div>{elements}</div>;
}

export default function FooterChangelog() {
    const [isOpen, setIsOpen] = useState(false);
    const [content, setContent] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- react-markdown ComponentType has no stable generic signature compatible with dynamic import
    const [ReactMarkdown, setReactMarkdown] = useState<ComponentType<any> | null>(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- remark-gfm plugin type is opaque
    const [remarkGfm, setRemarkGfm] = useState<any>(null);

    // Charge react-markdown dynamiquement seulement sur les navigateurs compatibles
    useEffect(() => {
        if (supportsModernRegex()) {
            Promise.all([
                import('react-markdown'),
                import('remark-gfm'),
            ]).then(([md, gfm]) => {
                setReactMarkdown(() => md.default);
                setRemarkGfm(() => gfm.default);
            }).catch(() => {/* silently ignore on incompatible browsers */});
        }
    }, []);

    const openModal = async () => {
        setIsOpen(true);
        if (!content && !loading) {
            setLoading(true);
            setError(null);
            try {
                const res = await fetch('/api/changelog');
                if (!res.ok) throw new Error('Failed to fetch changelog');
                const text = await res.text();
                // Les anciennes entrées de CHANGELOG.md portent des emojis, que la charte n'affiche plus.
                setContent(stripEmoji(text));
            } catch (err: unknown) {
                console.error(err);
                setError('Impossible de charger le changelog.');
            } finally {
                setLoading(false);
            }
        }
    };

    return (
        <>
            <div className={styles.version}>
                <button onClick={openModal}>
                    v{process.env.NEXT_PUBLIC_APP_VERSION}
                </button>
            </div>

            {isOpen && (
                <div className="modal-overlay" onClick={() => setIsOpen(false)} style={{ zIndex: 9999 }}>
                    <div className={`modal ${styles.modal}`} onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2 className="modal-title"><FileText size={18} aria-hidden="true" />Notes de mise à jour (Changelog)</h2>
                            <button className="modal-close" onClick={() => setIsOpen(false)} aria-label="Fermer"><X size={20} aria-hidden="true" /></button>
                        </div>
                        <div className="modal-body">
                            {loading && (
                                <div className="loading-container" style={{ padding: 40 }}>
                                    <div className="loading-spinner" />
                                    <div className={styles.loadingText}>Chargement du changelog...</div>
                                </div>
                            )}
                            {error && (
                                <div className="empty-state">
                                    <div className="empty-state-icon"><CircleX size={32} aria-hidden="true" /></div>
                                    <div className="empty-state-title" style={{ color: 'var(--error-text)' }}>{error}</div>
                                </div>
                            )}
                            {!loading && !error && content && (
                                <div className={styles.content}>
                                    {ReactMarkdown && remarkGfm
                                        ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
                                        : <SimpleMarkdown content={content} />
                                    }
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
