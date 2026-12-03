import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  base: mode === 'android' ? './' : '/MK_patia/',
}));
