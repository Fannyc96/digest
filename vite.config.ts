/// <reference types="vitest" />
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { ROUTES } from './src/lib/routes';

/** build 完替每個分頁各放一份 index.html（kmt/、dpp/），只換標題；GitHub Pages 直接開網址才不會 404 */
function pagePerRoute(): Plugin {
  let outDir = '';
  return {
    name: 'page-per-route',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const html = readFileSync(resolve(outDir, 'index.html'), 'utf8');
      for (const { slug, title } of ROUTES) {
        if (!slug) continue;
        mkdirSync(resolve(outDir, slug), { recursive: true });
        writeFileSync(resolve(outDir, slug, 'index.html'), html.replace(/<title>.*?<\/title>/, `<title>${title}</title>`));
      }
    },
  };
}

// GitHub Pages 的網址是 https://fannyc96.github.io/<repo 名稱>/，base 要跟它一樣。
// GitHub Actions 會給 GITHUB_REPOSITORY（帳號/repo），所以 repo 改名後重新部署就好，不用改這裡；本機用預設值
const repo = process.env.GITHUB_REPOSITORY?.split('/')[1] ?? 'digest';
const base = repo.endsWith('.github.io') ? '/' : `/${repo}/`;

export default defineConfig({
  base,
  plugins: [react(), pagePerRoute()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
