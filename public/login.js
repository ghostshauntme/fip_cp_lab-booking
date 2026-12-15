const form = document.querySelector('#login');
const status = document.querySelector('#status');
const button = form.querySelector('button');

form.addEventListener('submit', async event => {
  event.preventDefault();
  button.disabled = true;
  status.textContent = 'Signing in…';
  try {
    const response = await fetch('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: document.querySelector('#email').value,
        password: document.querySelector('#password').value
      })
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw new Error(typeof error?.message === 'string' && error.message.trim()
        ? error.message
        : 'Sign-in is temporarily unavailable. Try again.');
    }
    status.textContent = 'Signed in. Opening the lab list…';
    window.location.assign('/labs');
  } catch (error) {
    status.textContent = error instanceof TypeError
      ? 'Could not connect. Try signing in again.'
      : error.message;
    button.disabled = false;
  }
});

if (new URLSearchParams(location.search).has('google')) {
  status.textContent = 'Google sign-in could not be completed. Try again or use your password.';
}

fetch('/api/auth/options').then(response => response.json()).then(options => {
  document.querySelector('#google').hidden = !options.google;
}).catch(() => {
  // Password sign-in remains available.
});
