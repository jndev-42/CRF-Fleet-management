import type { LogbookUpkeep } from '@/lib/logbook/types';
import { calendarLabel, number, upkeepLabel } from './format';
import styles from './carnet.module.css';

/** Détail d'un passage d'entretien ou d'une immobilisation. */
export default function UpkeepDetail({ upkeep }: { upkeep: LogbookUpkeep }) {
    const rows = upkeep.kind === 'maintenance'
        ? [['Date', calendarLabel(upkeep.day)], ['Km', number(upkeep.mileage)]]
        : [['Motif', upkeep.reason], ['Début', calendarLabel(upkeep.day)], ['Fin', upkeep.endDay ? calendarLabel(upkeep.endDay) : 'En cours']];
    return (
        <>
            <h2 className={styles.detailTitle}>{upkeep.kind === 'maintenance' ? upkeepLabel(upkeep.type) : 'Immobilisation'}</h2>
            <table className={styles.compare}>
                <tbody>{rows.map(([label, value]) => <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}</tbody>
            </table>
        </>
    );
}
