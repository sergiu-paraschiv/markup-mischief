import type { Page, Sample } from './Page';
import {
  buttonsPage,
  pictureButtonsPage,
  smallButtonsPage,
} from './pages/buttons';
import {
  checkboxesPage,
  choicesPage,
  slidersPage,
  textInputsPage,
} from './pages/inputs';
import {
  balloonsPage,
  barsPage,
  panelsPage,
  ribbonsPage,
  slotsPage,
  trailsPage,
  windowsPage,
} from './pages/panels';
import { iconsPage, textPage } from './pages/text';
import { itemsSample } from './samples/items';
import { levelsSample } from './samples/levels';
import { mainMenuSample } from './samples/mainMenu';
import { settingsSample } from './samples/settings';

export const PAGES: Page[] = [
  textPage,
  iconsPage,
  buttonsPage,
  pictureButtonsPage,
  smallButtonsPage,
  checkboxesPage,
  choicesPage,
  slidersPage,
  textInputsPage,
  barsPage,
  trailsPage,
  panelsPage,
  balloonsPage,
  windowsPage,
  ribbonsPage,
  slotsPage,
];

export const SAMPLES: Sample[] = [
  mainMenuSample,
  levelsSample,
  settingsSample,
  itemsSample,
];

export { SAMPLE_SIZE } from './Page';
export type { Log, Page, Sample } from './Page';
export { arrange } from './arrange';
