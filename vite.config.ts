import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function readValidatedSiteUrl(): string {
  const seasonPath = path.resolve(__dirname, 'config/season.json');
  const raw = JSON.parse(fs.readFileSync(seasonPath, 'utf-8')) as { siteUrl?: unknown };
  const value = typeof raw.siteUrl === 'string' ? raw.siteUrl.trim() : '';
  if (!value) {
    throw new Error('Config error in config/season.json: "siteUrl" is missing or empty.');
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`Config error in config/season.json: "siteUrl" is not a valid URL (${value}).`);
  }
  if (parsed.protocol !== 'https:' || parsed.username !== '' || parsed.password !== '') {
    throw new Error(
      `Config error in config/season.json: "siteUrl" must use https:// with no credentials (${value}).`,
    );
  }
  return value.replace(/\/+$/, '');
}

function siteUrlMetaPlugin(): Plugin {
  return {
    name: 'gecp-site-url-meta',
    transformIndexHtml(html) {
      const siteUrl = readValidatedSiteUrl();
      return html.replaceAll('__SITE_URL__', siteUrl);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), siteUrlMetaPlugin()],
});
