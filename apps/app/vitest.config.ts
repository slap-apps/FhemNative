import { defineVitestConfig } from '@nuxt/test-utils/config';

// `*.spec.ts` / `*.test.ts` next to the code they test; the nuxt environment gives them auto-imports and the @org/ui layer.
// Pure functions can opt out per file with `// @vitest-environment node`.
export default defineVitestConfig({
	test: {
		environment: 'nuxt',
		include: ['{app,server,shared}/**/*.{spec,test}.ts'],
	},
});
