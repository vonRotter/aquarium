// The look of the page text over the sea and the tank.

const CSS = `
.sea-layer > * { position: absolute; }
.sea-ico { width: 100%; height: 100%; display: block; }
.sea-top { left: 1.2vw; top: 1.2vh; display: flex; gap: 10px; align-items: center; }
.sea-pill { display: flex; align-items: center; gap: 8px; background: rgba(255,255,255,.93); border-radius: 999px; padding: 4px 14px 4px 8px;
  font-weight: 700; font-size: clamp(15px, 1.5vw, 24px); box-shadow: 0 3px 0 rgba(43,35,64,.2); white-space: nowrap; }
.sea-pill .i { width: 1.4em; height: 1.4em; }
.sea-pill small { font-weight: 600; opacity: .65; font-size: .75em; }
.sea-prompt { left: 50%; bottom: calc(1.4vh + clamp(84px, 8vw, 118px)); transform: translateX(-50%); background: rgba(255,255,255,.95); border-radius: 999px;
  padding: 4px 16px; font-weight: 700; font-size: clamp(14px, 1.4vw, 22px); box-shadow: 0 3px 0 rgba(43,35,64,.22); white-space: nowrap; }
.sea-keys { left: 1.2vw; bottom: 1.4vh; max-width: min(26vw, calc((48.8vw - 10px) / var(--ts, 1) - 4.5 * clamp(42px, 4.2vw, 64px) - 33px)); font-weight: 600; font-size: clamp(11px, .95vw, 15px); background: rgba(255,255,255,.85); border-radius: 12px; padding: 4px 10px; }
@keyframes sea-blink { 50% { opacity: .2; } }
.sea-panel { left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(760px, 92vw); max-height: 86vh; overflow: hidden; background: rgba(255,250,240,.98);
  border-radius: 26px; border: 4px solid #8a5a32; box-shadow: 0 10px 0 rgba(43,35,64,.3); padding: 18px 24px; box-sizing: border-box; font-weight: 600; }
.sea-panel h2 { margin: 0 0 8px; text-align: center; font-size: clamp(22px, 2.6vw, 38px); color: #8a5a32; }
.sea-rows { display: grid; gap: 6px; }
.sea-row { display: grid; grid-template-columns: clamp(34px, 3.2vw, 46px) 1fr auto auto; gap: 12px; align-items: center; padding: 4px 12px; border-radius: 14px; font-size: clamp(14px, 1.4vw, 21px); }
.sea-row.on { background: #ffd84a; box-shadow: 0 3px 0 rgba(43,35,64,.18); }
.sea-row small { opacity: .65; font-size: .78em; }
.sea-row .p { display: flex; align-items: center; gap: 4px; font-weight: 700; }
.sea-row .p svg { width: 1.2em; height: 1.2em; }
.sea-foot { text-align: center; margin-top: 10px; opacity: .8; font-size: clamp(12px, 1.15vw, 17px); }
.sea-gifts { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; margin-top: 12px; }
.sea-gifts div { display: flex; align-items: center; gap: 6px; background: #fff; border-radius: 999px; padding: 3px 12px 3px 4px; box-shadow: 0 3px 0 rgba(43,35,64,.15); font-size: clamp(13px, 1.3vw, 19px); }
.sea-gifts svg { width: 1.8em; height: 1.8em; }
.ui-toast.sea-toasts .toast { max-width: calc(36vw / var(--ts, 1)); text-align: center; border-radius: 22px; line-height: 1.25; }
`;

export function injectHudStyle() {
  if (document.getElementById('sea-style')) return;
  const el = document.createElement('style');
  el.id = 'sea-style';
  el.textContent = CSS;
  document.head.appendChild(el);
}
