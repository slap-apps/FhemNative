// Demo mode: the whole app runs against a simulated FHEM with the demo rooms (@org/rooms
// utils/demo.ts). The own rooms and profiles stay untouched; demo rooms last until the page reloads, the mode
// itself for this tab (session storage), so a reload doesn't throw you out.
export const useDemoMode = createSharedComposable(() => useSessionStorage('fhemnative.demo', false));
