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
    if (!response.ok) throw new Error((await response.json()).message);
    status.textContent = 'Signed in. Opening the lab list…';
    window.location.assign('/labs');
  } catch (error) {
    status.textContent = error instanceof TypeError
      ? 'Could not connect. Try signing in again.'
      : error.message;
    button.disabled = false;
  }
});
