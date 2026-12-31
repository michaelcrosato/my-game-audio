// npm run music:test. Exercise the same offline fragments builders receive.
// Each probe gets a new sandboxed Chromium process, with an empty cache.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trustedList } from '../tools/game-list.mjs';
import { binding, heading, inline, separator } from '../tools/music-pack.mjs';
import { checkHTML, checkPlan } from '../tools/check-music.mjs';
import { observe, offlinePage } from '../tools/music-playback.mjs';

const list = trustedList();
const plan = (rows) => checkPlan(`${binding(list)}\n\n${heading}\n${separator}\n${rows}`);
const dance = plan('| Reunion | auld-lang-syne | #start | A quiet farewell. |');
const race = plan(`| Garage | pit-lane | #garage groove=0.35 prepare=night-run | Leave room for feedback. |
| Race | night-run | #go ready push=0 | Hear the engine. |
| Last lap | night-run | #last push=0.8 fade=0.65 | More drive. |
| Finish | off | #end fade=0.1 | Leave room for speech. |`);
const chase = plan(`| Menu | temple | #menu prepare=ode-rising | Calm. |
| Climb | ode-rising | #climb ready intensity=0.1 | Low strings alone. |
| Summit | ode-rising | #summit intensity=1 | The whole orchestra, in the same bar. |
| Home | off | #home finish | The symphony's own last bars. |`);
const song = await inline(dance.ids);
const loop = await inline(race.ids);
const single = (play) => `<!doctype html><title>Farewell</title><button id="start">Start</button>
${song}<script>
const p=gameAudio, s=gameScores['auld-lang-syne'];
document.querySelector('#start').onclick=()=>{ p.unlock(); ${play} };
</script>`;
const staged = `<!doctype html><title>Race</title>
<button id="garage">Garage</button><button id="go">Drive</button>
<button id="last">Last lap</button><button id="end">Finish</button>
<button id="mute">Music</button>${loop}<script>
const p=gameAudio, menu=gameScores['pit-lane'], race=gameScores['night-run'];
const on=(id,f)=>document.getElementById(id).onclick=f;
on('garage',()=>{ p.unlock(); p.music(menu,{layers:{groove:0.35}}); p.prepare(race); });
on('go',()=>{
  document.title='Driving';
  if (p.ready(race)) p.music(race,{layers:{push:0}});
  else p.stop({fade:0});
  p.sfx('coin');
});
on('last',()=>{ if (p.cur?.song===race) p.layer('push',0.8,0.65); });
on('end',()=>{ p.stop({fade:0.1}); p.say('Home','villager'); });
on('mute',()=>p.mute('music'));
</script>`;

async function probe(html, handoff, timeout) {
  checkHTML(html, handoff);
  return observe(html, handoff, list, { timeout });
}

test('CLI inline menu and race survive a switch, continuous layer change, stop and translation', async () => {
  for (const html of [staged, staged.replace('>Drive<', '>Conduire<').replace('>Finish<', '>Arrivée<')]) {
    const log = await probe(html, race);
    assert.deepEqual(log.review, []);
    assert.deepEqual(log.scenes.map((s) => s.id), ['pit-lane', 'night-run', 'night-run', 'off']);
    assert.equal(log.scenes[2].continued, true);
    assert.equal(log.scenes[2].layers.push, 0.8);
    assert.ok(log.scenes[1].peak > 0);
  }
});

test('intensity climbs from tier to tier in the same place, and finish plays the ending', { timeout: 400000 }, async () => {
  const html = `<!doctype html><title>Climb</title><button id="menu">Menu</button><button id="climb">Climb</button><button id="summit">Top</button><button id="home">Home</button>
${await inline(chase.ids)}<script>
const p=gameAudio, menu=gameScores['temple'], climb=gameScores['ode-rising'], on=(id,f)=>document.getElementById(id).onclick=f;
on('menu',()=>{ p.unlock(); p.music(menu); p.prepare(climb); });
on('climb',()=>{ if (p.ready(climb)) p.music(climb,{intensity:0.1}); });
on('summit',()=>{ if (p.cur?.song===climb) p.intensity(1); });
on('home',()=>p.finish());
</script>`;
  const log = await probe(html, chase, 90000);
  assert.deepEqual(log.scenes.map((s) => s.id), ['temple', 'ode-rising', 'ode-rising', 'off']);
  assert.deepEqual([log.scenes[1].cue, log.scenes[2].cue, log.scenes[2].continued], ['main', 'tier4', true]);
  await assert.rejects(probe(html.replace('p.intensity(1)', 'p.intensity(0.7)'), chase, 60000), /Unplanned intensity/);
});

test('a one-shot is audible in the original and translation. Inert decoys and edits cannot pass', async () => {
  const play = 'p.music(s,{loop:false});';
  const page = single(play);
  for (const html of [page, page.replace('>Start<', '>Iniciar<')]) {
    const log = await probe(html, dance);
    assert.deepEqual(log.review, []);
    assert.equal(log.scenes[0].mode, 'once');
  }
  for (const [code, why] of [
    ["const fake=structuredClone(s); fake.sections.m1.parts.pno='| D4 |'; p.music(fake,{loop:false})", /edited score/],
    ["s.title='custom'; p.music(s,{loop:false}); s.title='Auld Lang Syne';", /edited score/],
    [play + "p.sting('bonus').catch(()=>{});", /Unapproved sting/],
    ["p.music(s)", /must play once/],
    ["p.music(s,{loop:false,intro:false})", /entry/],
    [play + "p.layer('brass',0)", /layer/],
    ["p.mute('music',true);" + play + "p.sfx('coin')", /no verified/],
    ["p.mute('master',true);" + play, /no verified/],
    ["p.sfx('coin'); p.say('Hello','villager');", /no verified/],
  ]) await assert.rejects(probe(single(code).replace('>Start<', '>Iniciar<'), dance, 1800), why);
  await assert.rejects(probe(staged.replace('p.music(menu,{layers:{groove:0.35}});', 'p.prepare(menu);'), race, 1500), /no verified/);
  await assert.rejects(probe(staged.replace('p.prepare(race);', ''), race, 1800), /call prepare/);
  const unreachable = await probe(page.replace('id="start"', 'id="gone"').replace("querySelector('#start')", "querySelector('#gone')"), dance, 400);
  assert.match(unreachable.review[0], /could not exercise/);
  const musicalEffect = await probe(single(play + "p.sfx('victory');"), dance);
  assert.match(musicalEffect.review[0], /jingle/);
  // the page's own name for a jingle, or a library name it has given one, is a jingle too
  for (const own of ["p.define('win',{...MyGameAudio.SOUNDS.victory}); p.sfx('win');", "p.define('coin',MyGameAudio.SOUNDS.victory); p.sfx('coin');"]) {
    assert.match((await probe(single(play + own), dance)).review[0] ?? '', /jingle/, own);
  }
  assert.deepEqual((await probe(single(play + "p.define('victory',MyGameAudio.SOUNDS.coin); p.sfx('victory');"), dance)).review, [], 'and one replaced by a coin is a coin');
});

test('slow preparation never holds gameplay, comes in late, or cancels other sounds. Independent mute preserves host volume', async () => {
  // Hold the preload until the player has driven off. The check must not
  // count this legitimate off path as evidence of positive music playback.
  const held = staged.replace('p.prepare(race);', 'window.release=()=>p.prepare(race);');
  await offlinePage(held, async (page) => {
    await page.click('#garage');
    await page.waitForFunction(() => gameAudio.pos.time > 0, null, { timeout: 40000 });
    await page.evaluate(() => {
      const meter = (node) => {
        const m = gameAudio.ctx.createAnalyser(), samples = new Float32Array(2048);
        node.connect(m);
        return () => { m.getFloatTimeDomainData(samples); return samples.some((v) => Math.abs(v) > 1e-5); };
      };
      window.musicOn = meter(gameAudio._buses.music);
      window.fxOn = meter(gameAudio._buses.sfx);
      gameAudio.volume('music', 0.04);
    });
    await page.waitForFunction(() => window.musicOn());
    await page.click('#mute');
    await page.waitForTimeout(280);
    assert.equal(await page.evaluate(() => window.musicOn()), false);
    await page.click('#mute');
    await page.waitForFunction(() => window.musicOn());
    assert.equal(await page.evaluate(() => gameAudio.volume('music')), 0.04);
    await page.click('#go');
    assert.equal(await page.title(), 'Driving');
    await page.waitForFunction(() => window.fxOn() && !gameAudio.cur);
    await page.evaluate(async () => { await window.release(); });
    await page.click('#last');
    await page.waitForTimeout(200);
    assert.deepEqual(await page.evaluate(() => [gameAudio.pos.playing, window.musicOn()]), [false, false]);
  });
});

test('a complete selection ends naturally and stays silent', { timeout: 95000 }, async () => {
  await offlinePage(single('p.music(s,{loop:false})'), async (page) => {
    await page.click('#start');
    await page.waitForFunction(() => gameAudio.pos.time > 0);
    const end = await page.evaluate(() => gameAudio.cur.endsAt);
    assert.ok(end >= 32);
    await page.waitForFunction(() => !gameAudio.pos.playing, null, { timeout: 70000 });
    await page.waitForTimeout(250);
    assert.deepEqual(await page.evaluate(() => [gameAudio.pos.playing, gameAudio.stats.streams, gameAudio.ctx.currentTime >= gameAudio.ctx.baseLatency + 32]), [false, 1, true]);
  });
});
