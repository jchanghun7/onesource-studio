import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  parseSource,
  repurpose,
  detectProvider,
  buildAIPrompt,
  callAIProvider,
  formatBundle,
  CHANNEL_FORMATS,
} from '../src/repurpose.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');
const BIN_PATH = join(ROOT_DIR, 'bin', 'onesource.js');
const SAMPLE_PATH = join(ROOT_DIR, 'examples', 'sample-note.md');

const KO_SAMPLE = `---
author: tester
---
# 1인 크리에이터의 로컬 우선 콘텐츠 자동화

매주 4개 채널에 글을 다시 쓰느라 5시간 이상 쓰고 있다면 방식을 바꿀 때입니다.

## 핵심 전략
- 원천 메모 1개에서 4개 채널 초안을 10초 안에 뽑아냅니다.
- 구독료 0원, 로컬 마크다운 기반으로 프라이버시를 100% 유지합니다.
- 필요할 때만 Gemini나 Ollama 같은 BYOK 모델을 연결합니다.
- 매주 발행 루틴을 지키는 것이 완벽한 초안보다 3배 효과적입니다.
`;

const EN_SAMPLE = `# Ship 4 Channels from 1 Local Markdown Note

Writing from scratch for YouTube, Threads, Instagram, and your newsletter burns 6 hours every week.

- Extract a 3-second pattern-interrupt hook from your core insight.
- Repurpose once into native structures for every platform.
- Keep your drafts 100% local-first with zero SaaS lock-in.
- Optionally plug in Gemini, OpenAI, or Ollama via BYOK.
`;

test('parseSource strips frontmatter and extracts title, bullets, highlights, and stats', () => {
  const parsed = parseSource(KO_SAMPLE);
  assert.equal(parsed.title, '1인 크리에이터의 로컬 우선 콘텐츠 자동화');
  assert.equal(parsed.bullets.length, 4);
  assert.ok(parsed.highlights.length >= 4);
  assert.ok(parsed.keywords.length > 0);
  assert.ok(parsed.stats.words > 10);
  assert.ok(parsed.stats.chars > 50);
});

test('parseSource throws on empty input', () => {
  assert.throws(() => parseSource('   \n  '), /Input text is empty/);
});

test('repurpose generates all 4 channel formats in Korean (local mode)', async () => {
  const res = await repurpose(KO_SAMPLE, { format: 'all', lang: 'ko', provider: 'local' });
  assert.equal(res.meta.provider, 'local');
  assert.equal(res.meta.lang, 'ko');
  assert.deepEqual(res.meta.formatsGenerated, CHANNEL_FORMATS);

  for (const ch of CHANNEL_FORMATS) {
    assert.ok(typeof res.outputs[ch] === 'string' && res.outputs[ch].length > 100, `${ch} should be non-empty`);
  }

  assert.match(res.outputs.youtube, /\[0:00–0:03\]/);
  assert.match(res.outputs.threads, /포스트 1\//);
  assert.match(res.outputs.insta, /슬라이드 1/);
  assert.match(res.outputs.insta, /슬라이드 5/);
  assert.match(res.outputs.newsletter, /제목\(Subject Line\)/);
});

test('repurpose generates all 4 channel formats in English (local mode)', async () => {
  const res = await repurpose(EN_SAMPLE, { format: 'all', lang: 'en', provider: 'local' });
  assert.equal(res.meta.lang, 'en');

  assert.match(res.outputs.youtube, /YouTube Shorts Script/);
  assert.match(res.outputs.threads, /Post 1\//);
  assert.match(res.outputs.insta, /Slide 1 — Cover/);
  assert.match(res.outputs.insta, /Slide 5 — Summary & CTA/);
  assert.match(res.outputs.newsletter, /Subject Line Options/);

  const bundle = formatBundle(res);
  assert.ok(bundle.includes('---'));
});

test('repurpose supports single format selection and validates arguments', async () => {
  const res = await repurpose(EN_SAMPLE, { format: 'threads', lang: 'en' });
  assert.deepEqual(Object.keys(res.outputs), ['threads']);

  await assert.rejects(
    () => repurpose(EN_SAMPLE, { format: 'tiktok' }),
    /Invalid format/
  );
  await assert.rejects(
    () => repurpose(EN_SAMPLE, { lang: 'jp' }),
    /Invalid lang/
  );
});

test('detectProvider resolves local, auto, gemini, openai, and ollama accurately', () => {
  assert.equal(detectProvider({}, 'local').provider, 'local');
  assert.equal(detectProvider({}, 'auto').provider, 'local');
  assert.equal(detectProvider({ GEMINI_API_KEY: 'test-key' }, 'auto').provider, 'gemini');
  assert.equal(detectProvider({ OPENAI_API_KEY: 'sk-test' }, 'auto').provider, 'openai');
  assert.equal(detectProvider({ OLLAMA_HOST: 'http://localhost:11434' }, 'auto').provider, 'ollama');

  const missingGemini = detectProvider({}, 'gemini');
  assert.equal(missingGemini.ready, false);
  assert.equal(missingGemini.missingEnv, 'GEMINI_API_KEY');
});

test('BYOK providers (Gemini, OpenAI, Ollama) call expected REST endpoints via mocked fetch', async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body), headers: init.headers });
    if (url.includes('generativelanguage.googleapis.com')) {
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: '# Gemini Output' }] } }],
        }),
      };
    }
    if (url.includes('/chat/completions')) {
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '# OpenAI Output' } }],
        }),
      };
    }
    return {
      ok: true,
      json: async () => ({ response: '# Ollama Output' }),
    };
  };

  const prompt = buildAIPrompt(EN_SAMPLE, 'threads', 'en');
  assert.match(prompt, /Threads hook thread/);

  const geminiOut = await callAIProvider({
    provider: 'gemini',
    model: 'gemini-2.5-flash',
    prompt,
    env: { GEMINI_API_KEY: 'fake-gemini' },
    fetchImpl: mockFetch,
  });
  assert.equal(geminiOut, '# Gemini Output');

  const openaiOut = await callAIProvider({
    provider: 'openai',
    model: 'gpt-4o-mini',
    prompt,
    env: { OPENAI_API_KEY: 'fake-openai' },
    fetchImpl: mockFetch,
  });
  assert.equal(openaiOut, '# OpenAI Output');

  const ollamaOut = await callAIProvider({
    provider: 'ollama',
    model: 'llama3.2',
    host: 'http://127.0.0.1:11434',
    prompt,
    env: {},
    fetchImpl: mockFetch,
  });
  assert.equal(ollamaOut, '# Ollama Output');
  assert.equal(calls.length, 3);
});

test('CLI executes with --input, --format, --lang, and writes files to --out directory', () => {
  const tempOut = mkdtempSync(join(tmpdir(), 'onesource-test-'));
  try {
    const stdout = execFileSync(
      process.execPath,
      [BIN_PATH, '--input', SAMPLE_PATH, '--format', 'all', '--lang', 'ko', '--out', tempOut],
      { encoding: 'utf8' }
    );
    assert.match(stdout, /Generated 4 file\(s\)/);

    for (const ch of CHANNEL_FORMATS) {
      const target = join(tempOut, `${ch}.ko.md`);
      assert.equal(existsSync(target), true, `Expected output file ${target}`);
      const content = readFileSync(target, 'utf8');
      assert.ok(content.length > 80);
    }

    // Also verify single-format stdout mode
    const singleOut = execFileSync(
      process.execPath,
      [BIN_PATH, '--input', SAMPLE_PATH, '--format', 'insta', '--lang', 'en'],
      { encoding: 'utf8' }
    );
    assert.match(singleOut, /Instagram 5-Slide Carousel/);
  } finally {
    rmSync(tempOut, { recursive: true, force: true });
  }
});
