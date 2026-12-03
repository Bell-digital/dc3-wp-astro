import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://dc3control.com',
  trailingSlash: 'always',
  build: { format: 'directory' },
  compressHTML: false,
});
