import test from 'node:test';
import assert from 'node:assert/strict';
import { INSTALL_DISMISSED_KEY, INSTALLED_MODE, MOBILE_WIDTH, INSTALL_SNOOZED_UNTIL_KEY, INSTALL_SNOOZE_MS, dismissInstallSuggestion, installSuggestionDevicePlatform, installSuggestionPlatform, scheduleInstallSuggestion } from '../src/components/installSuggestion.js';

function browser({ userAgent = 'iPhone', platform = 'iPhone', maxTouchPoints = 1, mobile = true, installed = false, standalone = false, dismissed = false, storageBlocked = false } = {}) {
  return {
    navigator: { userAgent, platform, maxTouchPoints, standalone },
    matchMedia: query => ({ matches: query === MOBILE_WIDTH ? mobile : query === INSTALLED_MODE && installed }),
    sessionStorage: { getItem: key => { if (storageBlocked) throw new Error('Unavailable'); return key === INSTALL_DISMISSED_KEY && dismissed ? '1' : null; } },
  };
}

test('installation advice selects iPhone, desktop-mode iPad and Android instructions', () => {
  assert.equal(installSuggestionPlatform(browser()), 'ios');
  assert.equal(installSuggestionPlatform(browser({ userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5 })), 'ios');
  assert.equal(installSuggestionPlatform(browser({ userAgent: 'Android', platform: 'Linux' })), 'android');
});

test('installation advice stays hidden inside installed apps, on desktop and after dismissal', () => {
  for (const config of [{ installed: true }, { standalone: true }, { mobile: false }, { dismissed: true }, { userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 0 }]) {
    assert.equal(installSuggestionPlatform(browser(config)), null);
  }
});

test('installation advice handles blocked session storage and non-browser rendering', () => {
  assert.equal(installSuggestionPlatform(browser({ storageBlocked: true })), 'ios');
  assert.equal(installSuggestionPlatform(null), null);
});

test('the fixed invitation remains available after closing and reloading while the automatic sheet stays snoozed', () => {
  const reloaded=browser({dismissed:true});
  reloaded.localStorage={getItem:()=>String(1000+INSTALL_SNOOZE_MS)};
  assert.equal(installSuggestionPlatform(reloaded,1000),null);
  assert.equal(installSuggestionDevicePlatform(reloaded),'ios');
  assert.equal(installSuggestionDevicePlatform(browser({userAgent:'Android',platform:'Linux',dismissed:true})),'android');
  assert.equal(installSuggestionDevicePlatform(browser({installed:true,dismissed:true})),null);
  assert.equal(installSuggestionDevicePlatform(browser({mobile:false})),null);
});

test('dismissal waits three days across sessions, with local previews preserving installed-app exclusion', () => {
  const storage = new Map(), now = 1000;
  const current = browser();
  current.localStorage = {getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)};
  let sessionDismissed = false;
  current.sessionStorage = {getItem:()=>sessionDismissed?'1':null,setItem:()=>{sessionDismissed=true;}};
  dismissInstallSuggestion(current, now);
  assert.equal(Number(storage.get(INSTALL_SNOOZED_UNTIL_KEY)), now + INSTALL_SNOOZE_MS);
  sessionDismissed=false;
  assert.equal(installSuggestionPlatform(current,now+INSTALL_SNOOZE_MS-1),null);
  assert.equal(installSuggestionPlatform(current,now+INSTALL_SNOOZE_MS),'ios');
  assert.equal(installSuggestionPlatform(browser({mobile:false,dismissed:true}),now,'android'),'android');
  assert.equal(installSuggestionPlatform(browser({installed:true}),now,'android'),null);
  const appPreview=browser();appPreview.document={documentElement:{dataset:{localAppPreview:'true'}}};
  assert.equal(installSuggestionPlatform(appPreview,now,'ios'),null);
  assert.doesNotThrow(()=>dismissInstallSuggestion({sessionStorage:{setItem(){throw Error('blocked');}},localStorage:{setItem(){throw Error('blocked');}}},now));
});

function scheduledBrowser() {
  const timers = new Map(), frames = new Map(), listeners = new Map(); let serial=0, callback, observing=false;
  const document={visibilityState:'visible',body:{style:{}},modal:false,querySelector(){return this.modal;},addEventListener:(event,handler)=>listeners.set(event,handler),removeEventListener:event=>listeners.delete(event)};
  const runtime={document,setTimeout:(fn,delay)=>{timers.set(++serial,{fn,delay});return serial;},clearTimeout:id=>timers.delete(id),
    requestAnimationFrame:fn=>{frames.set(++serial,fn);return serial;},cancelAnimationFrame:id=>frames.delete(id),
    MutationObserver:class {constructor(fn){callback=fn;}observe(){observing=true;}disconnect(){observing=false;}}};
  const tick=()=>{const pending=[...timers.values()];timers.clear();pending.forEach(timer=>timer.fn());};
  const mutate=()=>{if(observing)callback();const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn());};
  return {runtime,timers,frames,listeners,tick,mutate,get observing(){return observing;}};
}

test('install sheet waits once, avoids open panels and hidden tabs, then disconnects without polling', () => {
  const env=scheduledBrowser();let shown=0;
  const stop=scheduleInstallSuggestion(env.runtime,()=>shown++);
  assert.equal([...env.timers.values()][0].delay,4500);assert.equal(shown,0);
  env.runtime.document.modal=true;env.tick();assert.equal(shown,0);assert.equal(env.observing,true);
  env.runtime.document.modal=false;env.runtime.document.body.style.position='fixed';env.mutate();assert.equal(shown,0);
  env.runtime.document.body.style.position='';env.runtime.document.visibilityState='hidden';env.mutate();assert.equal(shown,0);
  env.runtime.document.visibilityState='visible';env.runtime.document.activeElement={matches:()=>true};env.listeners.get('visibilitychange')();assert.equal(shown,0);
  env.runtime.document.activeElement=null;env.mutate();
  assert.equal(shown,1);assert.equal(env.observing,false);assert.equal(env.timers.size,0);assert.equal(env.listeners.size,0);
  env.mutate();assert.equal(shown,1);stop();
});

test('unmount cancels both the delay and deferred modal observation', () => {
  const initial=scheduledBrowser();let shown=0;
  scheduleInstallSuggestion(initial.runtime,()=>shown++)();initial.tick();assert.equal(shown,0);assert.equal(initial.listeners.size,0);
  const blocked=scheduledBrowser();blocked.runtime.document.modal=true;
  const stop=scheduleInstallSuggestion(blocked.runtime,()=>shown++);blocked.tick();assert.equal(blocked.observing,true);
  stop();blocked.runtime.document.modal=false;blocked.mutate();assert.equal(shown,0);assert.equal(blocked.observing,false);
  const ready=scheduledBrowser();scheduleInstallSuggestion(ready.runtime,()=>shown++);ready.tick();assert.equal(shown,1);assert.equal(ready.observing,false);
});
