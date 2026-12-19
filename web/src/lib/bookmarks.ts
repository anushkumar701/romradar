export interface BookmarkedRom {
  releaseId: number;
  romName: string;
  deviceName: string;
  deviceCodename: string;
  androidVersion: string | null;
  romVersion: string | null;
  officialStatus: string;
  savedAt: string;
}

const STORAGE_KEY = "romradar_bookmarks_v1";

export function getBookmarks(): BookmarkedRom[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as BookmarkedRom[]) : [];
  } catch {
    return [];
  }
}

export function isBookmarked(releaseId: number): boolean {
  return getBookmarks().some((b) => b.releaseId === releaseId);
}

export function toggleBookmark(item: BookmarkedRom): boolean {
  const current = getBookmarks();
  const exists = current.some((b) => b.releaseId === item.releaseId);
  const next = exists
    ? current.filter((b) => b.releaseId !== item.releaseId)
    : [{ ...item, savedAt: new Date().toISOString() }, ...current];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return !exists;
}
