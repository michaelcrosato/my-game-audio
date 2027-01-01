// The studio's file server (web/build.mjs): npm run page -- --serve and npm run page:test. It answers this machine only,
// with the page, the library and the clips, and nothing else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { networkInterfaces } from 'node:os';
import { connect } from 'node:net';
import { serve } from '../web/build.mjs';

test('the page and the library are served to this machine only, and no path leads out of them', async () => {
  const server = await serve(0, '<p>the studio'), { port, address } = server.address();
  // the path as it is written: fetch would tidy up a ".." before it was sent
  const ask = (path, host = '127.0.0.1') => new Promise((ok) => {
    let text = '';
    const s = connect(port, host, () => s.write(`GET ${path} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`));
    s.setTimeout(3000, () => s.destroy(new Error('timeout')));
    s.on('data', (d) => (text += d)).on('error', (e) => ok(e.code ?? e.message)).on('close', () => ok(+/^HTTP\/1\.1 (\d+)/.exec(text)?.[1]));
  });
  try {
    assert.equal(address, '127.0.0.1');
    assert.deepEqual([await ask('/'), await ask('/library/library.json'), await ask('/library/loops/minuet.json')], [200, 200, 200]); // (a loop is cut when it is asked for)
    for (const path of ['/library/', '/library/../package.json', '/library/..%2fpackage.json', '/library/%2e%2e%2fpackage.json', '/library/loops/no-such-loop.json', '/library/loops/../../package.json', '/package.json', '/%', '//etc/passwd']) assert.equal(await ask(path), 404, path);
    const other = Object.values(networkInterfaces()).flat().find((i) => !i.internal && i.family === 'IPv4');
    if (other) assert.equal(await ask('/', other.address), 'ECONNREFUSED');
  } finally {
    server.close();
  }
  await assert.rejects(async () => { const a = await serve(0, ''); try { await serve(a.address().port, ''); } finally { a.close(); } }, /EADDRINUSE/);
});
