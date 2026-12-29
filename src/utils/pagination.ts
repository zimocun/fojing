export interface PageSlice {
  top: number;
  bottom: number;
  clipHeight: number;
}

interface LineBand {
  top: number;
  bottom: number;
}

/**
 * 精确测量容器内所有视觉行（包括拼音注音格子 .sutra-ruby、纯文本行、标题与批注块），
 * 按当前视口高度切割出绝对不裁切半行文字的页面切片列表。
 */
export function computeLineAlignedPages(
  contentEl: HTMLElement,
  viewportHeight: number
): PageSlice[] {
  const safeH = Math.max(120, Math.floor(viewportHeight) - 12);
  const baseRect = contentEl.getBoundingClientRect();
  const rawRects: LineBand[] = [];

  // 1. 章节标题块（作为整体行带）
  const headerEl = contentEl.querySelector('[data-page-block="header"]');
  if (headerEl) {
    const r = headerEl.getBoundingClientRect();
    if (r.height > 0) {
      rawRects.push({ top: r.top - baseRect.top, bottom: r.bottom - baseRect.top });
    }
  }

  // 2. 拼音模式：采集所有 .sutra-ruby 的垂直范围
  const rubies = contentEl.querySelectorAll('.sutra-ruby');
  if (rubies.length > 0) {
    for (let i = 0; i < rubies.length; i++) {
      const r = rubies[i].getBoundingClientRect();
      if (r.height > 0) {
        rawRects.push({ top: r.top - baseRect.top, bottom: r.bottom - baseRect.top });
      }
    }
  } else {
    // 3. 无拼音模式：用 Range.getClientRects() 采集每一段纯文本的精确视觉行
    const paras = contentEl.querySelectorAll('[data-para-text]');
    const range = document.createRange();
    for (let i = 0; i < paras.length; i++) {
      const pEl = paras[i];
      const walker = document.createTreeWalker(pEl, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        if (!node.textContent || !node.textContent.trim()) continue;
        range.selectNodeContents(node);
        const rects = range.getClientRects();
        for (let j = 0; j < rects.length; j++) {
          const r = rects[j];
          if (r.height > 0 && r.width > 0) {
            rawRects.push({ top: r.top - baseRect.top, bottom: r.bottom - baseRect.top });
          }
        }
      }
    }
    range.detach?.();
  }

  // 4. 批注预览块与章节底部打卡块
  const extraBlocks = contentEl.querySelectorAll('[data-page-block="note"], [data-page-block="footer"]');
  for (let i = 0; i < extraBlocks.length; i++) {
    const r = extraBlocks[i].getBoundingClientRect();
    if (r.height > 0) {
      rawRects.push({ top: r.top - baseRect.top, bottom: r.bottom - baseRect.top });
    }
  }

  if (rawRects.length === 0) {
    const totalH = Math.max(1, contentEl.scrollHeight);
    return [{ top: 0, bottom: totalH, clipHeight: Math.min(safeH, totalH) }];
  }

  // 按 top 排序并合并同一水平行的垂直区间（避免同一行内不同字符/标点产生微小高度差）
  rawRects.sort((a, b) => a.top - b.top);
  const bands: LineBand[] = [];
  for (const r of rawRects) {
    const last = bands[bands.length - 1];
    if (last && r.top < last.bottom - 2) {
      if (r.bottom > last.bottom) last.bottom = r.bottom;
    } else {
      bands.push({ top: r.top, bottom: r.bottom });
    }
  }

  // 贪心按整行装页：确保每一页的顶部第一行和底部最后一行都 100% 完整，绝不出现半行字
  const pages: PageSlice[] = [];
  let idx = 0;
  const pad = 4;

  while (idx < bands.length) {
    const firstBand = bands[idx];
    const pageTop = Math.max(0, Math.floor(firstBand.top - pad));
    let lastIdx = idx;

    while (lastIdx + 1 < bands.length) {
      const nextBand = bands[lastIdx + 1];
      const candidateBottom = Math.ceil(nextBand.bottom + pad);
      if (candidateBottom - pageTop <= safeH) {
        lastIdx++;
      } else {
        break;
      }
    }

    const pageBottom = Math.ceil(bands[lastIdx].bottom + pad);
    const clipHeight = Math.max(1, pageBottom - pageTop);
    pages.push({ top: pageTop, bottom: pageBottom, clipHeight });
    idx = lastIdx + 1;
  }

  return pages.length > 0
    ? pages
    : [{ top: 0, bottom: safeH, clipHeight: safeH }];
}
