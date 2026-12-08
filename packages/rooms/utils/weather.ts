import type { Reading } from '@org/fhem';

export type WeatherKind = 'temp' | 'rain' | 'wind';

export interface WeatherSeries {
	min: number;
	max: number;
	/** hour of the day (0, 3, … 21) and the value then */
	points: { hour: number, value: number }[];
}

export interface WeatherDay {
	/** dd.mm */
	date: string;
	rain: number;
	tempMax?: number;
	tempMin?: number;
	/** image URL from the weather service */
	icon?: string;
	hours: Record<WeatherKind, WeatherSeries>;
}

const HOURS = ['00', '03', '06', '09', '12', '15', '18', '21'];

/** A PROPLANTA device's forecast days (readings fc0_… fcN_…), as the old app's proplantaDataMapper. */
export function proplantaForecast(readings: Record<string, Reading>): WeatherDay[] {
	const value = (name: string) => readings[name]?.Value;
	const last = Math.max(-1, ...Object.keys(readings).map((key) => Number(/^fc(\d+)_/.exec(key)?.[1] ?? -1)));

	return Array.from({ length: last + 1 }, (_, day) => {
		const p = `fc${day}_`;
		const series = (kind: WeatherKind) => HOURS
			.filter((h) => value(`${p}${kind}${h}`) != null)
			.map((h) => ({ hour: Number(h), value: Number(value(`${p}${kind}${h}`)) }));
		const temp = series('temp'), rain = series('rain'), wind = series('wind');
		const lo = (s: WeatherSeries['points']) => Math.min(...s.map((x) => x.value));
		const hi = (s: WeatherSeries['points']) => Math.max(...s.map((x) => x.value));
		const icon = value(`${p}weatherDayIcon`) ?? value(`${p}weatherIcon`);
		const max = value(`${p}tempMax`), min = value(`${p}tempMin`);

		return {
			date: /^(\d\d\.\d\d)\.\d{4}$/.exec(String(value(`${p}date`)))?.[1] ?? '',
			rain: Number(value(`${p}rain`) ?? 0),
			tempMax: max == null ? undefined : Number(max),
			tempMin: min == null ? undefined : Number(min),
			icon: icon == null ? undefined : String(icon),
			hours: {
				temp: { min: lo(temp) - 1, max: hi(temp), points: temp },
				rain: { min: 0, max: Math.max(1, hi(rain)), points: rain },
				wind: { min: lo(wind) - 1, max: hi(wind), points: wind },
			},
		};
	});
}
