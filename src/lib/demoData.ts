// Fictional profiles (src/data/seedData.ts and the fallback lists of the
// home, Explore and map screens) are shown only when EXPO_PUBLIC_DEMO_DATA=true,
// e.g. for screenshots or a demo. Real users never see invented accounts.
export const SHOW_DEMO_DATA = process.env.EXPO_PUBLIC_DEMO_DATA === 'true';

export function demo<T>(list: readonly T[] | undefined | null): T[] {
  return SHOW_DEMO_DATA && list ? [...list] : [];
}
