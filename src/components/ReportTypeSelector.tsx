'use client';

import { Bug, Lightbulb } from 'lucide-react';
import styles from './ReportTypeSelector.module.css';

export type ReportType = 'bug' | 'feature';

const REPORT_TYPES: { value: ReportType; label: string; Icon: typeof Bug }[] = [
  { value: 'bug', label: 'Bug', Icon: Bug },
  { value: 'feature', label: "Demande d'évolution", Icon: Lightbulb },
];

interface ReportTypeSelectorProps {
  value: ReportType;
  onChange: (value: ReportType) => void;
  disabled?: boolean;
}

/** Choix du type de ticket du bouton flottant : bug (avec traces) ou demande d'évolution. */
export default function ReportTypeSelector({ value, onChange, disabled }: ReportTypeSelectorProps) {
  return (
    <fieldset className={styles.group} disabled={disabled}>
      <legend className={styles.legend}>Type de demande</legend>
      {REPORT_TYPES.map(({ value: option, label, Icon }) => (
        <label key={option} className={`${styles.option} ${value === option ? styles.selected : ''}`}>
          <input
            type="radio"
            name="report-type"
            value={option}
            checked={value === option}
            onChange={() => onChange(option)}
            className={styles.input}
          />
          <Icon size={16} aria-hidden="true" />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
