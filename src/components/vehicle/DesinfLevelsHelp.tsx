'use client';

import { useId, useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { desinfTypeLabel, QUARTERLY_DESINF } from '@/lib/desinfOnReturn';
import styles from './DesinfLevelsHelp.module.css';

interface Level {
    type: string;
    uses: { when: string; what: string }[];
    note?: string;
}

const SIMPLE_AFTER_LOGISTICS = { when: 'Après une mission logistique', what: 'volant et surfaces touchées.' };

/** Textes de `_bmad-output/specs/spec-desinfection-levels/desinfection-levels.md`. */
const VL_LEVELS: Level[] = [
    { type: 'simple', uses: [SIMPLE_AFTER_LOGISTICS] },
    {
        type: 'complète',
        uses: [{ when: 'À la fin d’une maraude ou d’une mission de secours', what: 'tout le véhicule, au Surfanios (surfaces, sièges, sol, etc.).' }],
    },
];
const VPSP_LEVELS: Level[] = [
    {
        type: 'simple',
        uses: [
            SIMPLE_AFTER_LOGISTICS,
            { when: 'Entre chaque victime', what: 'surfaces, instruments, brancard, éléments souillés, etc.' },
        ],
    },
    { type: 'complète', uses: [{ when: 'À la fin d’une garde', what: 'tout le camion.' }] },
    {
        type: QUARTERLY_DESINF,
        uses: [{ when: 'Chaque trimestre', what: 'on sort tout le matériel et on frotte tout.' }],
        note: 'Elle ne se saisit pas ici : prenez le véhicule avec la mission « Désinfection ».',
    },
];

/**
 * Infobulle des niveaux de désinfection, sous le choix fait au retour. Elle s'ouvre au clic (donc au
 * toucher et au clavier), jamais au seul survol, et s'affiche dans le flux pour ne rien masquer.
 */
export default function DesinfLevelsHelp({ vpsp }: { vpsp: boolean }) {
    const [open, setOpen] = useState(false);
    const panelId = useId();

    return (
        <div className={styles.help}>
            <button
                type="button"
                className={styles.toggle}
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpen(o => !o)}
            >
                <CircleHelp size={16} aria-hidden="true" />
                Quel niveau choisir ?
            </button>
            <dl id={panelId} className={styles.panel} hidden={!open}>
                {(vpsp ? VPSP_LEVELS : VL_LEVELS).map(({ type, uses, note }) => (
                    <div key={type}>
                        <dt>{desinfTypeLabel(type, { icon: true })}</dt>
                        {uses.map(({ when, what }) => (
                            <dd key={when}><strong>{when} :</strong> {what}</dd>
                        ))}
                        {note && <dd>{note}</dd>}
                    </div>
                ))}
            </dl>
        </div>
    );
}
