import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Search,
  RefreshCw,
  Sparkles,
  Highlighter,
  ChevronRight,
  Monitor,
  Feather,
} from 'lucide-react';
import { AppDatabase, Sutra, SutraCategory } from '../types';
import {
  CATEGORY_LABELS,
  DAILY_DHARMA_QUOTES,
  HIGHLIGHT_COLOR_META,
} from '../data/sutras';
import { formatDateKey } from '../utils/storage';

interface LibraryPageProps {
  db: AppDatabase;
  sutras: Sutra[];
  onOpenSutra: (sutraId: string, chapterId?: string, paragraphIndex?: number) => void;
  onToggleEink: () => void;
}

const CATEGORIES: Array<SutraCategory | 'all'> = [
  'all',
  'dacheng',
  'banruo',
  'jingtu',
  'yuanli',
  'lundian',
  'ahan',
];

export const LibraryPage: React.FC<LibraryPageProps> = ({
  db,
  sutras,
  onOpenSutra,
  onToggleEink,
}) => {
  const [category, setCategory] = useState<SutraCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [quoteIdx, setQuoteIdx] = useState<number>(() => {
    const daySeed = Number(formatDateKey().replace(/-/g, ''));
    return daySeed % DAILY_DHARMA_QUOTES.length;
  });

  const quote = DAILY_DHARMA_QUOTES[quoteIdx % DAILY_DHARMA_QUOTES.length];

  // 最近阅读的经典
  const lastReadInfo = useMemo(() => {
    const entries = Object.values(db.progress).sort((a, b) => b.lastReadAt - a.lastReadAt);
    if (entries.length === 0) return null;
    const latest = entries[0];
    const sutra = sutras.find((s) => s.id === latest.sutraId);
    if (!sutra) return null;
    const chapter = sutra.chapters.find((c) => c.id === latest.chapterId) || sutra.chapters[0];
    return { sutra, chapter, progress: latest };
  }, [db.progress, sutras]);

  const annotationCountBySutra = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const ann of db.annotations) {
      counts[ann.sutraId] = (counts[ann.sutraId] || 0) + 1;
    }
    return counts;
  }, [db.annotations]);

  const totalChantCount = useMemo(
    () => db.chantLogs.length,
    [db.chantLogs]
  );

  const filteredSutras = useMemo(() => {
    const q = query.trim();
    return sutras.filter((s) => {
      if (category !== 'all' && s.category !== category) return false;
      if (!q) return true;
      if (
        s.title.includes(q) ||
        s.shortTitle.includes(q) ||
        s.translator.includes(q) ||
        s.intro.includes(q)
      ) {
        return true;
      }
      return s.chapters.some(
        (c) => c.title.includes(q) || c.paragraphs.some((p) => p.includes(q))
      );
    });
  }, [sutras, category, query]);

  return (
    <div className="px-4 pt-3 pb-6 space-y-4">
      {/* 顶部标题栏（仿功过格宣纸朱砂印章风格） */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-cinnabar-500 text-paper-50 flex items-center justify-center font-serif font-bold text-base shadow-sm border border-cinnabar-700/20">
            佛
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-serif font-bold text-lg text-ink-900 tracking-wide">
                佛经
              </h1>
              <span className="text-xs px-2 py-0.5 rounded-full bg-gold-100 text-gold-600 font-medium border border-gold-500/25">
                拼音版
              </span>
            </div>
            <p className="text-xs text-ink-400">
              藏经阁 · 诵读 {totalChantCount} 遍 · 笔记 {db.annotations.length} 条
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleEink}
          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
            db.settings.einkMode
              ? 'bg-ink-900 text-white border-ink-900'
              : 'bg-paper-200/70 text-ink-700 border-paper-300/80'
          }`}
          title="切换墨水屏高对比模式"
        >
          <Monitor className="w-3.5 h-3.5" />
          {db.settings.einkMode ? '墨水屏' : '宣纸'}
        </button>
      </div>

      {/* 每日法语卡片 */}
      <div className="rounded-2xl bg-paper-50 border border-paper-300/80 p-3.5 shadow-sm">
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1.5 text-xs font-serif font-bold text-cinnabar-600">
            <Sparkles className="w-3.5 h-3.5" />
            每日法语
          </div>
          <button
            type="button"
            onClick={() => setQuoteIdx((i) => (i + 1) % DAILY_DHARMA_QUOTES.length)}
            className="text-xs text-ink-400 hover:text-ink-700 flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" />
            换一句
          </button>
        </div>
        <p className="font-serif text-sm text-ink-900 leading-relaxed">
          “{quote.text}”
        </p>
        <div className="mt-1 text-right text-xs text-ink-400">—— {quote.source}</div>
      </div>

      {/* 继续诵读卡片 */}
      {lastReadInfo ? (
        <button
          type="button"
          onClick={() =>
            onOpenSutra(
              lastReadInfo.sutra.id,
              lastReadInfo.chapter?.id || lastReadInfo.progress.chapterId
            )
          }
          className="w-full text-left rounded-2xl bg-cinnabar-500 text-paper-50 p-4 shadow-sm flex items-center justify-between gap-3 active:scale-[0.99]"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-paper-100/90">
              <Feather className="w-3.5 h-3.5" />
              继续上次诵读
            </div>
            <div className="font-serif font-bold text-base truncate">
              《{lastReadInfo.sutra.title}》
            </div>
            <div className="text-xs text-paper-100/85 truncate">
              {lastReadInfo.chapter?.title || '继续上次进度'} · 已诵 {lastReadInfo.progress.completedCount} 遍
            </div>
          </div>
          <div className="shrink-0 w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
            <ChevronRight className="w-5 h-5" />
          </div>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onOpenSutra('fahua')}
          className="w-full text-left rounded-2xl bg-cinnabar-500 text-paper-50 p-4 shadow-sm flex items-center justify-between gap-3 active:scale-[0.99]"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-paper-100/90">
              <BookOpen className="w-3.5 h-3.5" />
              开启今日诵经
            </div>
            <div className="font-serif font-bold text-base">
              从《妙法莲华经》开始拼音诵读
            </div>
            <div className="text-xs text-paper-100/85">
              内置佛经专有注音校对 · 点击经文即可划线做笔记
            </div>
          </div>
          <div className="shrink-0 w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
            <ChevronRight className="w-5 h-5" />
          </div>
        </button>
      )}

      {/* 搜索框与分类筛选 */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-ink-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索经名、品目或经文关键字…"
            className="w-full pl-9 pr-3.5 py-2.5 rounded-2xl bg-paper-50 border border-paper-300/90 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:border-cinnabar-500"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                  active
                    ? 'bg-cinnabar-500 text-paper-50 border-cinnabar-500 font-serif font-bold'
                    : 'bg-paper-50 text-ink-700 border-paper-300/80'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            );
          })}
        </div>
      </div>

      {/* 经典书架列表 */}
      <div className="space-y-3">
        {filteredSutras.length === 0 ? (
          <div className="rounded-2xl bg-paper-50 border border-paper-300/80 py-10 text-center text-sm text-ink-400">
            未找到匹配的经典，请更换关键词试试
          </div>
        ) : (
          filteredSutras.map((sutra) => {
            const prog = db.progress[sutra.id];
            const annCount = annotationCountBySutra[sutra.id] || 0;
            const colorMeta = HIGHLIGHT_COLOR_META[sutra.coverColor];

            return (
              <button
                key={sutra.id}
                type="button"
                onClick={() => onOpenSutra(sutra.id, prog?.chapterId)}
                className="w-full text-left rounded-2xl bg-paper-50 border border-paper-300/85 p-3.5 shadow-sm flex items-stretch gap-3.5 hover:border-cinnabar-500/50 active:scale-[0.995] transition-all"
              >
                {/* 传统线装书脊封皮 */}
                <div
                  className={`shrink-0 w-16 rounded-xl ${colorMeta.dotClass} text-paper-50 p-1.5 flex flex-col items-center justify-between border border-black/10 relative overflow-hidden`}
                >
                  <div className="w-full h-full rounded-lg border border-paper-100/50 flex flex-col items-center justify-center px-1 py-1.5">
                    <span
                      className="font-serif font-bold text-sm leading-tight tracking-widest text-center"
                      style={{ writingMode: 'vertical-rl' }}
                    >
                      {sutra.shortTitle}
                    </span>
                  </div>
                </div>

                {/* 经书详情 */}
                <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-serif font-bold text-base text-ink-900 truncate">
                        {sutra.title}
                      </h2>
                      <span className="shrink-0 text-[11px] px-2 py-0.5 rounded-md bg-paper-200/80 text-ink-700 font-medium">
                        {sutra.chapters.length || sutra.chapterCount || 1}{' '}
                        {['lengyan', 'lengyan_jiangyi', 'yujia', 'jushe', 'guanglun', 'dabanruo', 'lengqie', 'wuliangshou', 'changahan', 'liuduji'].includes(sutra.id)
                          ? '卷'
                          : '品'}
                      </span>
                    </div>
                    <div className="text-xs text-ink-500 mt-0.5 flex items-center gap-2 flex-wrap">
                      <span>{sutra.translator}</span>
                      <span className="text-ink-400">·</span>
                      <span className="text-cinnabar-600">{sutra.editionNote}</span>
                    </div>
                    <p className="text-xs text-ink-500 mt-1.5 line-clamp-2 leading-relaxed">
                      {sutra.intro}
                    </p>
                  </div>

                  <div className="mt-2 pt-2 border-t border-paper-200 flex items-center justify-between text-xs text-ink-400">
                    <div className="flex items-center gap-3">
                      <span>已诵 {prog?.completedCount || 0} 遍</span>
                      {annCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-cinnabar-600 font-medium">
                          <Highlighter className="w-3 h-3" />
                          {annCount} 处划线/笔记
                        </span>
                      )}
                    </div>
                    <span className="text-cinnabar-600 font-serif font-bold flex items-center gap-0.5">
                      诵读
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
