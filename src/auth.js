import { supabase } from './supabaseClient.js';

let currentMode = 'signin';
let currentUserId = null;

function renderAuthScreen(root, mode, message, isError){
  root.innerHTML = `
    <div class="auth-screen">
      <div class="auth-card">
        <div class="brand">
          <div class="brand-mark">LB</div>
          <div>
            <div class="brand-title">Logbook</div>
            <div class="brand-sub">final year · PPO</div>
          </div>
        </div>
        <p class="section-sub">${mode==='signin' ? 'Sign in to your tracker.' : 'Create your account.'}</p>
        ${message ? `<p class="${isError ? 'auth-error' : 'auth-status'}">${message}</p>` : ''}
        <form id="auth-form" novalidate>
          <label class="field"><span>Email</span><input type="email" name="email" required autocomplete="email"></label>
          <label class="field"><span>Password</span><input type="password" name="password" required minlength="6" autocomplete="${mode==='signin' ? 'current-password' : 'new-password'}"></label>
          <div class="form-actions">
            <button type="submit" class="btn-primary">${mode==='signin' ? 'Sign in' : 'Sign up'}</button>
          </div>
        </form>
        <button type="button" class="btn-ghost" id="auth-toggle">${mode==='signin' ? 'Need an account? Sign up' : 'Have an account? Sign in'}</button>
      </div>
    </div>
  `;

  root.querySelector('#auth-toggle').addEventListener('click', () => {
    currentMode = mode === 'signin' ? 'signup' : 'signin';
    renderAuthScreen(root, currentMode, '', false);
  });

  root.querySelector('#auth-form').addEventListener('submit', async ev => {
    ev.preventDefault();
    const submitBtn = ev.target.querySelector('button[type=submit]');
    const fd = new FormData(ev.target);
    const email = String(fd.get('email') || '').trim();
    const password = String(fd.get('password') || '');

    submitBtn.disabled = true;
    const { error } = mode === 'signin'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password });
    submitBtn.disabled = false;

    if(error){
      renderAuthScreen(root, mode, error.message, true);
      return;
    }
    if(mode === 'signup'){
      currentMode = 'signin';
      renderAuthScreen(root, 'signin', 'Account created. If email confirmation is on, check your inbox, then sign in.', false);
    }
    // On success, onAuthStateChange (registered in mountAuth) picks up the session.
  });
}

export function mountAuth({ onAuthenticated, onSignedOut }){
  const root = document.getElementById('app');

  supabase.auth.onAuthStateChange((_event, session) => {
    const userId = session?.user?.id || null;
    if(userId){
      if(userId !== currentUserId){
        currentUserId = userId;
        onAuthenticated(session.user);
      }
    }else if(currentUserId !== null || _event === 'INITIAL_SESSION'){
      currentUserId = null;
      onSignedOut();
      renderAuthScreen(root, currentMode, '', false);
    }
  });
}

export async function signOut(){
  await supabase.auth.signOut();
}
