// The release notes, one file per version and language (release-notes/<version>.<lang>.md), also the text of the
// GitHub release. Lines starting with "- " are the points.
const files = import.meta.glob<string>('../../release-notes/*.md', { query: '?raw', import: 'default', eager: true });

export function useReleaseNotes() {
	const { locale } = useI18n();
	const { version } = useRuntimeConfig().public;
	const points = computed(() => {
		const text = Object.entries(files).find(([path]) => path.endsWith(`/${version}.${locale.value}.md`))?.[1] ?? '';
		return text.split('\n').filter((line) => line.startsWith('- ')).map((line) => line.slice(2));
	});
	return { version, points };
}
