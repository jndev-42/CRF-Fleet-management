'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Search, TriangleAlert, X } from 'lucide-react';
import StockItemRow from './StockItemRow';
import BatchPicker from './BatchPicker';
import CartSummary from './CartSummary';
import { QrDone, QrLoading, QrScopeNotice, QrScreen } from '../../qr/QrScreen';
import type { PendingMovement, QRStock, QRStockItem } from './types';
import styles from './page.module.css';

const PAGE_SIZE = 30;
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Page publique du QR stock — hors app shell, mobile d'abord.
 *
 * Périmètre volontairement fermé : consulter le stock et déclarer des
 * mouvements, rien d'autre. Aucun chemin de création, de renommage ou de
 * suppression d'article, aucune navigation sortante.
 *
 * Les erreurs s'affichent dans un encart inline, JAMAIS via `alert()` : la page
 * est utilisée debout devant une armoire, une boîte de dialogue native y est
 * hostile et fait perdre le panier de vue.
 */
export default function QRStockPage() {
    const params = useParams();
    const token = params.token as string;
    const router = useRouter();

    const [stock, setStock] = useState<QRStock | null>(null);
    const [items, setItems] = useState<QRStockItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [moreError, setMoreError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [appliedQuery, setAppliedQuery] = useState('');
    const [cart, setCart] = useState<PendingMovement[]>([]);
    const [picking, setPicking] = useState<QRStockItem | null>(null);
    const [done, setDone] = useState<PendingMovement[] | null>(null);

    const fetchAbortRef = useRef<AbortController | null>(null);
    const nextOffsetRef = useRef(0);
    const searchInputRef = useRef<HTMLInputElement | null>(null);
    const sentinelRef = useRef<HTMLDivElement | null>(null);

    // Debounce de la saisie : une seule requête après une pause de frappe.
    useEffect(() => {
        const timer = setTimeout(() => setAppliedQuery(query.trim()), SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [query]);

    /**
     * Charge une page du stock. `reset` repart de la page 0 (nouvelle recherche,
     * retour du succès) ; sinon la page suivante s'ajoute à la liste. Toute
     * requête en cours est annulée : une réponse obsolète n'est jamais appliquée.
     */
    const fetchPage = useCallback(async (q: string, reset: boolean) => {
        fetchAbortRef.current?.abort();
        const controller = new AbortController();
        fetchAbortRef.current = controller;
        if (reset) {
            setLoading(true);
            setLoadingMore(false);
        } else {
            setLoadingMore(true);
        }
        setMoreError(null);
        try {
            const offset = reset ? 0 : nextOffsetRef.current;
            const qs = new URLSearchParams({ offset: String(offset), limit: String(PAGE_SIZE) });
            if (q) qs.set('q', q);
            // `encodeURIComponent` : `useParams()` rend le segment DÉCODÉ. Un lien
            // forgé `/qr-stock/..%2F..%2Finventory%2Fstocks%3F` donnerait un token
            // `../../inventory/stocks?`, que le navigateur normaliserait en une
            // requête same-origin vers un endpoint arbitraire, cookie de session
            // compris. Le `callbackUrl` ci-dessous l'encode déjà.
            const res = await fetch(`/api/qr-stock/${encodeURIComponent(token)}/stock?${qs}`, { signal: controller.signal });
            if (controller.signal.aborted) return;
            if (res.status === 401) {
                router.push(`/login?callbackUrl=${encodeURIComponent(`/qr-stock/${token}`)}`);
                return;
            }
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                if (controller.signal.aborted) return;
                const message = data.error || 'Erreur de chargement';
                if (reset) {
                    // `stock` est conservé : le retirer démonterait la recherche et le panier.
                    setError(message);
                    setItems([]);
                } else {
                    setMoreError(message);
                }
                return;
            }
            const data: QRStock = await res.json();
            if (controller.signal.aborted) return;
            if (reset) setError(null);
            // Prochain offset d'après le serveur, pas d'après la liste dédoublonnée :
            // une page de doublons ferait sinon redemander la même page en boucle.
            nextOffsetRef.current = offset + data.items.length;
            setStock(data);
            setItems(prev => {
                if (reset) return data.items;
                const known = new Set(prev.map(i => i.id));
                return [...prev, ...data.items.filter(i => !known.has(i.id))];
            });
        } catch (e) {
            if (e instanceof Error && e.name === 'AbortError') return;
            if (reset) {
                setError('Erreur de connexion');
                setItems([]);
            } else setMoreError('Erreur de connexion');
        } finally {
            if (fetchAbortRef.current === controller) {
                setLoading(false);
                setLoadingMore(false);
            }
        }
    }, [token, router]);

    // Page 0 au montage et à chaque changement de recherche.
    useEffect(() => {
        fetchPage(appliedQuery, true);
        return () => fetchAbortRef.current?.abort();
    }, [fetchPage, appliedQuery]);

    const hasMore = stock?.hasMore ?? false;
    const canLoadMore = hasMore && !loading && !loadingMore && !moreError && !done;

    // Scroll infini : la sentinelle en bas de liste déclenche la page suivante.
    useEffect(() => {
        const node = sentinelRef.current;
        if (!canLoadMore || !node || typeof IntersectionObserver === 'undefined') return;
        const observer = new IntersectionObserver(entries => {
            if (entries.some(en => en.isIntersecting)) fetchPage(appliedQuery, false);
        }, { rootMargin: '200px' });
        observer.observe(node);
        return () => observer.disconnect();
    }, [canLoadMore, fetchPage, appliedQuery, items.length]);

    function pushMovement(item: QRStockItem, change: number, expiryDate: string | null) {
        setCart(prev => [...prev, {
            key: `${item.id}-${prev.length}-${Date.now()}`,
            itemId: item.id,
            itemName: item.name,
            change,
            expiryDate,
            note: change > 0 ? `Scan QR — ajout (+${change})` : `Scan QR — retrait (${change})`,
        }]);
    }

    /**
     * Delta en attente par article, pour l'afficher sur sa ligne.
     *
     * Recalculé à chaque rendu plutôt que maintenu en parallèle du panier :
     * deux états à synchroniser divergeraient à la première annulation unitaire.
     */
    const pendingByItem = new Map<string, number>();
    for (const m of cart) {
        pendingByItem.set(m.itemId, (pendingByItem.get(m.itemId) ?? 0) + m.change);
    }

    function handleAdd(item: QRStockItem) {
        setPicking(item);
    }

    function handlePick(expiryDate: string | null) {
        if (picking) pushMovement(picking, 1, expiryDate);
        setPicking(null);
    }

    function handleSubmitSuccess() {
        const applied = cart;
        setCart([]);
        setDone(applied);
    }

    // ── Écran de succès ──────────────────────────────────────────────────────
    if (done) {
        return (
            <QrScreen label="Inventaire — Accès QR Code">
                <QrDone
                    title={`${done.length} mouvement${done.length > 1 ? 's' : ''} enregistré${done.length > 1 ? 's' : ''}`}
                >
                    <ul className={styles.successList}>
                        {done.map(m => (
                            <li key={m.key}>
                                {m.itemName} : {m.change > 0 ? `+${m.change}` : m.change}
                            </li>
                        ))}
                    </ul>
                    <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => { setDone(null); fetchPage(appliedQuery, true); }}
                    >
                        Retour
                    </button>
                </QrDone>
            </QrScreen>
        );
    }

    // ── Écran principal ──────────────────────────────────────────────────────
    return (
        <QrScreen label="Inventaire — Accès QR Code">
            {loading && !stock && <QrLoading />}

            {error && (
                <div className={`alerte danger ${styles.errorBox}`} role="alert">
                    <TriangleAlert size={18} aria-hidden="true" />
                    <span className={styles.errorText}>{error}</span>
                    <button
                        type="button"
                        className={`icon-btn ${styles.errorDismiss}`}
                        onClick={() => setError(null)}
                        aria-label="Masquer le message d'erreur"
                    >
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>
            )}

            {stock && (
                <>
                    <h1 className="page-title">{stock.stock.name}</h1>

                    <QrScopeNotice>Accès via QR Code — limité à ce stock uniquement.</QrScopeNotice>

                    <div className={`alerte attention ${styles.volatileNotice}`}>
                        <TriangleAlert size={18} aria-hidden="true" />
                        <div>
                            Les mouvements ne sont enregistrés qu&apos;après avoir appuyé sur
                            « Valider ». Si vous quittez cette page avant, ils seront perdus.
                        </div>
                    </div>

                    <div className={styles.searchBar}>
                        <Search size={18} aria-hidden="true" className={styles.searchIcon} />
                        <input
                            ref={searchInputRef}
                            type="search"
                            className={`form-input ${styles.searchInput}`}
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            placeholder="Rechercher un article ou une catégorie"
                            aria-label="Rechercher un article"
                            maxLength={100}
                            autoComplete="off"
                        />
                        {query && (
                            <button
                                type="button"
                                className={`icon-btn ${styles.searchClear}`}
                                onClick={() => { setQuery(''); setAppliedQuery(''); searchInputRef.current?.focus(); }}
                                aria-label="Effacer la recherche"
                            >
                                <X size={20} aria-hidden="true" />
                            </button>
                        )}
                    </div>

                    {loading ? (
                        <div className={styles.loading} role="status" aria-live="polite">Chargement…</div>
                    ) : items.length === 0 ? (
                        <div className={styles.emptyState} role="status" aria-live="polite">
                            {appliedQuery
                                ? `Aucun article ne correspond à « ${appliedQuery} »`
                                : 'Ce stock ne contient aucun article.'}
                        </div>
                    ) : (
                        <>
                            <div className={styles.resultCount} role="status" aria-live="polite">
                                {stock.total} article{stock.total > 1 ? 's' : ''}
                            </div>
                            <div className={styles.itemList}>
                                {items.map(item => (
                                    <StockItemRow
                                        key={item.id}
                                        item={item}
                                        pending={pendingByItem.get(item.id) ?? 0}
                                        onRemove={i => pushMovement(i, -1, null)}
                                        onAdd={handleAdd}
                                    />
                                ))}
                            </div>
                            {moreError && (
                                <div className={`alerte danger ${styles.errorBox}`} role="alert">
                    <TriangleAlert size={18} aria-hidden="true" />
                                    <span className={styles.errorText}>{moreError}</span>
                                    <button
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={() => fetchPage(appliedQuery, false)}
                                    >
                                        Réessayer
                                    </button>
                                </div>
                            )}
                            {loadingMore && (
                                <div className={styles.loadingMore} role="status" aria-live="polite">Chargement…</div>
                            )}
                            {hasMore && <div ref={sentinelRef} className={styles.sentinel} aria-hidden="true" />}
                        </>
                    )}

                    {/* Réserve d'espace : la barre du panier est fixe et
                        masquerait sinon les derniers articles de la liste. */}
                    {cart.length > 0 && <div className={styles.cartSpacer} aria-hidden="true" />}

                    {cart.length > 0 && (
                        <CartSummary
                            cart={cart}
                            token={token}
                            onCancelOne={key => setCart(prev => prev.filter(m => m.key !== key))}
                            onSuccess={handleSubmitSuccess}
                            onError={setError}
                            onSubmitStart={() => setError(null)}
                        />
                    )}

                    {picking && (
                        <BatchPicker
                            item={picking}
                            onClose={() => setPicking(null)}
                            onPick={handlePick}
                        />
                    )}
                </>
            )}
        </QrScreen>
    );
}
