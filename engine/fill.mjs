// fill.mjs: the standard methods that a TV's browser may lack. Phones and computers keep theirs up to date; a TV stays near
// the one it was sold with (Samsung's of 2022 is Chromium 85 and LG's 87, both makers' of 2023 is 94). The bundles load this
// first, in the page and in the worker.
const define = (on, name, value) => {
  if (!on[name]) Object.defineProperty(on, name, { value, writable: true, configurable: true });
};
const at = function at(i) {
  const k = Math.trunc(i) || 0;
  return this[k < 0 ? this.length + k : k];
};
for (const { prototype } of [Array, String, Object.getPrototypeOf(Int8Array)]) define(prototype, 'at', at);
define(Array.prototype, 'findLastIndex', function findLastIndex(test, self) {
  for (let i = this.length - 1; i >= 0; i--) if (test.call(self, this[i], i, this)) return i;
  return -1;
});
define(Array.prototype, 'findLast', function findLast(test, self) {
  return this[this.findLastIndex(test, self)];
});
define(Object, 'hasOwn', (o, key) => Object.prototype.hasOwnProperty.call(o, key));
