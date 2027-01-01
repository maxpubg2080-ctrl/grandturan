import type { BackgroundLayerId } from '../../shared/theme';

/**
 * Client-only map of all 49 photorealistic generated photographs (50 total with 'none').
 * Uses root-relative /src/assets/images/... URLs so Vite dev does NOT emit 49 blocking
 * ES module requests before first paint, and production builds resolve via dist/src/assets/.
 * NEVER import this module from server.ts or src/shared/*.
 */
export const REAL_SCENE_PHOTOS: Partial<Record<BackgroundLayerId, string>> = {
  sunrise_sea: '/src/assets/images/bg_sunrise_sea_1798799123498.jpg',
  aurora_curtain: '/src/assets/images/bg_aurora_curtain_1798799124029.jpg',
  mountains: '/src/assets/images/bg_mountains_1798799125011.jpg',
  galaxy: '/src/assets/images/bg_galaxy_1798799125139.jpg',
  desert: '/src/assets/images/bg_desert_1798799125076.jpg',
  waterfall: '/src/assets/images/bg_waterfall_1798799125456.jpg',
  forest: '/src/assets/images/bg_forest_1798800560313.jpg',
  lake: '/src/assets/images/bg_lake_1798800559220.jpg',
  canyon: '/src/assets/images/bg_canyon_1798800560789.jpg',
  volcano: '/src/assets/images/bg_volcano_1798800561063.jpg',
  coral: '/src/assets/images/bg_coral_1798800562916.jpg',
  bamboo: '/src/assets/images/bg_bamboo_1798800562267.jpg',
  cosmos: '/src/assets/images/bg_cosmos_real_1798801582107.jpg',
  routes: '/src/assets/images/bg_routes_avia_1798801581056.jpg',
  grid: '/src/assets/images/bg_grid_runway_1798801582163.jpg',
  horizon: '/src/assets/images/bg_horizon_avia_1798801583165.jpg',
  clouds: '/src/assets/images/bg_clouds_aerial_1798801583061.jpg',
  moonlight: '/src/assets/images/bg_moonlight_real_1798801583023.jpg',
  snow: '/src/assets/images/bg_snow_real_1798802601665.jpg',
  rain: '/src/assets/images/bg_rain_real_1798802600548.jpg',
  storm: '/src/assets/images/bg_storm_real_1798802600610.jpg',
  spring: '/src/assets/images/bg_spring_real_1798802601540.jpg',
  summer: '/src/assets/images/bg_summer_real_1798802601759.jpg',
  autumn: '/src/assets/images/bg_autumn_real_1798802602962.jpg',
  fog: '/src/assets/images/bg_fog_real_1798802660500.jpg',
  waves: '/src/assets/images/bg_waves_real_1798802661502.jpg',
  fireflies: '/src/assets/images/bg_fireflies_real_1798802660611.jpg',
  meteors: '/src/assets/images/bg_meteors_real_1798802661301.jpg',
  dawn: '/src/assets/images/bg_dawn_real_1798802661044.jpg',
  dusk: '/src/assets/images/bg_dusk_real_1798802662137.jpg',
  wind: '/src/assets/images/bg_wind_real_1798802803546.jpg',
  bubbles: '/src/assets/images/bg_bubbles_real_1798802803026.jpg',
  frost: '/src/assets/images/bg_frost_real_1798802804656.jpg',
  ripples: '/src/assets/images/bg_ripples_real_1798802802766.jpg',
  sunrays: '/src/assets/images/bg_sunrays_real_1798802804258.jpg',
  spectrum: '/src/assets/images/bg_spectrum_real_1798802804990.jpg',
  leaves: '/src/assets/images/bg_leaves_real_1798802860902.jpg',
  eclipse: '/src/assets/images/bg_eclipse_real_1798802862764.jpg',
  lightning: '/src/assets/images/bg_lightning_real_1798802861859.jpg',
  rain_glass: '/src/assets/images/bg_rain_glass_real_1798802862561.jpg',
  embers: '/src/assets/images/bg_embers_real_1798802863836.jpg',
  lanterns: '/src/assets/images/bg_lanterns_real_1798802863626.jpg',
  dandelion: '/src/assets/images/bg_dandelion_real_1798802920426.jpg',
  birds: '/src/assets/images/bg_birds_real_1798802922691.jpg',
  caustics: '/src/assets/images/bg_caustics_real_1798802921845.jpg',
  fireworks: '/src/assets/images/bg_fireworks_real_1798802922343.jpg',
  bokeh: '/src/assets/images/bg_bokeh_real_1798802922916.jpg',
  milkyway: '/src/assets/images/bg_milkyway_real_1798802922440.jpg',
  thundercloud: '/src/assets/images/bg_thundercloud_real_1798802978123.jpg',
};

export function getRealScenePhoto(id: BackgroundLayerId): string | undefined {
  return REAL_SCENE_PHOTOS[id];
}
