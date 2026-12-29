import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Library, NotebookPen, Settings } from 'lucide-react';
import {
  AppDatabase,
  HighlightColor,
  HighlightStyle,
  InkStroke,
  ReaderSettings,
  Sutra,
  SutraChapter,
} from './types';
import { BUILTIN_SUTRAS } from './data/sutras';
import { formatDateKey, generateId, loadDatabase, saveDatabase } from './utils/storage';
import { loadChapterParagraphs, loadSutraChapters } from './utils/sutraLoader';
import { LibraryPage } from './pages/LibraryPage';
import { ReaderPage } from './pages/ReaderPage';
import { NotesPage } from './pages/NotesPage';
import { SettingsPage } from './pages/SettingsPage';

type TabKey = 'library' | 'reader' | 'notes' | 'settings';

export default function App() {
  const [db, setDb] = useState<AppDatabase>(() => loadDatabase());
  const [tab, setTab] = useState<TabKey>('library');
  const [loadedChapters, setLoadedChapters] = useState<Record<string, SutraChapter[]>>({});
  const [loadingSutraId, setLoadingSutraId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeSutraId, setActiveSutraId] = useState<string>(() => {
    const initialDb = loadDatabase();
    const latest = Object.values(initialDb.progress).sort(
      (a, b) => b.lastReadAt - a.lastReadAt
    )[0];
    return latest?.sutraId || BUILTIN_SUTRAS[0].id;
  });
  const [activeChapterId, setActiveChapterId] = useState<string>(() => {
    const initialDb = loadDatabase();
    const latest = Object.values(initialDb.progress).sort(
      (a, b) => b.lastReadAt - a.lastReadAt
    )[0];
    return latest?.chapterId || `${BUILTIN_SUTRAS[0].id}-1`;
  });
  const [focusParagraph, setFocusParagraph] = useState<number | null>(null);

  // 防抖写入 localStorage，避免高频交互卡顿；页面隐藏或关闭前立即落盘
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveDatabase(db);
    }, 300);
    const flush = () => saveDatabase(db);
    window.addEventListener('pagehide', flush);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', flush);
    };
  }, [db]);

  const allSutras = useMemo<Sutra[]>(
    () => [
      ...db.customSutras,
      ...BUILTIN_SUTRAS.map((s) => ({
        ...s,
        chapters: loadedChapters[s.id] || s.chapters,
      })),
    ],
    [db.customSutras, loadedChapters]
  );

  const activeSutra = useMemo(
    () => allSutras.find((s) => s.id === activeSutraId) || allSutras[0],
    [allSutras, activeSutraId]
  );

  const ensureSutraLoaded = useCallback(
    async (sutraId: string): Promise<SutraChapter[]> => {
      const custom = db.customSutras.find((s) => s.id === sutraId);
      if (custom) return custom.chapters;
      if (loadedChapters[sutraId]?.length) return loadedChapters[sutraId];

      setLoadingSutraId(sutraId);
      setLoadError(null);
      try {
        const chapters = await loadSutraChapters(sutraId);
        setLoadedChapters((prev) => ({ ...prev, [sutraId]: chapters }));
        return chapters;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '加载经文失败';
        setLoadError(msg);
        return [];
      } finally {
        setLoadingSutraId((cur) => (cur === sutraId ? null : cur));
      }
    },
    [db.customSutras, loadedChapters]
  );

  // 进入阅读页或切换分卷章节时自动确保正文已加载
  useEffect(() => {
    if (tab !== 'reader' || !activeSutra) return;
    if (activeSutra.chapters.length === 0) {
      ensureSutraLoaded(activeSutra.id).then((chaps) => {
        if (chaps.length > 0 && !chaps.some((c) => c.id === activeChapterId)) {
          setActiveChapterId(chaps[0].id);
        }
      });
      return;
    }
    const targetChap =
      activeSutra.chapters.find((c) => c.id === activeChapterId) ||
      activeSutra.chapters[0];
    if (targetChap && targetChap.paragraphs.length === 0 && targetChap.shardFile) {
      setLoadingSutraId(activeSutra.id);
      setLoadError(null);
      loadChapterParagraphs(activeSutra.id, targetChap)
        .then((filled) => {
          setLoadedChapters((prev) => {
            const list = prev[activeSutra.id] || activeSutra.chapters;
            return {
              ...prev,
              [activeSutra.id]: list.map((c) => (c.id === filled.id ? filled : c)),
            };
          });
        })
        .catch((err) => {
          setLoadError(err instanceof Error ? err.message : '加载经卷失败');
        })
        .finally(() => {
          setLoadingSutraId((cur) => (cur === activeSutra.id ? null : cur));
        });
    }
  }, [tab, activeSutra, activeChapterId, ensureSutraLoaded]);

  const updateProgress = useCallback(
    (
      sutraId: string,
      chapterId: string,
      paragraphIndex = 0,
      pageIndex?: number,
      scrollTop?: number
    ) => {
      setDb((prev) => {
        const existing = prev.progress[sutraId];
        const sameChapter = existing?.chapterId === chapterId;
        return {
          ...prev,
          progress: {
            ...prev.progress,
            [sutraId]: {
              sutraId,
              chapterId,
              paragraphIndex,
              pageIndex: pageIndex !== undefined ? pageIndex : sameChapter ? existing?.pageIndex ?? 0 : 0,
              scrollTop: scrollTop !== undefined ? scrollTop : sameChapter ? existing?.scrollTop ?? 0 : 0,
              completedCount: existing?.completedCount || 0,
              lastReadAt: Date.now(),
            },
          },
        };
      });
    },
    []
  );

  const handleSavePosition = useCallback(
    (sutraId: string, chapterId: string, pageIndex: number, scrollTop: number) => {
      updateProgress(sutraId, chapterId, pageIndex * 12, pageIndex, scrollTop);
    },
    [updateProgress]
  );

  const handleOpenSutra = async (
    sutraId: string,
    chapterId?: string,
    paragraphIndex?: number
  ) => {
    setActiveSutraId(sutraId);
    setFocusParagraph(paragraphIndex ?? null);
    setTab('reader');

    const chapters = await ensureSutraLoaded(sutraId);
    const targetChapterId =
      chapters.find((c) => c.id === chapterId)?.id ||
      chapters[0]?.id ||
      chapterId ||
      `${sutraId}-1`;

    setActiveChapterId(targetChapterId);
    updateProgress(sutraId, targetChapterId, paragraphIndex ?? 0);
  };

  const handleChangeChapter = (chapterId: string) => {
    setActiveChapterId(chapterId);
    setFocusParagraph(null);
    updateProgress(activeSutra.id, chapterId, 0, 0, 0);
  };

  const handleUpdateSettings = (patch: Partial<ReaderSettings>) => {
    setDb((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
      },
    }));
  };

  const handleSaveAnnotation = (payload: {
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
  }) => {
    const now = Date.now();
    setDb((prev) => {
      if (payload.id) {
        return {
          ...prev,
          annotations: prev.annotations.map((ann) =>
            ann.id === payload.id
              ? {
                  ...ann,
                  startOffset: payload.startOffset,
                  endOffset: payload.endOffset,
                  quote: payload.quote,
                  color: payload.color,
                  style: payload.style,
                  note: payload.note,
                  updatedAt: now,
                }
              : ann
          ),
        };
      }
      return {
        ...prev,
        annotations: [
          {
            id: generateId('ann'),
            sutraId: payload.sutraId,
            chapterId: payload.chapterId,
            paragraphIndex: payload.paragraphIndex,
            startOffset: payload.startOffset,
            endOffset: payload.endOffset,
            quote: payload.quote,
            color: payload.color,
            style: payload.style,
            note: payload.note,
            createdAt: now,
            updatedAt: now,
          },
          ...prev.annotations,
        ],
      };
    });
  };

  const handleDeleteAnnotation = (id: string) => {
    setDb((prev) => ({
      ...prev,
      annotations: prev.annotations.filter((a) => a.id !== id),
    }));
  };

  const handleToggleBookmark = (
    sutraId: string,
    chapterId: string,
    paragraphIndex: number,
    snippet: string
  ) => {
    setDb((prev) => {
      const existing = prev.bookmarks.find(
        (b) =>
          b.sutraId === sutraId &&
          b.chapterId === chapterId &&
          b.paragraphIndex === paragraphIndex
      );
      if (existing) {
        return {
          ...prev,
          bookmarks: prev.bookmarks.filter((b) => b.id !== existing.id),
        };
      }
      return {
        ...prev,
        bookmarks: [
          {
            id: generateId('bm'),
            sutraId,
            chapterId,
            paragraphIndex,
            snippet,
            createdAt: Date.now(),
          },
          ...prev.bookmarks,
        ],
      };
    });
  };

  const handleDeleteBookmark = (id: string) => {
    setDb((prev) => ({
      ...prev,
      bookmarks: prev.bookmarks.filter((b) => b.id !== id),
    }));
  };

  const handleCompleteChant = (sutra: Sutra, dedication: string) => {
    const now = Date.now();
    setDb((prev) => ({
      ...prev,
      progress: {
        ...prev.progress,
        [sutra.id]: {
          sutraId: sutra.id,
          chapterId: activeChapterId,
          paragraphIndex: 0,
          completedCount: (prev.progress[sutra.id]?.completedCount || 0) + 1,
          lastReadAt: now,
        },
      },
      chantLogs: [
        {
          id: generateId('chant'),
          date: formatDateKey(),
          sutraId: sutra.id,
          sutraTitle: sutra.title,
          dedication,
          timestamp: now,
        },
        ...prev.chantLogs,
      ],
    }));
  };

  const handleSaveInkPage = useCallback((pageKey: string, strokes: InkStroke[]) => {
    setDb((prev) => {
      const nextInk = { ...(prev.inkPages || {}) };
      if (strokes.length === 0) {
        delete nextInk[pageKey];
      } else {
        nextInk[pageKey] = strokes;
      }
      return {
        ...prev,
        inkPages: nextInk,
      };
    });
  }, []);

  const handleAddCustomSutra = (sutra: Sutra) => {
    setDb((prev) => ({
      ...prev,
      customSutras: [sutra, ...prev.customSutras],
    }));
  };

  const handleDeleteCustomSutra = (id: string) => {
    setDb((prev) => ({
      ...prev,
      customSutras: prev.customSutras.filter((s) => s.id !== id),
    }));
  };

  const usePhoneFrame = db.settings.desktopPhoneFrame;
  const isEink = db.settings.einkMode;
  const isReaderPaginated =
    tab === 'reader' && (db.settings.readingMode ?? 'paginated') === 'paginated';

  const navItems: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: 'library', label: '藏经', icon: <Library className="w-6 h-6" /> },
    { key: 'reader', label: '诵读', icon: <BookOpen className="w-6 h-6" /> },
    { key: 'notes', label: '笔记', icon: <NotebookPen className="w-6 h-6" /> },
    { key: 'settings', label: '设置', icon: <Settings className="w-6 h-6" /> },
  ];

  return (
    <div
      className={`h-full w-full flex justify-center overflow-hidden ${
        isEink ? 'eink-mode bg-white' : ''
      } ${usePhoneFrame ? 'sm:py-6 sm:px-4' : ''}`}
    >
      <div
        className={`relative w-full paper-texture flex flex-col overflow-hidden ${
          usePhoneFrame
            ? 'max-w-[430px] h-full sm:h-[850px] sm:rounded-[2.2rem] sm:border-[6px] sm:border-[#2B2824] sm:shadow-2xl'
            : 'h-full'
        }`}
        style={{ paddingTop: 'var(--safe-top)' }}
      >
        <main
          className={`flex-1 no-scrollbar ${
            isReaderPaginated ? 'overflow-hidden flex flex-col' : 'overflow-y-auto'
          }`}
        >
          <div
            className={
              usePhoneFrame
                ? isReaderPaginated
                  ? 'h-full flex flex-col'
                  : 'min-h-full'
                : tab === 'reader'
                ? isReaderPaginated
                  ? 'w-full h-full flex flex-col'
                  : 'w-full min-h-full'
                : 'w-full max-w-4xl mx-auto md:px-3 min-h-full'
            }
          >
            {tab === 'library' && (
              <LibraryPage
                db={db}
                sutras={allSutras}
                onOpenSutra={handleOpenSutra}
                onToggleEink={() =>
                  handleUpdateSettings({
                    einkMode: !db.settings.einkMode,
                    theme: !db.settings.einkMode ? 'eink' : 'paper',
                  })
                }
              />
            )}

            {tab === 'reader' && activeSutra && (
              <ReaderPage
                db={db}
                sutra={activeSutra}
                chapterId={activeChapterId}
                loading={loadingSutraId === activeSutra.id}
                loadError={loadError}
                focusParagraphIndex={focusParagraph}
                savedPageIndex={
                  db.progress[activeSutra.id]?.chapterId === activeChapterId
                    ? db.progress[activeSutra.id]?.pageIndex
                    : 0
                }
                savedScrollTop={
                  db.progress[activeSutra.id]?.chapterId === activeChapterId
                    ? db.progress[activeSutra.id]?.scrollTop
                    : 0
                }
                onBackToLibrary={() => setTab('library')}
                onChangeChapter={handleChangeChapter}
                onSavePosition={handleSavePosition}
                onSaveInkPage={handleSaveInkPage}
                onUpdateSettings={handleUpdateSettings}
                onSaveAnnotation={handleSaveAnnotation}
                onDeleteAnnotation={handleDeleteAnnotation}
                onToggleBookmark={handleToggleBookmark}
                onCompleteChant={handleCompleteChant}
              />
            )}

            {tab === 'notes' && (
              <NotesPage
                db={db}
                sutras={allSutras}
                onJumpToPassage={(sId, cId, pIdx) => handleOpenSutra(sId, cId, pIdx)}
                onDeleteAnnotation={handleDeleteAnnotation}
                onDeleteBookmark={handleDeleteBookmark}
              />
            )}

            {tab === 'settings' && (
              <SettingsPage
                db={db}
                onUpdateSettings={handleUpdateSettings}
                onImportDatabase={(nextDb) => setDb(nextDb)}
                onAddCustomSutra={handleAddCustomSutra}
                onDeleteCustomSutra={handleDeleteCustomSutra}
              />
            )}
          </div>
        </main>

        {/* 底部导航栏：仿功过格常驻屏幕底部大图标大字号 */}
        <nav
          className="shrink-0 z-20 bg-paper-50 border-t-2 border-paper-300 grid grid-cols-4 px-2 pt-2.5 pb-2.5"
          style={{ paddingBottom: 'max(0.75rem, var(--safe-bottom))' }}
        >
          {navItems.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`flex flex-col items-center justify-center gap-1 py-1.5 mx-1 rounded-2xl transition-colors ${
                  active
                    ? 'text-cinnabar-600 bg-cinnabar-50 border border-cinnabar-500/35'
                    : 'text-ink-500 hover:text-ink-800'
                }`}
              >
                {item.icon}
                <span
                  className={`text-sm leading-tight ${
                    active ? 'font-serif font-bold' : 'font-semibold'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
