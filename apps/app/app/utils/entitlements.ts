// What each plan unlocks: the only place that ties plans to features. Plans and prices live in Stripe; paid features
// check only through useEntitlement(feature). Supporter unlocks nothing but its badge; Plus is remote access and push
// (enforced by the relay, apps/relay: these only steer the app) and includes the Supporter badge.
export const entitlements: Record<string, readonly string[]> = {
	supporter: ['supporter'],
	plus: ['plus', 'relay', 'push', 'supporter'],
};
