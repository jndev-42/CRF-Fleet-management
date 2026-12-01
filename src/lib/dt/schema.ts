/**
 * Schéma des Directions Territoriales (DT) : table `DirectionTerritoriale` et colonne
 * `UniteLocale.dtId`. Partagé par la migration (`scripts/add-dt-structure.ts`), le
 * setup de dev et les fixtures de test.
 *
 * `UniteLocale.dtCode` (texte libre historique) est conservée en base mais n'est plus
 * écrite : le code exposé par l'API (`dtCode`) est le nom de la DT, lu par jointure.
 */

export const DT_TABLE_DDL = `CREATE TABLE IF NOT EXISTS "DirectionTerritoriale" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL UNIQUE,
    "slug" TEXT NOT NULL UNIQUE,
    "createdAt" TEXT NOT NULL
)`;

export const UL_DT_ID_COLUMN = 'dtId';
export const UL_DT_ID_DDL = `ALTER TABLE "UniteLocale" ADD COLUMN "dtId" TEXT`;

export const UL_DT_ID_INDEX_NAME = 'idx_UniteLocale_dtId';
export const UL_DT_ID_INDEX = `CREATE INDEX IF NOT EXISTS "${UL_DT_ID_INDEX_NAME}" ON "UniteLocale"("dtId")`;

/**
 * UL d'appui d'une DT (v5.64.0) : UL cachée (`isDtStructure = 1`, `dtId` = la DT) qui porte
 * les véhicules propres de la DT. Jamais de ligne `UserUL` dessus.
 */
export const UL_IS_DT_STRUCTURE_COLUMN = 'isDtStructure';
export const UL_IS_DT_STRUCTURE_DDL = `ALTER TABLE "UniteLocale" ADD COLUMN "isDtStructure" INTEGER NOT NULL DEFAULT 0`;
