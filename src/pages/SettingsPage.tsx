import React, { useRef, useState } from 'react';
import {
  Monitor,
  Smartphone,
  Download,
  Upload,
  FilePlus2,
  BookOpen,
  Highlighter,
  Bookmark,
  CheckCircle2,
  Trash2,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { AppDatabase, ReaderSettings, Sutra } from '../types';
import { generateId } from '../utils/storage';
import { testDeepSeekConnection } from '../utils/deepseek';

interface SettingsPageProps {
  db: AppDatabase;
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void;
  onImportDatabase: (nextDb: AppDatabase) => void;
  onAddCustomSutra: (sutra: Sutra) => void;
  onDeleteCustomSutra: (id: string) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  db,
  onUpdateSettings,
  onImportDatabase,
  onAddCustomSutra,
  onDeleteCustomSutra,
}) => {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const txtInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [dsTesting, setDsTesting] = useState(false);
  const [dsTestResult, setDsTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleTestDeepSeek = async () => {
    setDsTesting(true);
    setDsTestResult(null);
    try {
      const msg = await testDeepSeekConnection({
        apiKey: settings.deepseekApiKey || '',
        baseUrl: settings.deepseekBaseUrl,
        model: settings.deepseekModel || 'deepseek-chat',
      });
      setDsTestResult({ ok: true, msg });
    } catch (err) {
      setDsTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : '验证失败',
      });
    } finally {
      setDsTesting(false);
    }
  };

  const notify = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 2600);
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `佛经数据备份_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('已导出 JSON 备份文件');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppDatabase;
        if (parsed && Array.isArray(parsed.annotations) && parsed.settings) {
          onImportDatabase(parsed);
          notify('备份恢复成功');
        } else {
          notify('备份文件格式不正确');
        }
      } catch {
        notify('解析备份文件失败');
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleImportTxtSutra = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '').trim();
      if (!content) {
        notify('文件内容为空');
        return;
      }
      const baseName = file.name.replace(/\.txt$/i, '');
      const paragraphs = content
        .split(/\r?\n+/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0);

      // 每 30 段自动分为一卷，避免长经文单页过长
      const chunkSize = 30;
      const chapters = [];
      for (let i = 0; i < paragraphs.length; i += chunkSize) {
        const volIndex = Math.floor(i / chunkSize) + 1;
        chapters.push({
          id: generateId(`ch${volIndex}`),
          title: paragraphs.length > chunkSize ? `第 ${volIndex} 卷` : '全卷',
          paragraphs: paragraphs.slice(i, i + chunkSize),
        });
      }

      const newSutra: Sutra = {
        id: generateId('custom'),
        title: baseName,
        shortTitle: baseName.slice(0, 5),
        translator: '本地导入经本',
        category: 'dacheng',
        editionNote: `自定义导入 · 共 ${paragraphs.length} 段`,
        intro: paragraphs[0]?.slice(0, 60) || '本地导入的佛经文本，支持自动拼音注音、划线与笔记。',
        coverColor: 'indigo',
        chapters,
        isCustom: true,
      };
      onAddCustomSutra(newSutra);
      notify(`已导入《${baseName}》，可在藏经阁诵读`);
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const settings = db.settings;

  return (
    <div className="px-4 pt-3 pb-6 space-y-4">
      <div>
        <h1 className="font-serif font-bold text-lg text-ink-900">修习与设置</h1>
        <p className="text-xs text-ink-400">墨水屏适配 · 经本导入 · 本地数据备份</p>
      </div>

      {statusMsg && (
        <div className="px-3.5 py-2.5 rounded-2xl bg-cinnabar-50 border border-cinnabar-500/35 text-xs font-medium text-cinnabar-700">
          {statusMsg}
        </div>
      )}

      {/* 修习数据概览 */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl bg-paper-50 border border-paper-300/85 p-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-cinnabar-50 text-cinnabar-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg font-serif font-bold text-ink-900">{db.chantLogs.length}</div>
            <div className="text-xs text-ink-400">累计诵经遍数</div>
          </div>
        </div>

        <div className="rounded-2xl bg-paper-50 border border-paper-300/85 p-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gold-100 text-gold-600 flex items-center justify-center">
            <Highlighter className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg font-serif font-bold text-ink-900">{db.annotations.length}</div>
            <div className="text-xs text-ink-400">划线与批注数</div>
          </div>
        </div>

        <div className="rounded-2xl bg-paper-50 border border-paper-300/85 p-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Bookmark className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg font-serif font-bold text-ink-900">{db.bookmarks.length}</div>
            <div className="text-xs text-ink-400">经文书签数</div>
          </div>
        </div>

        <div className="rounded-2xl bg-paper-50 border border-paper-300/85 p-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-jade-50 text-jade-600 flex items-center justify-center">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="text-lg font-serif font-bold text-ink-900">
              {Object.keys(db.progress).length}
            </div>
            <div className="text-xs text-ink-400">已阅经典部数</div>
          </div>
        </div>
      </div>

      {/* 显示与设备适配 */}
      <div className="rounded-2xl bg-paper-50 border border-paper-300/85 divide-y divide-paper-200">
        {/* 经文字号与间距快捷调节 */}
        <div className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-ink-900">经文阅读字号</div>
              <div className="text-xs text-ink-400">默认 32px，支持 16px – 42px 自由调节</div>
            </div>
            <span className="text-sm font-serif font-bold text-cinnabar-600">
              {settings.fontSizePx ?? 32} px
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {[24, 28, 32, 36, 40].map((px) => (
              <button
                key={px}
                type="button"
                onClick={() => onUpdateSettings({ fontSizePx: px })}
                className={`py-1.5 rounded-xl text-xs font-medium border ${
                  (settings.fontSizePx ?? 32) === px
                    ? 'bg-cinnabar-50 text-cinnabar-700 border-cinnabar-500 font-bold'
                    : 'bg-white text-ink-700 border-paper-300'
                }`}
              >
                {px}px
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Monitor className="w-5 h-5 text-ink-700 shrink-0" />
            <div>
              <div className="text-sm font-medium text-ink-900">墨水屏高对比模式</div>
              <div className="text-xs text-ink-400">纯白底黑字、关闭动画残影（适配 Bigme 等墨水屏平板）</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({
                einkMode: !settings.einkMode,
                theme: !settings.einkMode ? 'eink' : 'paper',
              })
            }
            className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold ${
              settings.einkMode
                ? 'bg-ink-900 text-white'
                : 'bg-paper-200 text-ink-700'
            }`}
          >
            {settings.einkMode ? '已开启' : '关闭'}
          </button>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BookOpen className="w-5 h-5 text-ink-700 shrink-0" />
            <div>
              <div className="text-sm font-medium text-ink-900">默认显示拼音注音</div>
              <div className="text-xs text-ink-400">阅读所有内置及导入经文时自动加注标准佛经拼音</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ showPinyin: !settings.showPinyin })}
            className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold ${
              settings.showPinyin
                ? 'bg-cinnabar-500 text-paper-50'
                : 'bg-paper-200 text-ink-700'
            }`}
          >
            {settings.showPinyin ? '已开启' : '关闭'}
          </button>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Smartphone className="w-5 h-5 text-ink-700 shrink-0" />
            <div>
              <div className="text-sm font-medium text-ink-900">宽屏手机框预览</div>
              <div className="text-xs text-ink-400">在电脑或横屏平板上居中显示手机边框样式</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ desktopPhoneFrame: !settings.desktopPhoneFrame })}
            className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold ${
              settings.desktopPhoneFrame
                ? 'bg-cinnabar-500 text-paper-50'
                : 'bg-paper-200 text-ink-700'
            }`}
          >
            {settings.desktopPhoneFrame ? '已开启' : '关闭'}
          </button>
        </div>
      </div>

      {/* DeepSeek 佛学义理解析配置 */}
      <div className="rounded-2xl bg-paper-50 border border-paper-300/85 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <div className="font-serif font-bold text-sm text-ink-900">
              DeepSeek 佛经义理解析
            </div>
          </div>
          <span
            className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
              settings.deepseekApiKey
                ? 'bg-jade-50 text-jade-600 border border-jade-500/30'
                : 'bg-paper-200 text-ink-500'
            }`}
          >
            {settings.deepseekApiKey ? '已配置' : '未配置'}
          </span>
        </div>
        <p className="text-xs text-ink-400">
          填入您的 DeepSeek API Token 与接口地址（仅保存在本机），阅读时点击难懂经句即可请 DeepSeek 解析并一键复制部分内容记入笔记。
        </p>

        <div className="space-y-2">
          <div>
            <label className="block text-xs text-ink-500 mb-1">API Token / Key</label>
            <input
              type="password"
              value={settings.deepseekApiKey || ''}
              onChange={(e) => onUpdateSettings({ deepseekApiKey: e.target.value.trim() })}
              placeholder="sk-..."
              className="w-full px-3 py-2 rounded-xl bg-white border border-paper-300 text-xs text-ink-900 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs text-ink-500 mb-1">
              API 地址（留空默认官方 https://api.deepseek.com）
            </label>
            <input
              type="text"
              value={settings.deepseekBaseUrl || ''}
              onChange={(e) => onUpdateSettings({ deepseekBaseUrl: e.target.value.trim() })}
              placeholder="https://api.deepseek.com"
              className="w-full px-3 py-2 rounded-xl bg-white border border-paper-300 text-xs text-ink-900 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-ink-500">推理模型</span>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { key: 'deepseek-chat', label: 'DeepSeek-V3（快速）' },
                  { key: 'deepseek-reasoner', label: 'DeepSeek-R1（深度）' },
                ] as const
              ).map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => onUpdateSettings({ deepseekModel: m.key })}
                  className={`px-2.5 py-1 rounded-xl text-xs font-medium border ${
                    (settings.deepseekModel || 'deepseek-chat') === m.key
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-ink-700 border-paper-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* 一键验证连接按钮 */}
          <div className="pt-1 flex items-center gap-2">
            <button
              type="button"
              disabled={dsTesting}
              onClick={handleTestDeepSeek}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-60"
            >
              {dsTesting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  正在验证…
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  验证 Token 是否可用
                </>
              )}
            </button>
            {settings.deepseekApiKey && (
              <button
                type="button"
                onClick={() => {
                  onUpdateSettings({ deepseekApiKey: '', deepseekBaseUrl: '' });
                  setDsTestResult(null);
                  notify('已清除 DeepSeek 配置');
                }}
                className="px-3 py-2 rounded-xl bg-paper-100 border border-paper-300 text-xs text-ink-600"
              >
                清除
              </button>
            )}
          </div>

          {dsTestResult && (
            <div
              className={`text-xs px-3 py-2 rounded-xl border ${
                dsTestResult.ok
                  ? 'bg-jade-50 text-jade-600 border-jade-500/30 font-medium'
                  : 'bg-cinnabar-50 text-cinnabar-600 border-cinnabar-500/30'
              }`}
            >
              {dsTestResult.ok ? '✓ ' : '✗ '}
              {dsTestResult.msg}
            </div>
          )}
        </div>
      </div>

      {/* 导入自定义 TXT 佛经 */}
      <div className="rounded-2xl bg-paper-50 border border-paper-300/85 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-serif font-bold text-sm text-ink-900">导入本地 TXT 佛经</div>
            <div className="text-xs text-ink-400 mt-0.5">
              可导入任意 UTF-8 文本格式全本经书，自动分卷、注音、划线与笔记
            </div>
          </div>
          <button
            type="button"
            onClick={() => txtInputRef.current?.click()}
            className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cinnabar-500 text-paper-50 text-xs font-medium"
          >
            <FilePlus2 className="w-4 h-4" />
            导入 TXT
          </button>
          <input
            ref={txtInputRef}
            type="file"
            accept=".txt,text/plain"
            onChange={handleImportTxtSutra}
            className="hidden"
          />
        </div>

        {db.customSutras.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-paper-200">
            <div className="text-xs text-ink-500">已导入经本</div>
            {db.customSutras.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-paper-100 text-xs"
              >
                <span className="font-serif font-medium text-ink-900">《{s.title}》</span>
                <button
                  type="button"
                  onClick={() => onDeleteCustomSutra(s.id)}
                  className="text-ink-400 hover:text-cinnabar-600 p-1"
                  title="删除"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 数据备份与恢复 */}
      <div className="rounded-2xl bg-paper-50 border border-paper-300/85 p-4 space-y-3">
        <div>
          <div className="font-serif font-bold text-sm text-ink-900">数据备份与迁移</div>
          <div className="text-xs text-ink-400 mt-0.5">
            所有划线、笔记、书签与诵经记录均离线存储在本地设备，可随时导出备份
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleExportBackup}
            className="py-2.5 rounded-xl bg-paper-100 border border-paper-300 text-xs font-medium text-ink-800 flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            导出 JSON 备份
          </button>
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="py-2.5 rounded-xl bg-paper-100 border border-paper-300 text-xs font-medium text-ink-800 flex items-center justify-center gap-1.5"
          >
            <Upload className="w-4 h-4" />
            导入恢复备份
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportBackup}
            className="hidden"
          />
        </div>
      </div>
    </div>
  );
};
