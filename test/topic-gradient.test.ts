import assert from 'node:assert/strict';
import test from 'node:test';
import { topicGradientIndex } from '../web/src/pages/showcase/lib/topicGradient.js';
import { tagPath } from '../src/showcase-routes.js';

test('topic palettes are deterministic, normalized and cover exactly five choices', () => {
  const choices = new Set<number>();
  for (let i = 0; i < 100; i++) {
    const seed = `tag:Travel ${i}`;
    const choice = topicGradientIndex(seed);
    assert.equal(choice, topicGradientIndex(seed));
    assert.ok(choice >= 0 && choice < 5);
    choices.add(choice);
  }
  assert.equal(choices.size, 5);
  assert.equal(topicGradientIndex('tag:café'), topicGradientIndex('tag:cafe\u0301'));
});

test('tag paths encode Chinese and reserved characters as a single URL segment', () => {
  for (const tag of ['\u8d8a\u91ce', 'Family & Friends', 'A/B?#%', '💗 Memories']) {
    const path = tagPath(tag);
    assert.equal(path.split('/').length, 3);
    assert.equal(decodeURIComponent(path.slice('/tag/'.length)), tag.trim().replace(/^#+/, ''));
    assert.ok(!path.includes('?'));
    assert.ok(!path.includes('#'));
  }
});
