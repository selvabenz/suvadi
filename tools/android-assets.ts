import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';

// The Android app carries its Bibles inside the app, so it ships only the ones
// listed in android/bibles.json (the website serves every translation in
// public/data/). This plugin copies public/ into the Android web build and
// leaves out the other translations and the study helps in their languages.
// Adding a Bible in a later release is one more id in android/bibles.json.

export interface TranslationEntry {
  id: string;
  lang: string;
}

export interface AssetPlan {
  /** translations.json for the app: the chosen ones, in the website's order */
  keep: TranslationEntry[];
  /** folders under data/ that stay out of the app */
  drop: string[];
}

/**
 * Which of the website's translations go into the app, and which data folders
 * stay out. `helpsLangs` are the languages that have translated study helps
 * (the folders under data/helps/).
 */
export function planAssets(all: TranslationEntry[], wanted: string[], helpsLangs: string[], defaultTranslation: string): AssetPlan {
  const ids = new Set(all.map((x) => x.id));
  const unknown = wanted.filter((id) => !ids.has(id));
  if (unknown.length) {
    throw new Error(`android/bibles.json lists ${unknown.join(', ')}, not in public/data/translations.json (${[...ids].join(', ')})`);
  }
  if (!wanted.includes(defaultTranslation)) {
    throw new Error(`android/bibles.json must list the default translation, ${defaultTranslation}`);
  }
  const keep = all.filter((x) => wanted.includes(x.id));
  const langs = new Set(keep.map((x) => x.lang));
  return {
    keep,
    drop: [
      ...all.filter((x) => !wanted.includes(x.id)).map((x) => x.id),
      ...helpsLangs.filter((l) => !langs.has(l)).map((l) => `helps/${l}`),
    ],
  };
}

export function androidAssets(opts: { bibles: string; defaultTranslation: string }): Plugin {
  let root = '';
  let outDir = '';
  let publicDir = '';
  return {
    name: 'suvadi-android-assets',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = resolve(config.root, config.build.outDir);
      publicDir = config.publicDir;
    },
    closeBundle() {
      const read = <T,>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
      const data = join(publicDir, 'data');
      const wanted = read<{ translations: string[] }>(resolve(root, opts.bibles)).translations;
      const all = read<TranslationEntry[]>(join(data, 'translations.json'));
      const helps = join(data, 'helps');
      const helpsLangs = existsSync(helps)
        ? readdirSync(helps, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
        : [];
      const plan = planAssets(all, wanted, helpsLangs, opts.defaultTranslation);
      const drop = new Set(plan.drop);

      cpSync(publicDir, outDir, {
        recursive: true,
        filter: (src) => !drop.has(relative(data, src).replaceAll('\\', '/')),
      });
      writeFileSync(join(outDir, 'data', 'translations.json'), JSON.stringify(plan.keep));
      const index = join(outDir, 'data', 'helps', 'index.json');
      if (existsSync(index)) {
        const langs = new Set(plan.keep.map((x) => x.lang));
        writeFileSync(index, JSON.stringify(Object.fromEntries(Object.entries(read<Record<string, unknown>>(index)).filter(([l]) => langs.has(l)))));
      }
      console.log(`\nAndroid assets: ${plan.keep.map((x) => x.id).join(', ')} (left out: ${plan.drop.join(', ') || 'nothing'})`);
    },
  };
}
