import { z } from 'zod';
import { isAcceptableMediaRef } from '@/lib/media/refs';
import { completedMaintenanceSchema } from '@/lib/maintenanceRecords';

export const checkInSchema = z.object({
    mileageIn: z.number().min(0).optional(),
    fuelIn: z.number().min(0).max(100).optional(),
    parkingIn: z.string().optional(),
    conditionIn: z.string().min(1, "L'état du véhicule est requis"),
    cleanlinessIn: z.string().optional(),
    incident: z.string().optional(),
    commentsIn: z.string().optional(),
    parkingPhoto: z.string().optional(),
    driveFolderId: z.string().max(512).refine(v => isAcceptableMediaRef(v, 'trip-photos'), 'Dossier de photos invalide').optional(),
    checklistIn: z.record(z.string(), z.boolean()).optional(),
    desinfResponsable: z.string().optional(),
    desinfLotNumber: z.string().optional(),
    desinfType: z.string().optional(),
    /** Confirmation explicite d'un kilométrage inhabituel (cf. src/lib/utils/mileageAnomaly.ts). */
    confirmMileageAnomaly: z.boolean().optional(),
    /** UL à photos obligatoires : retour validé sans photo (dérogation tracée sur la sortie). */
    photosSkipped: z.boolean().optional(),
    /** Trajet « Révision / Contrôle technique » : opérations effectuées (ignoré sinon). */
    completedMaintenance: completedMaintenanceSchema.optional(),
});
