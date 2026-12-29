import React, { useMemo } from 'react';
import { Bookmark as BookmarkIcon, MessageSquareText } from 'lucide-react';
import { Annotation, ReaderSettings } from '../types';
import { getParagraphPinyin } from '../utils/pinyin';

interface SutraParagraphProps {
  text: string;
  paragraphIndex: number;
  annotations: Annotation[];
  isBookmarked: boolean;
  settings: ReaderSettings;
  isHighlightedTarget?: boolean;
  onSelectParagraph: (paragraphIndex: number, start: number, end: number) => void;
  onClickAnnotation: (annotation: Annotation) => void;
  onToggleBookmark: (paragraphIndex: number) => void;
}

const FALLBACK_FONT_PX: Record<ReaderSettings['fontSize'], number> = {
  sm: 17,
  md: 21,
  lg: 25,
  xl: 29,
};

const PINYIN_RATIO: Record<ReaderSettings['pinyinSize'], number> = {
  sm: 0.48,
  md: 0.56,
  lg: 0.65,
};

const LINE_HEIGHT_NUM: Record<ReaderSettings['lineHeight'], number> = {
  normal: 1.75,
  relaxed: 2.05,
  loose: 2.4,
};

function findSentenceBoundsAt(text: string, charIdx: number): [number, number] {
  const chars = Array.from(text);
  const ends = new Set(['。', '！', '？', '；']);
  const closers = new Set(['”', '」', '』', '）']);
  let start = 0;
  let i = 0;
  while (i < chars.length) {
    if (ends.has(chars[i])) {
      let end = i + 1;
      while (end < chars.length && closers.has(chars[end])) end++;
      if (charIdx >= start && charIdx < end) {
        return [start, end];
      }
      start = end;
      i = end;
    } else {
      i++;
    }
  }
  if (start < chars.length && charIdx >= start) {
    return [start, chars.length];
  }
  return [0, chars.length];
}

function getHighlightClass(ann: Annotation): string {
  if (ann.style === 'underline') {
    return `hl-ul-${ann.color}`;
  }
  return `hl-bg-${ann.color}`;
}

export const SutraParagraph: React.FC<SutraParagraphProps> = React.memo(({
  text,
  paragraphIndex,
  annotations,
  isBookmarked,
  settings,
  isHighlightedTarget,
  onSelectParagraph,
  onClickAnnotation,
  onToggleBookmark,
}) => {
  const charPinyins = useMemo(
    () => (settings.showPinyin ? getParagraphPinyin(text) : null),
    [text, settings.showPinyin]
  );

  // 为每个字符索引映射命中的标注（后添加的优先）
  const charAnnotationMap = useMemo(() => {
    const map: Array<Annotation | null> = new Array(text.length).fill(null);
    for (const ann of annotations) {
      const start = Math.max(0, ann.startOffset);
      const end = Math.min(text.length, ann.endOffset);
      for (let i = start; i < end; i++) {
        map[i] = ann;
      }
    }
    return map;
  }, [text.length, annotations]);

  const notesInParagraph = useMemo(
    () => annotations.filter((a) => a.note.trim().length > 0),
    [annotations]
  );

  const isNight = settings.theme === 'night' && !settings.einkMode;
  const fontPx = settings.fontSizePx ?? FALLBACK_FONT_PX[settings.fontSize];
  const pinyinPx = Math.max(9, Math.round(fontPx * PINYIN_RATIO[settings.pinyinSize]));
  const spacingMode = settings.charSpacing ?? 'tight';
  const rubySpacingClass =
    spacingMode === 'wide'
      ? 'sutra-ruby-wide'
      : spacingMode === 'normal'
      ? 'sutra-ruby-normal'
      : 'sutra-ruby-tight';
  const nonPinyinTracking =
    spacingMode === 'wide'
      ? 'tracking-[0.14em]'
      : spacingMode === 'normal'
      ? 'tracking-[0.05em]'
      : 'tracking-normal';

  const handleParagraphClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // 1. 如果用户刚刚拖拽选中了部分经文，优先使用选区文本定位
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed) {
      const rawSelected = selection.toString().replace(/\s+/g, '');
      const hanziOnly = rawSelected.replace(/[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]/g, '');
      const candidate = hanziOnly || rawSelected;
      if (candidate.length >= 2) {
        const idx = text.indexOf(candidate);
        if (idx !== -1) {
          selection.removeAllRanges();
          onSelectParagraph(paragraphIndex, idx, idx + candidate.length);
          return;
        }
      }
    }

    // 2. 精确检测用户点击的字所在的位置，自动定位到当前点中的完整句子
    const targetEl = e.target as HTMLElement | null;
    const charHolder = targetEl?.closest('[data-cidx]') as HTMLElement | null;
    if (charHolder) {
      const clickedIdx = Number(charHolder.getAttribute('data-cidx'));
      if (!Number.isNaN(clickedIdx)) {
        const [sStart, sEnd] = findSentenceBoundsAt(text, clickedIdx);
        onSelectParagraph(paragraphIndex, sStart, sEnd);
        return;
      }
    }

    // 兜底：若点在段尾空白处，选中第一句
    const [sStart, sEnd] = findSentenceBoundsAt(text, 0);
    onSelectParagraph(paragraphIndex, sStart, sEnd);
  };

  return (
    <div
      id={`para-${paragraphIndex}`}
      className={`group relative rounded-2xl px-3 py-2.5 transition-colors ${
        isHighlightedTarget
          ? isNight
            ? 'bg-gold-500/20 ring-1 ring-gold-500/50'
            : 'bg-gold-100/80 ring-1 ring-gold-500/40'
          : isNight
          ? 'hover:bg-white/5'
          : 'hover:bg-paper-200/45'
      }`}
    >
      {/* 段落右侧轻巧书签按钮 */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleBookmark(paragraphIndex);
        }}
        title={isBookmarked ? '取消书签' : '添加书签'}
        className={`absolute right-1.5 top-1.5 p-1 rounded-lg transition-opacity ${
          isBookmarked
            ? 'text-cinnabar-500 opacity-100'
            : 'text-ink-400 opacity-35 hover:opacity-100'
        }`}
      >
        <BookmarkIcon className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
      </button>

      {/* 正文内容 */}
      <div
        data-para-text="true"
        onClick={handleParagraphClick}
        style={{
          fontSize: `${fontPx}px`,
          lineHeight: settings.showPinyin ? 2.15 : LINE_HEIGHT_NUM[settings.lineHeight],
        }}
        className={`font-serif pr-5 cursor-pointer select-text ${
          isNight ? 'text-[#E5DFD2]' : 'text-ink-900'
        }`}
      >
        {settings.showPinyin && charPinyins ? (
          <div className="indent-[1.6em]">
            {charPinyins.map((item, idx) => {
              const ann = charAnnotationMap[idx];
              const hlClass = ann ? getHighlightClass(ann) : '';
              if (!item.isHanzi) {
                return (
                  <span
                    key={idx}
                    data-cidx={idx}
                    onClick={
                      ann
                        ? (e) => {
                            e.stopPropagation();
                            onClickAnnotation(ann);
                          }
                        : undefined
                    }
                    className={`sutra-ruby sutra-ruby-punct ${hlClass}`}
                  >
                    <span
                      style={{ fontSize: `${pinyinPx}px` }}
                      className="sutra-ruby-py opacity-0"
                      aria-hidden="true"
                    >
                      &nbsp;
                    </span>
                    <span>{item.char}</span>
                  </span>
                );
              }
              return (
                <span
                  key={idx}
                  data-cidx={idx}
                  onClick={
                    ann
                      ? (e) => {
                          e.stopPropagation();
                          onClickAnnotation(ann);
                        }
                      : undefined
                  }
                  className={`sutra-ruby ${rubySpacingClass} ${hlClass}`}
                >
                  <span
                    style={{ fontSize: `${pinyinPx}px` }}
                    className={`sutra-ruby-py ${
                      isNight ? 'text-[#A8A090]' : 'text-ink-500'
                    }`}
                  >
                    {item.pinyin}
                  </span>
                  <span>{item.char}</span>
                </span>
              );
            })}
          </div>
        ) : (
          <p className={`indent-[2em] ${nonPinyinTracking}`}>
            {Array.from(text).map((ch, idx) => {
              const ann = charAnnotationMap[idx];
              if (!ann) {
                return (
                  <span key={idx} data-cidx={idx}>
                    {ch}
                  </span>
                );
              }
              return (
                <span
                  key={idx}
                  data-cidx={idx}
                  onClick={(e) => {
                    e.stopPropagation();
                    onClickAnnotation(ann);
                  }}
                  className={getHighlightClass(ann)}
                >
                  {ch}
                </span>
              );
            })}
          </p>
        )}
      </div>

      {/* 段内批注预览徽章 */}
      {notesInParagraph.length > 0 && (
        <div data-page-block="note" className="mt-2 space-y-1.5">
          {notesInParagraph.map((ann) => (
            <button
              key={ann.id}
              type="button"
              onClick={() => onClickAnnotation(ann)}
              className={`w-full text-left flex items-start gap-2 px-3 py-2 rounded-xl text-xs border ${
                isNight
                  ? 'bg-white/5 border-white/10 text-[#CFC8BA]'
                  : 'bg-paper-50/90 border-paper-300/80 text-ink-700'
              }`}
            >
              <MessageSquareText className="w-3.5 h-3.5 text-cinnabar-500 shrink-0 mt-0.5" />
              <span className="line-clamp-2 leading-relaxed">
                <span className="font-semibold text-cinnabar-600 mr-1">[注]</span>
                {ann.note}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
