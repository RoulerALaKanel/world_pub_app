// Web map built with mapcn (components/ui/map.tsx, MapLibre GL + Tailwind).
// Native builds resolve components/WebMap.tsx instead (empty stub).
import '../global.css';
import { router } from 'expo-router';
import { Map, MapControls, MapMarker, MarkerContent, MarkerPopup, MarkerTooltip } from '@/components/ui/map';
import { formatFollowers, type MapProfile } from '../src/hooks/useMapProfiles';
import { MAP_STYLES, FRANCE_CENTER } from '../src/lib/mapStyles';

import { tr } from '../src/i18n/tr';
// maplibre-gl reads `import.meta.url` (rewritten by babel-preset-expo to
// globalThis.__ExpoImportMetaRegistry.url). On web Expo's value is not a valid
// URL, so `new URL(workerUrl, import.meta.url)` throws. "about:blank" is a valid
// base that is not http(s), so MapLibre uses the worker URL set by mapcn.
if (typeof globalThis !== 'undefined') {
  (globalThis as unknown as { __ExpoImportMetaRegistry: { url: string } }).__ExpoImportMetaRegistry = { url: 'about:blank' };
}

interface Props {
  profiles: MapProfile[];
  dark: boolean;
  kind: 'influencer' | 'merchant';
}

export default function WebMap({ profiles, dark, kind }: Props) {
  return (
    <div className={`relative h-full w-full${dark ? ' dark' : ''}`}>
      <Map center={FRANCE_CENTER} zoom={5} theme={dark ? 'dark' : 'light'} styles={MAP_STYLES} className="h-full w-full">
        <MapControls position="bottom-right" showZoom showLocate showFullscreen />
        {profiles.map((p) => (
          <MapMarker key={p.id} longitude={p.longitude} latitude={p.latitude}>
            <MarkerContent>
              <div className="border-primary bg-card size-9 overflow-hidden rounded-full border-2 shadow-lg">
                {p.avatar ? (
                  <img src={p.avatar} alt="" className="size-full object-cover" />
                ) : (
                  <div className="text-foreground flex size-full items-center justify-center text-xs font-bold">
                    {p.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>
            </MarkerContent>
            <MarkerTooltip>{p.name}</MarkerTooltip>
            <MarkerPopup className="w-60 p-3">
              <div className="flex flex-col gap-1">
                <p className="text-foreground text-sm font-semibold">{p.name}</p>
                {!!p.subtitle && <p className="text-muted-foreground text-xs">{p.subtitle}</p>}
                <p className="text-muted-foreground text-xs">{p.location}</p>
                {kind === 'influencer' && p.followers != null && (
                  <p className="text-primary text-xs font-semibold">{formatFollowers(p.followers)} {tr(' abonnés')}</p>
                )}
                {p.demo ? (
                  <p className="text-muted-foreground text-xs italic">{tr('Profil de démonstration')}</p>
                ) : (
                  <button
                    type="button"
                    onClick={() => router.push({ pathname: '/screens/public-profile', params: { id: p.id } } as never)}
                    className="bg-primary text-primary-foreground mt-2 rounded-md px-3 py-1.5 text-xs font-semibold"
                  >
                    {tr('Voir le profil')}</button>
                )}
              </div>
            </MarkerPopup>
          </MapMarker>
        ))}
      </Map>
    </div>
  );
}
