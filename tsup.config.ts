import { defineConfig } from 'tsup';

export default defineConfig([
  // Build ESM principal — library, hooks React, migrations, CLI
  {
    entry: {
      index: 'src/index.ts',
      'react/index': 'src/react/index.ts',
      'migrations/index': 'src/migrations/index.ts',
      'cli/index': 'src/cli/index.ts',
    },
    format: ['esm'],
    dts: true,
    sourcemap: true,
    clean: true,
    external: ['react', 'react-dom', '@supabase/supabase-js'],
    treeshake: true,
    splitting: true,
  },
  // Build overlay standalone — IIFE pour injection via <script>
  {
    entry: { 'overlay/index': 'src/overlay/index.ts' },
    format: ['iife'],
    globalName: 'SiteManagerOverlay',
    dts: false,
    sourcemap: false,
    clean: false,
    minify: true,
    treeshake: true,
  },
]);
