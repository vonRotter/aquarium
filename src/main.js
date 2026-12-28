import { Shell } from './core/shell.js';
import { TankScene } from './sea/tank.js';

window.game = new Shell({ game: 'aquarium', key: 'aquarium', Scene: TankScene });
