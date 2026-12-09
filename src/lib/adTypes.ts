// Ad types an influencer can sell (a listing can carry several); keys in src/lib/annonces.ts
import { tr } from '../i18n/tr';
import type { AdTypeKey } from './annonces';

export const PUB_TYPES: { value: AdTypeKey; label: string; icon: string }[] = [
  { value: 'video_longue',       label: tr('Vidéo longue'),              icon: '📹' },
  { value: 'presence_sur_place', label: tr('Présence sur place'),        icon: '📍' },
  { value: 'video_courte',       label: tr('Vidéo moins d\'1 min'),      icon: '🎬' },
  { value: 'video_30sec',        label: tr('Vidéo moins de 30 sec'),     icon: '🎬' },
  { value: 'video_10sec',        label: tr('Vidéo moins de 10 sec'),     icon: '⚡' },
  { value: 'partage_photo',      label: tr('Partage photo'),             icon: '🖼️' },
  { value: 'test_produit',       label: tr('Test produit'),              icon: '⭐' },
  { value: 'autre',              label: tr('Autre'),                     icon: '✨' },
];

export const adTypeInfo = (key: AdTypeKey) => PUB_TYPES.find((t) => t.value === key) ?? PUB_TYPES[PUB_TYPES.length - 1];
