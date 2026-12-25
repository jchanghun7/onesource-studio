# ⚡ onesource-studio

**Write once. Ship everywhere — locally, privately, and with $0/month SaaS subscriptions.**  
**글 1개만 쓰면 4개 채널 콘텐츠가 즉시 완성되는 로컬 우선(Local-First) 오픈소스 CLI 스튜디오.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B%20%7C%2022%20Ready-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-brightgreen)](#why-onesource-studio)
[![Local-First](https://img.shields.io/badge/Privacy-100%25%20Local--First-black)](#byok-bring-your-own-key--local-llm)

---

## 🎯 The 3-Second Pitch / 3초 요약

Stop paying **$29–$99/month** for cloud repurposing tools or pasting your private drafts into third-party SaaS dashboards.

Feed **one** Markdown note, blog post, or rough script into `onesource-studio` and instantly generate ready-to-publish drafts for:

1. **YouTube Shorts** (`youtube`) — 45–55s script with `[0:00–0:03]` hook, 3 core beats, visual cues, loop tip & hashtags
2. **Threads** (`threads`) — 6-post hook thread tuned for replies and saves (under 500 chars/post)
3. **Instagram Carousel** (`insta`) — 5-slide card-news structure (Cover → Problem → Insight → Checklist → CTA + Caption)
4. **Newsletter** (`newsletter`) — 3 subject-line angles, preview text, numbered breakdown & 1-minute action step

> **Zero dependencies. Works 100% offline out of the box.**  
> **외부 패키지 0개. API 키 없이도 로컬에서 0.1초 만에 즉시 실행됩니다.**  
> 필요할 때만 **BYOK (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `OLLAMA_HOST`)**를 연결해 AI 리라이팅을 확장하세요.

---

## 🚀 Quick Start / 10초 만에 실행하기

### Run directly with `npx` or `node` (No heavy install)

```bash
# 1) Clone & run immediately (Node 20+ / 22+)
git clone https://github.com/jchanghun7/onesource-studio.git
cd onesource-studio

# Run the built-in Korean demo
npm run demo

# Generate all 4 channels into ./output (Korean)
node bin/onesource.js --input examples/sample-note.md --format all --lang ko --out ./output

# Generate a single English Threads hook thread to stdout
node bin/onesource.js --input examples/sample-note.md --format threads --lang en

# Pipe from stdin (great for Obsidian / Raycast / Shell workflows)
cat my-note.md | node bin/onesource.js --format insta --lang ko
```

### Global CLI Install (Optional)

```bash
npm link
onesource --input note.md --format all --lang ko --out ./dist
```

---

## 🛠️ CLI Options / 옵션 안내

| Flag | Short | Values | Default | Description |
| :--- | :---: | :--- | :---: | :--- |
| `--input <file>` | `-i` | File path (`.md`, `.txt`) | stdin | Input source file (or pipe via stdin) / 원천 텍스트 파일 |
| `--format <fmt>` | `-f` | `all`, `youtube`, `threads`, `insta`, `newsletter` | `all` | Target channel format / 변환할 채널 포맷 |
| `--lang <lang>` | `-l` | `ko`, `en` | `ko` | Output language / 출력 언어 |
| `--out <path>` | `-o` | Directory or `.md` file | stdout | Save outputs to disk / 파일 또는 디렉토리 저장 |
| `--provider <p>` | `-p` | `local`, `auto`, `gemini`, `openai`, `ollama` | `local` | Engine mode (offline rule engine or BYOK LLM) |
| `--help` | `-h` | — | — | Show help message |
| `--version` | `-v` | — | — | Show CLI version |

---

## 🧠 BYOK (Bring Your Own Key) & Local LLM Support

`onesource-studio` works **100% offline** by default (`--provider local`).  
Want LLM-powered rewriting? Set any one of these environment variables — using Node's native `fetch` with zero third-party SDK bloat:

```bash
# Option A: Google Gemini (Fast & cost-effective)
export GEMINI_API_KEY="your-key"
onesource -i note.md -f all -l ko --provider gemini -o ./output

# Option B: OpenAI
export OPENAI_API_KEY="sk-..."
onesource -i note.md -f threads -l en --provider openai

# Option C: 100% Private Local LLM via Ollama
export OLLAMA_HOST="http://127.0.0.1:11434"
export OLLAMA_MODEL="llama3.2"
onesource -i note.md -f all -l ko --provider ollama -o ./output

# Auto-detect (Gemini → OpenAI → Ollama → Local fallback)
onesource -i note.md -f all -l ko --provider auto
```

---

## 📄 Sample Output Preview / 출력 예시

Running `onesource -i examples/sample-note.md -f youtube -l ko`:

```markdown
# YouTube 쇼츠 대본 (YouTube Shorts)

- **추천 제목**: 1인 개발자가 콘텐츠 하나로 4개 채널을 동시에 키우는 법
- **예상 길이**: 45~55초
- **핵심 전략**: 초반 3초 이탈 방지 + 3단 리듬 전개

## [0:00–0:03] 훅 (HOOK — 시선 고정)
> **내레이션**: "아직도 이걸 모르고 시작하시나요? 오늘은 '1인 개발자가 콘텐츠 하나로 4개 채널을 동시에 키우는 법' 핵심만 45초로 끝냅니다."
...
```

---

## 💎 Free Open Source vs. Creator Pro Pack / 무료 오픈소스 vs 프로 팩 비교

`onesource-studio` CLI 코어는 **영원히 MIT 무료 오픈소스**입니다.  
더 빠르게 수익화하고 싶은 크리에이터·1인 개발자를 위해 **Pro Pack**을 별도로 제공합니다.

| Feature / 기능 | 🆓 Local Free (MIT OSS) | ⚡ OneSource Pro Pack |
| :--- | :---: | :---: |
| 4-Channel CLI Repurposing (YouTube / Threads / Insta / Newsletter) | ✅ Included | ✅ Included |
| Zero Dependencies & 100% Offline Local Engine | ✅ Included | ✅ Included |
| Bilingual Output (`ko` / `en`) | ✅ Included | ✅ Included |
| BYOK Support (Gemini / OpenAI / Ollama) | ✅ Included | ✅ Included |
| **4 Brand Voice Personas + 1-Click Local App Bridge (Studio → Card/CTR/Calendar)** | — | ✅ Included |
| **1080×1350 PNG Card-News Maker (6 Themes) + YouTube/Threads CTR Simulator** | — | ✅ Included |
| **30-Day Interactive Content Calendar & 4-Stage Kanban OS (Offline)** | — | ✅ Included |
| **50 Viral Hooks (KR/EN) + 30-Day Playbook + KPI CSV + Zero-CS Launcher** | — | ✅ Included |
| **Price** | **$0 Forever (MIT)** | **One-time purchase (No subscription)** |

👉 **Get the Pro Pack v3.0 (8-in-1 Local Creator OS, 1-time payment):** [OneSource Studio Pro Pack v3.0 → Direct Download](https://ctee.kr/item/store/137811)

---

## 💖 Support This Project / 후원하기

If `onesource-studio` saves you hours every week:

- ⭐ **Star this repository** so more solo builders & creators discover it!
- 💖 **Sponsor on GitHub Sponsors** to fund new channel adapters (LinkedIn, X, Blog SEO) and Web Studio features.
- ⚡ **Grab the Pro Pack v3.0** at [OneSource Lab Store](https://ctee.kr/item/store/137811) to support ongoing open-source maintenance.

---

## 🧪 Running Tests / 테스트 실행

Built strictly with Node.js built-in `node:test` runner:

```bash
npm test
```

## 📜 License

Released under the [MIT License](./LICENSE).
