import type { BarcodeDetector } from 'barcode-detector/ponyfill';

/**
 * Reads QR codes from the camera or a picture: the browser's own BarcodeDetector where it reads QR codes, else the ZXing
 * ponyfill (loaded only then; its wasm comes from a CDN). `scan(video, found)` shows the back camera in `video` and
 * calls `found` with the first code's text; `stream` is set while the camera runs. Throws when there is no camera or
 * permission (the caller says so).
 */
export function useQrScanner() {
	const stream = shallowRef<MediaStream | null>(null);
	let detector: BarcodeDetector | undefined;

	async function getDetector() {
		if (detector) return detector;
		const native = (globalThis as any).BarcodeDetector;
		const Detector: typeof BarcodeDetector = native && (await native.getSupportedFormats()).includes('qr_code')
			? native
			: (await import('barcode-detector/ponyfill')).BarcodeDetector;
		return (detector = new Detector({ formats: ['qr_code'] }));
	}

	/** the text of the QR code in a picture, or null */
	async function fromImage(file: Blob): Promise<string | null> {
		const [code] = await (await getDetector()).detect(await createImageBitmap(file));
		return code?.rawValue ?? null;
	}

	function stop() {
		stream.value?.getTracks().forEach((track) => track.stop());
		stream.value = null;
	}

	/** the camera into `video()` (a template ref, there once `stream` is set) until a code shows or `stop()` */
	async function scan(video: () => HTMLVideoElement | null, found: (text: string) => void) {
		try {
			const detect = await getDetector();
			stream.value = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
			await nextTick();
			const element = video();
			if (!element) return stop();
			element.srcObject = stream.value;
			await element.play();
			while (stream.value) {
				const [code] = await detect.detect(element).catch(() => []);
				if (code) {
					stop();
					return found(code.rawValue);
				}
				await new Promise((resolve) => setTimeout(resolve, 250));
			}
		} catch (error) {
			stop();
			throw error;
		}
	}

	onScopeDispose(stop);
	return { stream, scan, fromImage, stop };
}
