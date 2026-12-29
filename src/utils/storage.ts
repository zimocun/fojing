import { AppDatabase, ReaderSettings } from '../types';

const STORAGE_KEY = 'fojing_reader_db_v1';

export const DEFAULT_SETTINGS: ReaderSettings = {
  showPinyin: true,
  pinyinSize: 'sm',
  fontSize: 'xl',
  fontSizePx: 32,
  charSpacing: 'tight',
  pageMargin: 'narrow',
  readingMode: 'paginated',
  lineHeight: 'relaxed',
  theme: 'paper',
  einkMode: false,
  desktopPhoneFrame: false,
};

export function createInitialDatabase(): AppDatabase {
  return {
    annotations: [],
    bookmarks: [],
    progress: {},
    chantLogs: [],
    customSutras: [],
    inkPages: {},
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadDatabase(): AppDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialDatabase();
    const parsed = JSON.parse(raw) as Partial<AppDatabase>;
    return {
      annotations: Array.isArray(parsed.annotations) ? parsed.annotations : [],
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      progress: parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : {},
      chantLogs: Array.isArray(parsed.chantLogs) ? parsed.chantLogs : [],
      customSutras: Array.isArray(parsed.customSutras) ? parsed.customSutras : [],
      inkPages: parsed.inkPages && typeof parsed.inkPages === 'object' ? parsed.inkPages : {},
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return createInitialDatabase();
  }
}

export function saveDatabase(db: AppDatabase): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (err) {
    console.error('保存佛经数据失败:', err);
  }
}

export function formatDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTimeDisplay(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
