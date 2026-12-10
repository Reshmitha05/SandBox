// Lets views ask the shell to re-render when *view-local* state changes
// (filters, search) without going through the data store.
let renderer = () => {};
export const setRenderer = fn => { renderer = fn; };
export const requestRender = () => renderer();
