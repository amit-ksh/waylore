import type { ToyName } from "../../shared/play";

export const toys: Record<ToyName, number> = {
  sight: require("../../public/toys/sight.webp"),
  food: require("../../public/toys/food.webp"),
  activity: require("../../public/toys/activity.webp"),
  event: require("../../public/toys/event.webp"),
  coin: require("../../public/toys/coin.webp"),
  flag: require("../../public/toys/flag.webp"),
  chest: require("../../public/toys/chest.webp"),
  compass: require("../../public/toys/compass.webp"),
  suitcase: require("../../public/toys/suitcase.webp"),
  flame: require("../../public/toys/flame.webp"),
};
export const pips = {
  "": require("../../public/toys/pip.webp"),
  wave: require("../../public/toys/pip-wave.webp"),
  cheer: require("../../public/toys/pip-cheer.webp"),
  think: require("../../public/toys/pip-think.webp"),
  search: require("../../public/toys/pip-search.webp"),
  walk: require("../../public/toys/pip-walk.webp"),
  sleep: require("../../public/toys/pip-sleep.webp"),
  oops: require("../../public/toys/pip-oops.webp"),
};
export type Pose = keyof typeof pips;
