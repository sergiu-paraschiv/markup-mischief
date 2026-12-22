import { isPhone } from '@gui';

/** Held upright, a phone has little width: what is narrower is shown bigger */
export const isUprightPhone = () =>
  isPhone() && window.innerHeight > window.innerWidth;

export type ScreenKind = 'computer' | 'sideways' | 'upright';

/** The last two are phones */
export const getScreenKind = (): ScreenKind =>
  isUprightPhone() ? 'upright' : isPhone() ? 'sideways' : 'computer';
