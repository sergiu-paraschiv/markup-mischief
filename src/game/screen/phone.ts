import { isPhone } from '@gui';

/** Held upright, a phone has little width: what is narrower is shown bigger */
export const isUprightPhone = () =>
  isPhone() && window.innerHeight > window.innerWidth;
