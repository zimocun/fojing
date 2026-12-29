import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Highlighter,
  Underline,
  Trash2,
  Check,
  MessageSquareText,
  Sparkles,
  Loader2,
  Copy,
  Plus,
  KeyRound,
} from 'lucide-react';
import { Annotation, HighlightColor, HighlightStyle, ReaderSettings } from '../types';
import { HIGHLIGHT_COLOR_META } from '../data/sutras';
import { explainSutraWithDeepSeek, testDeepSeekConnection } from '../utils/deepseek';

export interface AnnotationDraftTarget {
  sutraId: string;
  sutraTitle: string;
  chapterId: string;
  chapterTitle: string;
  paragraphIndex: number;
  paragraphText: string;
  initialStart: number;
  initialEnd: number;
  existing?: Annotation;
}

interface AnnotationSheetProps {
  target: AnnotationDraftTarget | null;
  settings: ReaderSettings;
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void;
  onClose: () => void;
  onSave: (payload: {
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
  onDelete?: (id: string) => void;
}

interface SentenceSegment {
  text: string;
  start: number;
  end: number;
}

function splitParagraphToSentences(text: string): SentenceSegment[] {
  const chars = Array.from(text);
  const ends = new Set(['。', '！', '？', '；']);
  const closers = new Set(['”', '」', '』', '）']);
  const segments: SentenceSegment[] = [];
  let start = 0;
  let i = 0;
  while (i < chars.length) {
    if (ends.has(chars[i])) {
      let end = i + 1;
      while (end < chars.length && closers.has(chars[end])) end++;
      const segText = chars.slice(start, end).join('');
      if (segText.trim()) {
        segments.push({ text: segText, start, end });
      }
      start = end;
      i = end;
    } else {
      i++;
    }
  }
  if (start < chars.length) {
    const segText = chars.slice(start).join('');
    if (segText.trim()) {
      segments.push({ text: segText, start, end: chars.length });
    }
  }
  return segments.length > 0 ? segments : [{ text, start: 0, end: chars.length }];
}

const COLORS: HighlightColor[] = ['cinnabar', 'gold', 'indigo', 'jade'];

export const AnnotationSheet: React.FC<AnnotationSheetProps> = ({
  target,
  settings,
  onUpdateSettings,
  onClose,
  onSave,
  onDelete,
}) => {
  const [startOffset, setStartOffset] = useState(0);
  const [endOffset, setEndOffset] = useState(0);
  const [color, setColor] = useState<HighlightColor>('cinnabar');
  const [style, setStyle] = useState<HighlightStyle>('bg');
  const [note, setNote] = useState('');

  // DeepSeek 解析状态
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<string>('');
  const [aiError, setAiError] = useState<string>('');
  const [customQuestion, setCustomQuestion] = useState('');
  const [showKeySetup, setShowKeySetup] = useState(false);
  const [tempApiKey, setTempApiKey] = useState(settings.deepseekApiKey || '');
  const [tempBaseUrl, setTempBaseUrl] = useState(settings.deepseekBaseUrl || '');
  const [aiTip, setAiTip] = useState<string>('');
  const aiBoxRef = useRef<HTMLDivElement | null>(null);

  const sentences = useMemo(
    () => (target ? splitParagraphToSentences(target.paragraphText) : []),
    [target]
  );

  const paraChars = useMemo(
    () => (target ? Array.from(target.paragraphText) : []),
    [target]
  );

  const aiParagraphs = useMemo(
    () =>
      aiResult
        .split(/\n+/)
        .map((s) => s.trim())
        .filter(Boolean),
    [aiResult]
  );

  useEffect(() => {
    if (!target) return;
    if (target.existing) {
      setStartOffset(target.existing.startOffset);
      setEndOffset(target.existing.endOffset);
      setColor(target.existing.color);
      setStyle(target.existing.style);
      setNote(target.existing.note);
    } else {
      setStartOffset(target.initialStart);
      setEndOffset(target.initialEnd);
      setColor('cinnabar');
      setStyle('bg');
      setNote('');
    }
    setAiResult('');
    setAiError('');
    setCustomQuestion('');
    setShowKeySetup(false);
    setTempApiKey(settings.deepseekApiKey || '');
    setTempBaseUrl(settings.deepseekBaseUrl || '');
    setAiTip('');
  }, [target]);

  if (!target) return null;

  const selectedQuote =
    paraChars.slice(startOffset, endOffset).join('') || target.paragraphText;

  const showQuickTip = (msg: string) => {
    setAiTip(msg);
    setTimeout(() => setAiTip(''), 2000);
  };

  const appendToNote = (piece: string) => {
    const clean = piece.trim();
    if (!clean) return;
    setNote((prev) => (prev.trim() ? `${prev.trim()}\n${clean}` : clean));
    showQuickTip('已加入下方笔记');
  };

  const handleAskDeepSeek = async () => {
    const key = (settings.deepseekApiKey || '').trim();
    if (!key) {
      setShowKeySetup(true);
      setAiError('');
      return;
    }
    setAiLoading(true);
    setAiError('');
    try {
      const answer = await explainSutraWithDeepSeek({
        apiKey: key,
        baseUrl: settings.deepseekBaseUrl,
        model: settings.deepseekModel || 'deepseek-chat',
        sutraTitle: target.sutraTitle,
        chapterTitle: target.chapterTitle,
        quote: selectedQuote,
        contextParagraph: target.paragraphText,
        customQuestion,
      });
      setAiResult(answer);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'DeepSeek 解析失败，请重试');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveInlineKey = () => {
    const k = tempApiKey.trim();
    if (!k) {
      setAiError('请先填写 DeepSeek API Token');
      return;
    }
    onUpdateSettings({
      deepseekApiKey: k,
      deepseekBaseUrl: tempBaseUrl.trim() || undefined,
    });
    setShowKeySetup(false);
    setAiError('');
    showQuickTip('API 已保存，可点击解析');
  };

  const handleTestInlineKey = async () => {
    const k = tempApiKey.trim();
    if (!k) {
      setAiError('请先填写 DeepSeek API Token');
      return;
    }
    setAiLoading(true);
    setAiError('');
    try {
      const msg = await testDeepSeekConnection({
        apiKey: k,
        baseUrl: tempBaseUrl.trim() || undefined,
        model: settings.deepseekModel || 'deepseek-chat',
      });
      onUpdateSettings({
        deepseekApiKey: k,
        deepseekBaseUrl: tempBaseUrl.trim() || undefined,
      });
      showQuickTip(`✓ ${msg}（已自动保存）`);
      setShowKeySetup(false);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : '验证失败');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAddSelectedAiText = () => {
    const sel = window.getSelection();
    const selectedText = sel ? sel.toString().trim() : '';
    if (!selectedText) {
      showQuickTip('请先长按或拖拽选中解释中的部分文字');
      return;
    }
    appendToNote(selectedText);
    sel?.removeAllRanges();
  };

  const handleCopyAllAi = async () => {
    if (!aiResult) return;
    try {
      await navigator.clipboard.writeText(aiResult);
      showQuickTip('已复制完整解释到剪贴板');
    } catch {
      appendToNote(aiResult);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      id: target.existing?.id,
      sutraId: target.sutraId,
      chapterId: target.chapterId,
      paragraphIndex: target.paragraphIndex,
      startOffset,
      endOffset: Math.max(endOffset, startOffset + 1),
      quote: selectedQuote,
      color,
      style,
      note: note.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-paper-50 rounded-t-3xl border-t-2 border-paper-300 px-5 pt-4 pb-6 max-h-[88vh] overflow-y-auto no-scrollbar shadow-2xl"
        style={{ paddingBottom: 'max(1.5rem, var(--safe-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-cinnabar-50 text-cinnabar-600 flex items-center justify-center border border-cinnabar-500/25">
              <Highlighter className="w-4 h-4" />
            </span>
            <h3 className="font-serif font-bold text-base text-ink-900">
              {target.existing ? '编辑划线与笔记' : '划线 · 批注经文'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-ink-400 hover:bg-paper-200 hover:text-ink-800"
            aria-label="关闭"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 快捷选句 */}
          {!target.existing && sentences.length > 1 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-ink-500">已自动定位您点中的经句（可切换）</span>
                <button
                  type="button"
                  onClick={() => {
                    setStartOffset(0);
                    setEndOffset(paraChars.length);
                  }}
                  className={`text-xs px-2 py-0.5 rounded-md border ${
                    startOffset === 0 && endOffset === paraChars.length
                      ? 'bg-cinnabar-500 text-paper-50 border-cinnabar-500'
                      : 'bg-paper-100 text-ink-700 border-paper-300'
                  }`}
                >
                  选中整段
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto no-scrollbar py-0.5">
                {sentences.map((seg, idx) => {
                  const active = startOffset === seg.start && endOffset === seg.end;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setStartOffset(seg.start);
                        setEndOffset(seg.end);
                      }}
                      className={`text-left text-xs px-2.5 py-1.5 rounded-xl border transition-colors ${
                        active
                          ? 'bg-cinnabar-50 border-cinnabar-500 text-cinnabar-700 font-semibold'
                          : 'bg-white border-paper-300 text-ink-700 hover:border-paper-400'
                      }`}
                    >
                      {seg.text.length > 26 ? `${seg.text.slice(0, 26)}…` : seg.text}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 已选经文预览 */}
          <div
            className={`p-3 rounded-2xl bg-paper-100 border border-paper-300/80 border-l-4 ${HIGHLIGHT_COLOR_META[color].borderClass}`}
          >
            <p className="font-serif text-sm leading-relaxed text-ink-900 select-text">
              “{selectedQuote}”
            </p>
          </div>

          {/* DeepSeek 佛学义理解析区 */}
          <div className="rounded-2xl bg-indigo-50/70 border border-indigo-500/25 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-serif font-bold text-indigo-700">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                DeepSeek 经文义理解析
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowKeySetup((v) => !v)}
                  className="text-[11px] px-2 py-1 rounded-lg bg-white border border-indigo-500/25 text-indigo-600 flex items-center gap-1"
                  title="配置 DeepSeek API Token"
                >
                  <KeyRound className="w-3 h-3" />
                  {settings.deepseekApiKey ? '已配 API' : '配置 API'}
                </button>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={handleAskDeepSeek}
                  className="px-3 py-1 rounded-xl bg-indigo-600 text-white text-xs font-medium flex items-center gap-1 disabled:opacity-60"
                >
                  {aiLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      解析中…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      {aiResult ? '重新解析' : '问 DeepSeek'}
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 可选追问框 */}
            <input
              type="text"
              value={customQuestion}
              onChange={(e) => setCustomQuestion(e.target.value)}
              placeholder="可选：输入具体疑问（如“这句话怎么落到日常修心？”）"
              className="w-full px-3 py-1.5 rounded-xl bg-white border border-indigo-500/20 text-xs text-ink-900 placeholder:text-ink-400 focus:outline-none focus:border-indigo-500"
            />

            {/* 快捷配置 API Token 面板 */}
            {showKeySetup && (
              <div className="rounded-xl bg-white border border-indigo-500/30 p-2.5 space-y-2">
                <div className="text-[11px] text-ink-600">
                  请填入您的 DeepSeek API Token（仅保存在本机设备）：
                </div>
                <input
                  type="password"
                  value={tempApiKey}
                  onChange={(e) => setTempApiKey(e.target.value)}
                  placeholder="sk-..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-paper-50 border border-paper-300 text-xs text-ink-900 focus:outline-none focus:border-indigo-500"
                />
                <input
                  type="text"
                  value={tempBaseUrl}
                  onChange={(e) => setTempBaseUrl(e.target.value)}
                  placeholder="API 地址（留空默认 https://api.deepseek.com）"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-paper-50 border border-paper-300 text-xs text-ink-900 focus:outline-none focus:border-indigo-500"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={handleTestInlineKey}
                    className="py-1.5 rounded-lg bg-jade-500 text-white text-xs font-medium disabled:opacity-60"
                  >
                    {aiLoading ? '验证中…' : '验证并保存'}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveInlineKey}
                    className="py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium"
                  >
                    直接保存
                  </button>
                </div>
              </div>
            )}

            {aiError && (
              <div className="text-xs text-cinnabar-600 bg-cinnabar-50 border border-cinnabar-500/25 rounded-xl px-2.5 py-1.5">
                {aiError}
              </div>
            )}

            {aiTip && (
              <div className="text-xs text-jade-600 font-medium">{aiTip}</div>
            )}

            {/* DeepSeek 解析结果（支持按段一键加入笔记，也支持自由划选部分文字加入笔记） */}
            {aiParagraphs.length > 0 && (
              <div
                ref={aiBoxRef}
                className="rounded-xl bg-white border border-indigo-500/20 p-3 space-y-2.5"
              >
                <div className="space-y-2 max-h-52 overflow-y-auto no-scrollbar pr-0.5">
                  {aiParagraphs.map((para, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-paper-50/80 border border-paper-200 p-2.5 space-y-1.5"
                    >
                      <p className="text-xs leading-relaxed text-ink-900 select-text whitespace-pre-wrap">
                        {para}
                      </p>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => appendToNote(para)}
                          className="text-[11px] px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-500/25 flex items-center gap-0.5 font-medium"
                        >
                          <Plus className="w-3 h-3" />
                          此段加入笔记
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* 底部快捷复制 / 将划选的部分文字加入笔记 */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-paper-200">
                  <button
                    type="button"
                    onClick={handleAddSelectedAiText}
                    className="px-2.5 py-1 rounded-lg bg-cinnabar-50 text-cinnabar-700 border border-cinnabar-500/30 text-[11px] font-medium flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    选中部分加入笔记
                  </button>
                  <button
                    type="button"
                    onClick={() => appendToNote(aiResult)}
                    className="px-2.5 py-1 rounded-lg bg-paper-100 text-ink-700 border border-paper-300 text-[11px] font-medium"
                  >
                    全部加入笔记
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyAllAi}
                    className="px-2.5 py-1 rounded-lg bg-paper-100 text-ink-700 border border-paper-300 text-[11px] font-medium flex items-center gap-1 ml-auto"
                  >
                    <Copy className="w-3 h-3" />
                    复制全文
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 颜色与划线样式 */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-ink-500">标注墨色</div>
              <div className="flex items-center gap-2">
                {COLORS.map((c) => {
                  const meta = HIGHLIGHT_COLOR_META[c];
                  const active = color === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      title={meta.name}
                      className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-transform ${
                        meta.dotClass
                      } ${active ? 'border-ink-900 scale-110' : 'border-transparent opacity-80'}`}
                    >
                      {active && <Check className="w-4 h-4 text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-ink-500">划线样式</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setStyle('bg')}
                  className={`flex items-center justify-center gap-1 py-1.5 rounded-xl text-xs font-medium border ${
                    style === 'bg'
                      ? 'bg-cinnabar-50 text-cinnabar-700 border-cinnabar-500'
                      : 'bg-white text-ink-700 border-paper-300'
                  }`}
                >
                  <Highlighter className="w-3.5 h-3.5" />
                  底色
                </button>
                <button
                  type="button"
                  onClick={() => setStyle('underline')}
                  className={`flex items-center justify-center gap-1 py-1.5 rounded-xl text-xs font-medium border ${
                    style === 'underline'
                      ? 'bg-cinnabar-50 text-cinnabar-700 border-cinnabar-500'
                      : 'bg-white text-ink-700 border-paper-300'
                  }`}
                >
                  <Underline className="w-3.5 h-3.5" />
                  下划线
                </button>
              </div>
            </div>
          </div>

          {/* 批注笔记输入 */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-medium text-ink-500">
              <MessageSquareText className="w-3.5 h-3.5" />
              读经笔记 / 心得批注（可直接粘贴或点上方加入 DeepSeek 解释）
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="记下此句经文的感悟、义理解析或自省心得…"
              className="w-full rounded-2xl bg-white border border-paper-300 px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:border-cinnabar-500 resize-y"
            />
          </div>

          {/* 操作按钮 */}
          <div className="flex items-center gap-2.5 pt-1">
            {target.existing && onDelete && (
              <button
                type="button"
                onClick={() => {
                  onDelete(target.existing!.id);
                  onClose();
                }}
                className="px-4 py-3 rounded-2xl bg-paper-200 text-cinnabar-600 font-medium text-sm flex items-center gap-1.5 border border-paper-300"
              >
                <Trash2 className="w-4 h-4" />
                删除
              </button>
            )}
            <button
              type="submit"
              className="flex-1 py-3 rounded-2xl bg-cinnabar-500 text-paper-50 font-serif font-bold text-sm shadow-sm active:scale-[0.99]"
            >
              {target.existing ? '保存修改' : '保存划线与笔记'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
