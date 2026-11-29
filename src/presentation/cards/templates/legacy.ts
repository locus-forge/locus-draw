import { LEGACY_CARD, LEGACY_PERSON_CARD, NATIVE_PALETTE } from './e2.js';

// Absence of a saved marker denotes the pre-E2 document contract.
export const LEGACY = Object.freeze({ id: undefined, card: LEGACY_CARD, person: LEGACY_PERSON_CARD, palette: NATIVE_PALETTE });
