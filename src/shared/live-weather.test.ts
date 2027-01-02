import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyTimeOfDay,
  classifyWmoWeatherCode,
  formatLocalClock,
  getCelestialPosition,
  getLiveSkyGradient,
  getWeatherLabel,
  normalizeBgMotionMode,
  weatherKindToSound,
} from './live-weather';

test('classifyTimeOfDay maps hours cleanly across 24h cycle', () => {
  assert.equal(classifyTimeOfDay(5), 'dawn');
  assert.equal(classifyTimeOfDay(8), 'morning');
  assert.equal(classifyTimeOfDay(14), 'day');
  assert.equal(classifyTimeOfDay(18), 'sunset');
  assert.equal(classifyTimeOfDay(20), 'dusk');
  assert.equal(classifyTimeOfDay(23), 'night');
  assert.equal(classifyTimeOfDay(2), 'night');
});

test('classifyWmoWeatherCode maps standard Open-Meteo codes', () => {
  assert.equal(classifyWmoWeatherCode(0), 'clear');
  assert.equal(classifyWmoWeatherCode(2), 'partly_cloudy');
  assert.equal(classifyWmoWeatherCode(3), 'cloudy');
  assert.equal(classifyWmoWeatherCode(45), 'fog');
  assert.equal(classifyWmoWeatherCode(61), 'rain');
  assert.equal(classifyWmoWeatherCode(73), 'snow');
  assert.equal(classifyWmoWeatherCode(95), 'thunderstorm');
  assert.equal(classifyWmoWeatherCode(null), 'clear');
});

test('weatherKindToSound chooses matching ambient audio category', () => {
  assert.equal(weatherKindToSound('thunderstorm', 'day'), 'thunderstorm');
  assert.equal(weatherKindToSound('rain', 'night'), 'rain');
  assert.equal(weatherKindToSound('snow', 'morning'), 'snow');
  assert.equal(weatherKindToSound('clear', 'night'), 'night');
  assert.equal(weatherKindToSound('clear', 'morning'), 'forest');
  assert.equal(weatherKindToSound('cloudy', 'day'), 'wind');
});

test('getCelestialPosition keeps sun and moon cleanly within viewport arc', () => {
  const noon = getCelestialPosition(12, 30);
  assert.equal(noon.isSun, true);
  assert.ok(noon.x > 0.4 && noon.x < 0.6);
  assert.ok(noon.y < 0.25);

  const midnight = getCelestialPosition(0, 30);
  assert.equal(midnight.isSun, false);
  assert.ok(midnight.x > 0.4 && midnight.x < 0.6);
  assert.ok(midnight.y < 0.25);
});

test('getLiveSkyGradient and labels return non-empty values', () => {
  assert.ok(getLiveSkyGradient('clear', 'day').includes('linear-gradient'));
  assert.ok(getLiveSkyGradient('thunderstorm', 'night').includes('linear-gradient'));
  assert.equal(getWeatherLabel('cloudy', 'day', 'uz'), 'Bulutli');
  assert.equal(getWeatherLabel('rain', 'night', 'en'), 'Rainy');
  assert.equal(formatLocalClock(new Date(2027, 0, 2, 7, 5)), '07:05');
});

test('normalizeBgMotionMode defaults invalid values to live', () => {
  assert.equal(normalizeBgMotionMode('live'), 'live');
  assert.equal(normalizeBgMotionMode('mouse'), 'mouse');
  assert.equal(normalizeBgMotionMode('static'), 'static');
  assert.equal(normalizeBgMotionMode('bogus'), 'live');
  assert.equal(normalizeBgMotionMode(null), 'live');
});
