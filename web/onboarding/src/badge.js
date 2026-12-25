// Annie's reusable parts. Use these everywhere instead of making new ones; the styles are in style.css
// under "Components". badge() is the one to reach for whenever something has a state.

/** state -> what her eyes do. Always pair it with words: the eyes decorate, the text informs. */
export const BADGES = {
  watch: 'Looking around. Something is scheduled or being watched.',
  wait: 'Amber, restless. It needs an answer from you.',
  ok: 'Green, smiling. Done or connected.',
  off: 'Asleep. Paused, offline or switched off.',
  busy: 'Reading left to right. Working on it now.',
};
const eye = (st, x) => st === 'ok' ? `<path class="eye" d="M${x} 8v-4h2v-2h2v-2h2v2h2v2h2v4h-2v-2h-2v-2h-2v2h-2v2z"/>` : st === 'off' ? `<path class="eye" d="M${x} 5h10v2h-10z"/>` : `<path class="eye" d="M${x} 1h10v8h-10z"/><path class="pu" d="M${x + 3} 3h4v6h-4z"/><path class="lid" d="M${x} 0h10v6h-10z"/>`;
export const badge = (state, text) => `<span class="tag ${state}"><svg class="ear" viewBox="0 0 36 8" aria-hidden="true"><path d="M0 8V2h2V0h2v2h2v2h2v2h2v2zM26 8V6h2V4h2V2h2V0h2v2h2v6z"/></svg><svg viewBox="0 0 28 10" aria-hidden="true">${eye(state, 0)}${eye(state, 16)}</svg>${text}</span>`;

/** Ears on the top edge of a card. */
export const ears = '<svg class="cears" viewBox="0 0 76 16" aria-hidden="true"><path d="M0 16V4h4V0h4v4h4v4h4v4h4v4zM56 16v-4h4V8h4V4h4V0h4v4h4v12z"/><path class="in" d="M4 16V8h4v4h4v4zM64 16v-4h4V8h4v8z"/></svg>';

/** A switch whose knob is Annie: awake when on, asleep when off. */
export const toggle = (on, label) => `<button class="tog" role="switch" aria-checked="${on}" aria-label="${label}"><i><svg viewBox="0 0 14 13" aria-hidden="true"><path class="k" d="M0 3h1V1h1V0h1v1h1v1h1v1h4V2h1V1h1V0h1v1h1v2h1v10H0z"/><path class="o" d="M3 6h3v3H3zM8 6h3v3H8z"/><path class="s" d="M3 8h3v1H3zM8 8h3v1H8z"/></svg></i></button>`;

/** A crop of the mascot's own art, drawn by pixels() in main.js. */
export const cut = (x, y, w, h, s, css, f = 0) => `<canvas class="cut" data-c="${[x, y, w, h, f]}" width="${w}" height="${h}" style="width:${w * s}px;height:${h * s}px;${css}"></canvas>`;

/** Her face as a small picture. fur and eye colours can change, for friends' Annies. */
export const faceSvg = (w, fur = '#14161C', rim = '#565F6D', tip = '#9CA6B4', eyes = '#F4F6F8') => `<svg width="${w}" viewBox="0 0 14 13" shape-rendering="crispEdges" aria-hidden="true"><path fill="${rim}" d="M0 3h1V1h1V0h1v1h1v1h1v1h4V2h1V1h1V0h1v1h1v2h1v8h-1v1h-2v1H4v-1H2v-1H0z"/><path fill="${fur}" d="M1 4h12v6h-1v1h-2v1H4v-1H2v-1H1zM2 2h1v2H2zM11 2h1v2h-1z"/><path fill="${tip}" d="M2 1h1v1H2zM11 1h1v1h-1zM5 4h4v1H5zM6 9h2v1H6z"/><path fill="${eyes}" d="M3 6h3v2H3zM8 6h3v2H8z"/><path fill="${fur}" d="M4 7h1v1H4zM9 7h1v1H9z"/></svg>`;
