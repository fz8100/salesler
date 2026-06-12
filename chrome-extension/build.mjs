import * as esbuild from 'esbuild';
import { cpSync, mkdirSync } from 'fs';

const watch = process.argv.includes('--watch');

const entryPoints = [
  { in: 'src/background/service-worker.ts', out: 'background' },
  { in: 'src/content/linkedin.ts', out: 'content/linkedin' },
  { in: 'src/content/gmail.ts', out: 'content/gmail' },
  { in: 'src/content/twitter.ts', out: 'content/twitter' },
  { in: 'src/content/linkedin-dm.ts', out: 'content/linkedin-dm' },
  { in: 'src/popup/popup.ts', out: 'popup/popup' },
];

/** @type {esbuild.BuildOptions} */
const buildOptions = {
  entryPoints: entryPoints.map((e) => ({ in: e.in, out: e.out })),
  bundle: true,
  outdir: 'dist',
  format: 'esm',
  target: 'chrome120',
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
};

function copyStatic() {
  mkdirSync('dist/popup', { recursive: true });
  mkdirSync('dist/icons', { recursive: true });
  cpSync('manifest.json', 'dist/manifest.json');
  cpSync('src/popup/popup.html', 'dist/popup/popup.html');
  cpSync('src/popup/popup.css', 'dist/popup/popup.css');
  cpSync('icons', 'dist/icons', { recursive: true });
}

async function main() {
  copyStatic();

  if (watch) {
    const ctx = await esbuild.context(buildOptions);
    await ctx.watch();
    console.log('Watching for changes...');
  } else {
    await esbuild.build(buildOptions);
    console.log('Build complete.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
