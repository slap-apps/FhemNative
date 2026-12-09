<script setup lang="ts">
	// The demo's fake FHEM for what's inside (the component reference's previews). Browser only.
	const client = createDemoClient();
	provideConnection(client);
	client.connect();
	onBeforeUnmount(() => client.disconnect());
</script>

<template>
	<slot/>
</template>
