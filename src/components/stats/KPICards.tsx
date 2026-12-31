import { StatsData } from './types';
import KpiGrid, { type Kpi } from './KpiGrid';
import { formatDecimal } from '@/lib/utils/formatDecimal';

interface KPICardsProps {
  data: StatsData['global'];
}

export default function KPICards({ data }: KPICardsProps) {
  const completionPct = data.totalTrips > 0
    ? Math.round((data.completedTrips / data.totalTrips) * 100)
    : 0;
  const activeTrips = data.totalTrips - data.completedTrips;
  const incidentPct = data.totalTrips > 0
    ? Math.round((data.totalIncidents / data.totalTrips) * 100)
    : 0;

  const cards: Kpi[] = [
    {
      label: 'Total emprunts',
      value: data.totalTrips.toLocaleString('fr-FR'),
      sub: `dont ${activeTrips} en cours`,
    },
    {
      label: 'Sorties terminées',
      value: data.completedTrips.toLocaleString('fr-FR'),
      sub: `${completionPct}% de complétion`,
    },
    {
      label: 'Km parcourus',
      value: data.totalKm.toLocaleString('fr-FR'),
      sub: 'sur la période',
    },
    {
      label: 'Km moy. / trajet',
      value: `${data.avgKmPerTrip.toLocaleString('fr-FR')} km`,
      sub: 'trajet terminé',
    },
    {
      label: 'Incidents signalés',
      value: data.totalIncidents.toLocaleString('fr-FR'),
      sub: data.totalKm > 0
        ? `${formatDecimal(data.incidentRate)} inc./100 km`
        : `${incidentPct}% des sorties`,
      alert: data.totalIncidents > 0,
    },
    {
      label: 'Taux d\'utilisation',
      value: `${data.fleetUtilizationRate}%`,
      sub: 'jours avec sortie / période',
    },
    {
      label: 'Carburant moy. retour',
      value: data.avgFuelAtReturn > 0 ? `${data.avgFuelAtReturn}%` : '—',
      sub: 'niveau moyen au retour',
    },
    {
      label: 'L/100km réel',
      value: data.avgLPer100km > 0 ? `${formatDecimal(data.avgLPer100km)} L` : '—',
      sub: 'consommation moyenne',
    },
    {
      label: 'kWh/100km réel',
      value: data.avgKwhPer100km > 0 ? `${formatDecimal(data.avgKwhPer100km)} kWh` : '—',
      sub: 'consommation moyenne (EV)',
    },
    {
      label: 'kWh consommés',
      value: data.totalKwhConsumed > 0 ? `${formatDecimal(data.totalKwhConsumed, 0)} kWh` : '—',
      sub: 'total période (EV)',
    },
  ];

  return <KpiGrid items={cards} columns={5} />;
}
