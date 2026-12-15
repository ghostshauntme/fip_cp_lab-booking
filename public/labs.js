const byId = id => document.getElementById(id);
const show = (id, message) => { byId(id).textContent = message; };
const isoDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Sofia' });
const sofiaTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Sofia', dateStyle: 'medium', timeStyle: 'short'
});
let slotRequest = 0;
let suggestionRequest = 0;

byId('date').value = isoDate.format(new Date());
byId('date').min = byId('date').value;
show('privacy', 'Your request and available slots are sent to Google Gemini when configured. Leave out personal details.');

async function api(path, method = 'GET', body) {
  const options = { method };
  if (body !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }
  const response = await fetch(path, options);
  if (response.status === 401) window.location.replace('/login');
  if (response.status === 204) return;
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    throw new Error(typeof data?.message === 'string' && data.message.trim()
      ? data.message
      : 'The service is temporarily unavailable. Try again.');
  }
  return data;
}

function renderList(target, rows, text, action, handle) {
  byId(target).replaceChildren(...rows.map(row => {
    const item = document.createElement('li');
    const label = text(row);
    item.textContent = label;
    if (action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = action;
      button.setAttribute('aria-label', action + ' ' + label);
      button.addEventListener('click', () => handle(row, button));
      item.append(button);
    }
    return item;
  }));
}

async function loadLabs() {
  try {
    const labs = await api('/api/labs');
    renderList('labs', labs, lab => lab.name + ' — ' + lab.location);
    for (const id of ['lab', 'workstation-lab']) {
      const previous = byId(id).value;
      byId(id).replaceChildren(...labs.map(lab => new Option(lab.name, lab.id)));
      if (labs.some(lab => String(lab.id) === previous)) byId(id).value = previous;
    }
    show('status', labs.length ? 'Available laboratories' : 'No laboratories have been added yet.');
  } catch {
    show('status', 'Could not load labs. Reload this page to try again.');
  }
}

function selection() {
  return { labId: byId('lab').value, date: byId('date').value };
}

function slotLabel(row) {
  return row.label + ' — ' + sofiaTime.format(new Date(row.slot_start));
}

async function loadSlots() {
  const request = ++slotRequest;
  const { labId, date } = selection();
  if (!labId || !date) return;
  byId('slots').replaceChildren();
  show('slot-status', 'Loading slots…');
  try {
    const slots = await api('/api/labs/' + labId + '/slots?date=' + encodeURIComponent(date));
    if (request !== slotRequest) return;
    renderList('slots', slots, slotLabel, 'Book', book);
    show('slot-status', slots.length ? 'Choose an available slot.' : 'No slots are free on this day.');
  } catch (error) {
    if (request === slotRequest) show('slot-status', error.message || 'Could not load slots.');
  }
}

async function book(slot, button) {
  button.disabled = true;
  try {
    await api('/api/bookings', 'POST', { workstationId: slot.workstation_id, slotStart: slot.slot_start });
    ++suggestionRequest;
    byId('suggestions').replaceChildren();
    show('suggestion-status', '');
    await Promise.all([loadSlots(), loadBookings(), refreshStaff()]);
    show('slot-status', 'Your booking was saved.');
    byId('availability-form').querySelector('button').focus();
  } catch (error) {
    const status = button.closest('#suggestions') ? 'suggestion-status' : 'slot-status';
    show(status, error.message || 'Could not save your booking.');
    button.disabled = false;
  }
}

async function loadBookings() {
  byId('bookings').replaceChildren();
  show('booking-status', 'Loading bookings…');
  try {
    const rows = await api('/api/bookings');
    renderList('bookings', rows, row => row.lab_name + ' — ' + slotLabel(row), 'Cancel', cancel);
    show('booking-status', rows.length ? 'Your reservations' : 'You have no bookings.');
  } catch {
    show('booking-status', 'Could not load your bookings. Reload the page to try again.');
  }
}

async function cancel(row, button) {
  button.disabled = true;
  try {
    await api('/api/bookings/' + row.id, 'DELETE');
    await Promise.all([loadSlots(), loadBookings(), refreshStaff()]);
    show('booking-status', 'Your booking was cancelled.');
    byId('booking-status').tabIndex = -1;
    byId('booking-status').focus();
  } catch (error) {
    show('booking-status', error.message || 'Could not cancel this booking.');
    button.disabled = false;
  }
}

async function refreshStaff() {
  if (byId('staff').hidden) return;
  show('staff-status', 'Loading bookings…');
  try {
    const rows = await api('/api/staff/bookings');
    renderList('staff-bookings', rows, row => row.lab_name + ' — ' + slotLabel(row) + ' — ' + row.email);
    show('staff-status', rows.length ? 'Reservations across all labs' : 'There are no bookings yet.');
  } catch {
    show('staff-status', 'Could not load the staff booking list.');
  }
}

function submit(formId, task) {
  const form = byId(formId);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      await task(Object.fromEntries(new FormData(form)));
    } finally {
      button.disabled = false;
    }
  });
}

submit('availability-form', loadSlots);
for (const field of ['lab', 'date']) {
  byId(field).addEventListener('change', () => {
    ++slotRequest;
    ++suggestionRequest;
    byId('slots').replaceChildren();
    byId('suggestions').replaceChildren();
    show('slot-status', 'Show slots for the updated selection.');
    show('suggestion-status', '');
  });
}

submit('suggestion-form', async ({ request }) => {
  const current = ++suggestionRequest;
  const { labId, date } = selection();
  byId('suggestions').replaceChildren();
  show('suggestion-status', 'Finding a suggestion…');
  try {
    const { slot, fallback } = await api('/api/suggestions', 'POST', { labId, date, request });
    if (current !== suggestionRequest) return;
    const message = slot ? 'Suggested slot ready.' : 'There are no available slots.';
    show('suggestion-status', fallback ? 'Gemini could not suggest a slot. '
      + (slot ? 'Showing the earliest available option.' : message) : message);
    if (slot) renderList('suggestions', [slot], slotLabel, 'Book', book);
  } catch (error) {
    if (current === suggestionRequest) show('suggestion-status', error.message || 'Could not load a suggestion.');
  }
});

submit('lab-form', async input => {
  show('inventory-status', 'Saving lab…');
  try {
    await api('/api/labs', 'POST', input);
    byId('lab-form').reset();
    await loadLabs();
    show('inventory-status', 'Lab added.');
  } catch (error) {
    show('inventory-status', error.message || 'Could not add the lab.');
  }
});

submit('workstation-form', async ({ labId, label }) => {
  show('inventory-status', 'Saving workstation…');
  try {
    await api('/api/labs/' + labId + '/workstations', 'POST', { label });
    byId('label').value = '';
    show('inventory-status', 'Workstation added.');
  } catch (error) {
    show('inventory-status', error.message || 'Could not add the workstation.');
  }
});

byId('logout').addEventListener('click', async () => {
  byId('logout').disabled = true;
  try {
    await api('/api/session', 'DELETE');
    window.location.replace('/login');
  } catch {
    show('status', 'Could not sign out. Please try again.');
    byId('logout').disabled = false;
  }
});

loadLabs();
loadBookings();
api('/api/session').then(session => {
  if (session.role === 'staff') {
    byId('staff').hidden = false;
    byId('staff-link').hidden = false;
    refreshStaff();
  }
}).catch(() => {
  show('status', 'Could not check your session. Reload the page to try again.');
});
