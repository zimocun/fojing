export interface DeepSeekExplainParams {
  apiKey: string;
  baseUrl?: string;
  model?: 'deepseek-chat' | 'deepseek-reasoner';
  sutraTitle: string;
  chapterTitle: string;
  quote: string;
  contextParagraph?: string;
  customQuestion?: string;
}

function resolveChatEndpoint(baseUrl?: string): string {
  const raw = (baseUrl || '').trim().replace(/\/+$/, '');
  if (!raw) return 'https://api.deepseek.com/chat/completions';
  if (raw.endsWith('/chat/completions')) return raw;
  return `${raw}/chat/completions`;
}

/**
 * 调用 DeepSeek API 解析佛经难懂经句（纯端侧直连，API Key 仅保存在用户本机）。
 */
export async function explainSutraWithDeepSeek(
  params: DeepSeekExplainParams
): Promise<string> {
  const apiKey = params.apiKey.trim();
  if (!apiKey) {
    throw new Error('请先输入 DeepSeek API Key');
  }

  const systemPrompt = [
    '你是一位精通汉传佛教经论、善用平实清晰现代白话讲解佛经的佛学导师。',
    '请依据传统正统教理，简明透彻地解析用户选中的佛经经句，切忌生搬硬套或过度晦涩。',
    '请按以下三个小节分段输出（每节 1～3 句话，方便读者按需复制某一段记入笔记）：',
    '【白话直译】用通俗流畅的现代汉语翻译该句。',
    '【名相解释】解释句中关键佛学名相或古文生僻词（若无则略写）。',
    '【义理精要】结合所在经典主旨，点出这句话的深层含义与日常修心启发。',
    '不要使用多余的 Markdown 标题符号（如 ###）或复杂表格，保持纯文本段落整洁易读。',
  ].join('\n');

  const userLines = [
    `经典：《${params.sutraTitle}》`,
    `品/卷：${params.chapterTitle}`,
    `选中的经句：“${params.quote}”`,
  ];
  if (params.contextParagraph && params.contextParagraph !== params.quote) {
    userLines.push(`所在完整段落：${params.contextParagraph.slice(0, 400)}`);
  }
  if (params.customQuestion?.trim()) {
    userLines.push(`读者追问：${params.customQuestion.trim()}`);
  } else {
    userLines.push('请帮助我理解这句话的含义。');
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 35000);

  try {
    const endpoint = resolveChatEndpoint(params.baseUrl);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: params.model || 'deepseek-chat',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userLines.join('\n') },
        ],
        temperature: 0.4,
        max_tokens: 900,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errJson = await res.json();
        detail = errJson?.error?.message || detail;
      } catch {
        // ignore
      }
      if (res.status === 401) {
        throw new Error('DeepSeek API Key 无效或已过期，请检查 Key 是否填写正确');
      }
      if (res.status === 402) {
        throw new Error('DeepSeek 账户余额不足，请先在 DeepSeek 开放平台充值');
      }
      throw new Error(`DeepSeek 请求失败：${detail}`);
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new Error('DeepSeek 未返回有效内容，请重试');
    }
    return content;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('请求超时，请检查网络连接后重试');
    }
    throw err;
  } finally {
    window.clearTimeout(timeout);
  }
}

/**
 * 快速验证 DeepSeek API Token 与接口地址是否可用
 */
export async function testDeepSeekConnection(params: {
  apiKey: string;
  baseUrl?: string;
  model?: 'deepseek-chat' | 'deepseek-reasoner';
}): Promise<string> {
  const apiKey = params.apiKey.trim();
  if (!apiKey) {
    throw new Error('请先输入 DeepSeek API Token');
  }
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  try {
    const endpoint = resolveChatEndpoint(params.baseUrl);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: params.model || 'deepseek-chat',
        messages: [{ role: 'user', content: '请回复“连接正常”四个字。' }],
        max_tokens: 16,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errJson = await res.json();
        detail = errJson?.error?.message || detail;
      } catch {
        // ignore
      }
      if (res.status === 401) throw new Error('Token 无效或已过期（401）');
      if (res.status === 402) throw new Error('账户余额不足（402），请先充值');
      if (res.status === 404) throw new Error('API 地址有误（404），请检查接口路径');
      throw new Error(`验证失败：${detail}`);
    }
    const data = await res.json();
    const reply = data?.choices?.[0]?.message?.content?.trim();
    return reply ? `连接成功！DeepSeek 可正常使用` : '连接成功！';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('连接超时（15秒），请检查网络或 API 地址');
    }
    throw err;
  } finally {
    window.clearTimeout(timeout);
  }
}
