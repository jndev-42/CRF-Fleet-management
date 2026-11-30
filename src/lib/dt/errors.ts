/** Violation de contrainte UNIQUE / clé primaire SQLite (course entre deux créations ou renommages). */
export function isUniqueViolation(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error);
    return /UNIQUE constraint failed|PRIMARY KEY/i.test(message);
}
