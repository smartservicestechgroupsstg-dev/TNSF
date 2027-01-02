import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lessons, subjects } from '../src/public/learn/lessons.js';

test('each topic has two bilingual lessons with distinct quiz answers', () => {
  const translations = JSON.parse(readFileSync(new URL('../src/public/homeTamil.json', import.meta.url)));
  assert.equal(new Set(lessons.map(item => item.id)).size, 12);
  for (const [i] of subjects.entries()) {
    assert.equal(lessons.filter(item => item.subject === i).length, 2);
  }
  for (const item of lessons) {
    assert.equal(item.quiz.length, 2);
    assert.ok(item.body[1] && item.title[1]);
    for (const q of item.quiz) {
      const english = q.en || [q.question, ...q.options, q.explanation];
      const tamil = q.ta || english.map(text => translations[text]);
      assert.ok([0,1,2].includes(q.answerIndex));
      for (const version of [english, tamil]) {
        assert.equal(version.length, 5);
        assert.ok(version.every(text => text?.trim()), item.id);
        assert.equal(new Set(version.slice(1,4)).size, 3);
      }
    }
  }
});
