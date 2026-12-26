import fs from 'fs';
import path from 'path';

const distDir = path.resolve('dist');
const indexPath = path.join(distDir, 'index.html');
const outPath = path.resolve('NetArch-Studio-Pro-Offline.html');

if (!fs.existsSync(indexPath)) {
  console.error('dist/index.html not found. Run `npm run build` first.');
  process.exit(1);
}

let html = fs.readFileSync(indexPath, 'utf8');

// Inline stylesheets safely using callback replacements (avoids $&/$' corruption)
html = html.replace(
  /<link\s+rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/gi,
  (_match, href) => {
    const assetRel = href.replace(/^\//, '');
    const assetPath = path.join(distDir, assetRel);
    if (!fs.existsSync(assetPath)) {
      throw new Error(`Missing CSS asset: ${assetPath}`);
    }
    const css = fs.readFileSync(assetPath, 'utf8').replace(/<\/style>/gi, '<\\/style>');
    return `<style>\n${css}\n</style>`;
  }
);

// Extract and remove module script tags, then inline them at the end of <body>
// so <div id="root"></div> is guaranteed to exist even on strict file:// engines.
const inlineScripts = [];
html = html.replace(
  /<script\s+type="module"[^>]*src="([^"]+)"[^>]*><\/script>/gi,
  (_match, src) => {
    const assetRel = src.replace(/^\//, '');
    const assetPath = path.join(distDir, assetRel);
    if (!fs.existsSync(assetPath)) {
      throw new Error(`Missing JS asset: ${assetPath}`);
    }
    const js = fs
      .readFileSync(assetPath, 'utf8')
      .replace(/<\/script>/gi, '<\\/script>');
    inlineScripts.push(`<script type="module">\n${js}\n</script>`);
    return '';
  }
);

html = html.replace('</body>', () => `${inlineScripts.join('\n')}\n</body>`);

fs.writeFileSync(outPath, html, 'utf8');
const stats = fs.statSync(outPath);
console.log(
  `Built standalone offline HTML: ${path.basename(outPath)} (${(stats.size / (1024 * 1024)).toFixed(2)} MB)`
);
