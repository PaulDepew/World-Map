import { aboutViews } from './about.js';
import { chronicleViews } from './chronicle.js';
import { encyclopediaViews } from './encyclopedia.js';
import { houseViews } from './houses.js';
import { placeViews } from './places.js';
import { storyViews } from './stories.js';

/** Every page the sidebar can show, by the name it has in the address. */
export const createViews = (atlas, kit) => Object.assign({}, ...[placeViews, houseViews, encyclopediaViews, chronicleViews, storyViews, aboutViews].map((views) => views(atlas, kit)));
