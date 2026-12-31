/**
 * Retire les emojis d'un texte écrit avant la charte (CHANGELOG.md, par exemple), avec
 * l'espace qui les suit. Les flèches de texte, © ® et ™ sont conservés.
 */
const EMOJI = /[\u231A\u231B\u23E9-\u23FF\u25A0-\u25FF\u2600-\u27BF\u2B00-\u2BFF\u{1F000}-\u{1FAFF}][\u200D\uFE0F\u20E3\u231A\u231B\u23E9-\u23FF\u25A0-\u25FF\u2600-\u27BF\u2B00-\u2BFF\u{1F000}-\u{1FAFF}]*[ \u00A0\u202F]?/gu;

export function stripEmoji(text: string): string {
    return text.replace(EMOJI, '');
}
