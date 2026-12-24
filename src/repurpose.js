/**
 * onesource-studio — Core Content Repurposing Engine
 *
 * Zero-dependency, local-first repurposing engine for Node.js 20+.
 * Converts a single note, article, or script into:
 *  - YouTube Shorts script (`youtube`)
 *  - Threads hook thread (`threads`)
 *  - Instagram 5-slide carousel (`insta`)
 *  - Newsletter draft (`newsletter`)
 *
 * Works immediately offline using deterministic rule/template extraction,
 * with optional BYOK AI enhancement via Gemini, OpenAI, or local Ollama.
 */

export const CHANNEL_FORMATS = ['youtube', 'threads', 'insta', 'newsletter'];
export const VALID_FORMATS = ['all', ...CHANNEL_FORMATS];
export const VALID_LANGS = ['ko', 'en'];
export const VALID_PROVIDERS = ['local', 'auto', 'gemini', 'openai', 'ollama'];

const STOPWORDS = new Set([
  // English
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'your', 'have', 'are',
  'was', 'were', 'will', 'would', 'could', 'should', 'into', 'about', 'there',
  'their', 'they', 'them', 'what', 'when', 'where', 'which', 'while', 'just',
  'more', 'most', 'some', 'than', 'then', 'also', 'very', 'only', 'over',
  'make', 'made', 'like', 'even', 'much', 'many', 'such', 'each', 'been',
  'being', 'does', 'doing', 'done', 'not', 'but', 'can', 'all', 'any', 'how',
  'why', 'who', 'you', 'our', 'out', 'use', 'using', 'one', 'two', 'get',
  // Korean common particles/fillers
  '그리고', '하지만', '그러나', '그래서', '때문', '통해', '위해', '대한', '관련',
  '있는', '없는', '하는', '되는', '입니다', '합니다', '있습니다', '없습니다',
  '것입니다', '수있습니다', '가장', '매우', '정말', '진짜', '그냥', '이제',
  '바로', '모든', '어떤', '이런', '저런', '그런', '우리', '여러분', '이것',
  '그것', '저것', '여기', '거기', '지금', '오늘', '내일', '다시', '먼저',
]);

/**
 * Strip YAML frontmatter and normalize line endings.
 */
function stripFrontmatter(raw) {
  const normalized = String(raw ?? '').replace(/\r\n/g, '\n').trim();
  if (normalized.startsWith('---\n')) {
    const endIdx = normalized.indexOf('\n---', 4);
    if (endIdx !== -1) {
      return normalized.slice(endIdx + 4).trim();
    }
  }
  return normalized;
}

/**
 * Clean inline Markdown syntax for readable plain text.
 */
function stripMarkdownInline(text) {
  return text
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/^>\s*/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Split text into clean sentences.
 */
function splitSentences(text) {
  const cleaned = stripMarkdownInline(text);
  if (!cleaned) return [];
  return cleaned
    .split(/(?<=[.!?。])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);
}

/**
 * Truncate text cleanly at word boundary if possible.
 */
function truncate(text, maxLen) {
  const s = String(text ?? '').trim();
  if (s.length <= maxLen) return s;
  const sliced = s.slice(0, Math.max(0, maxLen - 1)).trim();
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut}…`;
}

/**
 * Extract top keywords for hashtag generation.
 */
function extractKeywords(text, limit = 5) {
  const clean = stripMarkdownInline(text).toLowerCase();
  const tokens = clean.match(/[가-힣]{2,}|[a-z][a-z0-9-]{2,}/g) ?? [];
  const freq = new Map();

  for (const token of tokens) {
    if (STOPWORDS.has(token)) continue;
    if (/^\d+$/.test(token)) continue;
    freq.set(token, (freq.get(token) ?? 0) + 1);
  }

  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, limit)
    .map(([word]) => word);
}

/**
 * Parse raw text or Markdown into structured creator metadata and takeaways.
 *
 * @param {string} rawText
 * @returns {object} parsed structure
 */
export function parseSource(rawText) {
  const body = stripFrontmatter(rawText);
  if (!body) {
    throw new Error('Input text is empty. Provide a note, article, or script.');
  }

  const lines = body.split('\n');
  let title = '';
  const headings = [];
  const bullets = [];
  const paragraphLines = [];
  let inCodeBlock = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock || !line) {
      if (paragraphLines.length > 0 && paragraphLines[paragraphLines.length - 1] !== '') {
        paragraphLines.push('');
      }
      continue;
    }

    const h1Match = line.match(/^#\s+(.+)$/);
    if (h1Match && !title) {
      title = stripMarkdownInline(h1Match[1]);
      continue;
    }

    const headingMatch = line.match(/^#{2,6}\s+(.+)$/);
    if (headingMatch) {
      const h = stripMarkdownInline(headingMatch[1]);
      if (h) headings.push(h);
      continue;
    }

    const bulletMatch = line.match(/^(?:[-*+]|(?:\d+[.)]))\s+(.+)$/);
    if (bulletMatch) {
      const b = stripMarkdownInline(bulletMatch[1]);
      if (b) bullets.push(b);
      continue;
    }

    paragraphLines.push(stripMarkdownInline(line));
  }

  const paragraphs = paragraphLines
    .join('\n')
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n+/g, ' ').trim())
    .filter(Boolean);

  const allSentences = [
    ...paragraphs.flatMap(splitSentences),
    ...bullets.flatMap(splitSentences),
  ];

  if (!title) {
    title = truncate(headings[0] || allSentences[0] || bullets[0] || 'Untitled Note', 72);
  }

  // Build deduplicated highlights prioritizing bullets, headings, and stat-rich sentences
  const highlightCandidates = [
    ...bullets,
    ...headings,
    ...allSentences.filter((s) => /\d+%|\d+배|\d+x|\d+분|\d+초|\d+원|\$\d+/i.test(s)),
    ...allSentences,
  ];

  const seen = new Set([title.toLowerCase()]);
  const highlights = [];
  for (const item of highlightCandidates) {
    const normalized = item.trim();
    const key = normalized.toLowerCase();
    if (!normalized || normalized.length < 8 || seen.has(key)) continue;
    seen.add(key);
    highlights.push(normalized);
    if (highlights.length >= 6) break;
  }

  if (highlights.length === 0) {
    highlights.push(title);
  }

  const plainText = stripMarkdownInline(body);
  const words = plainText.split(/\s+/).filter(Boolean);
  const keywords = extractKeywords(plainText, 5);

  return {
    title,
    headings,
    bullets,
    paragraphs,
    sentences: allSentences,
    highlights,
    keywords,
    stats: {
      chars: plainText.length,
      words: words.length,
      estimatedReadMin: Math.max(1, Math.ceil(words.length / 200)),
    },
  };
}

/**
 * Helper to ensure we always have N usable points for templates.
 */
function pickPoints(parsed, count, fallbackPrefix) {
  const pool = [...parsed.highlights];
  if (pool.length === 0) pool.push(parsed.title);
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(pool[i] ?? `${fallbackPrefix} #${i + 1}: ${parsed.title}`);
  }
  return out;
}

function formatHashtags(keywords, extra = []) {
  const tags = [...new Set([...keywords, ...extra])]
    .map((t) => t.replace(/[^가-힣a-zA-Z0-9_]/g, ''))
    .filter(Boolean)
    .slice(0, 6)
    .map((t) => `#${t}`);
  return tags.join(' ');
}

/**
 * 1. YouTube Shorts Script Generator (45–60s vertical video structure)
 */
export function generateYouTubeShorts(parsed, lang = 'ko') {
  const [p1, p2, p3] = pickPoints(parsed, 3, lang === 'ko' ? '핵심 포인트' : 'Key Point');
  const context = parsed.paragraphs[0] || p1;

  if (lang === 'en') {
    const hashtags = formatHashtags(parsed.keywords, ['Shorts', 'CreatorTips', 'Productivity']);
    return [
      `# YouTube Shorts Script`,
      ``,
      `- **Title Idea**: ${truncate(parsed.title, 65)}`,
      `- **Target Duration**: 45–55 seconds`,
      `- **Tone**: Fast-paced, direct, retention-focused`,
      ``,
      `## [0:00–0:03] HOOK (Pattern Interrupt)`,
      `> **VO**: "Stop scrolling — most people miss this about ${truncate(parsed.title, 48)}."`,
      `- **On-Screen Text**: \`${truncate(parsed.title, 42)}\``,
      `- **Visual**: Tight face-cam or bold kinetic typography over B-roll.`,
      ``,
      `## [0:03–0:15] CONTEXT (Why It Matters)`,
      `> **VO**: "${truncate(context, 160)}"`,
      `- **Visual**: Quick cut showing the before/after pain point.`,
      ``,
      `## [0:15–0:45] 3 CORE BEATS`,
      `1. **Beat 1 (0:15–0:25)**: "${truncate(p1, 120)}"`,
      `   - *Visual cue*: Pop-up highlight card #1.`,
      `2. **Beat 2 (0:25–0:35)**: "${truncate(p2, 120)}"`,
      `   - *Visual cue*: Screen recording or checklist animation.`,
      `3. **Beat 3 (0:35–0:45)**: "${truncate(p3, 120)}"`,
      `   - *Visual cue*: Zoom-in on the key result.`,
      ``,
      `## [0:45–0:55] CTA & LOOP`,
      `> **VO**: "Save this before you forget, and comment 'TEMPLATE' if you want the full breakdown."`,
      `- **Loop Tip**: End mid-energy so the last word connects smoothly back to the opening hook.`,
      ``,
      `## Caption & Hashtags`,
      `${truncate(parsed.title, 90)} — Which point hit hardest? Let me know below.`,
      `${hashtags}`,
    ].join('\n');
  }

  const hashtags = formatHashtags(parsed.keywords, ['쇼츠', '콘텐츠제작', '생산성']);
  return [
    `# YouTube 쇼츠 대본 (YouTube Shorts)`,
    ``,
    `- **추천 제목**: ${truncate(parsed.title, 55)}`,
    `- **예상 길이**: 45~55초`,
    `- **핵심 전략**: 초반 3초 이탈 방지 + 3단 리듬 전개`,
    ``,
    `## [0:00–0:03] 훅 (HOOK — 시선 고정)`,
    `> **내레이션**: "아직도 이걸 모르고 시작하시나요? 오늘은 '${truncate(parsed.title, 36)}' 핵심만 45초로 끝냅니다."`,
    `- **화면 자막**: \`${truncate(parsed.title, 32)}\``,
    `- **연출**: 정면 클로즈업 + 효과음(Whoosh)과 함께 큰 키워드 자막 등장.`,
    ``,
    `## [0:03–0:15] 문제 제기 (CONTEXT)`,
    `> **내레이션**: "${truncate(context, 140)}"`,
    `- **연출**: 공감되는 실패 사례 또는 작업 화면 B-roll 빠르게 전환.`,
    ``,
    `## [0:15–0:45] 핵심 3단계 (CORE BEATS)`,
    `1. **포인트 1 (0:15–0:25)**: "${truncate(p1, 110)}"`,
    `   - *자막/연출*: 숫자 '1' 배지 + 핵심 문구 하이라이트.`,
    `2. **포인트 2 (0:25–0:35)**: "${truncate(p2, 110)}"`,
    `   - *자막/연출*: 실제 실행 화면 또는 체크리스트 그래픽.`,
    `3. **포인트 3 (0:35–0:45)**: "${truncate(p3, 110)}"`,
    `   - *자막/연출*: 결과 비교 컷으로 시선 집중.`,
    ``,
    `## [0:45–0:55] 행동 유도 & 루프 (CTA & LOOP)`,
    `> **내레이션**: "지금 저장해 두고 바로 적용해 보세요. 전체 정리본이 필요하면 댓글에 '정리' 남겨주세요!"`,
    `- **루프 팁**: 마지막 문장을 짧게 끊어 첫 훅으로 자연스럽게 반복 재생되도록 편집.`,
    ``,
    `## 설명란 & 해시태그`,
    `${truncate(parsed.title, 80)} — 여러분은 몇 번이 가장 와닿았나요? 댓글로 알려주세요.`,
    `${hashtags}`,
  ].join('\n');
}

/**
 * 2. Threads Hook Thread Generator (Multi-post micro-thread, <= 500 chars each)
 */
export function generateThreads(parsed, lang = 'ko') {
  const points = pickPoints(parsed, 4, lang === 'ko' ? '인사이트' : 'Insight');

  if (lang === 'en') {
    const posts = [
      `Most people overcomplicate "${truncate(parsed.title, 70)}".\n\nHere is the distilled breakdown in 4 short posts (bookmark this): 🧵👇`,
      `1/ ${truncate(points[0], 380)}`,
      `2/ ${truncate(points[1], 380)}`,
      `3/ ${truncate(points[2], 380)}`,
      `4/ ${truncate(points[3], 380)}`,
      `TL;DR on "${truncate(parsed.title, 55)}":\nStart with step 1 today and iterate in public.\n\nWhich of these 4 are you testing first? Reply below — I read every comment.`,
    ];

    return [
      `# Threads Hook Thread (${posts.length} Posts)`,
      ``,
      ...posts.flatMap((post, idx) => [
        `### Post ${idx + 1}/${posts.length} (${post.length} chars)`,
        post,
        ``,
      ]),
    ].join('\n').trim();
  }

  const posts = [
    `"${truncate(parsed.title, 55)}"\n\n길게 설명할 필요 없습니다.\n딱 4가지만 기억하면 바로 결과가 달라집니다. (저장 추천) 🧵👇`,
    `1/ ${truncate(points[0], 360)}`,
    `2/ ${truncate(points[1], 360)}`,
    `3/ ${truncate(points[2], 360)}`,
    `4/ ${truncate(points[3], 360)}`,
    `한 줄 요약:\n"${truncate(parsed.title, 48)}" — 완벽하게 준비하기보다 1번부터 오늘 바로 실행하는 사람이 이깁니다.\n\n4가지 중 지금 가장 먼저 적용해 보고 싶은 건 몇 번인가요? 댓글로 남겨주세요!`,
  ];

  return [
    `# Threads 훅 스레드 (총 ${posts.length}개 포스트)`,
    ``,
    ...posts.flatMap((post, idx) => [
      `### 포스트 ${idx + 1}/${posts.length} (${post.length}자)`,
      post,
      ``,
    ]),
  ].join('\n').trim();
}

/**
 * 3. Instagram 5-Slide Carousel Generator
 */
export function generateInstagramCarousel(parsed, lang = 'ko') {
  const [p1, p2, p3, p4] = pickPoints(parsed, 4, lang === 'ko' ? '핵심' : 'Core');

  if (lang === 'en') {
    const hashtags = formatHashtags(parsed.keywords, ['InstagramCarousel', 'ContentCreator', 'DigitalStrategy']);
    return [
      `# Instagram 5-Slide Carousel`,
      ``,
      `## Slide 1 — Cover (Stop the Scroll)`,
      `- **Headline**: ${truncate(parsed.title, 55)}`,
      `- **Subhead**: The 5-slide playbook you can apply today →`,
      `- **Design Tip**: High-contrast background, 1 bold focal phrase, swipe indicator bottom-right.`,
      ``,
      `## Slide 2 — The Real Problem`,
      `- **Title**: Why most people get stuck`,
      `- **Body**: ${truncate(p1, 180)}`,
      ``,
      `## Slide 3 — Core Insight`,
      `- **Title**: The shift that changes everything`,
      `- **Body**: ${truncate(p2, 180)}`,
      ``,
      `## Slide 4 — Actionable Checklist`,
      `- **Title**: Do this next`,
      `- **Checklist**:`,
      `  - [ ] ${truncate(p3, 120)}`,
      `  - [ ] ${truncate(p4, 120)}`,
      ``,
      `## Slide 5 — Summary & CTA`,
      `- **Title**: Save this & execute today`,
      `- **Body**: Revisit Slide 4 before your next session.`,
      `- **CTA**: 💾 Save for later · ✈️ Share with a builder · 💬 Comment your takeaway`,
      ``,
      `## Caption`,
      `${parsed.title}\n\nSwipe through all 5 slides to get the full checklist. Which slide was most useful? Drop the slide number below!\n\n${hashtags}`,
    ].join('\n');
  }

  const hashtags = formatHashtags(parsed.keywords, ['카드뉴스', '인스타그램마케팅', '크리에이터']);
  return [
    `# Instagram 5장 카드뉴스 (Carousel)`,
    ``,
    `## 슬라이드 1 — 표지 (시선 강탈 훅)`,
    `- **메인 카피**: ${truncate(parsed.title, 45)}`,
    `- **서브 카피**: 5장으로 끝내는 핵심 실전 가이드 →`,
    `- **디자인 팁**: 고대비 배경 + 2줄 이내 굵은 폰트 + 우측 하단 스와이프 화살표.`,
    ``,
    `## 슬라이드 2 — 문제 인식 (공감대 형성)`,
    `- **소제목**: 대부분 여기서 막힙니다`,
    `- **본문**: ${truncate(p1, 160)}`,
    ``,
    `## 슬라이드 3 — 핵심 전환점 (인사이트)`,
    `- **소제목**: 결과를 바꾸는 결정적 기준`,
    `- **본문**: ${truncate(p2, 160)}`,
    ``,
    `## 슬라이드 4 — 바로 쓰는 실행 체크리스트`,
    `- **소제목**: 오늘 바로 적용할 2가지`,
    `- **체크리스트**:`,
    `  - [ ] ${truncate(p3, 110)}`,
    `  - [ ] ${truncate(p4, 110)}`,
    ``,
    `## 슬라이드 5 — 요약 & 저장 유도 (CTA)`,
    `- **소제목**: 저장해 두고 필요할 때 꺼내 보세요`,
    `- **요약**: 완벽한 계획보다 슬라이드 4의 첫 항목을 오늘 실행하는 것이 핵심입니다.`,
    `- **CTA**: 💾 저장하기 · ✈️ 동료에게 공유 · 💬 가장 도움 된 슬라이드 번호 댓글`,
    ``,
    `## 인스타그램 캡션`,
    `${parsed.title}\n\n5장으로 핵심만 압축했습니다. 끝까지 넘겨보고 체크리스트를 바로 써보세요!\n가장 기억에 남는 슬라이드는 몇 번인가요? 댓글로 남겨주세요.\n\n${hashtags}`,
  ].join('\n');
}

/**
 * 4. Newsletter Draft Generator
 */
export function generateNewsletter(parsed, lang = 'ko') {
  const points = pickPoints(parsed, 4, lang === 'ko' ? '핵심 내용' : 'Takeaway');
  const intro = parsed.paragraphs[0] || points[0];

  if (lang === 'en') {
    return [
      `# Newsletter Draft`,
      ``,
      `## Subject Line Options`,
      `1. **Curiosity**: What most people overlook about ${truncate(parsed.title, 45)}`,
      `2. **Direct Benefit**: ${truncate(parsed.title, 58)} (4-step breakdown)`,
      `3. **Short & Punchy**: Read this before your next sprint`,
      ``,
      `**Preview Text**: ${truncate(points[0], 95)}`,
      ``,
      `---`,
      ``,
      `Hi there,`,
      ``,
      `${intro}`,
      ``,
      `Today, let's break down **${parsed.title}** into practical takeaways you can apply right away.`,
      ``,
      `### Key Breakdown`,
      ...points.map((pt, i) => `${i + 1}. **Point ${i + 1}** — ${pt}`),
      ``,
      `### This Week's 1-Minute Action`,
      `Pick just **one** item from the list above and ship a small test today. Momentum beats perfection every time.`,
      ``,
      `Hit reply and tell me what you're building this week — I read every email.`,
      ``,
      `Until next issue,`,
      `[Your Name]`,
      ``,
      `P.S. Forward this email to one friend who would find it useful.`,
    ].join('\n');
  }

  return [
    `# 뉴스레터 초안 (Newsletter Draft)`,
    ``,
    `## 제목(Subject Line) 후보 3안`,
    `1. **호기심형**: 왜 대부분 '${truncate(parsed.title, 34)}'에서 실수할까요?`,
    `2. **효용 강조형**: ${truncate(parsed.title, 45)} — 핵심 4단계 정리`,
    `3. **직관/짧은형**: 오늘 바로 써먹는 실전 노트`,
    ``,
    `**미리보기 텍스트 (Preview Text)**: ${truncate(points[0], 85)}`,
    ``,
    `---`,
    ``,
    `안녕하세요, 구독자님!`,
    ``,
    `${intro}`,
    ``,
    `이번 레터에서는 **${parsed.title}** 주제를 실무에서 바로 적용할 수 있도록 핵심만 추려 정리했습니다.`,
    ``,
    `### 핵심 정리 4가지`,
    ...points.map((pt, i) => `${i + 1}. **포인트 ${i + 1}** — ${pt}`),
    ``,
    `### 이번 주 1분 실행 과제`,
    `위 4가지 중 **딱 1가지**만 골라 오늘 바로 테스트해 보세요. 완벽한 기획보다 작은 실행이 훨씬 빠른 피드백을 가져다줍니다.`,
    ``,
    `읽고 떠오른 생각이나 현재 고민 중인 주제가 있다면 이 메일에 바로 답장해 주세요. 하나도 빠짐없이 읽고 있습니다.`,
    ``,
    `다음 레터에서 더 알찬 인사이트로 돌아오겠습니다.`,
    `[보내는 사람 / 브랜드명] 드림`,
    ``,
    `P.S. 이 내용이 도움 되셨다면 주변 동료 1명에게 전달해 주세요!`,
  ].join('\n');
}

/**
 * Detect configured BYOK AI provider from environment variables.
 */
export function detectProvider(env = process.env, preferred = 'local') {
  if (!VALID_PROVIDERS.includes(preferred)) {
    throw new Error(`Invalid provider "${preferred}". Choose one of: ${VALID_PROVIDERS.join(', ')}`);
  }

  if (preferred === 'local') {
    return { provider: 'local', ready: true, model: 'rule-engine-v1' };
  }

  const hasGemini = Boolean(env?.GEMINI_API_KEY);
  const hasOpenAI = Boolean(env?.OPENAI_API_KEY);
  const hasOllama = Boolean(env?.OLLAMA_HOST);

  if (preferred === 'auto') {
    if (hasGemini) {
      return { provider: 'gemini', ready: true, model: env.GEMINI_MODEL || 'gemini-2.5-flash' };
    }
    if (hasOpenAI) {
      return { provider: 'openai', ready: true, model: env.OPENAI_MODEL || 'gpt-4o-mini' };
    }
    if (hasOllama) {
      return {
        provider: 'ollama',
        ready: true,
        model: env.OLLAMA_MODEL || 'llama3.2',
        host: env.OLLAMA_HOST,
      };
    }
    return { provider: 'local', ready: true, model: 'rule-engine-v1' };
  }

  if (preferred === 'gemini') {
    return {
      provider: 'gemini',
      ready: hasGemini,
      model: env?.GEMINI_MODEL || 'gemini-2.5-flash',
      missingEnv: hasGemini ? undefined : 'GEMINI_API_KEY',
    };
  }

  if (preferred === 'openai') {
    return {
      provider: 'openai',
      ready: hasOpenAI,
      model: env?.OPENAI_MODEL || 'gpt-4o-mini',
      missingEnv: hasOpenAI ? undefined : 'OPENAI_API_KEY',
    };
  }

  return {
    provider: 'ollama',
    ready: true,
    model: env?.OLLAMA_MODEL || 'llama3.2',
    host: env?.OLLAMA_HOST || 'http://127.0.0.1:11434',
  };
}

/**
 * Build a structured prompt for BYOK AI providers.
 */
export function buildAIPrompt(rawText, format, lang = 'ko') {
  const langLabel = lang === 'ko' ? 'Korean (한국어)' : 'English';
  const formatGuide = {
    youtube: 'a 45-60s YouTube Shorts script with [0:00-0:03] Hook, Context, 3 Core Beats, Visual cues, CTA, and Hashtags',
    threads: 'a 5-6 post Threads hook thread (each post under 500 chars, numbered 1/N..N/N, engaging final question)',
    insta: 'a 5-slide Instagram Carousel (Slide 1 Cover, Slide 2 Problem, Slide 3 Core Insight, Slide 4 Checklist, Slide 5 CTA + Caption)',
    newsletter: 'a Newsletter draft with 3 subject line options, preview text, opening, numbered breakdown, 1-minute action, and sign-off',
  }[format];

  return [
    `You are an expert creator strategist. Repurpose the source note below into ${formatGuide}.`,
    `Output language: ${langLabel}. Format cleanly in Markdown.`,
    ``,
    `--- SOURCE NOTE ---`,
    stripFrontmatter(rawText),
  ].join('\n');
}

/**
 * Call an optional BYOK AI provider using native Node fetch (zero external SDKs).
 */
export async function callAIProvider({
  provider,
  model,
  host,
  prompt,
  env = process.env,
  fetchImpl = globalThis.fetch,
}) {
  if (typeof fetchImpl !== 'function') {
    throw new Error('fetch is not available in this Node.js runtime.');
  }

  if (provider === 'gemini') {
    const apiKey = env?.GEMINI_API_KEY;
    if (!apiKey) throw new Error('GEMINI_API_KEY is required for provider "gemini".');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
      }),
    });
    if (!res.ok) throw new Error(`Gemini API error (${res.status}): ${await res.text()}`);
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('\n').trim();
    if (!text) throw new Error('Gemini API returned empty content.');
    return text;
  }

  if (provider === 'openai') {
    const apiKey = env?.OPENAI_API_KEY;
    if (!apiKey) throw new Error('OPENAI_API_KEY is required for provider "openai".');
    const baseUrl = (env?.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
    const res = await fetchImpl(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI API error (${res.status}): ${await res.text()}`);
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('OpenAI API returned empty content.');
    return text;
  }

  if (provider === 'ollama') {
    const base = (host || env?.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/$/, '');
    const res = await fetchImpl(`${base}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
      }),
    });
    if (!res.ok) throw new Error(`Ollama API error (${res.status}): ${await res.text()}`);
    const data = await res.json();
    const text = data?.response?.trim();
    if (!text) throw new Error('Ollama returned empty content.');
    return text;
  }

  throw new Error(`Unsupported AI provider: ${provider}`);
}

const LOCAL_GENERATORS = {
  youtube: generateYouTubeShorts,
  threads: generateThreads,
  insta: generateInstagramCarousel,
  newsletter: generateNewsletter,
};

/**
 * Main repurposing entry point.
 *
 * @param {string} rawText
 * @param {object} [options]
 * @param {'all'|'youtube'|'threads'|'insta'|'newsletter'} [options.format='all']
 * @param {'ko'|'en'} [options.lang='ko']
 * @param {'local'|'auto'|'gemini'|'openai'|'ollama'} [options.provider='local']
 * @param {object} [options.env=process.env]
 * @param {Function} [options.fetchImpl=globalThis.fetch]
 * @returns {Promise<{ meta: object, parsed: object, outputs: Record<string, string> }>}
 */
export async function repurpose(rawText, options = {}) {
  const {
    format = 'all',
    lang = 'ko',
    provider = 'local',
    env = process.env,
    fetchImpl = globalThis.fetch,
  } = options;

  if (!VALID_FORMATS.includes(format)) {
    throw new Error(`Invalid format "${format}". Choose one of: ${VALID_FORMATS.join(', ')}`);
  }
  if (!VALID_LANGS.includes(lang)) {
    throw new Error(`Invalid lang "${lang}". Choose one of: ${VALID_LANGS.join(', ')}`);
  }

  const parsed = parseSource(rawText);
  const resolved = detectProvider(env, provider);

  if (!resolved.ready) {
    throw new Error(
      `Provider "${resolved.provider}" is not configured. Missing environment variable: ${resolved.missingEnv}`
    );
  }

  const targetFormats = format === 'all' ? CHANNEL_FORMATS : [format];
  const outputs = {};

  for (const ch of targetFormats) {
    if (resolved.provider === 'local') {
      outputs[ch] = LOCAL_GENERATORS[ch](parsed, lang);
    } else {
      const prompt = buildAIPrompt(rawText, ch, lang);
      outputs[ch] = await callAIProvider({
        provider: resolved.provider,
        model: resolved.model,
        host: resolved.host,
        prompt,
        env,
        fetchImpl,
      });
    }
  }

  return {
    meta: {
      title: parsed.title,
      format,
      formatsGenerated: targetFormats,
      lang,
      provider: resolved.provider,
      model: resolved.model,
      stats: parsed.stats,
    },
    parsed,
    outputs,
  };
}

/**
 * Combine multiple channel outputs into a single readable Markdown bundle.
 */
export function formatBundle(result) {
  const sections = Object.entries(result.outputs).map(([, content]) => content.trim());
  return sections.join('\n\n---\n\n') + '\n';
}
