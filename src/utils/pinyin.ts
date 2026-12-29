import { pinyin } from 'pinyin-pro';
import { RARE_HAN_PINYIN } from './rarePinyinMap';

/**
 * 佛经专有读音校对表（按词长从长到短优先匹配，严格按 Unicode 码点对齐，绝不错位）
 */
const BUDDHIST_PINYIN_OVERRIDES: Array<[string, string[]]> = [
  ['阿耨多罗三藐三菩提', ['ā', 'nòu', 'duō', 'luó', 'sān', 'miǎo', 'sān', 'pú', 'tí']],
  ['摩诃般若波罗蜜多', ['mó', 'hē', 'bō', 'rě', 'bō', 'luó', 'mì', 'duō']],
  ['般若波罗蜜多', ['bō', 'rě', 'bō', 'luó', 'mì', 'duō']],
  ['般若波罗蜜', ['bō', 'rě', 'bō', 'luó', 'mì']],
  ['祇树给孤独园', ['qí', 'shù', 'jǐ', 'gū', 'dú', 'yuán']],
  ['摩诃拘𫄨罗', ['mó', 'hē', 'jū', 'chī', 'luó']],
  ['摩诃俱𫄧罗', ['mó', 'hē', 'jù', 'chī', 'luó']],
  ['摩诃俱絺罗', ['mó', 'hē', 'jù', 'chī', 'luó']],
  ['波罗僧揭谛', ['bō', 'luó', 'sēng', 'jiē', 'dì']],
  ['波罗揭谛', ['bō', 'luó', 'jiē', 'dì']],
  ['阿㝹楼驮', ['ā', 'nóu', 'lóu', 'tuó']],
  ['阿鞞跋致', ['ā', 'pí', 'bá', 'zhì']],
  ['迦陵频伽', ['jiā', 'líng', 'pín', 'qié']],
  ['阿弥陀佛', ['ā', 'mí', 'tuó', 'fó']],
  ['阿閦鞞佛', ['ā', 'chù', 'pí', 'fó']],
  ['摩诃迦叶', ['mó', 'hē', 'jiā', 'shè']],
  ['毗卢遮那', ['pí', 'lú', 'zhē', 'nà']],
  ['耆阇崛山', ['qí', 'shé', 'jué', 'shān']],
  ['曼陀罗华', ['màn', 'tuó', 'luó', 'huá']],
  ['曼殊沙华', ['màn', 'shū', 'shā', 'huá']],
  ['不可思议', ['bù', 'kě', 'sī', 'yì']],
  ['应无所住', ['yīng', 'wú', 'suǒ', 'zhù']],
  ['阿弥陀', ['ā', 'mí', 'tuó']],
  ['阿难陀', ['ā', 'nán', 'tuó']],
  ['阿僧祇', ['ā', 'sēng', 'qí']],
  ['阿罗汉', ['ā', 'luó', 'hàn']],
  ['阿修罗', ['ā', 'xiū', 'luó']],
  ['阿兰若', ['ā', 'lán', 'rě']],
  ['须菩提', ['xū', 'pú', 'tí']],
  ['舍利弗', ['shè', 'lì', 'fú']],
  ['目犍连', ['mù', 'jiān', 'lián']],
  ['大迦叶', ['dà', 'jiā', 'shè']],
  ['迦旃延', ['jiā', 'zhān', 'yán']],
  ['维摩诘', ['wéi', 'mó', 'jié']],
  ['优婆塞', ['yōu', 'pó', 'sè']],
  ['优婆夷', ['yōu', 'pó', 'yí']],
  ['优昙钵', ['yōu', 'tán', 'bō']],
  ['陀罗尼', ['tuó', 'luó', 'ní']],
  ['三摩地', ['sān', 'mó', 'dì']],
  ['婆伽梵', ['pó', 'qié', 'fàn']],
  ['给孤独', ['jǐ', 'gū', 'dú']],
  ['舍卫国', ['shè', 'wèi', 'guó']],
  ['阎浮提', ['yán', 'fú', 'tí']],
  ['恒河沙', ['héng', 'hé', 'shā']],
  ['须陀洹', ['xū', 'tuó', 'huán']],
  ['斯陀含', ['sī', 'tuó', 'hán']],
  ['阿那含', ['ā', 'nà', 'hán']],
  ['歌利王', ['gē', 'lì', 'wáng']],
  ['燃灯佛', ['rán', 'dēng', 'fó']],
  ['如来藏', ['rú', 'lái', 'zàng']],
  ['最上乘', ['zuì', 'shàng', 'shèng']],
  ['菩萨行', ['pú', 'sà', 'xíng']],
  ['四句偈', ['sì', 'jù', 'jì']],
  ['应如是', ['yīng', 'rú', 'shì']],
  ['萨婆诃', ['sà', 'pó', 'hē']],
  ['南无', ['ná', 'mó']],
  ['般若', ['bō', 'rě']],
  ['阿难', ['ā', 'nán']],
  ['阿鼻', ['ā', 'bí']],
  ['迦叶', ['jiā', 'shè']],
  ['摩诃', ['mó', 'hē']],
  ['伽蓝', ['qié', 'lán']],
  ['刹那', ['chà', 'nà']],
  ['刹土', ['chà', 'tǔ']],
  ['佛刹', ['fó', 'chà']],
  ['涅槃', ['niè', 'pán']],
  ['菩萨', ['pú', 'sà']],
  ['菩提', ['pú', 'tí']],
  ['比丘', ['bǐ', 'qiū']],
  ['沙门', ['shā', 'mén']],
  ['三昧', ['sān', 'mèi']],
  ['楞严', ['léng', 'yán']],
  ['华严', ['huá', 'yán']],
  ['法华', ['fǎ', 'huá']],
  ['莲华', ['lián', 'huá']],
  ['天华', ['tiān', 'huá']],
  ['供养', ['gòng', 'yǎng']],
  ['大乘', ['dà', 'shèng']],
  ['小乘', ['xiǎo', 'shèng']],
  ['一乘', ['yī', 'shèng']],
  ['三乘', ['sān', 'shèng']],
  ['地藏', ['dì', 'zàng']],
  ['大藏', ['dà', 'zàng']],
  ['藏经', ['zàng', 'jīng']],
  ['法藏', ['fǎ', 'zàng']],
  ['长老', ['zhǎng', 'lǎo']],
  ['长者', ['zhǎng', 'zhě']],
  ['校量', ['jiào', 'liáng']],
  ['无量', ['wú', 'liàng']],
  ['重宣', ['chóng', 'xuān']],
  ['偈颂', ['jì', 'sòng']],
  ['说偈', ['shuō', 'jì']],
  ['偈曰', ['jì', 'yuē']],
  ['极乐', ['jí', 'lè']],
  ['安乐', ['ān', 'lè']],
  ['快乐', ['kuài', 'lè']],
  ['苦乐', ['kǔ', 'lè']],
  ['法乐', ['fǎ', 'lè']],
  ['梵音', ['fàn', 'yīn']],
  ['梵天', ['fàn', 'tiān']],
  ['梵行', ['fàn', 'xíng']],
  ['解脱', ['jiě', 'tuō']],
  ['信解', ['xìn', 'jiě']],
  ['执着', ['zhí', 'zhuó']],
  ['不着', ['bù', 'zhuó']],
  ['贪着', ['tān', 'zhuó']],
  ['着相', ['zhuó', 'xiàng']],
  ['行愿', ['xíng', 'yuàn']],
  ['净行', ['jìng', 'xíng']],
  ['修行', ['xiū', 'xíng']],
  ['宿世', ['sù', 'shì']],
  ['宿命', ['sù', 'mìng']],
  ['称念', ['chēng', 'niàn']],
  ['称赞', ['chēng', 'zàn']],
  ['称扬', ['chēng', 'yáng']],
  ['称名', ['chēng', 'míng']],
  ['应当', ['yīng', 'dāng']],
  ['揭谛', ['jiē', 'dì']],
  ['娑婆', ['suō', 'pó']],
  ['须弥', ['xū', 'mí']],
  ['度脱', ['dù', 'tuō']],
  ['普度', ['pǔ', 'dù']],
  ['超度', ['chāo', 'dù']],
];

// 预先拆分为码点数组，彻底避免 UTF-16 代理对导致 indexOf 错位
const COMPILED_OVERRIDES: Array<[string[], string[]]> = BUDDHIST_PINYIN_OVERRIDES.map(
  ([term, pys]) => [Array.from(term), pys]
);

// 单字常见佛经特殊读音兜底
const SINGLE_CHAR_OVERRIDES: Record<string, string> = {
  偈: 'jì',
  刹: 'chà',
  梵: 'fàn',
  呗: 'bài',
  祇: 'qí',
  阇: 'shé',
  閦: 'chù',
  鞞: 'pí',
  耨: 'nòu',
  藐: 'miǎo',
  诃: 'hē',
  娑: 'suō',
  洹: 'huán',
  犍: 'jiān',
  旃: 'zhān',
  昙: 'tán',
  毗: 'pí',
  毘: 'pí',
  絺: 'chī',
  '𫄨': 'chī',
  '𫄧': 'chī',
  '㝹': 'nóu',
  栴: 'zhān',
  睺: 'hóu',
  憍: 'jiāo',
  嚧: 'lú',
  唎: 'lì',
  佉: 'qié',
  墀: 'chí',
  醯: 'xī',
  皤: 'pó',
  怛: 'dá',
  罥: 'juàn',
  躄: 'bì',
  杻: 'chǒu',
  蚖: 'yuán',
  蝮: 'fù',
  澍: 'shù',
  祴: 'gé',
};

// 覆盖全部 Unicode 汉字区（含基本区、Ext A/B/C/D/E/F/G 及兼容区）
const HAN_REGEX = /\p{Script=Han}/u;

export interface CharPinyin {
  char: string;
  pinyin: string; // 空字符串表示标点或非汉字
  isHanzi: boolean;
}

const paragraphCache = new Map<string, CharPinyin[]>();

function getSingleCharFallbackPinyin(ch: string): string {
  if (SINGLE_CHAR_OVERRIDES[ch]) return SINGLE_CHAR_OVERRIDES[ch];
  if (RARE_HAN_PINYIN[ch]) return RARE_HAN_PINYIN[ch];
  const py = pinyin(ch);
  if (py && py !== ch && !HAN_REGEX.test(py)) return py;
  return '';
}

/**
 * 将一段佛经文本转为逐字带拼音的数组：
 * 1. 按纯 BMP 分段调用 pinyin-pro，杜绝非 BMP 生僻字（代理对）造成整段拼音错位；
 * 2. 结合 Unicode Unihan 生僻字表与佛经专词校对表，按码点精确覆盖。
 */
export function getParagraphPinyin(text: string): CharPinyin[] {
  const cached = paragraphCache.get(text);
  if (cached) return cached;

  const chars = Array.from(text);
  const aligned: string[] = new Array(chars.length).fill('');

  // 按连续 BMP 片段分块注音（保证每块内 UTF-16 长度 === 码点长度）
  let i = 0;
  while (i < chars.length) {
    const cp = chars[i].codePointAt(0) ?? 0;
    if (cp > 0xffff) {
      // 非 BMP 扩展汉字（如 𫄧、𤦲 等）直接查生僻字表
      aligned[i] = HAN_REGEX.test(chars[i]) ? getSingleCharFallbackPinyin(chars[i]) : '';
      i++;
      continue;
    }

    const start = i;
    while (i < chars.length && (chars[i].codePointAt(0) ?? 0) <= 0xffff) {
      i++;
    }
    const segChars = chars.slice(start, i);
    const segText = segChars.join('');
    const segPinyins = pinyin(segText, { type: 'array', nonZh: 'spaced' });

    if (segPinyins.length === segChars.length) {
      for (let k = 0; k < segChars.length; k++) {
        const ch = segChars[k];
        if (!HAN_REGEX.test(ch)) {
          aligned[start + k] = '';
        } else {
          const py = segPinyins[k];
          aligned[start + k] =
            py && py !== ch && !HAN_REGEX.test(py) ? py : getSingleCharFallbackPinyin(ch);
        }
      }
    } else {
      for (let k = 0; k < segChars.length; k++) {
        const ch = segChars[k];
        aligned[start + k] = HAN_REGEX.test(ch) ? getSingleCharFallbackPinyin(ch) : '';
      }
    }
  }

  // 应用单字佛经兜底读音
  for (let idx = 0; idx < chars.length; idx++) {
    const ch = chars[idx];
    if (!HAN_REGEX.test(ch)) {
      aligned[idx] = '';
    } else if (SINGLE_CHAR_OVERRIDES[ch]) {
      aligned[idx] = SINGLE_CHAR_OVERRIDES[ch];
    } else if (!aligned[idx] && RARE_HAN_PINYIN[ch]) {
      aligned[idx] = RARE_HAN_PINYIN[ch];
    }
  }

  // 按码点数组精确匹配佛经专有词组（彻底消除 UTF-16 indexOf 错位！）
  for (const [termChars, pys] of COMPILED_OVERRIDES) {
    const tLen = termChars.length;
    if (tLen === 0 || tLen > chars.length) continue;
    for (let pos = 0; pos <= chars.length - tLen; pos++) {
      let matched = true;
      for (let k = 0; k < tLen; k++) {
        if (chars[pos + k] !== termChars[k]) {
          matched = false;
          break;
        }
      }
      if (matched) {
        for (let k = 0; k < tLen && k < pys.length; k++) {
          aligned[pos + k] = pys[k];
        }
        pos += tLen - 1;
      }
    }
  }

  const result: CharPinyin[] = chars.map((char, idx) => ({
    char,
    pinyin: HAN_REGEX.test(char) ? aligned[idx] : '',
    isHanzi: HAN_REGEX.test(char),
  }));

  if (paragraphCache.size > 600) {
    paragraphCache.clear();
  }
  paragraphCache.set(text, result);
  return result;
}
