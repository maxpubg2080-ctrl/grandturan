import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_REAL_SCENE_IDS, getSceneSoundProfile, getSoundLabel, resolvePrimaryBgId } from './ambient-audio';

test('storm, lightning, and thundercloud map to thunderstorm audio', () => {
  assert.equal(getSceneSoundProfile('storm').kind, 'thunderstorm');
  assert.equal(getSceneSoundProfile('lightning').kind, 'thunderstorm');
  assert.equal(getSceneSoundProfile('thundercloud').kind, 'thunderstorm');
});

test('aviation scenes map to aviation ambience', () => {
  assert.equal(getSceneSoundProfile('routes').kind, 'aviation');
  assert.equal(getSceneSoundProfile('grid').kind, 'aviation');
  assert.equal(getSceneSoundProfile('horizon').kind, 'aviation');
});

test('none in fazo falls back to space ambience; light falls back to silent', () => {
  assert.equal(getSceneSoundProfile('none', 'fazo').kind, 'space');
  assert.equal(getSceneSoundProfile('none', 'light').kind, 'silent');
  assert.equal(getSceneSoundProfile('', 'dark').kind, 'silent');
});

test('combo background prioritizes thunderstorm/rain over calm layers', () => {
  assert.equal(resolvePrimaryBgId('mountains+storm'), 'storm');
  assert.equal(getSceneSoundProfile('forest+rain_glass').kind, 'rain');
});

test('all 50 scene IDs (49 photo + live_weather) resolve to a valid non-silent profile with localized labels', () => {
  assert.equal(ALL_REAL_SCENE_IDS.length, 50);
  for (const id of ALL_REAL_SCENE_IDS) {
    const p = getSceneSoundProfile(id);
    assert.notEqual(p.kind, 'silent', `expected non-silent sound for ${id}`);
    assert.ok(getSoundLabel(p, 'uz').length > 2);
    assert.ok(getSoundLabel(p, 'ru').length > 2);
    assert.ok(getSoundLabel(p, 'en').length > 2);
  }
});
