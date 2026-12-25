import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Hand, type Mod, type Rules, emptyHand, explainHand, isFlip7, readHand, scoreHand } from '../../shared/cards.ts';

const classic: Rules = { mode: 'classic', brutal: false, target: 200 };
const vengeance: Rules = { mode: 'vengeance', brutal: false, target: 200 };
const brutal: Rules = { mode: 'vengeance', brutal: true, target: 200 };

const hand = (cards: number[], mods: Mod[] = [], rest: Partial<Hand> = {}): Hand => ({ ...emptyHand(), cards, mods, ...rest });

test('classic: the rulebook example, 11 + 5 + 12 with a +4, is 32', () => {
  assert.equal(scoreHand(hand([5, 11, 12], ['+4']), classic), 32);
});

test('classic: x2 doubles the number cards only, before the other modifiers', () => {
  assert.equal(scoreHand(hand([7, 8, 9, 12], ['x2']), classic), 72);
  assert.equal(scoreHand(hand([7, 8, 9, 12], ['+10']), classic), 46);
  assert.equal(scoreHand(hand([7, 8, 9, 12], ['+4', 'x2']), classic), 76);
});

test('classic: seven number cards add 15 after doubling', () => {
  const seven = hand([0, 3, 4, 5, 6, 8, 9]);
  assert.ok(isFlip7(seven));
  assert.equal(scoreHand(seven, classic), 50);
  assert.equal(scoreHand({ ...seven, mods: ['x2'] }, classic), 85);
});

test('classic: the best possible hand is 171', () => {
  assert.equal(scoreHand(hand([6, 7, 8, 9, 10, 11, 12], ['+2', '+4', '+6', '+8', '+10', 'x2']), classic), 171);
});

test('classic: modifiers alone still score, except x2', () => {
  assert.equal(scoreHand(hand([], ['+6']), classic), 6);
  assert.equal(scoreHand(hand([], ['x2']), classic), 0);
});

test('classic: a bust is nothing, a freeze keeps its points, zero is harmless', () => {
  assert.equal(scoreHand(hand([9, 10], ['+10'], { end: 'bust' }), classic), 0);
  assert.equal(scoreHand(hand([9, 10], [], { end: 'freeze' }), classic), 19);
  assert.equal(scoreHand(hand([0, 10]), classic), 10);
});

test('vengeance: the rulebook example, 48 halved, less 4, plus a Flip 7, is 35', () => {
  const cards = [1, 2, 3, 8, 10, 11, 13];
  assert.equal(cards.reduce((a, b) => a + b), 48);
  assert.equal(scoreHand(hand(cards, ['-4', '/2']), vengeance), 35);
});

test('vengeance: halving rounds down and comes before the minus cards', () => {
  assert.equal(scoreHand(hand([12, 13], ['/2']), vengeance), 12);
  assert.equal(scoreHand(hand([12, 13], ['-6', '/2']), vengeance), 6);
});

test('vengeance: a round never drops below zero, unless the game is Brutal', () => {
  assert.equal(scoreHand(hand([3], ['-10']), vengeance), 0);
  assert.equal(scoreHand(hand([3], ['-10']), brutal), -7);
});

test('vengeance: The Zero wipes the hand unless it is part of a Flip 7', () => {
  assert.equal(scoreHand(hand([0, 12, 13]), vengeance), 0);
  assert.equal(scoreHand(hand([0, 12, 13], ['-4']), brutal), 0);
  assert.equal(scoreHand(hand([0, 1, 2, 3, 4, 5, 6]), vengeance), 36);
});

test('vengeance: two 13s both score and both count towards seven', () => {
  assert.equal(scoreHand(hand([13, 13]), vengeance), 26);
  assert.equal(scoreHand(hand([8, 9, 10, 11, 12, 13, 13]), vengeance), 91);
});

test('brutal: minus cards still count against a busted player', () => {
  assert.equal(scoreHand(hand([], ['-4', '-6', '/2'], { end: 'bust' }), brutal), -10);
  assert.equal(scoreHand(hand([], ['-4'], { end: 'bust' }), vengeance), 0);
});

test('brutal: a Flip 7 used against somebody else gives no bonus', () => {
  const seven = hand([1, 2, 3, 4, 5, 6, 7]);
  assert.equal(scoreHand(seven, brutal), 43);
  assert.equal(scoreHand({ ...seven, strike: 'someone' }, brutal), 28);
});

test('a typed score stands in for the cards', () => {
  assert.equal(scoreHand(hand([], [], { typed: 44 }), classic), 44);
  assert.equal(scoreHand(hand([], [], { typed: 0 }), classic), 0);
});

test('the sum is written the way it is worked out', () => {
  assert.equal(explainHand(hand([3, 8, 12], ['+4', 'x2']), classic), '(3 + 8 + 12) × 2 + 4');
  assert.equal(explainHand(hand([0, 3, 4, 5, 6, 8, 9]), classic), '0 + 3 + 4 + 5 + 6 + 8 + 9 + 15');
  assert.equal(explainHand(hand([9], ['-4', '/2']), vengeance), '9 ÷ 2 − 4');
  assert.equal(explainHand(hand([], ['+10', '+2']), classic), '2 + 10');
  assert.equal(explainHand(hand([], ['-2', '-4'], { end: 'bust' }), brutal), 'Bust − 2 − 4');
  assert.equal(explainHand(emptyHand(), classic), '');
});

test('hands the deck cannot make are turned away', () => {
  const bad: unknown[] = [
    null, 'x', {}, { end: 'stay' },
    { end: 'won', cards: [], mods: [] },
    { end: 'stay', cards: [13], mods: [] },
    { end: 'stay', cards: [5, 5], mods: [] },
    { end: 'stay', cards: [1.5], mods: [] },
    { end: 'stay', cards: [-1], mods: [] },
    { end: 'stay', cards: ['3'], mods: [] },
    { end: 'stay', cards: [0, 1, 2, 3, 4, 5, 6, 7], mods: [] },
    { end: 'stay', cards: [], mods: ['-2'] },
    { end: 'stay', cards: [], mods: ['+2', '+2'] },
    { end: 'stay', cards: [], mods: [], typed: 5000 },
    { end: 'stay', cards: [], mods: [], typed: -1 },
    { end: 'stay', cards: [], mods: [], typed: '12' },
  ];
  for (const value of bad) assert.equal(readHand(value, classic), null, JSON.stringify(value));
  assert.equal(readHand({ end: 'freeze', cards: [], mods: [] }, vengeance), null);
  assert.equal(readHand({ end: 'stay', cards: [13, 13, 13], mods: [] }, vengeance), null);
  assert.ok(readHand({ end: 'stay', cards: [13, 13], mods: ['-2', '/2'] }, vengeance));
});

test('a hand is tidied: sorted, and cards dropped after a bust', () => {
  assert.deepEqual(readHand({ end: 'stay', cards: [12, 3, 7], mods: ['x2', '+2'] }, classic), hand([3, 7, 12], ['+2', 'x2']));
  assert.deepEqual(readHand({ end: 'bust', cards: [12, 3], mods: ['+2'] }, classic), hand([], [], { end: 'bust' }));
  assert.deepEqual(readHand({ end: 'bust', cards: [12, 3], mods: ['-2'] }, brutal), hand([], ['-2'], { end: 'bust' }));
});

test('a strike counts only for a Brutal Flip 7', () => {
  const seven = { end: 'stay', cards: [1, 2, 3, 4, 5, 6, 7], mods: [], strike: 'b' };
  assert.equal(readHand(seven, brutal)!.strike, 'b');
  assert.equal(readHand(seven, vengeance)!.strike, null);
  assert.equal(readHand({ ...seven, cards: [1] }, brutal)!.strike, null);
});
