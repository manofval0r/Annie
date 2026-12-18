// The splash and onboarding as one page: the web shows it in a frame, the phone app in a WebView.
// Ported from docs/mobile/design/showcase; only this file is new.
import * as Onb from './onboard.js';
import { run } from '../../src/living/stage.js';

const phone = document.getElementById('phone');
document.getElementById('introHere').outerHTML = Onb.html;
let told = false;
const done = (go) => {
  if (told) return; told = true;
  if (window.AnnieHost) window.AnnieHost.done(go || 'guest');
  else parent.postMessage({ annie: 'onboarding', go: go || 'guest' }, location.origin);
};
run();
Onb.mount(phone, { done }).play(true);
