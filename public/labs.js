const status = document.querySelector('#status');
const list = document.querySelector('#labs');
const logout = document.querySelector('#logout');

async function loadLabs() {
  try {
    const response = await fetch('/api/labs');
    if (response.status === 401) return window.location.replace('/login');
    if (!response.ok) throw new Error();
    const labs = await response.json();
    list.replaceChildren(...labs.map(lab => {
      const item = document.createElement('li');
      item.textContent = lab.name + ' — ' + lab.location;
      return item;
    }));
    status.textContent = labs.length ? 'Available laboratories' : 'No laboratories have been added yet.';
  } catch {
    status.textContent = 'Could not load labs. Reload this page to try again.';
  }
}

logout.addEventListener('click', async () => {
  logout.disabled = true;
  try {
    const response = await fetch('/api/session', { method: 'DELETE' });
    if (!response.ok) throw new Error();
    window.location.replace('/login');
  } catch {
    status.textContent = 'Could not sign out. Please try again.';
    logout.disabled = false;
  }
});

loadLabs();
