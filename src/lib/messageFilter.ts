// Patterns détectés et bloqués avant envoi (côté client)
const PATTERNS: RegExp[] = [
  // Numéros FR et internationaux
  /(\+33|0033|0)[1-9]([\s.\-]?\d{2}){4}/g,
  /(\+\d{1,3}[\s\-]?)?\(?\d{3,4}\)?[\s\-]?\d{3,4}[\s\-]?\d{3,4}/g,
  // Emails
  /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g,
  // Messageries externes
  /\b(whatsapp|telegram|signal|wsp|wa\.me)\b/gi,
  // Réseaux sociaux (tentative de contact hors app)
  /\b(snap|snapchat|insta(gram)?|tiktok|discord)\s*[:=@]?\s*\w+/gi,
];

export function containsPersonalInfo(text: string): boolean {
  return PATTERNS.some((pattern) => {
    pattern.lastIndex = 0;
    return pattern.test(text);
  });
}

export function maskPersonalInfo(text: string): string {
  let masked = text;
  PATTERNS.forEach((pattern) => {
    pattern.lastIndex = 0;
    masked = masked.replace(pattern, '[coordonnées masquées]');
  });
  return masked;
}
