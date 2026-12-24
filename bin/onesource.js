#!/usr/bin/env node
/**
 * onesource-studio CLI
 *
 * Usage:
 *   onesource --input note.md --format all --lang ko --out ./dist
 *   cat note.md | onesource --format threads --lang en
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  repurpose,
  formatBundle,
  VALID_FORMATS,
  VALID_LANGS,
  VALID_PROVIDERS,
} from '../src/repurpose.js';

const VERSION = '1.0.0';

const HELP_TEXT = `
onesource-studio v${VERSION} — Local-First AI Content Repurposing CLI
Turn 1 note/script into YouTube Shorts, Threads, Instagram 5-Slide Carousel, and Newsletter drafts.

USAGE:
  onesource --input <file> [options]
  cat note.md | onesource [options]

OPTIONS:
  -i, --input <file>       Input Markdown or text file path (or pipe via stdin)
  -f, --format <format>    Target format: ${VALID_FORMATS.join(' | ')} (default: all)
  -l, --lang <lang>        Output language: ${VALID_LANGS.join(' | ')} (default: ko)
  -o, --out <path>         Output directory (or .md file path for single format)
  -p, --provider <name>    Engine: ${VALID_PROVIDERS.join(' | ')} (default: local)
  -h, --help               Show this help message
  -v, --version            Show version

BYOK ENVIRONMENT VARIABLES (Optional):
  GEMINI_API_KEY           Use Google Gemini API (--provider gemini or auto)
  OPENAI_API_KEY           Use OpenAI API (--provider openai or auto)
  OLLAMA_HOST              Use local Ollama server (--provider ollama or auto)

EXAMPLES:
  onesource --input examples/sample-note.md --format all --lang ko
  onesource -i draft.md -f threads -l en -o ./out/threads.md
  onesource -i script.md -f all -l ko -o ./output
`.trim();

async function readStdin() {
  if (process.stdin.isTTY) return '';
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function main() {
  let parsedArgs;
  try {
    parsedArgs = parseArgs({
      options: {
        input: { type: 'string', short: 'i' },
        format: { type: 'string', short: 'f', default: 'all' },
        lang: { type: 'string', short: 'l', default: 'ko' },
        out: { type: 'string', short: 'o' },
        provider: { type: 'string', short: 'p', default: 'local' },
        help: { type: 'boolean', short: 'h', default: false },
        version: { type: 'boolean', short: 'v', default: false },
      },
      allowPositionals: true,
    });
  } catch (err) {
    console.error(`Error: ${err.message}\nRun "onesource --help" for usage.`);
    process.exit(1);
  }

  const { values, positionals } = parsedArgs;

  if (values.help) {
    console.log(HELP_TEXT);
    return;
  }

  if (values.version) {
    console.log(`onesource-studio v${VERSION}`);
    return;
  }

  const inputPath = values.input || positionals[0];
  let rawText = '';

  if (inputPath) {
    try {
      rawText = await readFile(resolve(inputPath), 'utf8');
    } catch (err) {
      console.error(`Error reading input file "${inputPath}": ${err.message}`);
      process.exit(1);
    }
  } else {
    rawText = await readStdin();
  }

  if (!rawText.trim()) {
    console.error('Error: No input provided. Pass --input <file> or pipe text via stdin.\nRun "onesource --help" for usage.');
    process.exit(1);
  }

  let result;
  try {
    result = await repurpose(rawText, {
      format: values.format,
      lang: values.lang,
      provider: values.provider,
    });
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }

  if (!values.out) {
    process.stdout.write(formatBundle(result));
    return;
  }

  const outTarget = resolve(values.out);
  const isSingleFile =
    extname(outTarget).toLowerCase() === '.md' || extname(outTarget).toLowerCase() === '.txt';

  if (isSingleFile) {
    const parentDir = resolve(outTarget, '..');
    await mkdir(parentDir, { recursive: true });
    await writeFile(outTarget, formatBundle(result), 'utf8');
    console.log(`✓ Saved ${result.meta.formatsGenerated.join(', ')} (${result.meta.lang}) -> ${outTarget}`);
    return;
  }

  await mkdir(outTarget, { recursive: true });
  const writtenFiles = [];
  for (const [channel, content] of Object.entries(result.outputs)) {
    const filename = `${channel}.${result.meta.lang}.md`;
    const filePath = join(outTarget, filename);
    await writeFile(filePath, `${content.trim()}\n`, 'utf8');
    writtenFiles.push(filePath);
  }

  console.log(`✓ Generated ${writtenFiles.length} file(s) using [${result.meta.provider}/${result.meta.model}]:`);
  for (const file of writtenFiles) {
    console.log(`  - ${file}`);
  }
}

main().catch((err) => {
  console.error(`Unexpected error: ${err.message}`);
  process.exit(1);
});
