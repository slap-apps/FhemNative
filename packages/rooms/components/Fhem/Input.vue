<script setup lang="ts">
	// Input: types a value and sets it on the device (or its setReading).
	// With showFavorites, sent commands are remembered on this device for all inputs and can be sent again from a sheet.
	const props = defineProps<{ uid: string, inputs: Record<string, any> }>();
	// sheets open in the host's frame, if it has one (useRoomFrame)
	const frame = useRoomFrame();
	const i = computed(() => props.inputs);

	const fhem = useFhemDevice(props.uid, () => ({ device: i.value.device, need: 'device' }));
	const command = ref('');
	const favs = useLocalStorage<string[]>('fhemnative.commandFavs', []);
	const favsOpen = ref(false);

	function send() {
		if (!command.value) return;
		const args = i.value.setReading ? `${i.value.setReading} ${command.value}` : command.value;
		const fav = `set ${i.value.device} ${args}`;
		if (i.value.showFavorites && !favs.value.includes(fav)) favs.value.push(fav);
		fhem.set(args);
		command.value = '';
	}

	// the room's own corners; the default (5) means the theme's rounding
	const radius = computed(() => (i.value.customBorder
		? [i.value.borderRadiusTopLeft, i.value.borderRadiusTopRight, i.value.borderRadiusBottomRight, i.value.borderRadiusBottomLeft].map((r) => `${r}px`).join(' ')
		: Number(i.value.borderRadius) !== 5 ? `${i.value.borderRadius}px` : undefined));
	const button = computed(() => ({ backgroundColor: i.value.buttonColor || undefined, color: i.value.iconColor || undefined }));
</script>

<template>
	<!-- one root: the sheet teleports out of it -->
	<div class="size-full">
		<FhemState v-if="fhem.state.value !== 'ready'" :state="fhem.state.value" :label="i.device"/>
		<form
			v-else class="flex size-full items-center gap-1.5 overflow-hidden rounded-[26px] bg-elevated p-1.5 pl-4 focus-within:ring-2 focus-within:ring-(--ui-primary)"
			:style="{ borderRadius: radius, backgroundColor: i.backgroundColor || undefined, border: i.borderColor ? `1px solid ${i.borderColor}` : undefined }"
			@submit.prevent="send">
			<input
				v-model="command" type="text" :aria-label="i.device" autocomplete="off" autocapitalize="off" spellcheck="false"
				class="h-full min-w-0 flex-1 bg-transparent text-[15px] text-highlighted outline-none" :style="{ color: i.textColor || undefined }">
			<button
				v-if="i.showFavorites" type="button" :aria-label="$t('fhemUi.favorites')" class="grid aspect-square h-full max-h-11 flex-none place-items-center rounded-full bg-accented text-highlighted"
				:style="button" @click="favsOpen = true">
				<UIcon name="i-lucide-star" class="size-5"/>
			</button>
			<button
				type="submit" :aria-label="`set ${i.device} ${i.setReading}`.trim()"
				class="grid aspect-square h-full max-h-11 flex-none place-items-center rounded-full bg-primary text-(--fn-on-primary)" :style="button">
				<UIcon :name="iconName(i.sendIcon)" class="size-5"/>
			</button>
		</form>
		<Sheet v-if="i.showFavorites" v-model:open="favsOpen" :portal="frame.portal.value" :title="$t('fhemUi.favorites')">
			<ul v-if="favs.length" class="overflow-hidden rounded-[22px] bg-accented">
				<li v-for="(fav, n) in favs" :key="fav" class="flex items-center gap-2 pr-2 not-first:border-t not-first:border-default">
					<button type="button" class="min-w-0 flex-1 truncate px-4 py-3 text-left text-[15px] font-medium" @click="fhem.command(fav)">{{ fav }}</button>
					<UButton icon="i-lucide-trash-2" color="error" variant="ghost" :aria-label="$t('fhemUi.deleteFavorite', { command: fav })" @click="favs.splice(n, 1)"/>
				</li>
			</ul>
			<p v-else class="px-2 text-sm text-muted">{{ $t('fhemUi.noFavorites') }}</p>
		</Sheet>
	</div>
</template>
