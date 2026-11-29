import { E2 } from './e2.js';
import { ARCHIMATE_PROFILE } from '../../../presentation/profiles.js';
const card = Object.freeze({ ...E2.card, width: 360, minHeight: 160, nameSize: 26, minimumNameSize: 24, responsibilitySize: 20, minimumResponsibilitySize: 20, typeSize: 16, radius: 12 });
const application = Object.freeze({ fill: '#E7F3F2', stroke: '#4E7C80', text: '#19343B', secondary: '#48656B', ink: '#4E7C80', panel: '#E7F3F2' });
export const ARCHIMATE = Object.freeze({ id: ARCHIMATE_PROFILE, card, person: card, palette: { application, data: Object.freeze({ ...application, fill: '#F2F6F8', panel: '#F2F6F8' }) } });
