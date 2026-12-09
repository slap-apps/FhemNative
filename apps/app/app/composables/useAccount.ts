import { type AuthError, isAuthRetryableFetchError, type User } from '@supabase/supabase-js';

// The signed-in user. Sign-in is a 6-digit code from an email, no password and no link: an installed web app on iOS
// doesn't share its login with Safari, where a link would open. Without a backend nobody is ever signed in.
// `sendCode` and `verify` return an i18n key of what went wrong, or null.
export const useAccount = createSharedComposable(() => {
	const supabase = useSupabase();
	const user = shallowRef<User | null>(null);
	if (supabase) {
		const { data } = supabase.auth.onAuthStateChange((_, session) => {
			user.value = session?.user ?? null;
		});
		onScopeDispose(() => data.subscription.unsubscribe());
	}
	return {
		user,
		signedIn: computed(() => !!user.value),
		async sendCode(email: string) {
			if (!supabase) return 'account.error.failed';
			const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
			return error && errorKey(error, 'account.error.failed');
		},
		async verify(email: string, token: string) {
			if (!supabase) return 'account.error.failed';
			const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
			// anything else from verifying is a wrong or expired code (Supabase says 403 otp_expired for both)
			return error && errorKey(error, 'account.error.code');
		},
		signOut: async () => {
			await supabase?.auth.signOut();
		},
	};
});

function errorKey(error: AuthError, fallback: string) {
	if (error.status === 429 || error.code?.startsWith('over_')) return 'account.error.rateLimit';
	if (isAuthRetryableFetchError(error)) return 'account.error.network';
	return fallback;
}
