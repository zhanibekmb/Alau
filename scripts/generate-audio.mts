// Records every lexicon word with Kokoro-82M (Apache 2.0) into public/audio/<accent>/<slug>.mp3.
// Only words without a file are recorded, so after `npm run import-book` it adds just the new ones.
//
//   npm run audio                 all missing words, both accents
//   npm run audio -- --accent=gb  one accent
//   npm run audio -- --force      record everything again (after changing a voice)
//
// The first run downloads the model (~90 MB) from Hugging Face; it runs on the CPU.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Mp3Encoder } from "@breezystack/lamejs";
import { KokoroTTS } from "kokoro-js";
import { LEXICON } from "../src/content/lexicon";
import { ACCENTS, type Accent } from "../src/lib/state";
import { AUDIO_VOICES, audioSlug, lexiconLemmas, wordAudioPath } from "../src/lib/word-audio";

const args = process.argv.slice(2);
const force = args.includes("--force");
const onlyAccent = args.find((a) => a.startsWith("--accent="))?.split("=")[1];
const accents = (onlyAccent ? [onlyAccent] : ACCENTS) as Accent[];
for (const accent of accents) if (!ACCENTS.includes(accent)) throw new Error(`Unknown accent "${accent}": use ${ACCENTS.join(" or ")}`);

const RATE = 24000;
const KBPS = 48;
const SPEED = 0.95;

/** Cuts the silence Kokoro leaves around a word, so the sound starts right on the tap. */
function trimSilence(samples: Float32Array): Float32Array {
  let start = 0;
  let end = samples.length - 1;
  while (start < end && Math.abs(samples[start]) < 0.01) start++;
  while (end > start && Math.abs(samples[end]) < 0.01) end--;
  const pad = Math.round(RATE * 0.04);
  return samples.subarray(Math.max(0, start - pad), Math.min(samples.length, end + pad));
}

function toMp3(samples: Float32Array): Buffer {
  const encoder = new Mp3Encoder(1, RATE, KBPS);
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) pcm[i] = Math.max(-1, Math.min(1, samples[i])) * 32767;
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < pcm.length; i += 1152) chunks.push(encoder.encodeBuffer(pcm.subarray(i, i + 1152)));
  chunks.push(encoder.flush());
  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}

// Spellings of one word ("fouetté", "fouette") share a file, so each file is recorded once.
const bySlug = new Map<string, string>();
for (const lemma of lexiconLemmas(LEXICON)) {
  const slug = audioSlug(lemma);
  if (!slug) throw new Error(`"${lemma}" has no letters for a file name`);
  if (!bySlug.has(slug)) bySlug.set(slug, lemma);
}
const lemmas = [...bySlug.values()];

const fileOf = (lemma: string, accent: Accent) => join("public", wordAudioPath(lemma, accent));
const todo = accents.flatMap((accent) =>
  lemmas.filter((lemma) => force || !existsSync(fileOf(lemma, accent))).map((lemma) => ({ lemma, accent })),
);
if (todo.length === 0) {
  console.log(`All ${lemmas.length} words already have audio for ${accents.join(", ")}.`);
  process.exit(0);
}

// An .mts file: lamejs only exports its encoder to ES modules.
async function main() {
  console.log(`Recording ${todo.length} files (${lemmas.length} words, ${accents.join(" + ")}). Loading Kokoro…`);
  const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "cpu" });

  const started = Date.now();
  let bytes = 0;
  for (const [i, { lemma, accent }] of todo.entries()) {
    const audio = await tts.generate(lemma, { voice: AUDIO_VOICES[accent] as never, speed: SPEED });
    const mp3 = toMp3(trimSilence(audio.audio));
    const file = fileOf(lemma, accent);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, mp3);
    bytes += mp3.length;
    if ((i + 1) % 100 === 0 || i + 1 === todo.length) {
      const perFile = (Date.now() - started) / (i + 1);
      const left = Math.round((perFile * (todo.length - i - 1)) / 60000);
      console.log(`${i + 1}/${todo.length}  ${(bytes / 1024 / 1024).toFixed(1)} MB  ~${left} min left`);
    }
  }
  console.log(`Done: ${todo.length} files, ${(bytes / 1024 / 1024).toFixed(1)} MB.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
