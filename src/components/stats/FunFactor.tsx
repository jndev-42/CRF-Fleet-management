'use client';

import { Briefcase, Brush, Coffee, Eye, Handshake, House, KeyRound, LockKeyhole, Mailbox, Navigation, Package, PawPrint, Sofa, Sprout, Tag, Target, type LucideIcon } from 'lucide-react';
import { StatsData } from './types';
import styles from './stats.module.css';

interface FunFactorProps {
  byDriver: StatsData['byDriver'];
}

interface DominanceItem {
  message: string;
  icon: LucideIcon;
  context: string;
  pct: number;
}

function getFirstName(fullName: string): string {
  return fullName.trim().split(' ')[0];
}

function pickByHash<T>(arr: T[], key: string): T {
  const hash = key.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return arr[hash % arr.length];
}

const TIER_90 = [
  { icon: Brush, text: (f: string, v: string) => `${f}, t'as laissé une brosse à dents dans le ${v} ?` },
  { icon: Mailbox, text: (f: string, v: string) => `Le ${v}, c'est devenu ton adresse postale, ${f} ?` },
  { icon: LockKeyhole, text: (f: string, v: string) => `${f}, t'as changé le code du ${v} pour être sûr ?` },
  { icon: Tag, text: (f: string, v: string) => `${f} a mis son nom dessus — le ${v} est pris.` },
];

const TIER_80 = [
  { icon: KeyRound, text: (f: string, v: string) => `Apparemment, le ${v} c'est ton VL perso, ${f} !` },
  { icon: Briefcase, text: (f: string, v: string) => `${f} a rangé ses affaires dans le ${v}, non ?` },
  { icon: Target, text: (f: string, v: string) => `Le ${v} est ton véhicule attitré, ${f}.` },
  { icon: Navigation, text: (f: string, v: string) => `Le ${v} a déjà programmé "maison" dans son GPS, ${f} ?` },
];

const TIER_75 = [
  { icon: House, text: (f: string, v: string) => `Le ${v} est devenu ton bureau mobile, ${f}.` },
  { icon: Package, text: (f: string, v: string) => `${f} utilise le ${v} comme entrepôt personnel.` },
  { icon: Sofa, text: (f: string, v: string) => `Le ${v}, c'est ton deuxième salon, ${f} ?` },
  { icon: Coffee, text: (f: string, v: string) => `${f}, tu déjeunes dans le ${v} aussi ?` },
];

const TIER_65 = [
  { icon: PawPrint, text: (f: string, v: string) => `On dirait que tu as adopté le ${v}, ${f}.` },
  { icon: Handshake, text: (f: string, v: string) => `${f} et le ${v} : une relation exclusive.` },
  { icon: Eye, text: (f: string, v: string) => `Les autres chauffeurs sont jaloux du ${v}, ${f}.` },
  { icon: Sprout, text: (f: string, v: string) => `${f} a apprivoisé le ${v}.` },
];

function getMessage(pct: number, firstName: string, vehicle: string): { icon: LucideIcon; text: string } {
  const key = firstName + vehicle;
  let pool = TIER_65;
  if (pct >= 90) pool = TIER_90;
  else if (pct >= 80) pool = TIER_80;
  else if (pct >= 75) pool = TIER_75;
  const entry = pickByHash(pool, key);
  return { icon: entry.icon, text: entry.text(firstName, vehicle) };
}

export default function FunFactor({ byDriver }: FunFactorProps) {
  const dominanceItems: DominanceItem[] = [];

  byDriver.forEach((driver) => {
    driver.byVehicle.forEach((veh) => {
      if (veh.percentOfVehicleTotal >= 65 && veh.tripCount >= 3) {
        const firstName = getFirstName(driver.driverName);
        const { icon, text } = getMessage(veh.percentOfVehicleTotal, firstName, veh.vehicleName);
        dominanceItems.push({
          icon,
          message: text,
          context: `${driver.driverName} représente ${veh.percentOfVehicleTotal}% des emprunts du ${veh.vehicleName} sur la période`,
          pct: veh.percentOfVehicleTotal,
        });
      }
    });
  });

  dominanceItems.sort((a, b) => b.pct - a.pct);

  if (dominanceItems.length === 0) return null;

  return (
    <div className="fun-factor">
      <div className="fun-header">
        <div>
          <h2 className="chart-title">Fun Fact</h2>
          <div className={styles.hint}>Observations statistiquement humoristiques</div>
        </div>
      </div>
      <div className="fun-items">
        {dominanceItems.map((item, idx) => (
          <div key={idx} className="fun-item">
            <div className="fun-icon"><item.icon size={20} aria-hidden="true" /></div>
            <div>
              <div className="fun-message">{item.message}</div>
              <div className="fun-context">{item.context}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
