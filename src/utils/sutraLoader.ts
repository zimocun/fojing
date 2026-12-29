import { SutraChapter } from '../types';

interface ShardedSutraIndex {
  sharded: true;
  chapters: Array<{
    id: string;
    title: string;
    paragraphCount: number;
    file: string;
  }>;
}

const indexCache = new Map<string, SutraChapter[]>();
const shardChapterCache = new Map<string, SutraChapter>();

/**
 * 加载经书目录（普通经书一次性加载全文；超长巨著如《大般若经》《瑜伽师地论》《华严经》采用分卷按需加载，毫秒级响应）
 */
export async function loadSutraChapters(sutraId: string): Promise<SutraChapter[]> {
  const cached = indexCache.get(sutraId);
  if (cached) return cached;

  const res = await fetch(`./sutras/${sutraId}.json`);
  if (!res.ok) {
    throw new Error(`加载经文失败: ${sutraId} (${res.status})`);
  }
  const data = (await res.json()) as SutraChapter[] | ShardedSutraIndex;

  if (Array.isArray(data)) {
    indexCache.set(sutraId, data);
    return data;
  }

  if (data && data.sharded && Array.isArray(data.chapters)) {
    const chapters: SutraChapter[] = data.chapters.map((entry) => ({
      id: entry.id,
      title: entry.title,
      paragraphCount: entry.paragraphCount,
      shardFile: entry.file,
      paragraphs: [],
    }));
    indexCache.set(sutraId, chapters);
    return chapters;
  }

  throw new Error(`经文数据格式无效: ${sutraId}`);
}

/**
 * 按需加载分卷巨著中的单品/单卷正文，带内存缓存。
 */
export async function loadChapterParagraphs(
  sutraId: string,
  chapter: SutraChapter
): Promise<SutraChapter> {
  if (chapter.paragraphs.length > 0 || !chapter.shardFile) {
    return chapter;
  }
  const cacheKey = `${sutraId}:${chapter.id}`;
  const cached = shardChapterCache.get(cacheKey);
  if (cached) return cached;

  const res = await fetch(`./sutras/${chapter.shardFile}`);
  if (!res.ok) {
    throw new Error(`加载经卷失败: ${chapter.title} (${res.status})`);
  }
  const fullChapter = (await res.json()) as SutraChapter;
  const merged: SutraChapter = {
    ...chapter,
    paragraphs: fullChapter.paragraphs || [],
    paragraphCount: (fullChapter.paragraphs || []).length,
  };
  shardChapterCache.set(cacheKey, merged);
  return merged;
}
