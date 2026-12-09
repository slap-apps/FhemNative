// What each plan unlocks: the only place that ties plans to features. Plans and prices live in Stripe; paid features
// check only through useEntitlement(feature). Supporter unlocks nothing but its badge for now.
export const entitlements: Record<string, readonly string[]> = {
	supporter: ['supporter'],
};
