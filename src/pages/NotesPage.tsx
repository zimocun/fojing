import React, { useMemo, useState } from 'react';
import {
  Highlighter,
  Bookmark as BookmarkIcon,
  History,
  Trash2,
  ArrowUpRight,
  Download,
  Search,
  MessageSquareText,
} from 'lucide-react';
import { AppDatabase, HighlightColor, Sutra } from '../types';
import { HIGHLIGHT_COLOR_META } from '../data/sutras';
import { formatTimeDisplay } from '../utils/storage';

interface NotesPageProps {
  db: AppDatabase;
  sutras: Sutra[];
  onJumpToPassage: (sutraId: string, chapterId: string, paragraphIndex: number) => void;
  onDeleteAnnotation: (id: string) => void;
  onDeleteBookmark: (id: string) => void;
}

type SubTab = 'annotations' | 'bookmarks' | 'chants';

export const NotesPage: React.FC<NotesPageProps> = ({
  db,
  sutras,
  onJumpToPassage,
  onDeleteAnnotation,
  onDeleteBookmark,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('annotations');
  const [sutraFilter, setSutraFilter] = useState<string>('all');
  const [colorFilter, setColorFilter] = useState<HighlightColor | 'all'>('all');
  const [query, setQuery] = useState('');

  const sutraMap = useMemo(() => {
    const map = new Map<string, Sutra>();
    for (const s of sutras) map.set(s.id, s);
    return map;
  }, [sutras]);

  const filteredAnnotations = useMemo(() => {
    const q = query.trim();
    return [...db.annotations]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .filter((ann) => {
        if (sutraFilter !== 'all' && ann.sutraId !== sutraFilter) return false;
        if (colorFilter !== 'all' && ann.color !== colorFilter) return false;
        if (q && !ann.quote.includes(q) && !ann.note.includes(q)) return false;
        return true;
      });
  }, [db.annotations, sutraFilter, colorFilter, query]);

  const sortedBookmarks = useMemo(
    () => [...db.bookmarks].sort((a, b) => b.createdAt - a.createdAt),
    [db.bookmarks]
  );

  const sortedChants = useMemo(
    () => [...db.chantLogs].sort((a, b) => b.timestamp - a.timestamp),
    [db.chantLogs]
  );

  const handleExportMarkdown = () => {
    const lines: string[] = ['# 佛经划线与读经笔记', ''];
    for (const ann of filteredAnnotations) {
      const s = sutraMap.get(ann.sutraId);
      const ch = s?.chapters.find((c) => c.id === ann.chapterId);
      lines.push(`## 《${s?.title || ann.sutraId}》 · ${ch?.title || ''}`);
      lines.push(`> ${ann.quote}`);
      if (ann.note) {
        lines.push(`- **笔记**：${ann.note}`);
      }
      lines.push(`- *时间：${formatTimeDisplay(ann.updatedAt)}*`);
      lines.push('');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `佛经笔记_${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="px-4 pt-3 pb-6 space-y-4">
      {/* 顶部标题 */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif font-bold text-lg text-ink-900">划线与笔记</h1>
          <p className="text-xs text-ink-400">
            划线 {db.annotations.length} 处 · 书签 {db.bookmarks.length} 枚 · 诵经 {db.chantLogs.length} 遍
          </p>
        </div>

        {subTab === 'annotations' && filteredAnnotations.length > 0 && (
          <button
            type="button"
            onClick={handleExportMarkdown}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-paper-50 border border-paper-300 text-xs font-medium text-ink-700 hover:border-cinnabar-500"
          >
            <Download className="w-3.5 h-3.5" />
            导出笔记
          </button>
        )}
      </div>

      {/* 子标签切换 */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-paper-200/80 border border-paper-300/70">
        {(
          [
            { key: 'annotations', label: '划线笔记', icon: <Highlighter className="w-3.5 h-3.5" /> },
            { key: 'bookmarks', label: '书签', icon: <BookmarkIcon className="w-3.5 h-3.5" /> },
            { key: 'chants', label: '诵经录', icon: <History className="w-3.5 h-3.5" /> },
          ] as Array<{ key: SubTab; label: string; icon: React.ReactNode }>
        ).map((item) => {
          const active = subTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setSubTab(item.key)}
              className={`py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                active
                  ? 'bg-paper-50 text-cinnabar-600 font-serif font-bold shadow-sm border border-paper-300/80'
                  : 'text-ink-500'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          );
        })}
      </div>

      {/* 划线与笔记列表 */}
      {subTab === 'annotations' && (
        <div className="space-y-3">
          {/* 搜索与筛选 */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 text-ink-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索划线经句或笔记内容…"
                className="w-full pl-9 pr-3 py-2 rounded-2xl bg-paper-50 border border-paper-300 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:border-cinnabar-500"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              <select
                value={sutraFilter}
                onChange={(e) => setSutraFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-paper-50 border border-paper-300 text-xs text-ink-700 focus:outline-none"
              >
                <option value="all">全部经典</option>
                {sutras.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.shortTitle}
                  </option>
                ))}
              </select>

              {(['all', 'cinnabar', 'gold', 'indigo', 'jade'] as const).map((c) => {
                const active = colorFilter === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColorFilter(c)}
                    className={`shrink-0 px-2.5 py-1.5 rounded-xl text-xs border ${
                      active
                        ? 'bg-cinnabar-500 text-paper-50 border-cinnabar-500 font-medium'
                        : 'bg-paper-50 text-ink-600 border-paper-300'
                    }`}
                  >
                    {c === 'all' ? '全部色' : HIGHLIGHT_COLOR_META[c].name}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredAnnotations.length === 0 ? (
            <div className="rounded-2xl bg-paper-50 border border-paper-300/80 py-12 px-6 text-center space-y-2">
              <Highlighter className="w-8 h-8 text-ink-400 mx-auto opacity-50" />
              <div className="font-serif font-bold text-sm text-ink-700">暂无划线或笔记</div>
              <p className="text-xs text-ink-400">
                在诵读经文时，轻点任意一段经文即可划线、选色并记录感悟。
              </p>
            </div>
          ) : (
            filteredAnnotations.map((ann) => {
              const s = sutraMap.get(ann.sutraId);
              const ch = s?.chapters.find((c) => c.id === ann.chapterId);
              const meta = HIGHLIGHT_COLOR_META[ann.color];
              return (
                <div
                  key={ann.id}
                  className={`rounded-2xl bg-paper-50 border border-paper-300/85 border-l-4 ${meta.borderClass} p-3.5 space-y-2.5 shadow-sm`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-ink-500">
                    <span className="font-serif font-bold text-ink-800 truncate">
                      《{s?.shortTitle || ann.sutraId}》 · {ch?.title || ''}
                    </span>
                    <span className="shrink-0 text-[11px] text-ink-400">
                      {formatTimeDisplay(ann.updatedAt)}
                    </span>
                  </div>

                  <p className="font-serif text-sm leading-relaxed text-ink-900 bg-paper-100/80 rounded-xl px-3 py-2">
                    “{ann.quote}”
                  </p>

                  {ann.note && (
                    <div className="flex items-start gap-1.5 text-xs text-ink-700 leading-relaxed px-1">
                      <MessageSquareText className="w-3.5 h-3.5 text-cinnabar-500 shrink-0 mt-0.5" />
                      <span>{ann.note}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1.5 border-t border-paper-200">
                    <span className={`text-[11px] px-2 py-0.5 rounded-md border ${meta.badgeClass}`}>
                      {meta.name} · {ann.style === 'underline' ? '下划线' : '底色'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onDeleteAnnotation(ann.id)}
                        className="p-1.5 rounded-lg text-ink-400 hover:text-cinnabar-600"
                        title="删除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onJumpToPassage(ann.sutraId, ann.chapterId, ann.paragraphIndex)
                        }
                        className="px-2.5 py-1 rounded-xl bg-cinnabar-50 text-cinnabar-600 text-xs font-medium flex items-center gap-1 border border-cinnabar-500/25"
                      >
                        回到原文
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 书签列表 */}
      {subTab === 'bookmarks' && (
        <div className="space-y-2.5">
          {sortedBookmarks.length === 0 ? (
            <div className="rounded-2xl bg-paper-50 border border-paper-300/80 py-12 px-6 text-center space-y-2">
              <BookmarkIcon className="w-8 h-8 text-ink-400 mx-auto opacity-50" />
              <div className="font-serif font-bold text-sm text-ink-700">暂无书签</div>
              <p className="text-xs text-ink-400">
                在阅读页面点击任意段落右上角的书签图标即可收藏。
              </p>
            </div>
          ) : (
            sortedBookmarks.map((bm) => {
              const s = sutraMap.get(bm.sutraId);
              const ch = s?.chapters.find((c) => c.id === bm.chapterId);
              return (
                <div
                  key={bm.id}
                  className="rounded-2xl bg-paper-50 border border-paper-300/85 p-3.5 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onJumpToPassage(bm.sutraId, bm.chapterId, bm.paragraphIndex)}
                    className="flex-1 text-left min-w-0 space-y-1"
                  >
                    <div className="text-xs font-serif font-bold text-cinnabar-600 truncate">
                      《{s?.shortTitle || bm.sutraId}》 · {ch?.title || ''}
                    </div>
                    <div className="text-sm font-serif text-ink-900 truncate">
                      {bm.snippet}…
                    </div>
                    <div className="text-[11px] text-ink-400">
                      {formatTimeDisplay(bm.createdAt)}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteBookmark(bm.id)}
                    className="p-2 rounded-xl text-ink-400 hover:text-cinnabar-600 shrink-0"
                    title="删除书签"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 诵经打卡记录 */}
      {subTab === 'chants' && (
        <div className="space-y-2.5">
          {sortedChants.length === 0 ? (
            <div className="rounded-2xl bg-paper-50 border border-paper-300/80 py-12 px-6 text-center space-y-2">
              <History className="w-8 h-8 text-ink-400 mx-auto opacity-50" />
              <div className="font-serif font-bold text-sm text-ink-700">暂无诵经回向记录</div>
              <p className="text-xs text-ink-400">
                诵完经文后，点击底部“功德回向打卡”即可留下修行足迹。
              </p>
            </div>
          ) : (
            sortedChants.map((log) => (
              <div
                key={log.id}
                className="rounded-2xl bg-paper-50 border border-paper-300/85 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-serif font-bold text-sm text-ink-900">
                    诵读《{log.sutraTitle}》一遍
                  </span>
                  <span className="text-xs text-ink-400">{formatTimeDisplay(log.timestamp)}</span>
                </div>
                {log.dedication && (
                  <p className="text-xs text-ink-500 font-serif leading-relaxed bg-paper-100 rounded-xl px-2.5 py-2">
                    回向：{log.dedication}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
