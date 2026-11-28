/**
 * Censure un nom de marque pour les influenceurs sans transaction.
 *
 * Règles :
 * - 1 mot  : garde les 2 premières lettres + astérisques  ("Nike" → "Ni**")
 * - 2 mots : censure le second mot entièrement            ("Red Bull" → "Red B***")
 * - 3 mots+: ne montre que le premier mot + "..."         ("Louis Vuitton Paris" → "Louis...")
 * - ≤ 2 caractères : "**"
 */
export function maskBrandName(name: string): string {
  if (!name || name.trim().length === 0) return '***';

  const words = name.trim().split(/\s+/);

  if (words.length === 1) {
    const word = words[0];
    if (word.length <= 2) return '**';
    const visible = Math.min(2, Math.floor(word.length * 0.35));
    return word.slice(0, visible) + '*'.repeat(word.length - visible);
  }

  if (words.length === 2) {
    const second = words[1];
    const maskedSecond = second.slice(0, 1) + '*'.repeat(Math.max(1, second.length - 1));
    return `${words[0]} ${maskedSecond}`;
  }

  return `${words[0]}...`;
}

/**
 * Masque les informations de contact dans un texte libre :
 * @handles, emails, URLs, numéros de téléphone.
 */
export function maskContactInfo(text: string): string {
  if (!text) return text;
  return text
    .replace(/@[\w.]+/g, '@***')
    .replace(/(?:https?:\/\/)?(?:www\.)?[\w-]+\.[a-z]{2,}(?:\/\S*)?/gi, '[lien masqué]')
    .replace(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi, '[email masqué]')
    .replace(/(?:\+?\d[\s\-.]?){7,}/g, '[téléphone masqué]');
}

/**
 * Retourne le nom à afficher selon le rôle et l'historique de transaction.
 * Seuls les noms de marques sont masqués pour les influenceurs sans transaction.
 */
export function getDisplayName(
  name: string,
  role: 'influencer' | 'merchant',
  currentUserRole: 'influencer' | 'merchant',
  hasTransaction: boolean
): string {
  if (currentUserRole === 'influencer' && role === 'merchant' && !hasTransaction) {
    return maskBrandName(name);
  }
  return name;
}
