'use client';

import React from 'react';
import {
    MECHANICAL_CHECK_ITEMS,
    MECHANICAL_CHECK_STATUS_LABELS,
    type CheckInMechanicalCheckInput,
    type MechanicalCheckItemStatus,
    type MechanicalCheckSubmission,
} from '@/lib/mechanicalCheck';
import styles from './MechanicalCheckForm.module.css';

export interface MechanicalCheckItemFormState {
    status: MechanicalCheckItemStatus | '';
    comment: string;
}

export interface MechanicalCheckFormValue {
    items: Record<string, MechanicalCheckItemFormState>;
    skip: boolean;
    skipReason: string;
}

export function createInitialMechanicalCheckFormValue(): MechanicalCheckFormValue {
    const items: Record<string, MechanicalCheckItemFormState> = {};
    for (const def of MECHANICAL_CHECK_ITEMS) {
        items[def.key] = { status: '', comment: '' };
    }
    return { items, skip: false, skipReason: '' };
}

/** Retourne un message d'erreur en français si la saisie est incomplète, ou `null` si valide. */
export function validateMechanicalCheckFormValue(
    value: MechanicalCheckFormValue,
    allowSkip: boolean,
): string | null {
    if (allowSkip && value.skip) {
        if (!value.skipReason.trim()) {
            return 'Veuillez préciser un motif pour ne pas effectuer la vérification mécanique.';
        }
        return null;
    }

    for (const def of MECHANICAL_CHECK_ITEMS) {
        const entry = value.items[def.key];
        if (!entry || !entry.status) {
            return `Veuillez renseigner le point « ${def.label} ».`;
        }
        if (entry.status !== 'OK' && !entry.comment.trim()) {
            return `Veuillez décrire le problème constaté pour « ${def.label} ».`;
        }
    }
    return null;
}

export function toMechanicalCheckSubmission(value: MechanicalCheckFormValue): MechanicalCheckSubmission {
    return {
        items: MECHANICAL_CHECK_ITEMS.map(def => {
            const entry = value.items[def.key];
            const status = entry.status as MechanicalCheckItemStatus;
            return {
                key: def.key,
                status,
                comment: status === 'OK' ? undefined : entry.comment.trim(),
            };
        }),
    };
}

export function toCheckInMechanicalCheckPayload(value: MechanicalCheckFormValue): CheckInMechanicalCheckInput {
    if (value.skip) {
        return { mode: 'SKIPPED', reason: value.skipReason.trim() };
    }
    return { mode: 'COMPLETED', items: toMechanicalCheckSubmission(value).items };
}

const STATUS_OPTIONS: readonly MechanicalCheckItemStatus[] = ['OK', 'FIXED', 'UNRESOLVED'];

interface MechanicalCheckFormProps {
    value: MechanicalCheckFormValue;
    onChange: (next: MechanicalCheckFormValue) => void;
    allowSkip?: boolean;
    disabled?: boolean;
    idPrefix?: string;
}

export default function MechanicalCheckForm({
    value,
    onChange,
    allowSkip = false,
    disabled = false,
    idPrefix = 'mech-check',
}: MechanicalCheckFormProps) {
    function setItemStatus(key: string, status: MechanicalCheckItemStatus) {
        const current = value.items[key] ?? { status: '', comment: '' };
        onChange({
            ...value,
            items: {
                ...value.items,
                [key]: {
                    status,
                    comment: status === 'OK' ? '' : current.comment,
                },
            },
        });
    }

    function setItemComment(key: string, comment: string) {
        const current = value.items[key] ?? { status: '', comment: '' };
        onChange({
            ...value,
            items: {
                ...value.items,
                [key]: { ...current, comment },
            },
        });
    }

    return (
        <div className={styles.container}>
            {allowSkip && (
                <div className={styles.skipBox}>
                    <label className={styles.skipLabel} htmlFor={`${idPrefix}-skip`}>
                        <input
                            id={`${idPrefix}-skip`}
                            type="checkbox"
                            checked={value.skip}
                            disabled={disabled}
                            onChange={e => onChange({ ...value, skip: e.target.checked })}
                        />
                        <span>Je ne fais pas la vérification demandée</span>
                    </label>
                    {value.skip && (
                        <div className={styles.commentWrap}>
                            <label className="form-label" htmlFor={`${idPrefix}-skip-reason`}>
                                Motif obligatoire *
                            </label>
                            <textarea
                                id={`${idPrefix}-skip-reason`}
                                className="form-textarea"
                                rows={2}
                                placeholder="Expliquez pourquoi la vérification n'a pas pu être réalisée..."
                                value={value.skipReason}
                                disabled={disabled}
                                maxLength={1000}
                                onChange={e => onChange({ ...value, skipReason: e.target.value })}
                                required
                            />
                        </div>
                    )}
                </div>
            )}

            {(!allowSkip || !value.skip) && (
                <div className={styles.itemsList}>
                    {MECHANICAL_CHECK_ITEMS.map(def => {
                        const entry = value.items[def.key] ?? { status: '', comment: '' };
                        const groupName = `${idPrefix}-${def.key}`;
                        const needsComment = entry.status === 'FIXED' || entry.status === 'UNRESOLVED';

                        return (
                            <div key={def.key} className={styles.itemCard} role="group" aria-labelledby={`${groupName}-label`}>
                                <div id={`${groupName}-label`} className={styles.itemLabel}>
                                    {def.label}
                                </div>
                                <div className={styles.choices}>
                                    {STATUS_OPTIONS.map(option => {
                                        const selected = entry.status === option;
                                        const activeClass = selected
                                            ? option === 'OK'
                                                ? styles.choiceOk
                                                : option === 'FIXED'
                                                    ? styles.choiceFixed
                                                    : styles.choiceUnresolved
                                            : '';
                                        return (
                                            <label key={option} className={`${styles.choice} ${activeClass}`}>
                                                <input
                                                    type="radio"
                                                    name={groupName}
                                                    value={option}
                                                    checked={selected}
                                                    disabled={disabled}
                                                    onChange={() => setItemStatus(def.key, option)}
                                                />
                                                <span>{MECHANICAL_CHECK_STATUS_LABELS[option]}</span>
                                            </label>
                                        );
                                    })}
                                </div>
                                {needsComment && (
                                    <div className={styles.commentWrap}>
                                        <label className={styles.commentHint} htmlFor={`${groupName}-comment`}>
                                            Précision obligatoire *
                                        </label>
                                        <input
                                            id={`${groupName}-comment`}
                                            type="text"
                                            className="form-input"
                                            placeholder="Décrivez le problème constaté..."
                                            value={entry.comment}
                                            disabled={disabled}
                                            maxLength={1000}
                                            onChange={e => setItemComment(def.key, e.target.value)}
                                            required
                                        />
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
