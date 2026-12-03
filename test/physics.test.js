import test from 'node:test';
import assert from 'node:assert/strict';
import { relativeFlux } from '../src/physics.js';

test('the Earth orbit sets the reference solar flux', () => {
  assert.equal(relativeFlux(1), 1);
});

test('halving heliocentric distance quadruples the flux', () => {
  assert.equal(relativeFlux(0.25), 4 * relativeFlux(0.5));
});

test('the illustrated Parker perihelion receives about 475 Earth fluxes', () => {
  assert.equal(Math.round(relativeFlux(0.0459)), 475);
});
