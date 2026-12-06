const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function defaultState() {
  return {
    settings: {
      eventName: 'Secret Santa de Noël',
      date: '',
      budget: '',
    },
    participants: [],
    assignments: {},
  };
}

function loadState() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const state = JSON.parse(raw);
    return {
      settings: { ...defaultState().settings, ...(state.settings || {}) },
      participants: Array.isArray(state.participants) ? state.participants : [],
      assignments: state.assignments && typeof state.assignments === 'object' ? state.assignments : {},
    };
  } catch (err) {
    return defaultState();
  }
}

function saveState(state) {
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmp, DATA_FILE);
}

function publicParticipant(p) {
  return {
    id: p.id,
    name: p.name,
    gives: p.gives,
    wishes: Array.isArray(p.wishes) ? p.wishes : [],
  };
}

function publicState(state) {
  return {
    settings: state.settings,
    participants: state.participants.map(publicParticipant),
    drawn: Object.keys(state.assignments).length > 0,
  };
}

function shuffled(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function derangement(ids) {
  if (ids.length < 2) return null;
  for (let attempt = 0; attempt < 500; attempt++) {
    const sh = shuffled(ids);
    if (sh.every((id, i) => id !== ids[i])) return sh;
  }
  return null;
}

function drawAssignments(participants) {
  const adults = participants.filter((p) => p.gives);
  const kids = participants.filter((p) => !p.gives);
  if (adults.length === 0) {
    throw httpError(400, 'Ajoutez au moins un adulte qui offre des cadeaux.');
  }
  const assignments = {};
  adults.forEach((a) => {
    assignments[a.id] = { adult: null, kid: null };
  });
  if (kids.length > 0) {
    if (adults.length !== kids.length) {
      throw httpError(
        400,
        `Il faut autant d'adultes (${adults.length}) que d'enfants (${kids.length}) : chaque adulte offre un cadeau à un enfant et chaque enfant en reçoit un seul, d'un adulte.`
      );
    }
    const shuffledKids = shuffled(kids.map((k) => k.id));
    adults.forEach((a, i) => {
      assignments[a.id].kid = shuffledKids[i];
    });
  }
  const deranged = derangement(adults.map((a) => a.id));
  if (!deranged) {
    throw httpError(400, 'Il faut au moins deux adultes pour que chacun offre un cadeau à un autre adulte.');
  }
  adults.forEach((a, i) => {
    assignments[a.id].adult = deranged[i];
  });
  return assignments;
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1e6) {
        reject(httpError(413, 'Requête trop volumineuse.'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(httpError(400, 'JSON invalide.'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(payload);
}

function findParticipant(state, id) {
  const p = state.participants.find((x) => x.id === id);
  if (!p) throw httpError(404, 'Participant introuvable.');
  return p;
}

async function handleApi(req, res, url) {
  const state = loadState();
  const segments = url.pathname.split('/').filter(Boolean).slice(1);

  if (req.method === 'GET' && url.pathname === '/api/state') {
    return sendJson(res, 200, publicState(state));
  }

  if (req.method === 'POST' && url.pathname === '/api/participants') {
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    if (!name) throw httpError(400, 'Le nom est obligatoire.');
    if (name.length > 60) throw httpError(400, 'Le nom est trop long (60 caractères max).');
    if (state.participants.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      throw httpError(409, 'Ce nom existe déjà.');
    }
    const participant = {
      id: crypto.randomUUID(),
      name,
      gives: body.gives !== false,
      wishes: [],
    };
    state.participants.push(participant);
    state.assignments = {};
    saveState(state);
    return sendJson(res, 201, publicParticipant(participant));
  }

  if (req.method === 'DELETE' && segments[0] === 'participants' && segments.length === 2) {
    const id = segments[1];
    const index = state.participants.findIndex((p) => p.id === id);
    if (index === -1) throw httpError(404, 'Participant introuvable.');
    state.participants.splice(index, 1);
    state.assignments = {};
    saveState(state);
    return sendJson(res, 200, publicState(state));
  }

  if (req.method === 'PUT' && url.pathname === '/api/settings') {
    const body = await readBody(req);
    if (body.eventName !== undefined) {
      const eventName = String(body.eventName).trim();
      if (!eventName) throw httpError(400, 'Le nom de l\'événement est obligatoire.');
      if (eventName.length > 80) throw httpError(400, 'Nom trop long (80 caractères max).');
      state.settings.eventName = eventName;
    }
    if (body.date !== undefined) {
      const date = String(body.date).trim();
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        throw httpError(400, 'La date doit être au format AAAA-MM-JJ.');
      }
      state.settings.date = date;
    }
    if (body.budget !== undefined) {
      const budget = String(body.budget).trim().replace(',', '.');
      if (budget && !/^\d+(\.\d{1,2})?$/.test(budget)) {
        throw httpError(400, 'Le budget doit être un nombre positif (ex. 20 ou 25.50).');
      }
      state.settings.budget = budget;
    }
    saveState(state);
    return sendJson(res, 200, publicState(state));
  }

  if (req.method === 'POST' && segments[0] === 'participants' && segments[1] && segments[2] === 'wishes') {
    const body = await readBody(req);
    const text = String(body.text || '').trim();
    if (!text) throw httpError(400, 'Le souhait ne peut pas être vide.');
    if (text.length > 200) throw httpError(400, 'Le souhait est trop long (200 caractères max).');
    const participant = findParticipant(state, segments[1]);
    const wish = { id: crypto.randomUUID(), text };
    participant.wishes.push(wish);
    saveState(state);
    return sendJson(res, 201, publicParticipant(participant));
  }

  if (req.method === 'DELETE' && segments[0] === 'participants' && segments[1] && segments[2] === 'wishes' && segments[3]) {
    const participant = findParticipant(state, segments[1]);
    const index = participant.wishes.findIndex((w) => w.id === segments[3]);
    if (index === -1) throw httpError(404, 'Souhait introuvable.');
    participant.wishes.splice(index, 1);
    saveState(state);
    return sendJson(res, 200, publicParticipant(participant));
  }

  if (req.method === 'POST' && url.pathname === '/api/draw') {
    const assignments = drawAssignments(state.participants);
    state.assignments = assignments;
    saveState(state);
    return sendJson(res, 200, { drawn: true, count: Object.keys(assignments).length });
  }

  if (req.method === 'POST' && url.pathname === '/api/reset-draw') {
    state.assignments = {};
    saveState(state);
    return sendJson(res, 200, publicState(state));
  }

  if (req.method === 'GET' && segments[0] === 'assignment' && segments[1]) {
    const giverId = segments[1];
    const assignment = state.assignments[giverId];
    if (!assignment) throw httpError(404, 'Pas de tirage pour ce participant.');
    const giver = findParticipant(state, giverId);
    const result = { giver: giver.name, adult: null, kid: null };
    if (assignment.adult) result.adult = publicParticipant(findParticipant(state, assignment.adult));
    if (assignment.kid) result.kid = publicParticipant(findParticipant(state, assignment.kid));
    return sendJson(res, 200, result);
  }

  throw httpError(404, 'Route introuvable.');
}

function serveStatic(req, res, url) {
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') pathname = '/index.html';
  const filePath = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Accès interdit');
  }
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Page introuvable');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
    } else {
      serveStatic(req, res, url);
    }
  } catch (err) {
    const status = err.status || 500;
    sendJson(res, status, { error: err.message || 'Erreur interne.' });
  }
});

server.listen(PORT, () => {
  console.log(`🎄 Secret Santa démarré sur http://localhost:${PORT}`);
});
