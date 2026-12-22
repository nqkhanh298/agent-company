import { missionApi } from './js/api.js';
import { MissionStore } from './js/mission-store.js';
import { MissionController } from './js/mission-controller.js';

const store = new MissionStore();
const controller = new MissionController(missionApi, store);

await controller.start();
