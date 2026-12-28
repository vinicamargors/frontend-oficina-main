import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import base from '../tailwind.config.js';

const aqui = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// A tela usa as dependências e os componentes do app (../src); só o Worker tem pacote próprio.
export default defineConfig({
  root: aqui('.'),
  publicDir: aqui('./public'),
  plugins: [react()],
  css: {
    postcss: {
      plugins: [
        tailwindcss({ ...base, content: [aqui('./index.html'), aqui('./src/**/*.{ts,tsx}'), aqui('../src/components/**/*.{ts,tsx}')] }),
        autoprefixer(),
      ],
    },
  },
  build: { outDir: aqui('./dist'), emptyOutDir: true },
});
