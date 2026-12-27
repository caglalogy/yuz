import test from 'node:test'; import assert from 'node:assert/strict';
const said = []; let live = null; // a speech engine that, like Safari, reports a cancelled sentence as ended
globalThis.document = { querySelector: () => null, addEventListener() {} }; globalThis.addEventListener = () => {};
globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
globalThis.speechSynthesis = { getVoices: () => [], addEventListener() {}, speak(u) { said.push(u.text); live = u; }, cancel() { const u = live; live = null; u?.onend?.(); } };
const { speak, quiet } = await import('../js/ui.js'), end = () => { const u = live; live = null; u.onend(); };
test('leaving the page stops the voice, also the parts still waiting', () => {
  let done; speak('Birinci «second» üçüncü', { done: ok => done = ok }); end(); assert.deepEqual(said, ['Birinci', 'second']); quiet(); assert.equal(live, null); assert.equal(said.length, 2); assert.equal(done, undefined);
});
test('a new reading replaces the old one and only the new one goes on', () => {
  said.length = 0; const stop = speak('Eski «old» eski'); speak('Yeni «new»'); stop(); assert.equal(live.text, 'Yeni', 'an old stop button does not silence the new voice'); end(); assert.deepEqual(said, ['Eski', 'Yeni', 'new']);
});
