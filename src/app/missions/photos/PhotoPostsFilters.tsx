'use client';

import { Search, X } from 'lucide-react';
import type { MissionPhotoFilters } from './useMissionPhotoPosts';
import styles from './photos.module.css';

interface PhotoPostsFiltersProps {
    filters: MissionPhotoFilters;
    onChange: (patch: Partial<MissionPhotoFilters>) => void;
    onReset: () => void;
}

/** Recherche par nom de poste et période (dates incluses), combinables. */
export default function PhotoPostsFilters({ filters, onChange, onReset }: PhotoPostsFiltersProps) {
    const active = Boolean(filters.q || filters.from || filters.to);
    return (
        <div className={styles.filters} role="search">
            <div className={`form-group ${styles.searchField}`}>
                <label className="form-label" htmlFor="photos-search">Nom du poste</label>
                <div className={styles.searchInput}>
                    <Search size={16} aria-hidden="true" />
                    <input
                        id="photos-search"
                        type="search"
                        className="form-input"
                        placeholder="Rechercher un poste…"
                        value={filters.q}
                        maxLength={100}
                        onChange={e => onChange({ q: e.target.value })}
                    />
                </div>
            </div>
            <div className="form-group">
                <label className="form-label" htmlFor="photos-from">Du</label>
                <input
                    id="photos-from"
                    type="date"
                    className="form-input"
                    value={filters.from}
                    max={filters.to || undefined}
                    onChange={e => onChange({ from: e.target.value })}
                />
            </div>
            <div className="form-group">
                <label className="form-label" htmlFor="photos-to">Au</label>
                <input
                    id="photos-to"
                    type="date"
                    className="form-input"
                    value={filters.to}
                    min={filters.from || undefined}
                    onChange={e => onChange({ to: e.target.value })}
                />
            </div>
            {active && (
                <button type="button" className={`btn btn-secondary ${styles.resetBtn}`} onClick={onReset}>
                    <X size={16} />
                    Effacer
                </button>
            )}
        </div>
    );
}
