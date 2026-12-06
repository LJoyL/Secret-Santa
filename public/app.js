const LOCAL_KEY = 'secretSantaState.v1';

const state = {
  mode: 'server',
  settings: {},
  participants: [],
  drawn: false,
  assignments: {},
};

const els = {
  modeBanner: document.getElementById('mode-banner'),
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

function randomInt(max) {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % max;
}

function uid() {
  return crypto.randomUUID();
}

function shuffled(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function localDraw(participants) {
  const adults = participants.filter((p) => p.gives);
  const kids = participants.filter((p) => !p.gives);
  if (adults.length === 0) throw new Error('Ajoutez au moins un adulte qui offre des cadeaux.');
  const assignments = {};
  adults.forEach((a) => {
    assignments[a.id] = { adult: null, kid: null };
  });
  if (kids.length > 0) {
    if (adults.length !== kids.length) {
      throw new Error(
        `Il faut autant d'adultes (${adults.length}) que d'enfants (${kids.length}) : chaque adulte offre un cadeau à un enfant et chaque enfant en reçoit un seul, d'un adulte.`
      );
    }
    const shuffledKids = shuffled(kids.map((k) => k.id));
    adults.forEach((a, i) => {
      assignments[a.id].kid = shuffledKids[i];
    });
  }
  const adultIds = adults.map((a) => a.id);
  let deranged = null;
  if (adultIds.length >= 2) {
    for (let attempt = 0; attempt < 500 && !deranged; attempt++) {
      const sh = shuffled(adultIds);
      if (sh.every((id, i) => id !== adultIds[i])) deranged = sh;
    }
  }
  if (!deranged) throw new Error('Il faut au moins deux adultes pour que chacun offre un cadeau à un autre adulte.');
  adults.forEach((a, i) => {
    assignments[a.id].adult = deranged[i];
  });
  return assignments;
}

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

function loadLocal() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) return JSON.parse(raw);
  } catch (err) {}
  return { settings: { eventName: 'Secret Santa de Noël', date: '', budget: '' }, participants: [], assignments: {} };
}

function persistLocal() {
  localStorage.setItem(LOCAL_KEY, JSON.stringify({
    settings: state.settings,
    participants: state.participants,
    assignments: state.assignments,
  }));
}

function applyState(data) {
  state.settings = data.settings;
  state.participants = data.participants;
  state.drawn = Object.keys(data.assignments || {}).length > 0;
  state.assignments = data.assignments || {};
  render();
}

const actions = {
  async load() {
    try {
      const data = await api('/api/state');
      state.mode = 'server';
      applyState(data);
    } catch (err) {
      state.mode = 'local';
      applyState(loadLocal());
    }
    els.modeBanner.hidden = state.mode !== 'local';
  },

  async saveSettings() {
    const payload = {
      eventName: els.settingName.value,
      date: els.settingDate.value,
      budget: els.settingBudget.value,
    };
    if (state.mode === 'server') {
      applyState(await api('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }));
    } else {
      if (!payload.eventName.trim()) throw new Error("Le nom de l'événement est obligatoire.");
      if (payload.date && !/^\d{4}-\d{2}-\d{2}$/.test(payload.date)) throw new Error('La date doit être au format AAAA-MM-JJ.');
      if (payload.budget && !/^\d+(\.\d{1,2})?$/.test(payload.budget.replace(',', '.'))) throw new Error('Le budget doit être un nombre positif (ex. 20 ou 25.50).');
      state.settings = { eventName: payload.eventName.trim(), date: payload.date, budget: payload.budget.replace(',', '.') };
      persistLocal();
      render();
    }
  },

  async addParticipant() {
    const name = els.participantName.value.trim();
    const gives = !els.participantKid.checked;
    if (state.mode === 'server') {
      const participant = await api('/api/participants', { method: 'POST', body: JSON.stringify({ name, gives }) });
      state.participants.push(participant);
      state.drawn = false;
      state.assignments = {};
      render();
      return participant;
    }
    if (!name) throw new Error('Le nom est obligatoire.');
    if (state.participants.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw new Error('Ce nom existe déjà.');
    const participant = { id: uid(), name, gives, wishes: [] };
    state.participants.push(participant);
    state.drawn = false;
    state.assignments = {};
    persistLocal();
    render();
    return participant;
  },

  async deleteParticipant(id) {
    if (state.mode === 'server') {
      applyState(await api(`/api/participants/${id}`, { method: 'DELETE' }));
    } else {
      state.participants = state.participants.filter((p) => p.id !== id);
      state.assignments = {};
      state.drawn = false;
      persistLocal();
      render();
    }
  },

  async addWish(participantId, text) {
    if (state.mode === 'server') {
      const updated = await api(`/api/participants/${participantId}/wishes`, { method: 'POST', body: JSON.stringify({ text }) });
      replaceParticipant(updated);
    } else {
      const p = state.participants.find((x) => x.id === participantId);
      if (!p) throw new Error('Participant introuvable.');
      if (!text.trim()) throw new Error('Le souhait ne peut pas être vide.');
      p.wishes.push({ id: uid(), text: text.trim() });
      persistLocal();
      render();
    }
  },

  async deleteWish(participantId, wishId) {
    if (state.mode === 'server') {
      const updated = await api(`/api/participants/${participantId}/wishes/${wishId}`, { method: 'DELETE' });
      replaceParticipant(updated);
    } else {
      const p = state.participants.find((x) => x.id === participantId);
      if (!p) throw new Error('Participant introuvable.');
      p.wishes = p.wishes.filter((w) => w.id !== wishId);
      persistLocal();
      render();
    }
  },

  async draw() {
    if (state.mode === 'server') {
      await api('/api/draw', { method: 'POST' });
      state.drawn = true;
      render();
    } else {
      state.assignments = localDraw(state.participants);
      state.drawn = true;
      persistLocal();
      render();
    }
  },

  async resetDraw() {
    if (state.mode === 'server') {
      applyState(await api('/api/reset-draw', { method: 'POST' }));
    } else {
      state.assignments = {};
      state.drawn = false;
      persistLocal();
      render();
    }
  },

  async reveal(id) {
    if (state.mode === 'server') {
      return api(`/api/assignment/${id}`);
    }
    const assignment = state.assignments[id];
    if (!assignment) throw new Error('Pas de tirage pour ce participant.');
    const giver = state.participants.find((p) => p.id === id);
    const find = (rid) => state.participants.find((p) => p.id === rid);
    return {
      giver: giver.name,
      adult: assignment.adult ? find(assignment.adult) : null,
      kid: assignment.kid ? find(assignment.kid) : null,
    };
  },
};

function replaceParticipant(updated) {
  const idx = state.participants.findIndex((x) => x.id === updated.id);
  if (idx !== -1) state.participants[idx] = updated;
  render();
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
      await actions.deleteParticipant(p.id);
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
      await actions.addWish(p.id, input.value);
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
          await actions.deleteWish(p.id, w.id);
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

els.settingsForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await actions.saveSettings();
    toast('Paramètres enregistrés ! ⚙️');
  } catch (err) {
    toast(err.message, true);
  }
});

els.participantForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const participant = await actions.addParticipant();
    els.participantName.value = '';
    els.participantKid.checked = false;
    toast(`${participant.name} rejoint le Secret Santa ! 🎄`);
  } catch (err) {
    toast(err.message, true);
  }
});

els.drawBtn.addEventListener('click', async () => {
  try {
    await actions.draw();
    toast('🎉 Tirage au sort effectué !');
  } catch (err) {
    toast(err.message, true);
  }
});

els.resetDrawBtn.addEventListener('click', async () => {
  try {
    await actions.resetDraw();
    toast('Tirage annulé.');
  } catch (err) {
    toast(err.message, true);
  }
});

els.revealForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = els.revealSelect.value;
  if (!id) return;
  try {
    const result = await actions.reveal(id);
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

actions.load().catch((err) => toast(err.message, true));
