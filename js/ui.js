// ===================== TABS + WIZARD =====================

const TABS = ['jugadores', 'partido', 'equipos', 'votar', 'historial', 'stats'];

function goTab(tab) {
  document.querySelectorAll('.tab').forEach((t, i) =>
    t.classList.toggle('active', TABS[i] === tab)
  );
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('tab-' + tab).classList.add('active');

  // Scroll al top al cambiar de tab — fix para móvil
  window.scrollTo({ top: 0, behavior: 'instant' });

  if (tab === 'jugadores') renderJugadores();
  if (tab === 'partido')   renderPartido();
  if (tab === 'equipos')   restaurarEquipos();
  if (tab === 'votar')     prepararVotacion();
  if (tab === 'historial') renderHistorial();
  if (tab === 'stats')     renderStats();

  // La float-bar de Convocar solo existe en ese tab — en cualquier otro,
  // el botón de reportar problema vuelve a su posición normal.
  if (tab !== 'partido') {
    const bt = document.getElementById('bug-trigger');
    if (bt) bt.classList.remove('sobre-float-bar');
  }

  updateWizard(tab);
}

// Restaura la vista de equipos desde el snapshot guardado en state
// Se llama cada vez que el usuario vuelve al tab Equipos
function restaurarEquipos() {
  const A = state.equipoASnapshot || [];
  const B = state.equipoBSnapshot || [];
  if (!A.length || !B.length) {
    // No hay equipos generados todavía
    document.getElementById('equipos-output').innerHTML =
      '<div class="empty">Convocá jugadores y generá los equipos desde la pestaña Convocar.</div>';
    document.getElementById('seccion-resultado').style.display = 'none';
    return;
  }
  // Hay equipos → restaurar la vista completa
  const sumA = state.sumA || A.reduce((s,j) => s+j.rating, 0);
  const sumB = state.sumB || B.reduce((s,j) => s+j.rating, 0);
  renderEquipos(A, B, sumA, sumB, A.filter(j=>j.pos==='ARQ').length + B.filter(j=>j.pos==='ARQ').length, A.length+B.length);
}

function updateWizard(activeTab) {
  const activeIdx = TABS.indexOf(activeTab);
  TABS.forEach((s, i) => {
    const el  = document.querySelector(`.wstep:nth-child(${i + 1})`);
    const dot = el ? el.querySelector('.wdot') : null;
    if (!el) return;
    el.className = 'wstep';
    if (i < activeIdx) el.classList.add('done');
    if (i === activeIdx) el.classList.add('active');
    if (dot) dot.textContent = i < activeIdx ? '✓' : i + 1;
  });
}

// ===================== JUGADORES =====================

// ---- Gráfico radar hexagonal (6 atributos generales) ----
function renderRadarSVG(j, pos) {
  const gen   = j.attrs_generales || {};
  const vals  = ATTRS_GENERALES.map(a => (gen[a.key] != null ? gen[a.key] : j.rating) / 10);
  const cx    = 60, cy = 60, r = 48;
  const n     = vals.length;
  const colorMap = { ARQ:'#FFD600', DEF:'#4da6ff', MED:'#00C853', ATA:'#FF3B30' };
  const color = colorMap[pos] || '#00C853';

  // Calcular puntos del hexágono
  const pts = vals.map((v, i) => {
    const angle = (Math.PI * 2 * i / n) - Math.PI / 2;
    return {
      x: cx + r * v * Math.cos(angle),
      y: cy + r * v * Math.sin(angle),
      lx: cx + (r + 14) * Math.cos(angle),
      ly: cy + (r + 14) * Math.sin(angle),
    };
  });

  // Grilla de fondo (3 niveles: 33%, 66%, 100%)
  const gridLevels = [0.33, 0.66, 1.0];
  const gridLines  = gridLevels.map(lv => {
    const gpts = Array.from({length: n}, (_, i) => {
      const angle = (Math.PI * 2 * i / n) - Math.PI / 2;
      return `${cx + r * lv * Math.cos(angle)},${cy + r * lv * Math.sin(angle)}`;
    }).join(' ');
    return `<polygon points="${gpts}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>`;
  }).join('');

  // Ejes
  const axes = Array.from({length: n}, (_, i) => {
    const angle = (Math.PI * 2 * i / n) - Math.PI / 2;
    return `<line x1="${cx}" y1="${cy}" x2="${cx + r * Math.cos(angle)}" y2="${cy + r * Math.sin(angle)}" stroke="rgba(255,255,255,0.1)" stroke-width="1"/>`;
  }).join('');

  // Polígono de datos
  const polyPts = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  // Labels con valores
  const labels = pts.map((p, i) => {
    const a    = ATTRS_GENERALES[i];
    const val  = gen[a.key] != null ? gen[a.key] : j.rating;
    const ta   = p.lx < cx - 5 ? 'end' : p.lx > cx + 5 ? 'start' : 'middle';
    return `
      <text x="${p.lx.toFixed(1)}" y="${(p.ly - 5).toFixed(1)}" text-anchor="${ta}"
        font-size="7" fill="rgba(255,255,255,0.5)" font-family="DM Sans,sans-serif">
        ${a.label}
      </text>
      <text x="${p.lx.toFixed(1)}" y="${(p.ly + 5).toFixed(1)}" text-anchor="${ta}"
        font-size="9" font-weight="700" fill="${color}" font-family="Bebas Neue,sans-serif">
        ${Math.round(val * 10)}
      </text>`;
  }).join('');

  return `<svg viewBox="0 0 120 120" width="120" height="120" style="flex-shrink:0">
    ${gridLines}${axes}
    <polygon points="${polyPts}"
      fill="${color}" fill-opacity="0.18"
      stroke="${color}" stroke-width="1.5" stroke-linejoin="round"/>
    ${pts.map(p => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.5" fill="${color}"/>`).join('')}
    ${labels}
  </svg>`;
}

function renderFifaCard(j, clickable = false) {
  const pos    = j.pos || 'MED';
  const cfg    = POS_CONFIG[pos];
  const trend  = calcTrend(j);
  const nVotos = j.historial_votos ? j.historial_votos.length : 1;

  const trendHtml = trend === 'up' ? '<span class="trend trend-up">↑ Mejorando</span>'
    : trend === 'dn' ? '<span class="trend trend-dn">↓ Bajando</span>'
    : trend === 'eq' ? '<span class="trend trend-eq">→ Estable</span>' : '';

  // Atributos de cada posición en la que juega — se ve la principal y los
  // chips permiten cambiar a las secundarias.
  const posiciones = posicionesDe(j);
  const attrsDe = p => POS_CONFIG[p].attrs.map(a => {
    const val = (j.attrs && j.attrs[a.key] != null) ? j.attrs[a.key] : j.rating;
    const pct = (val / 10) * 100;
    return `<div class="fifa-attr">
      <span class="fifa-attr-val">${Math.round(val * 10)}</span>
      <div style="flex:1">
        <div class="fifa-attr-name">${a.label}</div>
        <div class="fifa-attr-bar">
          <div class="fifa-attr-fill fill-${p}" style="width:${pct}%"></div>
        </div>
      </div>
    </div>`;
  }).join('');
  const chipsPos = posiciones.length > 1 ? `<div class="fifa-pos-chips">${posiciones.map(p =>
    `<button type="button" class="pos-chip suele ${p === pos ? 'sel-' + p : ''}" data-pos="${p}"
      onclick="verPosCarta(this)">${POS_CONFIG[p].icon} ${POS_CONFIG[p].label.substring(0,3).toUpperCase()}</button>`
  ).join('')}</div>` : '';
  const bloquesPos = posiciones.map(p => `<div class="fifa-pos-block" data-pos="${p}" ${p === pos ? '' : 'style="display:none"'}>
      <div style="font-size:9px;color:var(--muted);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:5px">
        ${POS_CONFIG[p].icon} Atributos ${POS_CONFIG[p].label}
      </div>
      <div class="fifa-attrs">${attrsDe(p)}</div>
    </div>`).join('');
  const tambien = posiciones.slice(1).map(p => POS_CONFIG[p].icon).join('');

  // Atributos generales — chips numéricos
  const gen = j.attrs_generales || {};
  const generalesHtml = ATTRS_GENERALES.map(a => {
    const val = gen[a.key] != null ? gen[a.key] : j.rating;
    return `<div class="gen-attr-chip">
      <span class="gen-attr-icon">${a.icon}</span>
      <span class="gen-attr-val">${Math.round(val * 10)}</span>
      <span class="gen-attr-label">${a.label}</span>
    </div>`;
  }).join('');

  return `
    <div class="fifa-card fifa-card-${pos} pos-${pos}">
      <div class="fifa-card-top">
        <div class="fifa-ovr">
          <span class="fifa-ovr-num">${Math.round(j.rating * 10)}</span>
          <span class="fifa-ovr-pos">${cfg.label.substring(0,3).toUpperCase()}</span>
        </div>
        <div class="fifa-avatar fifa-avatar-${pos}">${j.nombre[0].toUpperCase()}</div>
        <div class="fifa-info">
          <div class="fifa-name">${j.nombre}</div>
          <div class="fifa-meta">${j.partidos||0} partido${(j.partidos||0)!==1?'s':''} · ${cfg.icon} ${cfg.label}${tambien ? ' · también ' + tambien : ''}</div>
          <div class="decay-info">${trendHtml}<span style="margin-left:auto">${nVotos} votos</span></div>
        </div>
      </div>

      <!-- Gráfico radar + atributos posición -->
      <div style="display:flex;gap:10px;align-items:center;margin-bottom:10px">
        ${renderRadarSVG(j, pos)}
        <div style="flex:1">
          ${chipsPos}
          ${bloquesPos}
        </div>
      </div>

      <!-- Atributos generales -->
      <div style="font-size:9px;color:var(--muted);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:5px">
        ⚽ Atributos generales
      </div>
      <div class="gen-attrs-grid">${generalesHtml}</div>

      ${clickable ? `
        <div class="fifa-card-actions">
          <button class="btn btn-secondary" style="flex:1;justify-content:center;font-size:12px"
            onclick="abrirEditar('${j.id}')">✏️ Editar</button>
          <button class="btn btn-danger" style="padding:8px 12px;font-size:16px"
            onclick="eliminarJugador('${j.id}')">×</button>
        </div>` : ''}
    </div>`;
}

function verPosCarta(chip) {
  const card = chip.closest('.fifa-card');
  const pos  = chip.dataset.pos;
  card.querySelectorAll('.fifa-pos-chips .pos-chip').forEach(b => {
    POS_ORDER.forEach(p => b.classList.remove('sel-' + p));
    if (b.dataset.pos === pos) b.classList.add('sel-' + pos);
  });
  card.querySelectorAll('.fifa-pos-block').forEach(b => { b.style.display = b.dataset.pos === pos ? '' : 'none'; });
}

function renderJugadores() {
  const lista = document.getElementById('lista-jugadores');

  // ---- MI CARTA: mostrar la tarjeta del jugador vinculado al usuario actual ----
  const miCarta = document.getElementById('mi-carta-container');
  if (miCarta) {
    const jp = typeof getJugadorDelUsuarioActual === 'function' ? getJugadorDelUsuarioActual() : null;
    if (jp) {
      // Encontrar el jugador actualizado del state (para ratings frescos)
      const jpActual = state.jugadores.find(j => j.id === jp.id) || jp;
      miCarta.innerHTML = `
        <div style="font-family:'Bebas Neue';font-size:16px;letter-spacing:1px;
                    color:var(--green);margin-bottom:8px;display:flex;align-items:center;gap:8px">
          🎴 MI CARTA
        </div>
        ${renderFifaCard(jpActual, false)}
        <button class="btn btn-secondary btn-full" style="margin:-4px 0 8px" onclick="abrirMisPosiciones()">⚙️ Mis posiciones</button>
        <div style="font-size:11px;color:var(--muted);text-align:center;margin-bottom:12px">
          Tu jugador vinculado · Rating actualizado con tus últimos partidos
        </div>`;
    } else {
      miCarta.innerHTML = currentUser ? `
        <div class="alert alert-yellow" style="margin-bottom:12px;font-size:12px">
          🎴 <strong>Mi carta:</strong> El admin no vinculó tu cuenta a ningún jugador todavía.
        </div>` : '';
    }
  }

  if (!state.jugadores.length) {
    lista.innerHTML = '<div class="empty">Agregá el primer jugador arriba.</div>';
    return;
  }
  const order = ['ARQ', 'DEF', 'MED', 'ATA'];
  let html = '';
  order.forEach(pos => {
    const grupo = state.jugadores
      .filter(j => (j.pos || 'MED') === pos)
      .sort((a, b) => b.rating - a.rating);
    if (!grupo.length) return;
    const cfg = POS_CONFIG[pos];
    html += `<div style="font-family:'Bebas Neue';font-size:14px;letter-spacing:1px;color:var(--muted);margin:12px 0 6px">
      ${cfg.icon} ${cfg.label.toUpperCase()} (${grupo.length})
    </div>`;
    grupo.forEach(j => { html += renderFifaCard(j, true); });
  });
  lista.innerHTML = html;
}

// ===================== PARTIDO (CONVOCAR) =====================

function renderPartido() {
  const lista    = document.getElementById('lista-convocados');
  const floatBar = document.getElementById('float-convocados');

  if (!state.jugadores.length) {
    lista.innerHTML = '<div class="empty">Primero agregá jugadores.</div>';
    floatBar.style.display = 'none';
    const bt = document.getElementById('bug-trigger');
    if (bt) bt.classList.remove('sobre-float-bar');
    return;
  }

  const order = ['ARQ', 'DEF', 'MED', 'ATA'];
  let html = '';
  order.forEach(pos => {
    const grupo = state.jugadores
      .filter(j => (j.pos || 'MED') === pos)
      .sort((a, b) => b.rating - a.rating);
    if (!grupo.length) return;
    const cfg = POS_CONFIG[pos];
    html += `<div style="font-family:'Bebas Neue';font-size:13px;letter-spacing:1px;color:var(--muted);margin:10px 0 5px">
      ${cfg.icon} ${cfg.label.toUpperCase()}
    </div>`;
    grupo.forEach(j => {
      const sel = state.convocados.includes(j.id);
      html += `<div class="player-card clickable ${sel ? 'selected' : ''}" onclick="toggleConvocado('${j.id}')">
        <div style="font-size:18px">${sel ? '✅' : '⬜'}</div>
        <div class="avatar avatar-${pos}">${j.nombre[0].toUpperCase()}</div>
        <div style="flex:1">
          <div class="player-name">${j.nombre}</div>
          <div class="player-sub">${cfg.icon} ${cfg.label}${posicionesDe(j).length > 1 ? ' · también ' + posicionesDe(j).slice(1).map(p => POS_CONFIG[p].icon).join('') : ''} · ${j.rating.toFixed(1)} OVR</div>
        </div>
        <div class="player-score">${j.rating.toFixed(1)}</div>
      </div>`;
    });
  });

  lista.innerHTML = html;

  const n    = state.convocados.filter(id => getJugador(id)).length;
  const nArq = state.convocados.filter(id => {
    const j = getJugador(id);
    return j && posicionesDe(j).includes('ARQ');
  }).length;

  document.getElementById('count-convocados').textContent = n;
  document.getElementById('warn-arq').classList.toggle('show', n >= 2 && nArq < 2);
  const hayFloatBar = n >= 2;
  floatBar.style.display = hayFloatBar ? 'flex' : 'none';
  // La float-bar y el botón de "Reportar problema" son ambos fixed en la
  // esquina inferior — sin esto, uno le tapa el click al otro.
  const bt = document.getElementById('bug-trigger');
  if (bt) bt.classList.toggle('sobre-float-bar', hayFloatBar);
}

// ===================== VOTAR =====================

function prepararVotacion() {
  const contenedor = document.getElementById('votar-contenido');
  if (!contenedor) return;

  // Sin permiso → pantalla de bloqueo
  if (typeof puedeVotar !== 'undefined' && !puedeVotar) {
    contenedor.innerHTML = `
      <div class="vote-locked">
        <div class="vote-locked-icon">🔒</div>
        <div class="vote-locked-title">Sin permiso de votación</div>
        <div class="vote-locked-msg">
          El admin todavía no te habilitó para votar.<br><br>
          Pedile que abra el panel <strong>Miembros</strong> y te active el permiso.
        </div>
      </div>`;
    return;
  }

  const convocados = state.jugadores.filter(j => state.convocados.includes(j.id));

  if (!convocados.length) {
    contenedor.innerHTML = '<div class="empty">No hay jugadores convocados.<br><br>Volvé a Convocar y tildá los jugadores.</div>';
    return;
  }

  contenedor.innerHTML = '<div id="lista-votos"></div><div id="btn-guardar-votos" style="margin-top:4px"><button class="btn btn-primary btn-full" onclick="guardarVotos()">✅ Guardar votos</button></div>';
  const lista = document.getElementById('lista-votos');

  lista.innerHTML = convocados.map(j => {
    const pos = posEnEquipo(j);
    const cfg = POS_CONFIG[j.pos || 'MED'];
    const attrsHtml = renderVotoJugador(j, 'vote', pos);

    return `<div class="vote-player">
      <div style="display:flex;align-items:center;gap:9px;margin-bottom:9px">
        <div class="avatar avatar-${j.pos || 'MED'}" style="width:38px;height:38px;font-size:16px">${j.nombre[0].toUpperCase()}</div>
        <div>
          <div class="vote-name">${j.nombre}</div>
          <div style="font-size:11px;color:var(--muted)">
            ${cfg.icon} ${cfg.label} · OVR actual: <span style="color:var(--yellow)">${j.rating.toFixed(1)}</span>
          </div>
        </div>
      </div>
      ${attrsHtml}
      <div style="margin-top:9px;text-align:right;font-size:11px;color:var(--muted)">
        Nuevo OVR (con decaimiento):
        <span id="preview-ovr-${j.id}" style="color:var(--yellow);font-family:'Bebas Neue';font-size:16px">
          ${j.rating.toFixed(1)}
        </span>
      </div>
    </div>`;
  }).join('');


}

function actualizarVotoPreview(id) {
  const j = getJugador(id); if (!j) return;
  const voto = leerVotoJugador('vote', id); if (!voto) return;
  const el   = document.getElementById('preview-ovr-' + id);
  if (el) el.textContent = simularNuevoRating(j, voto.promedio).toFixed(1);
}

// ===================== BLOQUE DE VOTO POR JUGADOR =====================
// Compartido por la pestaña Votar (prefix 'vote') y el modal de votar
// rendimiento (prefix 'vr'). Se elige de qué jugó ese día y se votan los
// 4 atributos de esa posición + los 6 generales.

function sliderVoto(prefix, jid, key, label, cur) {
  const extra = prefix === 'vote' ? `actualizarVotoPreview('${jid}');` : '';
  return `<div class="attr-vote-row">
    <span class="attr-vote-label">${label}</span>
    <input type="range" id="${prefix}-${jid}-${key}" min="1" max="10" step="0.5" value="${cur.toFixed(1)}"
      oninput="document.getElementById('${prefix}v-${jid}-${key}').textContent=parseFloat(this.value).toFixed(1);${extra}">
    <span class="attr-vote-val" id="${prefix}v-${jid}-${key}">${cur.toFixed(1)}</span>
  </div>`;
}

function renderSlidersPosVoto(j, prefix, pos) {
  return POS_CONFIG[pos].attrs.map(a => {
    const cur = (j.attrs && j.attrs[a.key] != null) ? j.attrs[a.key] : j.rating;
    return sliderVoto(prefix, j.id, a.key, a.label, cur);
  }).join('');
}

// fija = true: la posición ya la definió el admin en el partido, se muestra
// sin selector (así todos los votantes votan los mismos atributos).
function renderVotoJugador(j, prefix, posInicial, fija = false) {
  const pos   = posInicial || j.pos || 'MED';
  const suele = posicionesDe(j);
  const gen   = j.attrs_generales || {};
  const chips = POS_ORDER.map(p => `<button type="button"
      class="pos-chip ${p === pos ? 'sel-' + p : ''} ${suele.includes(p) ? 'suele' : ''}"
      onclick="elegirPosVoto('${prefix}','${j.id}','${p}')">${POS_CONFIG[p].icon} ${POS_CONFIG[p].label.substring(0,3).toUpperCase()}</button>`
  ).join('');
  return `
    <div class="voto-pos-row" id="${prefix}-pos-${j.id}" data-pos="${pos}">
      <span class="voto-pos-label">Jugó de</span>${fija
        ? `<span class="pos-chip sel-${pos}" style="cursor:default">${POS_CONFIG[pos].icon} ${POS_CONFIG[pos].label}</span>`
        : chips}
    </div>
    <div id="${prefix}-attrs-${j.id}">${renderSlidersPosVoto(j, prefix, pos)}</div>
    <div class="voto-subtitulo">⚽ Atributos generales</div>
    ${ATTRS_GENERALES.map(a => sliderVoto(prefix, j.id, a.key, a.icon + ' ' + a.label,
        gen[a.key] != null ? gen[a.key] : j.rating)).join('')}`;
}

function elegirPosVoto(prefix, jid, pos) {
  const j   = getJugador(jid);
  const row = document.getElementById(prefix + '-pos-' + jid);
  if (!j || !row) return;
  row.dataset.pos = pos;
  row.querySelectorAll('.pos-chip').forEach((b, i) => {
    POS_ORDER.forEach(p => b.classList.remove('sel-' + p));
    if (POS_ORDER[i] === pos) b.classList.add('sel-' + pos);
  });
  document.getElementById(prefix + '-attrs-' + jid).innerHTML = renderSlidersPosVoto(j, prefix, pos);
  if (prefix === 'vote') actualizarVotoPreview(jid);
}

// Lee lo votado para un jugador: { pos, posVals, genVals, promedio } o null.
function leerVotoJugador(prefix, jid) {
  const row = document.getElementById(prefix + '-pos-' + jid);
  if (!row) return null;
  const pos = row.dataset.pos;
  const leer = (lista, out) => lista.forEach(a => {
    const el = document.getElementById(prefix + '-' + jid + '-' + a.key);
    if (el) out[a.key] = parseFloat(el.value);
  });
  const posVals = {}, genVals = {};
  leer(POS_CONFIG[pos].attrs, posVals);
  leer(ATTRS_GENERALES, genVals);
  return { pos, posVals, genVals, promedio: promedioVoto(Object.values(posVals), Object.values(genVals)) };
}

// ===================== HISTORIAL =====================

// Tarjeta de un partido guardado pero sin resultado todavía (se compartió
// por WhatsApp y quedó pendiente de que el admin cargue el resultado).
function renderCardPendiente(p, admin) {
  const acciones = admin ? `
    <div class="score-input" style="margin-top:8px">
      <input type="number" class="score-box" id="pend-ga-${p.id}" min="0" max="99" value="0">
      <span class="score-sep">—</span>
      <input type="number" class="score-box" id="pend-gb-${p.id}" min="0" max="99" value="0">
    </div>
    <div style="display:flex;gap:6px;margin-top:8px">
      <button class="btn btn-primary" style="flex:1;justify-content:center;font-size:12px"
        onclick="guardarResultadoPendiente('${p.id}')">💾 Guardar resultado</button>
      <button class="btn btn-secondary" style="flex:1;justify-content:center;font-size:12px"
        onclick="descartarPendiente('${p.id}')">🗑 Descartar</button>
    </div>`
    : `<div class="alert alert-yellow" style="font-size:12px;margin-top:8px">
        Esperando que el admin cargue el resultado.
       </div>`;

  return `
    <div class="partido-hist" style="border-color:var(--yellow)">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;flex-wrap:wrap;gap:4px">
        <div class="partido-fecha">📅 ${p.fecha}${p.hora ? ' · ' + p.hora : ''}</div>
        <span class="tag tag-yellow">⏳ Pendiente de resultado</span>
      </div>
      <div class="partido-equipos">
        <div style="color:var(--green)">
          <div class="partido-team-label">🟢 Equipo A · Σ${(p.sumA||0).toFixed(1)}</div>
          ${(p.equipoA||[]).map(j => `<div class="partido-jugador">
            ${(POS_CONFIG[j.pos||'MED']||POS_CONFIG.MED).icon} ${j.nombre}
          </div>`).join('')}
        </div>
        <div style="color:var(--blue)">
          <div class="partido-team-label">🔵 Equipo B · Σ${(p.sumB||0).toFixed(1)}</div>
          ${(p.equipoB||[]).map(j => `<div class="partido-jugador">
            ${(POS_CONFIG[j.pos||'MED']||POS_CONFIG.MED).icon} ${j.nombre}
          </div>`).join('')}
        </div>
      </div>
      ${acciones}
    </div>`;
}

function renderHistorial() {
  const lista = document.getElementById('lista-historial');
  const admin = typeof esAdmin === 'function' && esAdmin();

  // Botón de cargar partido manual — solo admin
  const btnManual = admin ? `
    <button class="btn btn-secondary btn-full" style="margin-bottom:12px" onclick="abrirModalPartidoManual()">
      📝 Cargar partido manualmente
    </button>` : '';

  const pendientes  = state.historial.filter(p => p.ganador == null);
  const finalizados = state.historial.filter(p => p.ganador != null);
  const pendientesHtml = pendientes.map(p => renderCardPendiente(p, admin)).join('');

  if (!finalizados.length) {
    lista.innerHTML = btnManual + pendientesHtml + `<div class="empty">Todavía no hay partidos guardados.<br><br>
      Cargá el resultado desde la pestaña Equipos o con el botón de arriba.</div>`;
    return;
  }

  const tagBalance = t => {
    if (t === 'parejos')         return '<span class="tag tag-green">⚖️ Parejos</span>';
    if (t === 'algo_desiguales') return '<span class="tag tag-yellow">〜 Algo desiguales</span>';
    return '<span class="tag tag-red">❗ Desiguales</span>';
  };
  const tagResultado = t => {
    if (t === 'sorpresa')      return '<span class="tag tag-yellow">🔄 Sorpresa</span>';
    if (t === 'gano_favorito') return '<span class="tag tag-green">📊 Ganó el favorito</span>';
    return '<span class="tag tag-blue">🤝 Empate</span>';
  };

  const cards = finalizados.map((p, idx) => {
    const esUltimo    = idx === 0;
    const puedeUndo   = admin && esUltimo && !p.esManual && p.snapshotJugadores;
    const manualBadge = p.esManual ? '<span class="tag tag-blue" style="font-size:10px">✍️ Manual</span>' : '';

    // Sección MVP
    const mvpBadge = p.mvp_jugador_nombre
      ? `<div class="mvp-badge">🏆 MVP: <strong>${p.mvp_jugador_nombre}</strong></div>` : '';

    // Votación abierta: filtrar al jugador propio del usuario actual
    // Buscar si el usuario actual tiene un jugador vinculado en este partido
    const todosJugPart = [...(p.equipoA||[]),...(p.equipoB||[])];
    const jugPropioId  = (() => {
      if (typeof getJugadorDelUsuarioActual !== 'function') return null;
      const jp = getJugadorDelUsuarioActual();
      // Solo filtrar si el jugador propio está en este partido
      return jp && todosJugPart.some(j => j.id === jp.id) ? jp.id : null;
    })();
    const opcionesJug  = todosJugPart
      .filter(j => j.id !== jugPropioId)   // excluir jugador propio si está en el partido
      .map(j => `<option value="${j.id}">${j.nombre}</option>`).join('');

    // Sección votación de rendimiento
    const votAbierta = p.votacion_rendimiento_abierta === true;
    const jpActual   = typeof getJugadorDelUsuarioActual === 'function' ? getJugadorDelUsuarioActual() : null;
    const jugoPart   = jpActual && [...(p.equipoA||[]),...(p.equipoB||[])].some(j => j.id === jpActual.id);
    const esAdm      = typeof esAdmin === 'function' && esAdmin();

    let seccionRendimiento = '';
    if (votAbierta) {
      if (esAdm || jugoPart) {
        // Puede votar o es admin
        seccionRendimiento = `<div style="margin-top:10px" id="rend-sec-${p.id}">
          <button class="btn btn-primary btn-full" style="font-size:12px;background:var(--orange)"
            onclick="abrirFormVotacionRendimiento('${p.id}')">
            ⭐ Calificar rendimiento del partido
          </button>
        </div>`;
      } else if (currentUser && !jpActual) {
        // Logueado pero sin jugador vinculado
        seccionRendimiento = `<div class="alert alert-yellow" style="font-size:11px;margin-top:8px;padding:7px 10px">
          ⭐ Votación abierta — el admin debe vincular tu cuenta a tu jugador para que puedas votar
        </div>`;
      } else if (currentUser && jpActual && !jugoPart) {
        // Tiene jugador vinculado pero no jugó en este partido
        seccionRendimiento = `<div style="font-size:11px;color:var(--muted);margin-top:8px;text-align:center">
          ⭐ Votación abierta (no participaste en este partido)
        </div>`;
      }
    }

    const seccionMVP = p.mvp_jugador_nombre
      ? mvpBadge
      : p.mvp_abierto
        ? `<div class="mvp-section">
            <div style="font-family:'Bebas Neue';font-size:14px;letter-spacing:1px;color:var(--yellow);margin-bottom:8px">🏆 VOTAR MVP</div>
            <div id="mvp-form-${p.id}">
              <select id="mvp-select-${p.id}" style="margin-bottom:8px">
                <option value="">— Elegí el mejor del partido —</option>
                ${opcionesJug}
              </select>
              <button class="btn btn-yellow btn-full" id="btn-votar-mvp-${p.id}"
                onclick="submitVotoMVP('${p.id}')">🏆 Votar MVP</button>
            </div>
            <div id="mvp-votos-${p.id}" style="margin-top:10px"></div>
            <button class="btn btn-secondary btn-full" style="font-size:11px;margin-top:6px"
              onclick="abrirVotosMVPEnPartido('${p.id}')">🔄 Ver votos actuales</button>
            ${admin ? `<button class="btn btn-danger btn-full" style="font-size:11px;margin-top:4px"
              id="btn-mvp-toggle-${p.id}" onclick="toggleVotacionMVP('${p.id}', false)">
              🔒 Cerrar votación y elegir MVP</button>` : ''}
          </div>`
        : admin
          ? `<button class="btn btn-secondary btn-full" style="font-size:11px;margin-top:6px"
              id="btn-mvp-toggle-${p.id}" onclick="toggleVotacionMVP('${p.id}', true)">
              🏆 Abrir votación MVP</button>`
          : '';

    const botonesAdmin = admin ? `
      <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">
        <button class="btn btn-secondary" style="flex:1;justify-content:center;font-size:11px"
          onclick="abrirEditarResultado('${p.id}')">✏️ Editar resultado</button>
        <button class="btn btn-secondary" style="flex:1;justify-content:center;font-size:11px"
          onclick="abrirEditarJugadoresPartido('${p.id}')">👥 Jugadores y posiciones</button>
        ${puedeUndo ? `<button class="undo-btn" style="align-self:center" onclick="deshacerPartido('${p.id}')">↩ Deshacer</button>` : ''}
      </div>` : '';

    return `
    <div class="partido-hist">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;flex-wrap:wrap;gap:4px">
        <div class="partido-fecha">📅 ${p.fecha}${p.hora ? ' · ' + p.hora : ''}</div>
        ${manualBadge}
      </div>
      <div class="partido-resultado">
        <span style="color:var(--green)">${p.golesA}</span>
        <span style="color:var(--muted);font-size:22px"> – </span>
        <span style="color:var(--blue)">${p.golesB}</span>
      </div>
      <div style="text-align:center;font-size:12px;color:var(--muted);margin-bottom:8px">
        ${p.ganador === 'Empate' ? '🤝 Empate' : p.ganador === 'A' ? '🟢 Ganó Equipo A' : '🔵 Ganó Equipo B'}
      </div>
      <div class="partido-equipos">
        <div style="color:var(--green)">
          <div class="partido-team-label">🟢 Equipo A · Σ${(p.sumA||0).toFixed(1)}</div>
          ${(p.equipoA||[]).map(j => `<div class="partido-jugador">
            ${(POS_CONFIG[j.pos||'MED']||POS_CONFIG.MED).icon} ${j.nombre}
          </div>`).join('')}
        </div>
        <div style="color:var(--blue)">
          <div class="partido-team-label">🔵 Equipo B · Σ${(p.sumB||0).toFixed(1)}</div>
          ${(p.equipoB||[]).map(j => `<div class="partido-jugador">
            ${(POS_CONFIG[j.pos||'MED']||POS_CONFIG.MED).icon} ${j.nombre}
          </div>`).join('')}
        </div>
      </div>
      <div class="partido-balance">
        ${tagBalance(p.balance_tag)} ${tagResultado(p.resultado_tag)}
        <span style="color:var(--muted)"> · Dif. ${Math.abs((p.sumA||0)-(p.sumB||0)).toFixed(1)} pts</span>
      </div>
      ${seccionRendimiento}
      ${seccionMVP}
      ${botonesAdmin}
    </div>`;
  }).join('');

  lista.innerHTML = btnManual + pendientesHtml + cards;
  marcarVotosPropios(finalizados);
}

// Después de dibujar el historial, consulta en qué partidos ya votó el usuario
// (MVP y rendimiento) y ajusta esas tarjetas para que no parezca que falta votar.
async function marcarVotosPropios(partidos) {
  if (!currentUser) return;
  const ids = partidos
    .filter(p => p.votacion_rendimiento_abierta === true || (p.mvp_abierto && !p.mvp_jugador_nombre))
    .map(p => p.id);
  if (!ids.length) return;
  const filtro = 'partido_id=in.(' + ids.join(',') + ')&voter_id=eq.' + currentUser.id + '&select=partido_id';
  try {
    const [rend, mvp] = await Promise.all([
      sbFetch('votos_rendimiento_sesion?' + filtro),
      sbFetch('votos_mvp?' + filtro),
    ]);
    (rend || []).forEach(r => marcarRendimientoVotado(r.partido_id));
    const mvpIds = [...new Set((mvp || []).map(r => r.partido_id))];
    await Promise.all(mvpIds.map(async id => {
      marcarMVPVotado(id);
      renderResultadoVotosMVP(id, await cargarVotosMVP(id), true);
    }));
  } catch (e) {
    console.warn('[historial] no se pudo consultar votos propios', e);
  }
}

function marcarRendimientoVotado(partidoId) {
  const sec = document.getElementById('rend-sec-' + partidoId);
  if (!sec) return;
  sec.innerHTML = `<div class="alert alert-green" style="font-size:12px;padding:8px 10px;text-align:center">
    ✅ Ya calificaste el rendimiento de este partido</div>`;
}

function marcarMVPVotado(partidoId) {
  const form = document.getElementById('mvp-form-' + partidoId);
  if (form) form.style.display = 'none';
}

// ===================== MODAL EDITAR JUGADOR =====================

let editandoId = null;

function abrirEditar(id) {
  const j = getJugador(id); if (!j) return;
  editandoId = id;
  document.getElementById('modal-nombre').textContent = `✏️ ${j.nombre}`;
  iniciarEditorPos(j, 'editor-pos-admin', renderEditAttrsPos);

  let html = `
    <div id="editor-pos-admin" style="margin-bottom:14px"></div>
    <div class="rating-row" style="margin-bottom:4px">
      <span class="rating-label">Rating general</span>
      <input type="range" id="edit-rating" min="1" max="10" step="0.5" value="${j.rating.toFixed(1)}"
        oninput="document.getElementById('edit-rating-val').textContent=parseFloat(this.value).toFixed(1)">
      <span class="rating-val" id="edit-rating-val">${j.rating.toFixed(1)}</span>
    </div>
    <hr style="margin:14px 0">
    <div style="font-family:'Bebas Neue';font-size:16px;letter-spacing:1px;color:var(--muted);margin-bottom:10px">ATRIBUTOS</div>
    <div id="edit-attrs-pos"></div>`;

  // Atributos generales
  html += `<hr style="margin:14px 0">
    <div style="font-family:'Bebas Neue';font-size:16px;letter-spacing:1px;color:var(--muted);margin-bottom:10px">
      ⚽ ATRIBUTOS GENERALES
    </div>`;
  const gen = j.attrs_generales || {};
  ATTRS_GENERALES.forEach(a => {
    const val = gen[a.key] != null ? gen[a.key] : j.rating;
    html += `<div class="attr-edit-row">
      <span class="attr-edit-label">${a.icon} ${a.label}</span>
      <input type="range" id="edit-gen-${a.key}" min="1" max="10" step="0.5" value="${val.toFixed(1)}"
        oninput="document.getElementById('egv-${a.key}').textContent=parseFloat(this.value).toFixed(1)">
      <span class="attr-edit-val" id="egv-${a.key}">${val.toFixed(1)}</span>
    </div>`;
  });

  document.getElementById('modal-contenido').innerHTML = html;
  refrescarEditorPos();
  document.getElementById('modal-editar').classList.add('open');
}

// Sliders de atributos de las posiciones marcadas en el editor. Conserva lo
// que ya se movió cuando se agrega o se saca una posición.
function renderEditAttrsPos() {
  const j    = getJugador(editandoId);
  const cont = document.getElementById('edit-attrs-pos');
  if (!j || !cont) return;
  const prev = {};
  cont.querySelectorAll('input[type=range]').forEach(el => { prev[el.id] = parseFloat(el.value); });
  cont.innerHTML = posicionesDe({ pos: _editorPos.pos, posiciones: _editorPos.sec }).map(p =>
    `<div class="voto-subtitulo">${POS_CONFIG[p].icon} ${POS_CONFIG[p].label}</div>` +
    POS_CONFIG[p].attrs.map(a => {
      const id  = 'edit-attr-' + a.key;
      const val = prev[id] != null ? prev[id]
        : (j.attrs && j.attrs[a.key] != null) ? j.attrs[a.key] : j.rating;
      return `<div class="attr-edit-row">
        <span class="attr-edit-label">${a.label}</span>
        <input type="range" id="${id}" min="1" max="10" step="0.5" value="${val.toFixed(1)}"
          oninput="document.getElementById('ev-${a.key}').textContent=parseFloat(this.value).toFixed(1)">
        <span class="attr-edit-val" id="ev-${a.key}">${val.toFixed(1)}</span>
      </div>`;
    }).join('')
  ).join('');
}

// ===================== EDITOR DE POSICIONES =====================
// Lo usan el admin (modal editar) y el propio jugador (Mis posiciones).

let _editorPos = null;   // { pos, sec, contenedor, onChange }

function iniciarEditorPos(j, contenedor, onChange) {
  const pos = j.pos || 'MED';
  _editorPos = { pos, sec: (j.posiciones || []).filter(p => p !== pos), contenedor, onChange };
}

function refrescarEditorPos() {
  const { pos, sec, contenedor, onChange } = _editorPos;
  const el = document.getElementById(contenedor); if (!el) return;
  el.innerHTML = `
    <label style="margin-top:0">Posición principal</label>
    <div class="editor-pos-grid">${POS_ORDER.map(p => `
      <div class="pos-btn ${p === pos ? 'selected-' + p : ''}" onclick="editorSetPrincipal('${p}')">
        <span class="pos-icon">${POS_CONFIG[p].icon}</span><span class="pos-name">${POS_CONFIG[p].label}</span>
      </div>`).join('')}
    </div>
    <label>También juega de</label>
    <div class="editor-pos-sec">${POS_ORDER.filter(p => p !== pos).map(p => `
      <button type="button" class="pos-chip suele ${sec.includes(p) ? 'sel-' + p : ''}" onclick="editorToggleSec('${p}')">
        ${POS_CONFIG[p].icon} ${POS_CONFIG[p].label}
      </button>`).join('')}
    </div>`;
  if (onChange) onChange();
}

function editorSetPrincipal(p) {
  _editorPos.pos = p;
  _editorPos.sec = _editorPos.sec.filter(x => x !== p);
  refrescarEditorPos();
}

function editorToggleSec(p) {
  if (p === _editorPos.pos) return;
  const s = _editorPos.sec;
  _editorPos.sec = s.includes(p) ? s.filter(x => x !== p) : [...s, p];
  refrescarEditorPos();
}

function abrirMisPosiciones() {
  const j = getJugadorDelUsuarioActual(); if (!j) return;
  iniciarEditorPos(j, 'editor-pos-propio', null);
  refrescarEditorPos();
  document.getElementById('modal-posiciones').classList.add('open');
}

function cerrarMisPosiciones() {
  document.getElementById('modal-posiciones').classList.remove('open');
}

function cerrarModal() {
  document.getElementById('modal-editar').classList.remove('open');
  editandoId = null;
}

// ===================== STATS =====================

function renderStats() {
  const contenedor = document.getElementById('tab-stats');
  if (!contenedor) return;

  if (!state.jugadores.length) {
    contenedor.innerHTML = '<div class="section-title">Estadísticas</div><div class="empty">Todavía no hay jugadores en la plantilla.</div>';
    return;
  }

  const jugadoresConStats = calcularStatsGrupo();

  // MVP global — el más votado de toda la historia
  const mvpTotal = jugadoresConStats.reduce((top, j) =>
    (!top || j.stats.mvps > top.stats.mvps) ? j : top, null);

  // Racha activa más larga
  const mayorRacha = jugadoresConStats.reduce((top, j) =>
    (!top || j.stats.rachaActual > top.stats.rachaActual) ? j : top, null);

  const headerHtml = `
    <div class="section-title">Estadísticas</div>
    <div class="stats-highlights">
      ${mvpTotal && mvpTotal.stats.mvps > 0 ? `
        <div class="stat-highlight">
          <div class="stat-highlight-icon">🏆</div>
          <div class="stat-highlight-label">MVP histórico</div>
          <div class="stat-highlight-val">${mvpTotal.nombre}</div>
          <div class="stat-highlight-sub">${mvpTotal.stats.mvps} vez${mvpTotal.stats.mvps!==1?'es':''}</div>
        </div>` : ''}
      ${mayorRacha && mayorRacha.stats.rachaActual > 1 ? `
        <div class="stat-highlight">
          <div class="stat-highlight-icon">🔥</div>
          <div class="stat-highlight-label">Racha activa</div>
          <div class="stat-highlight-val">${mayorRacha.nombre}</div>
          <div class="stat-highlight-sub">${mayorRacha.stats.rachaActual} partidos ganando</div>
        </div>` : ''}
    </div>`;

  const rankingHtml = `
    <div style="font-family:'Bebas Neue';font-size:16px;letter-spacing:1px;color:var(--muted);margin:14px 0 8px">
      RANKING DE JUGADORES
    </div>` +
    jugadoresConStats.map((j, i) => {
      const s   = j.stats;
      const pos = j.pos || 'MED';
      const cfg = POS_CONFIG[pos];
      const pct = s.partidos > 0 ? Math.round((s.ganados / s.partidos) * 100) : 0;
      return `
        <div class="stat-card" onclick="abrirStatJugador('${j.id}')">
          <div class="stat-card-rank">${i+1}</div>
          <div class="fifa-avatar fifa-avatar-${pos}" style="width:36px;height:36px;font-size:14px;flex-shrink:0">
            ${j.nombre[0].toUpperCase()}
          </div>
          <div style="flex:1;min-width:0">
            <div style="font-weight:600;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
              ${j.nombre}
              ${s.mvps > 0 ? `<span style="font-size:11px;color:var(--yellow)"> 🏆×${s.mvps}</span>` : ''}
              ${s.rachaActual > 1 ? `<span style="font-size:11px;color:var(--orange)"> 🔥${s.rachaActual}</span>` : ''}
            </div>
            <div style="font-size:11px;color:var(--muted);margin-top:2px">
              ${cfg.icon} ${cfg.label} · ${s.partidos} PJ · ${s.ganados}G ${s.empatados}E ${s.perdidos}P
            </div>
            <div style="margin-top:4px;height:3px;background:var(--border);border-radius:2px">
              <div style="height:3px;width:${pct}%;background:var(--green);border-radius:2px"></div>
            </div>
          </div>
          <div style="text-align:right;flex-shrink:0">
            <div style="font-family:'Bebas Neue';font-size:22px;color:var(--yellow)">${Math.round(j.rating*10)}</div>
            <div style="font-size:10px;color:var(--muted)">${pct}% win</div>
          </div>
        </div>`;
    }).join('');

  contenedor.innerHTML = headerHtml + rankingHtml;
}

function abrirStatJugador(jugadorId) {
  const j = state.jugadores.find(p => p.id === jugadorId); if (!j) return;
  const s = calcularStatsJugador(jugadorId);
  const pos = j.pos || 'MED';
  const cfg = POS_CONFIG[pos];
  const pct = s.partidos > 0 ? Math.round((s.ganados / s.partidos) * 100) : 0;

  // Evolución del rating (línea de puntos)
  const evHtml = s.evolucionRating.length > 1 ? (() => {
    const vals  = s.evolucionRating.map(e => e.rating);
    const min   = Math.max(0, Math.min(...vals) - 0.5);
    const max   = Math.min(10, Math.max(...vals) + 0.5);
    const range = max - min || 1;
    const w     = 280, h = 60, pad = 10;
    const pts   = vals.map((v,i) => {
      const x = pad + (i/(vals.length-1||1))*(w-pad*2);
      const y = h - pad - ((v-min)/range)*(h-pad*2);
      return `${x},${y}`;
    }).join(' ');
    return `
      <div style="margin:12px 0 4px;font-size:11px;color:var(--muted)">Evolución de rating (últimos partidos)</div>
      <svg width="100%" viewBox="0 0 ${w} ${h}" style="overflow:visible">
        <polyline points="${pts}" fill="none" stroke="var(--green)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        ${vals.map((v,i) => {
          const x = pad + (i/(vals.length-1||1))*(w-pad*2);
          const y = h - pad - ((v-min)/range)*(h-pad*2);
          return `<circle cx="${x}" cy="${y}" r="3" fill="var(--green)"/>`;
        }).join('')}
        <text x="${pad}" y="${h-2}" font-size="9" fill="var(--muted)">${vals[0].toFixed(1)}</text>
        <text x="${w-pad}" y="${h-2}" font-size="9" fill="var(--yellow)" text-anchor="end">${vals[vals.length-1].toFixed(1)}</text>
      </svg>`;
  })() : '';

  document.getElementById('modal-stats-titulo').textContent = j.nombre;
  document.getElementById('modal-stats-cuerpo').innerHTML = `
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px">
      <div class="fifa-avatar fifa-avatar-${pos}" style="width:52px;height:52px;font-size:22px">
        ${j.nombre[0].toUpperCase()}
      </div>
      <div>
        <div style="font-size:11px;color:var(--muted)">${cfg.icon} ${cfg.label}</div>
        <div style="font-family:'Bebas Neue';font-size:36px;color:var(--yellow);line-height:1">${Math.round(j.rating*10)}</div>
        <div style="font-size:10px;color:var(--muted)">OVR actual</div>
      </div>
    </div>
    <div class="stats-grid-4">
      <div class="stat-mini"><div class="stat-mini-val">${s.partidos}</div><div class="stat-mini-label">Jugados</div></div>
      <div class="stat-mini"><div class="stat-mini-val" style="color:var(--green)">${s.ganados}</div><div class="stat-mini-label">Ganados</div></div>
      <div class="stat-mini"><div class="stat-mini-val" style="color:var(--muted)">${s.empatados}</div><div class="stat-mini-label">Empatados</div></div>
      <div class="stat-mini"><div class="stat-mini-val" style="color:var(--red)">${s.perdidos}</div><div class="stat-mini-label">Perdidos</div></div>
    </div>
    <div class="stats-grid-3" style="margin-top:8px">
      <div class="stat-mini"><div class="stat-mini-val" style="color:var(--yellow)">🏆 ${s.mvps}</div><div class="stat-mini-label">MVPs</div></div>
      <div class="stat-mini"><div class="stat-mini-val" style="color:var(--orange)">🔥 ${s.rachaActual}</div><div class="stat-mini-label">Racha actual</div></div>
      <div class="stat-mini"><div class="stat-mini-val">${pct}%</div><div class="stat-mini-label">% victorias</div></div>
    </div>
    ${evHtml}`;

  document.getElementById('modal-stats').classList.add('open');
}

function cerrarStats() {
  document.getElementById('modal-stats').classList.remove('open');
}

