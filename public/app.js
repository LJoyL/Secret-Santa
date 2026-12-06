const state = {
  settings: {},
  participants: [],
  drawn: false,
};

const els = {
  eventName: document.getElementById('event-name'),
  badgeDate: document.getElementById('badge-date'),
  badgeBudget: document.getElementById('badge-budget'),
  settingsForm: document.getElementById('settings-form'),
  settingName: document.getElementById('setting-name'),
  settingDate: document.getElementById('setting-date'),
  settingBudget: document.getElementById('setting-budget'),
  participantForm: document.getElementById('participant-form'),
  participantName: document.getElementById('participant-name'),
  participantKid: document.getElementById('participant-kid'),
  participants: document.getElementById('participants'),
  participantCount: document.getElementById('participant-count'),
  drawBefore: document.getElementById('draw-before'),
  drawAfter: document.getElementById('draw-after'),
  drawBtn: document.getElementById('draw-btn'),
  resetDrawBtn: document.getElementById('reset-draw-btn'),
  revealForm: document.getElementById('reveal-form'),
  revealSelect: document.getElementById('reveal-select'),
  revealModal: document.getElementById('reveal-modal'),
  modalClose: document.getElementById('modal-close'),
  revealTitle: document.getElementById('reveal-title'),
  revealAdultName: document.getElementById('reveal-adult-name'),
  revealAdultWishes: document.getElementById('reveal-adult-wishes'),
  revealKidBlock: document.getElementById('reveal-kid-block'),
  revealKidName: document.getElementById('reveal-kid-name'),
  revealKidWishes: document.getElementById('reveal-kid-wishes'),
  revealBudget: document.getElementById('reveal-budget'),
  toast: document.getElementById('toast'),
};

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Une erreur est survenue.');
  }
  return data;
}

function toast(message, isError = false) {
  els.toast.textContent = message;
  els.toast.className = 'toast' + (isError ? ' error' : '');
  els.toast.hidden = false;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    els.toast.hidden = true;
  }, 3500);
}

function formatDate(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function render() {
  els.eventName.textContent = state.settings.eventName || 'Secret Santa de Noël';
  const dateLabel = formatDate(state.settings.date);
  els.badgeDate.textContent = dateLabel ? `📅 ${dateLabel}` : '📅 Date non définie';
  els.badgeBudget.textContent = state.settings.budget
    ? `💰 Budget : ${state.settings.budget} € par cadeau`
    : '💰 Budget non défini';

  els.settingName.value = state.settings.eventName || '';
  els.settingDate.value = state.settings.date || '';
  els.settingBudget.value = state.settings.budget || '';

  els.participantCount.textContent = `(${state.participants.length})`;

  els.participants.innerHTML = '';
  for (const p of state.participants) {
    els.participants.appendChild(renderParticipant(p));
  }

  els.drawBefore.hidden = state.drawn;
  els.drawAfter.hidden = !state.drawn;

  els.revealSelect.innerHTML = '<option value="">— Choisis ton nom —</option>';
  for (const p of state.participants.filter((x) => x.gives)) {
    const option = document.createElement('option');
    option.value = p.id;
    option.textContent = p.name;
    els.revealSelect.appendChild(option);
  }
}

function renderParticipant(p) {
  const div = document.createElement('div');
  div.className = 'participant';

  const header = document.createElement('div');
  header.className = 'participant-header';

  const name = document.createElement('span');
  name.className = 'participant-name';
  name.textContent = p.name;

  const role = document.createElement('span');
  role.className = 'role-badge ' + (p.gives ? 'role-giver' : 'role-kid');
  role.textContent = p.gives ? '🎁 Donne un cadeau' : '🧸 Reçoit uniquement (enfant)';

  const del = document.createElement('button');
  del.className = 'delete-participant';
  del.textContent = '🗑️';
  del.title = 'Supprimer ce participant';
  del.addEventListener('click', async () => {
    try {
      const updated = await api(`/api/participants/${p.id}`, { method: 'DELETE' });
      Object.assign(state, updated);
      render();
      toast(`${p.name} a été retiré de la liste.`);
    } catch (err) {
      toast(err.message, true);
    }
  });

  header.append(name, role, del);
  div.appendChild(header);

  const form = document.createElement('form');
  form.className = 'wish-form';
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 200;
  input.placeholder = 'Ajouter un souhait…';
  input.required = true;
  const addBtn = document.createElement('button');
  addBtn.type = 'submit';
  addBtn.className = 'btn';
  addBtn.textContent = '✨ Ajouter';
  form.append(input, addBtn);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const updated = await api(`/api/participants/${p.id}/wishes`, {
        method: 'POST',
        body: JSON.stringify({ text: input.value }),
      });
      const idx = state.participants.findIndex((x) => x.id === p.id);
      state.participants[idx] = updated;
      render();
      toast('Souhait ajouté ! 🎁');
    } catch (err) {
      toast(err.message, true);
    }
  });
  div.appendChild(form);

  if (p.wishes.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-wishes';
    empty.textContent = 'Aucun souhait pour le moment.';
    div.appendChild(empty);
  } else {
    const ul = document.createElement('ul');
    ul.className = 'wishes';
    for (const w of p.wishes) {
      const li = document.createElement('li');
      const text = document.createElement('span');
      text.className = 'wish-text';
      text.textContent = w.text;
      const delWish = document.createElement('button');
      delWish.className = 'delete-wish';
      delWish.textContent = '❌';
      delWish.title = 'Supprimer ce souhait';
      delWish.addEventListener('click', async () => {
        try {
          const updated = await api(`/api/participants/${p.id}/wishes/${w.id}`, { method: 'DELETE' });
          const idx = state.participants.findIndex((x) => x.id === p.id);
          state.participants[idx] = updated;
          render();
        } catch (err) {
          toast(err.message, true);
        }
      });
      li.append(text, delWish);
      ul.appendChild(li);
    }
    div.appendChild(ul);
  }

  return div;
}

els.settingsForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const updated = await api('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({
        eventName: els.settingName.value,
        date: els.settingDate.value,
        budget: els.settingBudget.value,
      }),
    });
    Object.assign(state, updated);
    render();
    toast('Paramètres enregistrés ! ⚙️');
  } catch (err) {
    toast(err.message, true);
  }
});

els.participantForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const participant = await api('/api/participants', {
      method: 'POST',
      body: JSON.stringify({
        name: els.participantName.value,
        gives: !els.participantKid.checked,
      }),
    });
    state.participants.push(participant);
    state.drawn = false;
    els.participantName.value = '';
    els.participantKid.checked = false;
    render();
    toast(`${participant.name} rejoint le Secret Santa ! 🎄`);
  } catch (err) {
    toast(err.message, true);
  }
});

els.drawBtn.addEventListener('click', async () => {
  try {
    await api('/api/draw', { method: 'POST' });
    state.drawn = true;
    render();
    toast('🎉 Tirage au sort effectué !');
  } catch (err) {
    toast(err.message, true);
  }
});

els.resetDrawBtn.addEventListener('click', async () => {
  try {
    const updated = await api('/api/reset-draw', { method: 'POST' });
    Object.assign(state, updated);
    render();
    toast('Tirage annulé.');
  } catch (err) {
    toast(err.message, true);
  }
});

function renderWishList(ul, wishes) {
  ul.innerHTML = '';
  if (!wishes || wishes.length === 0) {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.className = 'wish-text';
    span.textContent = 'Cette personne n’a pas encore de souhait.';
    li.appendChild(span);
    ul.appendChild(li);
    return;
  }
  for (const w of wishes) {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.className = 'wish-text';
    span.textContent = w.text;
    li.appendChild(span);
    ul.appendChild(li);
  }
}

els.revealForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = els.revealSelect.value;
  if (!id) return;
  try {
    const result = await api(`/api/assignment/${id}`);
    els.revealTitle.textContent = `🎅 ${result.giver}, voici tes deux cadeaux à offrir :`;
    els.revealAdultName.textContent = `🎁 ${result.adult ? result.adult.name : '—'} 🎁`;
    renderWishList(els.revealAdultWishes, result.adult && result.adult.wishes);
    els.revealKidBlock.hidden = !result.kid;
    if (result.kid) {
      els.revealKidName.textContent = `🎁 ${result.kid.name} 🎁`;
      renderWishList(els.revealKidWishes, result.kid.wishes);
    }
    els.revealBudget.textContent = state.settings.budget
      ? `💰 Budget conseillé par cadeau : ${state.settings.budget} €`
      : '';
    els.revealModal.hidden = false;
  } catch (err) {
    toast(err.message, true);
  }
});

els.modalClose.addEventListener('click', () => {
  els.revealModal.hidden = true;
});

els.revealModal.addEventListener('click', (e) => {
  if (e.target === els.revealModal) els.revealModal.hidden = true;
});

(function initSnow() {
  const canvas = document.getElementById('snow');
  const ctx = canvas.getContext('2d');
  let flakes = [];

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function makeFlakes() {
    const count = Math.min(120, Math.floor(window.innerWidth / 10));
    flakes = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 1 + Math.random() * 3,
      speed: 0.4 + Math.random() * 1.2,
      drift: Math.random() * 2 - 1,
    }));
  }

  function tick() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (const f of flakes) {
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
      f.y += f.speed;
      f.x += f.drift * 0.4;
      if (f.y > canvas.height + 5) {
        f.y = -5;
        f.x = Math.random() * canvas.width;
      }
    }
    requestAnimationFrame(tick);
  }

  window.addEventListener('resize', () => {
    resize();
    makeFlakes();
  });
  resize();
  makeFlakes();
  tick();
})();

(async function load() {
  try {
    const data = await api('/api/state');
    Object.assign(state, data);
    render();
  } catch (err) {
    toast(err.message, true);
  }
})();
