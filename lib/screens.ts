import files from "./screens.generated.json";

export type Screen = { src: string; title: string };

/** Names for the screens we have; a new file without a name here gets one from its file name. */
const TITLES: Record<string, string> = {
  home: "מסך הבית",
  communities: "קבוצות",
  rides: "רכיבות",
  trails: "מסלולים",
  routes: "מסלולים",
  "trail-detail": "פרטי מסלול",
  "create-ride": "יצירת רכיבה",
  "my-rides": "רכיבות",
  profile: "פרופיל",
};

/**
 * Real RIDY screenshots from public/ridy. To add one, drop the file there
 * (e.g. "7-chat.webp"); the number in front sets its place in the gallery.
 * The list is written at build time by scripts/list-screens.mjs.
 */
export async function listScreens(): Promise<Screen[]> {
  return (files as string[])
    .map((f) => {
      const base = f.replace(/\.[^.]+$/, "");
      const order = Number(base.match(/^(\d+)/)?.[1] ?? 999);
      const slug = base.replace(/^\d+[-_ ]*/, "");
      return { f, order, src: `/ridy/${encodeURIComponent(f)}`, title: TITLES[slug] ?? slug.replace(/[-_]+/g, " ") };
    })
    .sort((a, b) => a.order - b.order || a.f.localeCompare(b.f))
    .map(({ src, title }) => ({ src, title }));
}
