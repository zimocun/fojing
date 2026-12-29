export type SutraCategory =
  | 'dacheng'
  | 'banruo'
  | 'jingtu'
  | 'yuanli'
  | 'lundian'
  | 'ahan';

export type HighlightColor = 'cinnabar' | 'gold' | 'indigo' | 'jade';

export type HighlightStyle = 'bg' | 'underline';

export type ReaderTheme = 'paper' | 'eye' | 'night' | 'eink';

export interface SutraChapter {
  id: string;
  title: string;
  subtitle?: string;
  paragraphs: string[];
  paragraphCount?: number;
  shardFile?: string;
}

export interface Sutra {
  id: string;
  title: string;
  shortTitle: string;
  translator: string;
  category: SutraCategory;
  editionNote: string;
  intro: string;
  coverColor: HighlightColor;
  chapterCount?: number;
  charCount?: number;
  chapters: SutraChapter[];
  isCustom?: boolean;
}

export interface Annotation {
  id: string;
  sutraId: string;
  chapterId: string;
  paragraphIndex: number;
  startOffset: number;
  endOffset: number;
  quote: string;
  color: HighlightColor;
  style: HighlightStyle;
  note: string;
  createdAt: number;
  updatedAt: number;
}

export interface Bookmark {
  id: string;
  sutraId: string;
  chapterId: string;
  paragraphIndex: number;
  snippet: string;
  createdAt: number;
}

export interface ReadingProgress {
  sutraId: string;
  chapterId: string;
  paragraphIndex: number;
  pageIndex?: number;
  scrollTop?: number;
  completedCount: number;
  lastReadAt: number;
}

export interface ChantLog {
  id: string;
  date: string; // YYYY-MM-DD
  sutraId: string;
  sutraTitle: string;
  dedication?: string;
  timestamp: number;
}

export interface InkPoint {
  x: number; // 0..1 归一化坐标，适配横竖屏与不同尺寸
  y: number; // 0..1 归一化坐标
  p: number; // 压感 0..1
}

export interface InkStroke {
  id: string;
  tool: 'pen' | 'highlighter';
  color: HighlightColor | 'ink';
  width: number;
  points: InkPoint[];
}

export interface ReaderSettings {
  showPinyin: boolean;
  pinyinSize: 'sm' | 'md' | 'lg';
  fontSize: 'sm' | 'md' | 'lg' | 'xl';
  fontSizePx?: number; // 精细字号 14..36
  charSpacing?: 'tight' | 'normal' | 'wide'; // 字距
  pageMargin?: 'narrow' | 'normal' | 'wide'; // 左右边距
  readingMode?: 'paginated' | 'scroll'; // 翻页模式 / 滚动模式
  deepseekApiKey?: string;
  deepseekBaseUrl?: string;
  deepseekModel?: 'deepseek-chat' | 'deepseek-reasoner';
  lineHeight: 'normal' | 'relaxed' | 'loose';
  theme: ReaderTheme;
  einkMode: boolean;
  desktopPhoneFrame: boolean;
}

export interface AppDatabase {
  annotations: Annotation[];
  bookmarks: Bookmark[];
  progress: Record<string, ReadingProgress>;
  chantLogs: ChantLog[];
  customSutras: Sutra[];
  inkPages?: Record<string, InkStroke[]>; // key: `${sutraId}:${chapterId}:${pageIndex}`
  settings: ReaderSettings;
}
