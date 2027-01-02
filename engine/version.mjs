// The engine version. It is part of every cache key for rendered audio, and test/golden.json records the version
// that last changed the output of the songs: a change that alters rendered samples bumps it (see CHANGELOG.md).
export const VERSION = '0.32.1';
/** Whether a version sounds as this one does, near enough: releases whose first two numbers agree do. */
export const alike = (version) => String(version).split('.', 2).join('.') === VERSION.split('.', 2).join('.');
