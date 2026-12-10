// Tiny event delegation layer: views render HTML with data-action / data-input /
// data-change attributes and register handlers by name. No per-element wiring.
const clicks = {}, inputs = {}, changes = {};

export const onClick = (name, fn) => { clicks[name] = fn; };
export const onInput = (name, fn) => { inputs[name] = fn; };
export const onChange = (name, fn) => { changes[name] = fn; };

document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  const fn = el && clicks[el.dataset.action];
  if (fn) fn(el, e);
});
document.addEventListener('input', e => {
  const el = e.target.closest('[data-input]');
  const fn = el && inputs[el.dataset.input];
  if (fn) fn(el, e);
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-change]');
  const fn = el && changes[el.dataset.change];
  if (fn) fn(el, e);
});
