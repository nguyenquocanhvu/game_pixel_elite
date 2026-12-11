export function createFishing() { return { active: false, ready: false, biteAt: 0, catches: 0 }; }

export function useFishing(state, now) {
  if (!state.active) {
    state.active = true;
    state.ready = false;
    state.biteAt = now + 1800 + Math.random() * 2600;
    return { message: 'You cast your line and wait...', caught: false };
  }
  if (!state.ready) return { message: 'Not yet - wait for a bite!', caught: false };
  state.active = false;
  state.ready = false;
  state.catches++;
  return { message: `You caught a silverfin! Total: ${state.catches}`, caught: true };
}

export function updateFishing(state, now) {
  if (state.active && now >= state.biteAt) state.ready = true;
}
