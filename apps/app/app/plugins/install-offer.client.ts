// Chrome, Edge and Android announce once per page load that the app can be installed; kept for InstallHint's button
// (as in Smart-Sprinkler). markRaw: the browser's prompt() refuses to run on a reactive proxy.
export default defineNuxtPlugin(() => {
	const offer = useState<(Event & { prompt: () => Promise<void> }) | null>('install-offer', () => null);
	window.addEventListener('beforeinstallprompt', (event) => {
		event.preventDefault();
		offer.value = markRaw(event as Event & { prompt: () => Promise<void> });
	});
	window.addEventListener('appinstalled', () => (offer.value = null));
});
