'use client';

import React from 'react';
import { InvStockListRow } from '@/lib/inventory/stocks';
import styles from './StockTabs.module.css';
import { Copy, Package, Pencil, Plus, QrCode, Trash2, Upload } from 'lucide-react';

interface StockTabsProps {
    stocks: InvStockListRow[];
    activeStockId: string;
    isAdmin: boolean;
    onSelectStock: (stockId: string) => void;
    onOpenCreate: () => void;
    onOpenImport: () => void;
    onOpenRename: (stock: InvStockListRow) => void;
    onOpenDuplicate: (stock: InvStockListRow) => void;
    onOpenQrCode: (stock: InvStockListRow) => void;
    onDeleteStock: (stock: InvStockListRow) => void;
}

export default function StockTabs({
    stocks,
    activeStockId,
    isAdmin,
    onSelectStock,
    onOpenCreate,
    onOpenImport,
    onOpenRename,
    onOpenDuplicate,
    onOpenQrCode,
    onDeleteStock,
}: StockTabsProps) {
    return (
        <div className={styles.tabsContainer}>
            <div className={styles.tabsList} role="tablist">
                {stocks.map(stock => {
                    const isActive = stock.id === activeStockId;
                    return (
                        <div
                            key={stock.id}
                            role="tab"
                            aria-selected={isActive}
                            className={`${styles.tabItem} ${isActive ? styles.tabActive : ''}`}
                            onClick={() => onSelectStock(stock.id)}
                        >
                            <Package size={16} aria-hidden="true" />
                            <span className={styles.tabName}>{stock.name}</span>

                            {isAdmin && (
                                <div className={styles.tabActions} onClick={e => e.stopPropagation()}>
                                    <button
                                        type="button"
                                        className={styles.tabActionButton}
                                        title="Renommer le stock"
                                        onClick={() => onOpenRename(stock)}
                                    >
                                        <Pencil size={16} aria-hidden="true" />
                                    </button>
                                    {/* Pas de garde sur `stocks.length` : dupliquer un stock
                                        unique est un cas d'usage valide, contrairement à sa
                                        suppression. */}
                                    <button
                                        type="button"
                                        className={styles.tabActionButton}
                                        title="Dupliquer le stock"
                                        onClick={() => onOpenDuplicate(stock)}
                                    >
                                        <Copy size={16} aria-hidden="true" />
                                    </button>
                                    <button
                                        type="button"
                                        className={styles.tabActionButton}
                                        title="QR Code du stock"
                                        onClick={() => onOpenQrCode(stock)}
                                    >
                                        <QrCode size={16} aria-hidden="true" />
                                    </button>
                                    {stocks.length > 1 && (
                                        <button
                                            type="button"
                                            className={`${styles.tabActionButton} ${styles.tabDeleteButton}`}
                                            title="Supprimer le stock"
                                            onClick={() => onDeleteStock(stock)}
                                        >
                                            <Trash2 size={16} aria-hidden="true" />
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}

                {isAdmin && (
                    <button
                        type="button"
                        className={styles.addTabButton}
                        onClick={onOpenCreate}
                        title="Créer un nouveau stock"
                    >
                        <Plus size={16} aria-hidden="true" />
                        <span className={styles.addTabText}>Nouveau stock</span>
                    </button>
                )}

                {isAdmin && (
                    <button
                        type="button"
                        className={styles.addTabButton}
                        onClick={onOpenImport}
                        title="Importer un CSV"
                    >
                        <Upload size={16} aria-hidden="true" />
                        <span className={styles.addTabText}>Importer un CSV</span>
                    </button>
                )}
            </div>
        </div>
    );
}
