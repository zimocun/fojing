import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  List,
  CheckCircle2,
  X,
  BookMarked,
  Sparkles,
  Loader2,
  PenTool,
  Highlighter,
  Eraser,
  Undo2,
  Trash2,
  Minus,
  Plus,
} from 'lucide-react';
import {
  AppDatabase,
  HighlightColor,
  HighlightStyle,
  InkStroke,
  ReaderSettings,
  ReaderTheme,
  Sutra,
} from '../types';
import { DEDICATION_TEMPLATES } from '../data/sutras';
import { SutraParagraph } from '../components/SutraParagraph';
import { AnnotationDraftTarget, AnnotationSheet } from '../components/AnnotationSheet';
import { StylusCanvas, StylusTool } from '../components/StylusCanvas';
import { computeLineAlignedPages, PageSlice } from '../utils/pagination';

const PAGE_SIZE = 12;

interface ReaderPageProps {
  db: AppDatabase;
  sutra: Sutra;
  chapterId: string;
  loading?: boolean;
  loadError?: string | null;
  focusParagraphIndex?: number | null;
  savedPageIndex?: number;
  savedScrollTop?: number;
  onBackToLibrary: () => void;
  onChangeChapter: (chapterId: string) => void;
  onSavePosition: (sutraId: string, chapterId: string, pageIndex: number, scrollTop: number) => void;
  onSaveInkPage: (pageKey: string, strokes: InkStroke[]) => void;
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void;
  onSaveAnnotation: (payload: {
    id?: string;
    sutraId: string;
    chapterId: string;
    paragraphIndex: number;
    startOffset: number;
    endOffset: number;
    quote: string;
    color: HighlightColor;
    style: HighlightStyle;
    note: string;
  }) => void;
  onDeleteAnnotation: (id: string) => void;
  onToggleBookmark: (
    sutraId: string,
    chapterId: string,
    paragraphIndex: number,
    snippet: string
  ) => void;
  onCompleteChant: (sutra: Sutra, dedication: string) => void;
}

export const ReaderPage: React.FC<ReaderPageProps> = ({
  db,
  sutra,
  chapterId,
  loading,
  loadError,
  focusParagraphIndex,
  savedPageIndex,
  savedScrollTop,
  onBackToLibrary,
  onChangeChapter,
  onSavePosition,
  onSaveInkPage,
  onUpdateSettings,
  onSaveAnnotation,
  onDeleteAnnotation,
  onToggleBookmark,
  onCompleteChant,
}) => {
  const [tocOpen, setTocOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dedicateOpen, setDedicateOpen] = useState(false);
  const [dedicationText, setDedicationText] = useState(DEDICATION_TEMPLATES[0]);
  const [draftTarget, setDraftTarget] = useState<AnnotationDraftTarget | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [stylusMode, setStylusMode] = useState(false);
  const [stylusTool, setStylusTool] = useState<StylusTool>('pen');
  const [stylusColor, setStylusColor] = useState<HighlightColor | 'ink'>('cinnabar');
  const [stylusWidth, setStylusWidth] = useState<number>(3);
  const [penOnly, setPenOnly] = useState(false);
  const [draftFontPx, setDraftFontPx] = useState<number>(db.settings.fontSizePx ?? 32);
  const [pageSlices, setPageSlices] = useState<PageSlice[]>([]);
  const [screenIdx, setScreenIdx] = useState(0);
  const topAnchorRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLElement | null>(null);
  const pendingScrollToBottomRef = useRef(false);
  const restoredKeyRef = useRef<string>('');

  useEffect(() => {
    setDraftFontPx(db.settings.fontSizePx ?? 32);
  }, [db.settings.fontSizePx]);

  const chapterIndex = useMemo(() => {
    if (!sutra.chapters.length) return 0;
    const idx = sutra.chapters.findIndex((c) => c.id === chapterId);
    return idx >= 0 ? idx : 0;
  }, [sutra.chapters, chapterId]);

  const chapter = sutra.chapters[chapterIndex];

  const totalPages = useMemo(() => {
    if (!chapter) return 1;
    return Math.max(1, Math.ceil(chapter.paragraphs.length / PAGE_SIZE));
  }, [chapter]);

  // 切换章节、恢复上次阅读页码或定位到特定段落
  useEffect(() => {
    if (!chapter || chapter.paragraphs.length === 0) return;
    const maxPage = Math.max(0, Math.ceil(chapter.paragraphs.length / PAGE_SIZE) - 1);
    if (focusParagraphIndex !== null && focusParagraphIndex !== undefined) {
      const targetPage = Math.min(Math.floor(focusParagraphIndex / PAGE_SIZE), maxPage);
      setPageIndex(targetPage);
      return;
    }
    const restoreKey = `${sutra.id}:${chapter.id}`;
    if (restoredKeyRef.current !== restoreKey) {
      restoredKeyRef.current = restoreKey;
      const targetPage = Math.min(Math.max(0, savedPageIndex ?? 0), maxPage);
      setPageIndex(targetPage);
      if (savedScrollTop && savedScrollTop > 0) {
        setTimeout(() => {
          const mainEl = topAnchorRef.current?.closest('main');
          if (mainEl) mainEl.scrollTop = savedScrollTop;
        }, 80);
      }
    }
  }, [sutra.id, chapter?.id, chapter?.paragraphs.length, focusParagraphIndex, savedPageIndex, savedScrollTop]);

  const isPaginatedMode = (db.settings.readingMode ?? 'paginated') === 'paginated';

  // 精确整行分页测量（翻页模式下确保每页第一行与最后一行 100% 完整，绝不出现半行字）
  useEffect(() => {
    if (!isPaginatedMode || !chapter || chapter.paragraphs.length === 0) return;

    const recalc = () => {
      const vp = viewportRef.current;
      const content = contentRef.current;
      if (!vp || !content) return;
      const vpH = vp.clientHeight;
      if (vpH < 80) return;

      // 暂时移除 transform 测算相对坐标（computeLineAlignedPages 使用 contentEl.getBoundingClientRect() 作基准，本身即不受 transform 影响）
      const slices = computeLineAlignedPages(content, vpH);
      setPageSlices(slices);

      if (pendingScrollToBottomRef.current) {
        pendingScrollToBottomRef.current = false;
        const lastIdx = Math.max(0, slices.length - 1);
        setScreenIdx(lastIdx);
        onSavePosition(sutra.id, chapter.id, pageIndex, slices[lastIdx]?.top ?? 0);
      } else if (focusParagraphIndex !== null && focusParagraphIndex !== undefined) {
        const paraEl = document.getElementById(`para-${focusParagraphIndex}`);
        if (paraEl) {
          const relTop = paraEl.getBoundingClientRect().top - content.getBoundingClientRect().top;
          const hit = slices.findIndex((s) => relTop >= s.top - 10 && relTop < s.bottom);
          setScreenIdx(hit >= 0 ? hit : 0);
        }
      } else if (savedScrollTop && savedScrollTop > 0) {
        // 找到最接近上次保存位置的精确整行页
        let best = 0;
        let bestDiff = Infinity;
        slices.forEach((s, i) => {
          const diff = Math.abs(s.top - savedScrollTop);
          if (diff < bestDiff) {
            bestDiff = diff;
            best = i;
          }
        });
        setScreenIdx(best);
      } else {
        setScreenIdx((cur) => Math.min(cur, Math.max(0, slices.length - 1)));
      }
    };

    const rafId = requestAnimationFrame(() => {
      setTimeout(recalc, 40);
    });

    const vp = viewportRef.current;
    let resizeTimer: number | undefined;
    let ro: ResizeObserver | undefined;
    if (vp && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(recalc, 120);
      });
      ro.observe(vp);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(resizeTimer);
      ro?.disconnect();
    };
  }, [
    isPaginatedMode,
    sutra.id,
    chapter?.id,
    chapter?.paragraphs.length,
    pageIndex,
    stylusMode,
    db.settings.fontSizePx,
    db.settings.showPinyin,
    db.settings.pinyinSize,
    db.settings.charSpacing,
    db.settings.pageMargin,
    db.annotations.length,
    focusParagraphIndex,
  ]);

  // 滚动模式下自动监听滚动并防抖保存精确阅读位置
  useEffect(() => {
    if (isPaginatedMode || !chapter || chapter.paragraphs.length === 0) return;
    const mainEl = topAnchorRef.current?.closest('main');
    if (!mainEl) return;

    let timer: number | undefined;
    const handleScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        onSavePosition(sutra.id, chapter.id, pageIndex, Math.round(mainEl.scrollTop));
      }, 280);
    };
    mainEl.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      mainEl.removeEventListener('scroll', handleScroll);
    };
  }, [isPaginatedMode, sutra.id, chapter?.id, chapter?.paragraphs.length, pageIndex, onSavePosition]);

  // 滚动模式下定位到跳转的段落
  useEffect(() => {
    if (!isPaginatedMode && focusParagraphIndex !== null && focusParagraphIndex !== undefined && chapter) {
      const timer = setTimeout(() => {
        const el = document.getElementById(`para-${focusParagraphIndex}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 140);
      return () => clearTimeout(timer);
    }
  }, [isPaginatedMode, focusParagraphIndex, chapter?.id, pageIndex]);

  const chapterAnnotations = useMemo(() => {
    if (!chapter) return [];
    return db.annotations.filter(
      (a) => a.sutraId === sutra.id && a.chapterId === chapter.id
    );
  }, [db.annotations, sutra.id, chapter]);

  const bookmarkedParagraphs = useMemo(() => {
    const set = new Set<number>();
    if (!chapter) return set;
    for (const bm of db.bookmarks) {
      if (bm.sutraId === sutra.id && bm.chapterId === chapter.id) {
        set.add(bm.paragraphIndex);
      }
    }
    return set;
  }, [db.bookmarks, sutra.id, chapter]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2200);
  };

  const scrollToTop = () => {
    topAnchorRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' });
  };

  const goPage = (nextPage: number, scrollToEnd = false) => {
    const clamped = Math.max(0, Math.min(totalPages - 1, nextPage));
    pendingScrollToBottomRef.current = scrollToEnd;
    setScreenIdx(0);
    setPageIndex(clamped);
    if (chapter) {
      onSavePosition(sutra.id, chapter.id, clamped, 0);
    }
    if (!scrollToEnd && !isPaginatedMode) {
      setTimeout(scrollToTop, 20);
    }
  };

  // 左右点击 / 实体翻页键 精确整行翻页（绝不出现半行字，跨节跨品自动衔接）
  const turnPage = (direction: 'prev' | 'next') => {
    if (!chapter) return;

    if (isPaginatedMode) {
      const totalScreens = Math.max(1, pageSlices.length);
      if (direction === 'next') {
        if (screenIdx < totalScreens - 1) {
          const nextIdx = screenIdx + 1;
          setScreenIdx(nextIdx);
          onSavePosition(sutra.id, chapter.id, pageIndex, pageSlices[nextIdx]?.top ?? 0);
        } else if (pageIndex < totalPages - 1) {
          goPage(pageIndex + 1, false);
        } else if (chapterIndex < sutra.chapters.length - 1) {
          const nextCh = sutra.chapters[chapterIndex + 1];
          setScreenIdx(0);
          onChangeChapter(nextCh.id);
          showToast(`进入：${nextCh.title}`);
        } else {
          showToast('已至本经最后一页');
        }
      } else {
        if (screenIdx > 0) {
          const prevIdx = screenIdx - 1;
          setScreenIdx(prevIdx);
          onSavePosition(sutra.id, chapter.id, pageIndex, pageSlices[prevIdx]?.top ?? 0);
        } else if (pageIndex > 0) {
          goPage(pageIndex - 1, true);
        } else if (chapterIndex > 0) {
          const prevCh = sutra.chapters[chapterIndex - 1];
          setScreenIdx(0);
          onChangeChapter(prevCh.id);
          showToast(`返回：${prevCh.title}`);
        } else {
          showToast('已是第一页');
        }
      }
      return;
    }

    // 滚动模式兜底翻页
    const mainEl = topAnchorRef.current?.closest('main');
    if (!mainEl) return;
    const step = Math.max(200, Math.round(mainEl.clientHeight * 0.86));
    const maxScroll = Math.max(0, mainEl.scrollHeight - mainEl.clientHeight);
    if (direction === 'next') {
      mainEl.scrollTop = Math.min(maxScroll, mainEl.scrollTop + step);
    } else {
      mainEl.scrollTop = Math.max(0, mainEl.scrollTop - step);
    }
  };

  // 支持平板实体翻页键 / 方向键
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        turnPage('next');
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        turnPage('prev');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const settings = db.settings;
  const isNight = settings.theme === 'night' && !settings.einkMode;
  const themeClass = settings.einkMode
    ? 'bg-white text-ink-900'
    : settings.theme === 'eye'
    ? 'reader-theme-eye'
    : settings.theme === 'night'
    ? 'reader-theme-night'
    : '';

  if (loading || !chapter || (chapter.paragraphs.length === 0 && chapter.shardFile)) {
    return (
      <div className={`min-h-full flex flex-col items-center justify-center px-6 py-16 text-center space-y-3 ${themeClass}`}>
        {loadError ? (
          <>
            <p className="font-serif text-sm text-cinnabar-600">{loadError}</p>
            <button
              type="button"
              onClick={onBackToLibrary}
              className="px-4 py-2 rounded-xl bg-cinnabar-500 text-paper-50 text-xs font-serif font-bold"
            >
              返回藏经阁
            </button>
          </>
        ) : (
          <>
            <Loader2 className="w-7 h-7 text-cinnabar-500 animate-spin" />
            <div className="font-serif font-bold text-base">正在恭请《{sutra.title}》全文…</div>
            <p className="text-xs opacity-60">完整经文离线加载中，请稍候片刻</p>
          </>
        )}
      </div>
    );
  }

  const prevChapter = chapterIndex > 0 ? sutra.chapters[chapterIndex - 1] : null;
  const nextChapter =
    chapterIndex < sutra.chapters.length - 1 ? sutra.chapters[chapterIndex + 1] : null;

  const pageStart = pageIndex * PAGE_SIZE;
  const visibleParagraphs = chapter.paragraphs.slice(pageStart, pageStart + PAGE_SIZE);
  const inkPageKey = isPaginatedMode
    ? `${sutra.id}:${chapter.id}:${pageIndex}:s${screenIdx}`
    : `${sutra.id}:${chapter.id}:${pageIndex}`;
  const currentInkStrokes = db.inkPages?.[inkPageKey] || [];
  const fontPx = settings.fontSizePx ?? 32;
  const pageMargin = settings.pageMargin ?? 'narrow';
  const isPaginated = (settings.readingMode ?? 'paginated') === 'paginated';
  const articlePaddingClass =
    pageMargin === 'wide'
      ? 'px-6 sm:px-14 max-w-4xl mx-auto'
      : pageMargin === 'normal'
      ? 'px-4 sm:px-8 max-w-5xl mx-auto'
      : 'px-2 sm:px-3.5 w-full';

  const handleArticleTapCapture = (e: React.MouseEvent<HTMLElement>) => {
    if (!isPaginated || stylusMode) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('button, select, input, textarea, a')) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = (e.clientX - rect.left) / rect.width;
    if (relX < 0.24) {
      e.stopPropagation();
      e.preventDefault();
      turnPage('prev');
    } else if (relX > 0.76) {
      e.stopPropagation();
      e.preventDefault();
      turnPage('next');
    }
  };

  const activeSlice =
    isPaginated && pageSlices.length > 0
      ? pageSlices[Math.min(screenIdx, pageSlices.length - 1)]
      : null;

  return (
    <div
      className={`${
        isPaginated ? 'h-full overflow-hidden' : 'min-h-full'
      } flex flex-col ${themeClass}`}
    >
      <div ref={topAnchorRef} />

      {/* 顶部悬浮阅读工具栏 */}
      <div
        className={`sticky top-0 z-20 px-2.5 sm:px-3.5 py-2 border-b flex items-center justify-between gap-2 ${
          isNight
            ? 'bg-[#1C1B18]/95 border-white/10 text-[#E5DFD2]'
            : settings.einkMode
            ? 'bg-white border-paper-300 text-ink-900'
            : 'bg-paper-50/95 border-paper-300/80 text-ink-900'
        }`}
      >
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={onBackToLibrary}
            className="p-1.5 rounded-xl hover:bg-paper-200/70 shrink-0"
            aria-label="返回藏经阁"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setTocOpen(true)}
            className="text-left min-w-0"
          >
            <div className="font-serif font-bold text-sm truncate flex items-center gap-1">
              {sutra.shortTitle}
              <span className="text-xs font-normal opacity-65">
                ({chapterIndex + 1}/{sutra.chapters.length})
              </span>
            </div>
            <div className="text-[11px] opacity-65 truncate">
              {chapter.title}
              {totalPages > 1 ? ` · 第${pageIndex + 1}/${totalPages}页` : ''}
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* 电容笔手写批注/荧光笔开关 */}
          <button
            type="button"
            onClick={() => setStylusMode((v) => !v)}
            className={`px-2.5 py-1 rounded-xl text-xs font-serif font-bold border flex items-center gap-1 transition-colors ${
              stylusMode
                ? 'bg-cinnabar-500 text-paper-50 border-cinnabar-500'
                : isNight
                ? 'bg-white/10 text-[#DFD9CC] border-white/15'
                : 'bg-paper-100 text-ink-700 border-paper-300'
            }`}
            title="电容笔手写批注 / 荧光划线"
          >
            <PenTool className="w-3.5 h-3.5" />
            笔写
          </button>

          {/* 一键开关拼音 */}
          <button
            type="button"
            onClick={() => onUpdateSettings({ showPinyin: !settings.showPinyin })}
            className={`px-2.5 py-1 rounded-xl text-xs font-serif font-bold border transition-colors ${
              settings.showPinyin
                ? 'bg-cinnabar-500 text-paper-50 border-cinnabar-500'
                : isNight
                ? 'bg-white/10 text-[#DFD9CC] border-white/15'
                : 'bg-paper-100 text-ink-700 border-paper-300'
            }`}
            title="开启/关闭拼音注音"
          >
            拼音
          </button>

          {/* 字号与排版设置 */}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className={`px-2.5 py-1 rounded-xl text-xs font-serif font-bold border ${
              isNight ? 'border-white/15 bg-white/5' : 'border-paper-300/80 bg-paper-100/70'
            }`}
            title="调节字号、字距与边距"
          >
            Aa
          </button>

          {/* 目录 */}
          <button
            type="button"
            onClick={() => setTocOpen(true)}
            className={`p-1.5 rounded-xl border ${
              isNight ? 'border-white/15 bg-white/5' : 'border-paper-300/80 bg-paper-100/70'
            }`}
            title="经文目录"
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 电容笔手写批注工具栏（开启笔写模式后常驻顶部） */}
      {stylusMode && (
        <div
          className={`sticky top-[52px] z-20 px-2.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 ${
            isNight
              ? 'bg-[#262420] border-white/10 text-[#E5DFD2]'
              : settings.einkMode
              ? 'bg-white border-paper-300 text-ink-900'
              : 'bg-paper-100 border-paper-300 text-ink-900'
          }`}
        >
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setStylusTool('highlighter')}
              className={`px-2 py-1 rounded-lg text-xs font-medium border flex items-center gap-1 ${
                stylusTool === 'highlighter'
                  ? 'bg-cinnabar-500 text-paper-50 border-cinnabar-500'
                  : 'bg-white text-ink-700 border-paper-300'
              }`}
            >
              <Highlighter className="w-3.5 h-3.5" />
              荧光笔
            </button>
            <button
              type="button"
              onClick={() => setStylusTool('pen')}
              className={`px-2 py-1 rounded-lg text-xs font-medium border flex items-center gap-1 ${
                stylusTool === 'pen'
                  ? 'bg-cinnabar-500 text-paper-50 border-cinnabar-500'
                  : 'bg-white text-ink-700 border-paper-300'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              批注笔
            </button>
            <button
              type="button"
              onClick={() => setStylusTool('eraser')}
              className={`px-2 py-1 rounded-lg text-xs font-medium border flex items-center gap-1 ${
                stylusTool === 'eraser'
                  ? 'bg-cinnabar-500 text-paper-50 border-cinnabar-500'
                  : 'bg-white text-ink-700 border-paper-300'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              橡皮
            </button>
          </div>

          {/* 颜色选择 */}
          {stylusTool !== 'eraser' && (
            <div className="flex items-center gap-1.5">
              {(
                [
                  { k: 'cinnabar', cls: 'bg-cinnabar-500', label: '朱砂' },
                  { k: 'gold', cls: 'bg-gold-500', label: '泥金' },
                  { k: 'indigo', cls: 'bg-indigo-500', label: '靛青' },
                  { k: 'jade', cls: 'bg-jade-500', label: '竹青' },
                  { k: 'ink', cls: 'bg-ink-900', label: '墨黑' },
                ] as Array<{ k: HighlightColor | 'ink'; cls: string; label: string }>
              ).map((c) => (
                <button
                  key={c.k}
                  type="button"
                  title={c.label}
                  onClick={() => setStylusColor(c.k)}
                  className={`w-5 h-5 rounded-full ${c.cls} border-2 ${
                    stylusColor === c.k ? 'border-cinnabar-600 scale-110 ring-1 ring-ink-900' : 'border-white'
                  }`}
                />
              ))}

              {/* 粗细 */}
              <div className="flex items-center gap-1 ml-1">
                {[2, 3, 5].map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setStylusWidth(w)}
                    className={`px-1.5 py-0.5 rounded text-[11px] border ${
                      stylusWidth === w
                        ? 'bg-ink-900 text-white border-ink-900'
                        : 'bg-white text-ink-700 border-paper-300'
                    }`}
                  >
                    {w === 2 ? '细' : w === 3 ? '中' : '粗'}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPenOnly((v) => !v)}
              className={`px-2 py-1 rounded-lg text-[11px] border ${
                penOnly
                  ? 'bg-indigo-500 text-white border-indigo-500'
                  : 'bg-white text-ink-700 border-paper-300'
              }`}
              title="开启后仅电磁笔可写，手指仍可上下滑动"
            >
              {penOnly ? '仅笔写(防误触)' : '笔/指皆可写'}
            </button>
            <button
              type="button"
              disabled={currentInkStrokes.length === 0}
              onClick={() =>
                onSaveInkPage(inkPageKey, currentInkStrokes.slice(0, -1))
              }
              className="p-1.5 rounded-lg bg-white border border-paper-300 text-ink-700 disabled:opacity-35"
              title="撤销上一笔"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={currentInkStrokes.length === 0}
              onClick={() => {
                onSaveInkPage(inkPageKey, []);
                showToast('已清空本页手写笔迹');
              }}
              className="p-1.5 rounded-lg bg-white border border-paper-300 text-cinnabar-600 disabled:opacity-35"
              title="清空本页笔迹"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 轻提示栏 */}
      <div
        className={`px-3 py-1 text-[11px] flex items-center justify-between border-b ${
          isNight
            ? 'bg-white/5 border-white/5 text-[#A8A090]'
            : 'bg-paper-200/45 border-paper-200 text-ink-500'
        }`}
      >
        <span>
          {stylusMode
            ? '手写模式：可用电容笔直接荧光划线或手写批注（自动保存）'
            : isPaginated
            ? '点击屏幕左侧上一页 · 点击右侧下一页 · 点击中间经文划线记笔记'
            : '上下滚动模式：轻点经文划线写笔记，点右上「笔写」手写批注'}
        </span>
        <span className="text-cinnabar-600 font-medium shrink-0 ml-2">
          {currentInkStrokes.length > 0 ? `笔迹 ${currentInkStrokes.length} 笔` : ''}
          {currentInkStrokes.length > 0 && chapterAnnotations.length > 0 ? ' · ' : ''}
          {chapterAnnotations.length > 0 ? `标注 ${chapterAnnotations.length} 处` : ''}
        </span>
      </div>

      {/* 经文正文区（翻页模式下按精确整行切片裁剪，绝无半行字） */}
      <div
        ref={viewportRef}
        onClickCapture={handleArticleTapCapture}
        className={
          isPaginated
            ? 'relative flex-1 overflow-hidden flex flex-col justify-start'
            : 'relative flex-1'
        }
      >
        {/* 翻页模式下画布仅覆盖当前 1 屏视口，体积小 6 倍、零回流、极速跟手 */}
        {isPaginated && (
          <StylusCanvas
            key={inkPageKey}
            strokes={currentInkStrokes}
            enabled={stylusMode}
            tool={stylusTool}
            color={stylusColor}
            strokeWidth={stylusWidth}
            penOnly={penOnly}
            isNight={isNight}
            isEink={settings.einkMode}
            onChangeStrokes={(next) => onSaveInkPage(inkPageKey, next)}
          />
        )}
        <div
          style={
            isPaginated && activeSlice
              ? {
                  height: `${activeSlice.clipHeight}px`,
                  overflow: 'hidden',
                  position: 'relative',
                }
              : undefined
          }
        >
          <article
            ref={contentRef}
            style={
              isPaginated && activeSlice
                ? { transform: `translateY(-${activeSlice.top}px)` }
                : undefined
            }
            className={`relative pt-3 pb-8 space-y-3 ${articlePaddingClass}`}
          >
            {!isPaginated && (
              <StylusCanvas
                key={inkPageKey}
                strokes={currentInkStrokes}
                enabled={stylusMode}
                tool={stylusTool}
                color={stylusColor}
                strokeWidth={stylusWidth}
                penOnly={penOnly}
                isNight={isNight}
                isEink={settings.einkMode}
                onChangeStrokes={(next) => onSaveInkPage(inkPageKey, next)}
              />
            )}
            <header
              data-page-block="header"
              className="text-center space-y-1.5 pb-3 border-b border-paper-300/60"
            >
          <div className="text-xs text-cinnabar-600 font-serif tracking-widest">
            《{sutra.title}》 · {sutra.translator}
          </div>
          <h1 className="font-serif font-bold text-xl leading-snug">{chapter.title}</h1>
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-1 text-xs opacity-75">
              <span>
                本品共 {chapter.paragraphs.length} 段 · 第 {pageIndex + 1} / {totalPages} 页
              </span>
            </div>
          )}
        </header>

        <div className="space-y-3">
          {visibleParagraphs.map((para, localIdx) => {
            const absIdx = pageStart + localIdx;
            const paraAnns = chapterAnnotations.filter((a) => a.paragraphIndex === absIdx);
            return (
              <SutraParagraph
                key={`${chapter.id}-${absIdx}`}
                text={para}
                paragraphIndex={absIdx}
                annotations={paraAnns}
                isBookmarked={bookmarkedParagraphs.has(absIdx)}
                settings={settings}
                isHighlightedTarget={focusParagraphIndex === absIdx}
                onSelectParagraph={(pIdx, start, end) =>
                  setDraftTarget({
                    sutraId: sutra.id,
                    sutraTitle: sutra.title,
                    chapterId: chapter.id,
                    chapterTitle: chapter.title,
                    paragraphIndex: pIdx,
                    paragraphText: para,
                    initialStart: start,
                    initialEnd: end,
                  })
                }
                onClickAnnotation={(ann) =>
                  setDraftTarget({
                    sutraId: sutra.id,
                    sutraTitle: sutra.title,
                    chapterId: chapter.id,
                    chapterTitle: chapter.title,
                    paragraphIndex: ann.paragraphIndex,
                    paragraphText: para,
                    initialStart: ann.startOffset,
                    initialEnd: ann.endOffset,
                    existing: ann,
                  })
                }
                onToggleBookmark={(pIdx) => {
                  const already = bookmarkedParagraphs.has(pIdx);
                  onToggleBookmark(sutra.id, chapter.id, pIdx, para.slice(0, 36));
                  showToast(already ? '已取消书签' : '已添加书签');
                }}
              />
            );
          })}
        </div>

        {/* 长品分页导航（适配墨水屏无残影翻页） */}
        {totalPages > 1 && (
          <div className="pt-4 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={pageIndex === 0}
              onClick={() => goPage(pageIndex - 1)}
              className={`px-3.5 py-2.5 rounded-2xl text-xs font-serif font-bold border flex items-center gap-1 ${
                pageIndex > 0
                  ? isNight
                    ? 'bg-white/10 border-white/15 text-[#E5DFD2]'
                    : 'bg-paper-50 border-paper-300 text-ink-800'
                  : 'opacity-40 cursor-not-allowed border-paper-200'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              上一页
            </button>

            <select
              value={pageIndex}
              onChange={(e) => goPage(Number(e.target.value))}
              className={`px-3 py-2 rounded-xl text-xs font-medium border ${
                isNight
                  ? 'bg-[#2A2824] border-white/15 text-[#E5DFD2]'
                  : 'bg-paper-50 border-paper-300 text-ink-800'
              }`}
            >
              {Array.from({ length: totalPages }, (_, i) => (
                <option key={i} value={i}>
                  第 {i + 1} / {totalPages} 页
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={pageIndex >= totalPages - 1}
              onClick={() => goPage(pageIndex + 1)}
              className={`px-3.5 py-2.5 rounded-2xl text-xs font-serif font-bold border flex items-center gap-1 ${
                pageIndex < totalPages - 1
                  ? isNight
                    ? 'bg-white/10 border-white/15 text-[#E5DFD2]'
                    : 'bg-paper-50 border-paper-300 text-ink-800'
                  : 'opacity-40 cursor-not-allowed border-paper-200'
              }`}
            >
              下一页
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 章节导航与诵读回向打卡 */}
        <div data-page-block="footer" className="pt-5 mt-5 border-t border-paper-300/70 space-y-3">
          {sutra.chapters.length > 1 && (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!prevChapter}
                onClick={() => {
                  if (prevChapter) {
                    onChangeChapter(prevChapter.id);
                    setTimeout(scrollToTop, 20);
                  }
                }}
                className={`py-2.5 px-3 rounded-2xl text-xs font-serif font-bold border flex items-center justify-center gap-1 ${
                  prevChapter
                    ? isNight
                      ? 'bg-white/10 border-white/15 text-[#E5DFD2]'
                      : 'bg-paper-50 border-paper-300 text-ink-800'
                    : 'opacity-40 cursor-not-allowed border-paper-200'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
                上一{sutra.id === 'lengyan' ? '卷' : '品'}
              </button>
              <button
                type="button"
                disabled={!nextChapter}
                onClick={() => {
                  if (nextChapter) {
                    onChangeChapter(nextChapter.id);
                    setTimeout(scrollToTop, 20);
                  }
                }}
                className={`py-2.5 px-3 rounded-2xl text-xs font-serif font-bold border flex items-center justify-center gap-1 ${
                  nextChapter
                    ? isNight
                      ? 'bg-white/10 border-white/15 text-[#E5DFD2]'
                      : 'bg-paper-50 border-paper-300 text-ink-800'
                    : 'opacity-40 cursor-not-allowed border-paper-200'
                }`}
              >
                下一{sutra.id === 'lengyan' ? '卷' : '品'}
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setDedicateOpen(true)}
            className="w-full py-3 rounded-2xl bg-cinnabar-500 text-paper-50 font-serif font-bold text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.99]"
          >
            <CheckCircle2 className="w-4 h-4" />
            诵读圆满 · 功德回向打卡（已诵 {db.progress[sutra.id]?.completedCount || 0} 遍）
          </button>
        </div>
          </article>
        </div>
      </div>

      {/* 翻页模式常驻底栏：随时一键上一页 / 下一页，无需下拉到底 */}
      {isPaginated && (
        <div
          className={`shrink-0 z-20 px-3 py-1.5 border-t flex items-center justify-between gap-2 ${
            isNight
              ? 'bg-[#1C1B18]/95 border-white/10 text-[#E5DFD2]'
              : settings.einkMode
              ? 'bg-white border-paper-300 text-ink-900'
              : 'bg-paper-50/95 border-paper-300/80 text-ink-900'
          }`}
        >
          <button
            type="button"
            onClick={() => turnPage('prev')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-serif font-bold border flex items-center gap-1 ${
              isNight
                ? 'bg-white/10 border-white/15 text-[#E5DFD2]'
                : 'bg-paper-100 border-paper-300 text-ink-800'
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
            上一页
          </button>

          <div className="text-[11px] opacity-70 font-medium text-center truncate">
            {totalPages > 1
              ? `第 ${pageIndex + 1}/${totalPages} 节 · 第 ${Math.min(screenIdx + 1, Math.max(1, pageSlices.length))}/${Math.max(1, pageSlices.length)} 页`
              : `第 ${Math.min(screenIdx + 1, Math.max(1, pageSlices.length))} / ${Math.max(1, pageSlices.length)} 页`}
          </div>

          <button
            type="button"
            onClick={() => turnPage('next')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-serif font-bold border flex items-center gap-1 ${
              isNight
                ? 'bg-white/10 border-white/15 text-[#E5DFD2]'
                : 'bg-paper-100 border-paper-300 text-ink-800'
            }`}
          >
            下一页
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Toast 轻提示 */}
      {toastMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-ink-900/90 text-paper-50 text-xs font-medium shadow-lg">
          {toastMsg}
        </div>
      )}

      {/* 划线与笔记底部抽屉（内置 DeepSeek 义理解析） */}
      <AnnotationSheet
        target={draftTarget}
        settings={settings}
        onUpdateSettings={onUpdateSettings}
        onClose={() => setDraftTarget(null)}
        onSave={(payload) => {
          onSaveAnnotation(payload);
          showToast(payload.id ? '标注已更新' : '已保存划线与笔记');
        }}
        onDelete={(id) => {
          onDeleteAnnotation(id);
          showToast('已删除划线');
        }}
      />

      {/* 目录弹窗 */}
      {tocOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45"
          onClick={() => setTocOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-paper-50 text-ink-900 rounded-t-3xl border-t-2 border-paper-300 px-5 pt-4 pb-6 max-h-[78vh] flex flex-col"
            style={{ paddingBottom: 'max(1.5rem, var(--safe-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-paper-200">
              <div className="flex items-center gap-2">
                <BookMarked className="w-4 h-4 text-cinnabar-600" />
                <h3 className="font-serif font-bold text-base">
                  《{sutra.title}》目录（共 {sutra.chapters.length} {sutra.id === 'lengyan' ? '卷' : '品'}）
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTocOpen(false)}
                className="p-1.5 rounded-full text-ink-400 hover:bg-paper-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto no-scrollbar py-2 space-y-1.5">
              {sutra.chapters.map((ch, idx) => {
                const active = ch.id === chapter.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      onChangeChapter(ch.id);
                      setTocOpen(false);
                      setTimeout(scrollToTop, 20);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-2xl border transition-colors flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-cinnabar-50 border-cinnabar-500 text-cinnabar-700 font-serif font-bold'
                        : 'bg-white border-paper-200 text-ink-800 hover:border-paper-300'
                    }`}
                  >
                    <span className="text-sm truncate">
                      {idx + 1}. {ch.title}
                    </span>
                    <span className="text-[11px] text-ink-400 shrink-0 font-normal">
                      {ch.paragraphCount ?? ch.paragraphs.length} 段
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 阅读排版设置弹窗 */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-paper-50 text-ink-900 rounded-t-3xl border-t-2 border-paper-300 px-5 pt-4 pb-6 space-y-4"
            style={{ paddingBottom: 'max(1.5rem, var(--safe-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-bold text-base">阅读与注音设置</h3>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="p-1.5 rounded-full text-ink-400 hover:bg-paper-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 翻页方式切换 */}
            <div className="flex items-center justify-between py-2 border-b border-paper-200">
              <div>
                <div className="text-sm font-medium text-ink-900">翻页方式</div>
                <div className="text-xs text-ink-400">点击左右两侧即可翻页，更适合平板与墨水屏</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ readingMode: 'paginated' })}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border ${
                    isPaginated
                      ? 'bg-cinnabar-500 text-paper-50 border-cinnabar-500'
                      : 'bg-white text-ink-700 border-paper-300'
                  }`}
                >
                  点击翻页
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ readingMode: 'scroll' })}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border ${
                    !isPaginated
                      ? 'bg-cinnabar-500 text-paper-50 border-cinnabar-500'
                      : 'bg-white text-ink-700 border-paper-300'
                  }`}
                >
                  上下滚动
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-paper-200">
              <div>
                <div className="text-sm font-medium text-ink-900">显示佛经拼音注音</div>
                <div className="text-xs text-ink-400">已内置南无、般若、伽蓝等专有读音校对</div>
              </div>
              <button
                type="button"
                onClick={() => onUpdateSettings({ showPinyin: !settings.showPinyin })}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${
                  settings.showPinyin
                    ? 'bg-cinnabar-500 text-paper-50'
                    : 'bg-paper-200 text-ink-600'
                }`}
              >
                {settings.showPinyin ? '已开启' : '已关闭'}
              </button>
            </div>

            {/* 精细经文字号调节（16px ~ 42px，拖动松手后应用，彻底防卡顿闪退） */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-ink-500">经文字号（默认 32px）</span>
                <span className="text-sm font-serif font-bold text-cinnabar-600">{draftFontPx} px</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[24, 28, 32, 36].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setDraftFontPx(preset);
                      onUpdateSettings({ fontSizePx: preset });
                    }}
                    className={`py-1.5 rounded-xl text-xs font-medium border ${
                      fontPx === preset
                        ? 'bg-cinnabar-50 text-cinnabar-700 border-cinnabar-500 font-bold'
                        : 'bg-white text-ink-700 border-paper-300'
                    }`}
                  >
                    {preset}px{preset === 32 ? '·默认' : ''}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.max(16, fontPx - 2);
                    setDraftFontPx(next);
                    onUpdateSettings({ fontSizePx: next });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white border border-paper-300 text-ink-800 flex items-center gap-0.5 text-xs font-bold"
                >
                  <Minus className="w-3.5 h-3.5" />A
                </button>
                <input
                  type="range"
                  min={16}
                  max={42}
                  step={1}
                  value={draftFontPx}
                  onChange={(e) => setDraftFontPx(Number(e.target.value))}
                  onPointerUp={() => onUpdateSettings({ fontSizePx: draftFontPx })}
                  onTouchEnd={() => onUpdateSettings({ fontSizePx: draftFontPx })}
                  onMouseUp={() => onUpdateSettings({ fontSizePx: draftFontPx })}
                  className="flex-1 accent-[#B83B2B]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.min(42, fontPx + 2);
                    setDraftFontPx(next);
                    onUpdateSettings({ fontSizePx: next });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white border border-paper-300 text-ink-800 flex items-center gap-0.5 text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" />A
                </button>
              </div>
            </div>

            {/* 字距与左右边距 */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-ink-500">字距疏密</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { key: 'tight', label: '紧凑' },
                      { key: 'normal', label: '适中' },
                      { key: 'wide', label: '舒展' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onUpdateSettings({ charSpacing: item.key })}
                      className={`py-1.5 rounded-xl text-xs font-medium border ${
                        (settings.charSpacing ?? 'tight') === item.key
                          ? 'bg-cinnabar-50 text-cinnabar-700 border-cinnabar-500 font-bold'
                          : 'bg-white text-ink-700 border-paper-300'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-ink-500">左右边距</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { key: 'narrow', label: '窄' },
                      { key: 'normal', label: '适中' },
                      { key: 'wide', label: '宽' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onUpdateSettings({ pageMargin: item.key })}
                      className={`py-1.5 rounded-xl text-xs font-medium border ${
                        (settings.pageMargin ?? 'narrow') === item.key
                          ? 'bg-cinnabar-50 text-cinnabar-700 border-cinnabar-500 font-bold'
                          : 'bg-white text-ink-700 border-paper-300'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {settings.showPinyin && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-ink-500">拼音字号</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['sm', 'md', 'lg'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => onUpdateSettings({ pinyinSize: sz })}
                      className={`py-2 rounded-xl text-xs font-medium border ${
                        settings.pinyinSize === sz
                          ? 'bg-cinnabar-50 text-cinnabar-700 border-cinnabar-500 font-bold'
                          : 'bg-white text-ink-700 border-paper-300'
                      }`}
                    >
                      {sz === 'sm' ? '精巧' : sz === 'md' ? '适中' : '放大'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-ink-500">纸张主题</div>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { key: 'paper', label: '宣纸' },
                    { key: 'eye', label: '护眼' },
                    { key: 'night', label: '夜间' },
                    { key: 'eink', label: '墨水屏' },
                  ] as Array<{ key: ReaderTheme; label: string }>
                ).map((item) => {
                  const active =
                    item.key === 'eink'
                      ? settings.einkMode
                      : !settings.einkMode && settings.theme === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        if (item.key === 'eink') {
                          onUpdateSettings({ einkMode: true, theme: 'eink' });
                        } else {
                          onUpdateSettings({ einkMode: false, theme: item.key });
                        }
                      }}
                      className={`py-2 rounded-xl text-xs font-medium border ${
                        active
                          ? 'bg-cinnabar-50 text-cinnabar-700 border-cinnabar-500 font-bold'
                          : 'bg-white text-ink-700 border-paper-300'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 诵读回向打卡弹窗 */}
      {dedicateOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45"
          onClick={() => setDedicateOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-paper-50 text-ink-900 rounded-t-3xl border-t-2 border-paper-300 px-5 pt-4 pb-6 space-y-4"
            style={{ paddingBottom: 'max(1.5rem, var(--safe-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cinnabar-600" />
                <h3 className="font-serif font-bold text-base">功德回向</h3>
              </div>
              <button
                type="button"
                onClick={() => setDedicateOpen(false)}
                className="p-1.5 rounded-full text-ink-400 hover:bg-paper-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {DEDICATION_TEMPLATES.map((tpl, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setDedicationText(tpl)}
                  className={`text-xs px-2.5 py-1 rounded-xl border ${
                    dedicationText === tpl
                      ? 'bg-cinnabar-50 border-cinnabar-500 text-cinnabar-700 font-medium'
                      : 'bg-white border-paper-300 text-ink-600'
                  }`}
                >
                  回向偈 {i + 1}
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={dedicationText}
              onChange={(e) => setDedicationText(e.target.value)}
              className="w-full rounded-2xl bg-white border border-paper-300 p-3 text-sm font-serif leading-relaxed text-ink-900 focus:outline-none focus:border-cinnabar-500"
            />

            <button
              type="button"
              onClick={() => {
                onCompleteChant(sutra, dedicationText.trim());
                setDedicateOpen(false);
                showToast(`已记录《${sutra.shortTitle}》诵读一遍，随喜功德`);
              }}
              className="w-full py-3 rounded-2xl bg-cinnabar-500 text-paper-50 font-serif font-bold text-sm shadow-sm"
            >
              至诚回向 · 完成本次诵读
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
