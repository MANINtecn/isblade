/* ==========================================================================
   l2_hud.js — Interface Oficial 1:1 do Lineage 2 Interlude (Fiel ao interface.xdat)
   - StatusWnd (Topo Esquerdo 176x84): CP, HP, MP, EXP, Nível e Nome do Jogador
   - ShortcutWnd (Rodapé Central 492x46): 12 Slots acionados pelas teclas de ação
     (Q, E, R, F, T, G / 1 a 6 / F1 a F12) sem atrapalhar a movimentação no WASD
   - Drag & Drop de Skills e Itens/Consumíveis (Poções, Soulshots) para qualquer slot
   - Auto-Soulshot oficial com borda giratória dourada
   - MenuWnd (Rodapé Direito 173x46): Botões Status (U), Inv (I), Mapa (M), Sistema (Alt+X)
   ========================================================================== */

const STORAGE_KEY = 'isblade.l2_shortcuts_v2';
const AUTO_SS_KEY = 'isblade.auto_soulshot';

// Teclas de ação familiares (Q, E, R, F, T, G e números), mantendo WASD 100% livre para movimento!
/* [iso-albion 01/01/2027] camera isometrica no PC: os 6 primeiros slots ficam em Q W E R D F, como no Albion (o clique anda); nas outras cameras valem as teclas de sempre */
const ISO_KEYS = ['Q', 'W', 'E', 'R', 'D', 'F'];
function isoPC() { return typeof window.__camTipo === 'function' && window.__camTipo() === 'iso' && !(window.QUAL && window.QUAL.touch); }
const DEFAULT_SLOT_KEYS = ['Q', 'E', 'R', 'F', 'T', 'G', '1', '2', '3', '4', '5', '6'];
const SLOT_KEYS_F = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12'];
const SLOT_KEYS_NUM = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];

// Posições X exatas dos 12 slots do ShortcutWnd alinhadas à textura metálica do Lineage 2
const SHORTCUT_SLOT_X = [33, 70, 107, 144, 186, 223, 260, 297, 339, 376, 413, 450]; /* [hud-l2c 05/12/2026] ShortcutWndHorizontal do xdat: 504 px = borda de 12 px + fundo de 492; casas do fundo em 21+12, passo 37 */

/* [soulshot 05/12/2026] item da barra e um tiro (Soulshot/Spiritshot/Blessed de qualquer grau)? pela loja.json */
function ehTiroL2(data) {
  var id = data && (data.consumKey || data.id), L = window.Loja && window.Loja.dados && window.Loja.dados();
  return !!(id && L && L.consumiveis && L.consumiveis[id] && L.consumiveis[id].ss);
}
function perChar(k) {
  try {
    var id = localStorage.getItem('isblade_active_character_id');
    return id ? k + '.' + id : k;
  } catch (_) { return k; }
}

export const L2Hud = {
  initialized: false,
  slots: new Array(24).fill(null),
  keys: DEFAULT_SLOT_KEYS.concat(SLOT_KEYS_F),      /* [2a fileira 29/12/2026] slots 12 a 23 = F1 a F12, as teclas de atalho do L2 (so no PC) */
  autoSoulshot: false,

  /* [buffs 05/12/2026] AbnormalStatusWnd do L2: icones 24 px dos buffs ativos a direita do StatusWnd (segue a janela quando arrastada).
     Dica = nome + tempo restante; pisca nos ultimos 10 s; some quando acaba. map = SUP.bL2 do cidade.html ({grupo: {n, id, ate, dur, st}}). */
  _bMap: null, _bTimer: 0,
  buffs: function(map) {
    this._bMap = map || {};
    var el = document.getElementById('l2-buff-wnd');
    if (!el) {
      el = document.createElement('div'); el.id = 'l2-buff-wnd'; el.className = 'ui';
      el.style.cssText = 'position:fixed;z-index:8499;display:flex;flex-wrap:wrap;gap:2px;max-width:310px;pointer-events:all;user-select:none;';
      document.body.appendChild(el);
      var st = document.createElement('style');
      st.textContent = '#l2-buff-wnd .bf{position:relative;width:24px;height:24px;border:1px solid #5d5240;background:#111 center/24px 24px no-repeat;box-shadow:0 1px 3px #000}' +
        '#l2-buff-wnd .bf.deb{border-color:#c0302a}' + '#l2-buff-wnd .bf.fim{animation:l2bfpisca .5s steps(2) infinite}@keyframes l2bfpisca{50%{opacity:.25}}' +
        '#l2-buff-wnd .bf i{position:absolute;left:0;right:0;bottom:-1px;font:bold 8px Tahoma,Arial;color:#fff;text-align:center;text-shadow:0 0 2px #000,0 0 2px #000;font-style:normal}';
      document.head.appendChild(st);
    }
    var self = this;
    if (!this._bTimer) this._bTimer = setInterval(function(){ self._buffsDesenha(); }, 500);
    this._buffsDesenha();
  },
  _buffsDesenha: function() {
    var el = document.getElementById('l2-buff-wnd'); if (!el) return;
    var m = this._bMap || {}, now = performance.now() / 1000, h = [], ks = Object.keys(m);
    for (var i = 0; i < ks.length; i++) {
      var b = m[ks[i]]; if (!b || b.ate <= now) continue;
      var r = Math.max(0, Math.ceil(b.ate - now)), tx = r > 40000 ? '' : r >= 60 ? Math.ceil(r / 60) + 'm' : r + 's';
      var ic = b.id ? 'assets/icones/skills/skill' + b.id + '.png?v=1' : '';
      h.push('<div class="bf' + (r <= 10 ? ' fim' : '') + (b.deb ? ' deb' : '') + '" title="' + String(b.n || 'Buff').replace(/"/g, '') + (r > 40000 ? '' : ' (' + (r >= 60 ? Math.floor(r / 60) + ' min ' + (r % 60) + ' s' : r + ' s') + ')') + '" style="' + (ic ? "background-image:url('" + ic + "')" : '') + '"><i>' + tx + '</i></div>');
    }
    var html = h.join(''); if (el._h !== html) { el.innerHTML = html; el._h = html; }
    el.style.display = h.length ? 'flex' : 'none';
    var sw = document.getElementById('l2-status-wnd');
    if (sw && h.length) { var rc = sw.getBoundingClientRect(); el.style.left = Math.round(rc.right + 4) + 'px'; el.style.top = Math.round(rc.top) + 'px'; }
    if (!h.length && this._bTimer) { clearInterval(this._bTimer); this._bTimer = 0; }
  },

  init: function() {
    if (this.initialized) return;
    this.loadSlots();
    this.createDom();
    this.setupInteractions();
    this.setupKeyboard();
    this.hookUpdates();
    this.initialized = true;
    this.sync();
    L2Drag.init();
    /* [hud-l2c 05/12/2026] dono: barra de atalhos centralizada e arrastavel; menu tambem arrastavel (no celular ficam fixos) */
    if (!document.body.classList.contains('is-touch') && !(window.QUAL && QUAL.touch)) {
      var semSlot = function(e) {
        if (e.button !== 0 && e.pointerType === 'mouse') return false;
        return !(e.target && e.target.closest('.l2-sc-slot, button, input, [data-no-drag]'));
      };
      L2Drag.makeDraggable(document.getElementById('l2-shortcut-wnd'), { id: 'atalhos', storageKey: 'isblade.pos_l2_atalhos', width: 504, height: 46, canDrag: semSlot,
        defaultPos: function() { return { x: Math.round((window.innerWidth - 504) / 2), y: window.innerHeight - 46 }; } });
      L2Drag.makeDraggable(document.getElementById('l2-menu-wnd'), { id: 'menu', storageKey: 'isblade.pos_l2_menu', width: 210, height: 46, canDrag: semSlot,
        defaultPos: function() { return { x: window.innerWidth - 210, y: window.innerHeight - 46 }; } });
    }
    console.log('⚔️ Interface Oficial Lineage 2 Interlude (StatusWnd + ShortcutWnd + MenuWnd + Janelas Móveis) Ativa.');
  },

  loadSlots: function() {
    try {
      var raw = localStorage.getItem(perChar(STORAGE_KEY));
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && (parsed.length === 12 || parsed.length === 24)) { while (parsed.length < 24) parsed.push(null); this.slots = parsed; }
      }
      this.autoSoulshot = localStorage.getItem(perChar(AUTO_SS_KEY)) === '1';
    } catch (_) {}

    // Purgar apenas placeholders antigos com icone de espada ou itens sem icone nem svg e com nome generico
    var changed = false;
    for (var i = 0; i < 24; i++) {
      var d = this.slots[i];
      if (d && d.type === 'skill') {
        var isOldPlaceholder = (d.ico && d.ico.indexOf('sword_long') !== -1) ||
                              (!d.ico && !d.svg && (!d.name || /^Skill \d+$/i.test(d.name)));
        if (isOldPlaceholder) {
          this.slots[i] = null;
          changed = true;
        }
      }
    }
    if (changed) {
      this.saveSlots();
    }
  },

  /* [classes-l2] 29/11/2026 (dono): REVOGADO em 26/12: a skill nova entrava no 1o atalho livre; agora so avisa ([skill-nova]);
     atalhos que apontam para skill de outra classe (troca de classe no Nv 20/40) sao refeitos pelo nome ou limpos. */
  ajustaSkills: function(SK, nivel) {
    if (!this.initialized || !SK || !SK.length || !SK[0].l2) return;      /* so depois de carregar os atalhos salvos; so classes do L2 */
    var mudou = false, i, k, nomeIdx = {};
    SK.forEach(function(s, ix) { if (s && s.name && nomeIdx[s.name] === undefined) nomeIdx[s.name] = ix; });
    for (i = 0; i < 24; i++) {
      var d = this.slots[i];
      if (!d || d.type !== 'skill') continue;
      var s = SK[d.skillSlot];
      if (s && s.name === d.name) continue;
      if (nomeIdx[d.name] !== undefined) { d.skillSlot = nomeIdx[d.name]; var s2 = SK[d.skillSlot]; d.ico = s2 && s2.iconPng ? 'assets/icones/skills/' + s2.iconPng + '.png?v=1' : ''; d.svg = ''; } else this.slots[i] = null;
      mudou = true;
    }
    var chave = 'isblade.skauto.' + (localStorage.getItem('isblade_active_character_id') || 'x'), vistos = {};
    try { vistos = JSON.parse(localStorage.getItem(chave) || '{}') || {}; } catch (_) {}
    /* [skill-nova 26/12/2026] dono: skill aprendida NAO entra mais sozinha na barra. Fica na janela de Habilidades, o botao do menu acende com a quantidade e o jogador poe no slot que quiser.
       novas[nome]: 1 = ainda nao viu (conta no botao), 2 = ja abriu a janela (so o destaque no icone, ate por na barra) */
    var naBarra = {}, N = this.lerNovas(), nm = false, nomes = {};
    for (i = 0; i < 24; i++) if (this.slots[i] && this.slots[i].type === 'skill') naBarra[this.slots[i].name] = 1;
    for (k = 0; k < SK.length; k++) {
      var sk = SK[k]; if (sk && sk.name) nomes[sk.name] = 1;
      if (!sk || sk.pronta === false || (sk.unlock || 0) > nivel || vistos[sk.name] || naBarra[sk.name]) continue;
      vistos[sk.name] = 1; N[sk.name] = 1; nm = true;
    }
    for (k in N) if (!nomes[k] || naBarra[k]) { delete N[k]; nm = true; }      /* trocou de classe ou ja esta na barra */
    if (nm) this.gravaNovas(N); else this.pintaNovas();
    try { localStorage.setItem(chave, JSON.stringify(vistos)); } catch (_) {}
    if (mudou) { this.saveSlots(); this.sync(); }
  },

  lerNovas: function() { try { return JSON.parse(localStorage.getItem(perChar('isblade.sknovas')) || '{}') || {}; } catch (_) { return {}; } },
  gravaNovas: function(N) {
    try { localStorage.setItem(perChar('isblade.sknovas'), JSON.stringify(N)); } catch (_) {}
    this.pintaNovas(); try { if (window.Status && Status.refresh) Status.refresh(); } catch (_) {} document.querySelectorAll('.l2-sk-row.nova').forEach(function(e) { if (!N[e.title]) e.classList.remove('nova'); });
  },
  pintaNovas: function() {
    var N = this.lerNovas(), n = 0, b = document.getElementById('l2BtnSkill'); for (var k in N) if (N[k] === 1) n++;
    if (b) { if (n) b.setAttribute('data-novas', n); else b.removeAttribute('data-novas'); b.title = n ? (n > 1 ? n + ' habilidades novas (K)' : 'Habilidade nova (K)') : 'Habilidades & Magias (K)'; }
  },
  /* a janela de Habilidades abriu: apaga o numero do botao e devolve quais ainda ganham destaque */
  viuNovas: function() {
    var N = this.lerNovas(), m = false; for (var k in N) if (N[k] === 1) { N[k] = 2; m = true; }
    if (m) { try { localStorage.setItem(perChar('isblade.sknovas'), JSON.stringify(N)); } catch (_) {} this.pintaNovas(); }
    return N;
  },

  saveSlots: function() {
    var N = this.lerNovas(), tirou = false;
    this.slots.forEach(function(d) { if (d && d.type === 'skill' && N[d.name]) { delete N[d.name]; tirou = true; } });
    if (tirou) this.gravaNovas(N);
    try {
      localStorage.setItem(perChar(STORAGE_KEY), JSON.stringify(this.slots));
      localStorage.setItem(perChar(AUTO_SS_KEY), this.autoSoulshot ? '1' : '0');
    } catch (_) {}
  },

  createDom: function() {
    var oldMu = document.getElementById('mu-hud-bottom');
    if (oldMu) oldMu.style.display = 'none';

    // 1. StatusWnd (Topo Esquerdo - 176 x 84 px)
    if (!document.getElementById('l2-status-wnd')) {
      var stWnd = document.createElement('div');
      stWnd.id = 'l2-status-wnd';
      stWnd.className = 'ui';
      stWnd.innerHTML = `
        <div class="l2-st-level" id="l2StLevel">1</div>
        <div class="l2-st-name" id="l2StName">Ikarus</div>
        <div class="l2-bar-track cp"><div class="l2-bar-fill cp" id="l2CpFill" style="width:100%"></div><span id="l2CpVal">100 / 100</span></div>
        <div class="l2-bar-track hp"><div class="l2-bar-fill hp" id="l2HpFill" style="width:100%"></div><span id="l2HpVal">100 / 100</span></div>
        <div class="l2-bar-track mp"><div class="l2-bar-fill mp" id="l2MpFill" style="width:100%"></div><span id="l2MpVal">100 / 100</span></div>
        <div class="l2-bar-track exp"><div class="l2-bar-fill exp" id="l2ExpFill" style="width:0%"></div><span id="l2ExpVal">0.00%</span></div>
      `;
      document.body.appendChild(stWnd);
    }

    // 2. ShortcutWnd (Rodapé Central - 492 x 46 px)
    if (!document.getElementById('l2-shortcut-wnd')) {
      var scWnd = document.createElement('div');
      scWnd.id = 'l2-shortcut-wnd';
      scWnd.className = 'ui';
      var slotsHtml = '';
      var toque = document.body.classList.contains('is-touch') || (window.QUAL && QUAL.touch);
      for (var i = 0; i < (toque ? 12 : 24); i++) {
        if (i === 12) slotsHtml += '<div id="l2-shortcut-wnd2">';
        var sx = SHORTCUT_SLOT_X[i % 12];
        var badgeKey = this.keyOf(i);
        slotsHtml += `
          <div class="l2-sc-slot" data-slot="${i}" style="left:${sx}px;" title="Slot ${i + 1} (Tecla: ${badgeKey})">
            <div class="l2-sc-icon"></div>
            <div class="l2-sc-cd-fill"></div>
            <div class="l2-sc-cd-txt"></div>
            <span class="l2-sc-key">${badgeKey}</span>
            <div class="l2-sc-auto-border"></div>
          </div>
        `;
      }
      scWnd.innerHTML = slotsHtml + (toque ? '' : '</div>');
      document.body.appendChild(scWnd);
    }

    // 3. MenuWnd (Rodapé Direito - 212 x 46 px)
    if (!document.getElementById('l2-menu-wnd')) {
      var mnWnd = document.createElement('div');
      mnWnd.id = 'l2-menu-wnd';
      mnWnd.className = 'ui';
      mnWnd.innerHTML = `
        <button type="button" class="l2-mn-btn status" id="l2BtnStatus" title="Status do Personagem (C)"></button>
        <button type="button" class="l2-mn-btn skill" id="l2BtnSkill" title="Habilidades & Magias (K)"></button>
        <button type="button" class="l2-mn-btn inv" id="l2BtnInv" title="Inventário (I)"></button>
        <button type="button" class="l2-mn-btn map" id="l2BtnMap" title="Mapa (Alt+M)"></button>
        <button type="button" class="l2-mn-btn sys" id="l2BtnSys" title="Opções e Configurações (O)"></button>
      `;
      document.body.appendChild(mnWnd);
    }
  },

  setupInteractions: function() {
    var self = this;

    // Botões do MenuWnd
    var bStatus = document.getElementById('l2BtnStatus');
    if (bStatus) bStatus.onclick = function() { if (window.abreStatusL2) window.abreStatusL2(); else if (window.Status && Status.toggle) Status.toggle(); };
    var bSkill = document.getElementById('l2BtnSkill');
    if (bSkill) bSkill.onclick = function() {
      if (typeof window.toggleSk === 'function') window.toggleSk();
      else {
        var skBtn = document.getElementById('skBtn');
        if (skBtn) skBtn.click();
      }
    };
    var bInv = document.getElementById('l2BtnInv');
    if (bInv) bInv.onclick = function() {
      var invBtn = document.getElementById('invBtn');
      if (invBtn) invBtn.click();
      else if (window.toggleInv) window.toggleInv();
    };
    var bMap = document.getElementById('l2BtnMap');
    if (bMap) bMap.onclick = function() {
      if (window.MapaL2) MapaL2.alterna();
      else if (window.Net && Net.alterna) Net.alterna();
      else {
        var netBtn = document.getElementById('netBtn');
        if (netBtn) netBtn.click();
        else {
          var locBtn = document.getElementById('locaisBtn') || document.getElementById('mu-tp-toggle-btn');
          if (locBtn) locBtn.click();
        }
      }
    };
    var bSys = document.getElementById('l2BtnSys');
    if (bSys) bSys.onclick = function(e) {
      if (e) e.stopPropagation();
      if (window.toggleCfg) window.toggleCfg();
      else {
        var cfgBtn = document.getElementById('cfgBtn');
        if (cfgBtn) cfgBtn.click();
      }
    };

    // Slots da Barra de Atalhos (ShortcutWnd)
    var slots = document.querySelectorAll('.l2-sc-slot');
    var origSkillBtns = document.querySelectorAll('#skills button');
    slots.forEach(function(slotEl, idx) {
      slotEl.addEventListener('click', function(e) {
        e.preventDefault();
        // Se houver uma skill selecionada na janela de skills (toque/clique), equipa no slot
        if (window._selectedSkillToPlace) {
          var itemToPlace = Object.assign({}, window._selectedSkillToPlace);
          if (!itemToPlace.svg) {
            var origBtns = document.querySelectorAll('#skills button');
            var ob = origBtns[itemToPlace.skillSlot];
            if (ob && ob.querySelector('.sk-icon')) itemToPlace.svg = ob.querySelector('.sk-icon').innerHTML;
          }
          self.slots[idx] = itemToPlace;
          self.saveSlots();
          self.sync();
          window._selectedSkillToPlace = null;
          document.querySelectorAll('.l2-sk-row.selected').forEach(function(el) { el.classList.remove('selected'); });
          try {
            if (window.banner) window.banner('SKILL EQUIPADA', 'Atribuída ao Atalho ' + (idx + 1), '#5aa9ff');
          } catch (_) {}
          return;
        }
        self.triggerSlot(idx);
      });

      // Clique direito: se for soulshot/spiritshot, liga/desliga Auto-Soulshot; senão, limpa o slot
      slotEl.addEventListener('contextmenu', function(e) {
        e.preventDefault();
        var data = self.slots[idx];
        if (data && ehTiroL2(data)) {
          if (typeof window.usarConsumivel === 'function') window.usarConsumivel(data.consumKey || data.id);      /* [soulshot 05/12/2026] liga/desliga no servidor (antes so mudava a borda aqui e o servidor gastava sempre) */
          setTimeout(function(){ self.sync(); }, 400);
        } else {
          self.slots[idx] = null;
          self.saveSlots();
          self.sync();
        }
      });

      // Drag & Drop livre entre slots e recepção de itens do inventário ou skills da janela de skills
      slotEl.setAttribute('draggable', 'true');
      slotEl.addEventListener('dragstart', function(e) {
        if (!self.slots[idx]) { e.preventDefault(); return; }
        var payload = JSON.stringify({ type: 'slot-swap', from: idx });
        e.dataTransfer.setData('text/plain', payload);
        e.dataTransfer.setData('application/json', payload);
      });
      /* [limpa-slot 26/12/2026] como no L2: arrastar o atalho para fora da barra tira ele de la (o clique direito nos tiros so liga/desliga) */
      slotEl.addEventListener('dragend', function(e) {
        var r = document.getElementById('l2-shortcut-wnd').getBoundingClientRect(), x = e.clientX, y = e.clientY;
        if (e.dataTransfer.dropEffect !== 'none' || !self.slots[idx] || (x >= r.left - 12 && x <= r.right + 12 && y >= r.top - 58 && y <= r.bottom + 12)) return;
        self.slots[idx] = null; self.saveSlots(); self.sync();
      });
      slotEl.addEventListener('dragover', function(e) {
        e.preventDefault();
        slotEl.classList.add('drag-over');
      });
      slotEl.addEventListener('dragleave', function() {
        slotEl.classList.remove('drag-over');
      });
      slotEl.addEventListener('drop', function(e) {
        e.preventDefault();
        slotEl.classList.remove('drag-over');
        try {
          var raw = e.dataTransfer.getData('application/json') || e.dataTransfer.getData('text/plain');
          if (!raw) return;
          var payload = JSON.parse(raw);
          if (payload.type === 'slot-swap' && payload.from !== undefined) {
            var tmp = self.slots[idx];
            self.slots[idx] = self.slots[payload.from];
            self.slots[payload.from] = tmp;
            self.saveSlots();
            self.sync();
            return;
          }
          if (payload.type === 'skill' || payload.type === 'item' || payload.type === 'acao') {
            if (payload.type === 'skill' && !payload.svg) {
              var origBtns = document.querySelectorAll('#skills button');
              var ob = origBtns[payload.skillSlot];
              if (ob && ob.querySelector('.sk-icon')) payload.svg = ob.querySelector('.sk-icon').innerHTML;
            }
            self.slots[idx] = payload;
            self.saveSlots();
            self.sync();
          }
        } catch (_) {}
      });
    });
  },

  setupKeyboard: function() {
    var self = this;
    window.addEventListener('keydown', function(e) {      /* [2a fileira] com atalho no slot, a tecla F e do jogador; o F10 da conta admin continua abrindo o painel */
      var m = /^F([1-9]|1[0-2])$/.exec(e.key); if (!m || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      var i = 11 + (+m[1]), d = self.slots[i]; if (!d || (m[1] === '10' && window.Net && Net.adm)) return;
      e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat && d.type !== 'skill') return;
      if (d.type === 'skill' && window.MiraSkill && MiraSkill.aperta(d.skillSlot, 'k' + (e.code || e.key))) return;
      self.triggerSlot(i);
    }, true);
    window.addEventListener('keydown', function(e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (window.__soUsar) return;      /* [mobile 25/12] botao FALAR/ENTRAR do celular: a tecla E so conversa, nao dispara a skill do atalho E */
      var k = e.key;
      var kLow = k.toLowerCase();

      // NUNCA interceptar WASD de movimentação!
      if (kLow === 'a' || kLow === 's' || ((kLow === 'w' || kLow === 'd') && !isoPC())) return;      /* [iso-albion] na isometrica W e D sao slots */

      /* [e-npc 01/01/2027] dono: perto do NPC o E conversa e NAO solta a skill do atalho E. Vale para todo aviso "Pressione [E]" (NPC, morador, portal, bau, porta) e com a conversa aberta (E fecha) */
      if (kLow === 'e') {
        var avE = document.getElementById('portal-prompt');
        if ((avE && getComputedStyle(avE).display !== 'none' && avE.textContent.trim()) || (window.L2Npcs && L2Npcs.isOpen && L2Npcs.isOpen()) || window.PORTAL_MENU) return;
      }

      // 0. Teclas de Sistema Oficiais do Lineage 2:
      // O = Opções / Configurações do Jogo
      // C = Character Status / Atributos
      // X = Menu de Ações (party, trade, duelo, clã, etc.)
      if (kLow === 'o') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (typeof window.toggleCfg === 'function') {
          window.toggleCfg();
        } else {
          var cfgBox = document.getElementById('cfg');
          if (cfgBox) cfgBox.classList.toggle('open');
        }
        return;
      }
      if (kLow === 'escape') {
        if (window.UIJanelas && UIJanelas.temJanelaAberta()) {
          e.preventDefault();
          e.stopImmediatePropagation();
          UIJanelas.fecharTopo();
          return;
        }
        var cfgBox = document.getElementById('cfg');
        if (cfgBox && cfgBox.classList.contains('open')) {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (typeof window.toggleCfg === 'function') window.toggleCfg(false);
          else cfgBox.classList.remove('open');
          return;
        }
      }
      if (kLow === 'c') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (window.abreAcoesL2) window.abreAcoesL2(); else if (window.Status && Status.toggle) Status.toggle();      /* [acoes 05/12] C = Actions do L2 (a maozinha) */
        return;
      }

      // 1. Teclas diretas atribuídas aos slots (Q, E, R, F, T, G / 1 a 6)
      var slotIdx = -1;
      for (var i = 0; i < 24; i++) {
        var sk = (self.tec(i) || '').toLowerCase();
        if (sk && sk === kLow) {
          slotIdx = i;
          break;
        }
      }

      // 2. Números 1 a 6 como acionadores alternativos diretos
      if (slotIdx === -1) {
        var numMap = { '1': 0, '2': 1, '3': 2, '4': 3, '5': 4, '6': 5, '7': 6, '8': 7, '9': 8, '0': 9, '-': 10, '=': 11 };
        if (numMap[k] !== undefined) {
          slotIdx = numMap[k];
        }
      }

      // 3. F1 a F12 = segunda fileira (tratadas em capturaF, antes das outras telas); vazias nao abrem nada do navegador
      if (/^F([1-9]|1[0-2])$/.test(k)) { e.preventDefault(); return; }

      if (slotIdx >= 0 && slotIdx < 24 && self.slots[slotIdx] && !(e.repeat && self.slots[slotIdx].type !== 'skill')) {
        var dS = self.slots[slotIdx];      /* [mira-skill] segurar a tecla mostra a area; soltar usa */
        if (dS.type === 'skill' && window.MiraSkill && MiraSkill.aperta(dS.skillSlot, 'k' + (e.code || k))) return;
        self.triggerSlot(slotIdx);
      }
    });
    window.addEventListener('keyup', function(e) { if (window.MiraSkill) MiraSkill.solta('k' + (e.code || e.key)); }, true);
  },

  triggerSlot: function(idx) {
    var data = this.slots[idx];
    if (!data) return;

    if (data.type === 'skill') {
      if (typeof window.req === 'function') {
        window.req('skill', data.skillSlot);
      } else {
        var origSkillBtns = document.querySelectorAll('#skills button');
        var targetBtn = origSkillBtns[data.skillSlot];
        if (targetBtn) {
          targetBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
          setTimeout(function() {
            targetBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
          }, 60);
        }
      }
    } else if (data.type === 'acao') {
      if (window.__acaoL2) window.__acaoL2(data.id, data.name);      /* [acoes 29/12/2026] */
    } else if (data.type === 'item') {
      if (typeof window.usarConsumivel === 'function' && ehTiroL2(data)) {
        window.usarConsumivel(data.consumKey || data.id);      /* [soulshot 05/12/2026] liga/desliga no servidor (como no L2) */
      } else if (typeof window.usarConsumivel === 'function') {
        window.usarConsumivel(data.id || data.base);
      } else if (data.uid) {
        if (typeof window.equipItem === 'function') {
          window.equipItem(data.uid);
        }
      }
    }
  },

  sync: function() {
    var self = this;
    var slots = document.querySelectorAll('.l2-sc-slot');
    var origSkillBtns = document.querySelectorAll('#skills button');

    slots.forEach(function(slotEl, idx) {
      var data = self.slots[idx];
      var iconEl = slotEl.querySelector('.l2-sc-icon');
      var autoEl = slotEl.querySelector('.l2-sc-auto-border');
      var keyEl = slotEl.querySelector('.l2-sc-key');

      if (keyEl) keyEl.textContent = self.keyOf(idx);

      if (!data) {
        if (iconEl) iconEl.innerHTML = '';
        if (autoEl) autoEl.style.display = 'none';
        var cf = slotEl.querySelector('.l2-sc-cd-fill'), ct = slotEl.querySelector('.l2-sc-cd-txt'); if (cf) cf.style.height = '0%'; if (ct) ct.textContent = '';      /* slot limpo no meio da recarga */
        return;
      }

      if (data.type === 'skill') {
        var skBtn = origSkillBtns[data.skillSlot];
        var icoPath = data.ico || (skBtn && skBtn.querySelector('img') && skBtn.querySelector('img').src);
        if (icoPath && icoPath.indexOf('sword_long') === -1) {
          iconEl.innerHTML = '<img src="' + icoPath + '" width="32" height="32" alt="" style="display:block;border-radius:2px;pointer-events:none;" onerror="this.onerror=null;this.parentNode.innerHTML=\'\';">';
        } else if (data.svg) {
          iconEl.innerHTML = '<div style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;pointer-events:none;">' + data.svg + '</div>';
        } else if (skBtn && skBtn.querySelector('.sk-icon')) {
          var recoveredSvg = skBtn.querySelector('.sk-icon').innerHTML;
          data.svg = recoveredSvg;
          iconEl.innerHTML = '<div style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;pointer-events:none;">' + recoveredSvg + '</div>';
        } else {
          var nm = document.createElement('div'); nm.style.cssText = 'width:32px;height:32px;display:flex;align-items:center;justify-content:center;background:#1a1210;color:#f4e9d2;font:bold 9px Tahoma,Arial;pointer-events:none'; nm.textContent = String(data.name || '?').slice(0, 5); iconEl.innerHTML = ''; iconEl.appendChild(nm);      /* [atalho-unico] slot com skill nunca parece vazio, mesmo sem icone */
        }
        if (autoEl) autoEl.style.display = 'none';
      } else if (data.type === 'item' || data.type === 'acao') {      /* acao = icone da janela Actions */
        var itemIco = data.ico || (data.id || data.base ? ('assets/icones/' + (data.id || data.base) + '.png') : '');
        if (itemIco && itemIco.indexOf('sword_long') === -1) {
          iconEl.innerHTML = '<img src="' + itemIco + '" width="32" height="32" alt="" style="display:block;border-radius:2px;pointer-events:none;" onerror="this.onerror=null;this.parentNode.innerHTML=\'\';">';
        } else {
          iconEl.innerHTML = '';
        }
      }
    });

    this.marcaTiros();
    // Sincroniza mapa de teclas para o loop do jogo
    var map = {};
    this.slots.forEach(function(d, i) {
      if (d && d.type === 'skill') {
        var k = (self.tec(i) || '').toLowerCase();
        if (k) map[k] = d.skillSlot;
      }
    });
    if (typeof window.__hotbarKeys === 'function') window.__hotbarKeys(map);
  },

  /* [tiro-ligado 24/12/2026] brilho nativo no slot do Soulshot/Spiritshot ligado; roda no laco da HUD porque ligar/desligar vem do servidor e nao redesenha a barra */
  marcaTiros: function() {
    var self = this, L = typeof window.__ssAuto === 'function' ? window.__ssAuto() : [], lig = [], B = typeof window.__sup === 'function' && window.__sup().bL2, ag = performance.now() / 1000;
    if (B) for (var g in B) if (/^liga\d+$/.test(g) && B[g].ate > ag) lig.push([g.slice(4), B[g].n]);      /* [ligada 01/01/2027] dono: skill de ligar e desligar (Vicious Stance, Accuracy...) ativa brilha no slot igual ao Soulshot */
    document.querySelectorAll('.l2-sc-slot').forEach(function(el, i) {
      var d = self.slots[i], a = el.querySelector('.l2-sc-auto-border'), v;
      if (!a) return;
      v = d && (d.type === 'item' ? L.indexOf(d.consumKey || d.id) >= 0 && ehTiroL2(d) : d.type === 'skill' && lig.some(function(x) { return x[1] === d.name || new RegExp('skill0*' + x[0] + '\\.').test(d.ico || ''); })) ? 'block' : 'none';
      if (a.style.display !== v) a.style.display = v;
    });
  },

  /* [item-acabou 26/12/2026] dono: pocao, pergaminho ou tiro que acaba SOME do atalho (como no L2: o item destruido leva o atalho junto). Vale no PC e no celular, que espelha a barra.
     So limpa depois que o servidor mandou o inventario. */
  tiraAcabados: function() {
    var I = typeof window.__invDados === 'function' ? window.__invDados() : null, L = window.Loja && window.Loja.dados && window.Loja.dados(), mudou = false;
    if (!I || !I.srv || !L || !L.consumiveis) return;
    for (var i = 0; i < 24; i++) {
      var d = this.slots[i], id = d && d.type === 'item' && !d.uid && (d.consumKey || d.id);
      if (id && L.consumiveis[id] && !((I.consum[id] | 0) > 0)) { this.slots[i] = null; mudou = true; }
    }
    if (mudou) { this.saveSlots(); this.sync(); }
  },

  hookUpdates: function() {
    var self = this;
    setInterval(function() {
      var S = window.S;
      if (!S) return;
      self.tiraAcabados();
      self.marcaTiros();

      // 1. Atualiza StatusWnd (CP, HP, MP, EXP, Nível, Nome)
      var pName = localStorage.getItem('isblade.player_name') || 'Ikarus';
      var lvlEl = document.getElementById('l2StLevel');
      if (lvlEl) lvlEl.textContent = S.lvl || 1;
      var nameEl = document.getElementById('l2StName');
      if (nameEl) nameEl.textContent = pName;

      var php = Math.max(0, Math.round(S.php !== undefined ? S.php : 100));
      var pmax = Math.max(1, Math.round(S.pmax !== undefined ? S.pmax : 100));
      var hpPct = Math.min(100, Math.max(0, (php / pmax) * 100));
      var hpFill = document.getElementById('l2HpFill');
      if (hpFill) hpFill.style.width = hpPct.toFixed(1) + '%';
      var hpVal = document.getElementById('l2HpVal');
      if (hpVal) hpVal.textContent = php + ' / ' + pmax;

      // CP
      var cpFill = document.getElementById('l2CpFill');
      var cpVal = document.getElementById('l2CpVal');
      var cpMx = S.cpMax || (S.nat && S.nat.cp) || 0;      /* [fase5] CP do L2 (servidor): golpe de jogador gasta o CP primeiro; regenera a cada 3 s */
      if (cpMx) {
        var cpA = Math.max(0, Math.min(cpMx, Math.round(S.cp !== undefined ? S.cp : cpMx)));
        if (cpFill) cpFill.style.width = (cpA / cpMx * 100).toFixed(1) + '%';
        if (cpVal) cpVal.textContent = cpA + ' / ' + cpMx;
      } else {
        if (cpFill) cpFill.style.width = '100%';
        if (cpVal) cpVal.textContent = '100 / 100';
      }

      // MP (Stamina)
      var stMx = (typeof window.stMax === 'function') ? window.stMax() : 100; // [estamina] maximo por nivel
      var st = Math.max(0, Math.round(S.st !== undefined ? S.st : stMx));
      var mpFill = document.getElementById('l2MpFill');
      var mpVal = document.getElementById('l2MpVal');
      /* [estamina 02/12/2026 dono] MP sem gasto (como nos servidores com autopotion): a 3a barra mostra a ESTAMINA (esquiva/corrida), em verde.
         O MP do L2 continua calculado e aparece na janela de status (Alt+T). */
      if (mpFill && !mpFill.classList.contains('st')) { mpFill.classList.add('st'); if (mpFill.parentNode) mpFill.parentNode.title = 'Estamina (esquiva e corrida)'; var _stL = document.getElementById('l2StLinha'); if (_stL) _stL.remove(); }
      if (mpFill) mpFill.style.width = Math.min(100, st / stMx * 100).toFixed(1) + '%';
      if (mpVal) mpVal.textContent = st + ' / ' + stMx;

      // EXP
      var xpNeed = S.need || 1000;      /* [23/12/2026] XP do nivel mandada pelo servidor; antes caia sempre em 1000 (a pagina e modulo e window.xpNeed nao existe) e a barra parava em 100% antes da hora */
      var xpPct = Math.min(100, Math.max(0, ((S.xp || 0) / xpNeed) * 100));
      var expFill = document.getElementById('l2ExpFill');
      if (expFill) expFill.style.width = xpPct.toFixed(1) + '%';
      var expVal = document.getElementById('l2ExpVal'), expTxt = (Math.floor(xpPct * 100) / 100).toFixed(2) + '%';      /* [exp-l2 25/12/2026] porcentagem com 2 casas, como no L2 (igual a janela de Status); corta sem arredondar para nao dar 100% antes da hora */
      if (expVal && expVal.textContent !== expTxt) expVal.textContent = expTxt;

      // 2. Sincroniza Cooldowns na ShortcutWnd
      var origSkillBtns = document.querySelectorAll('#skills button');
      var slots = document.querySelectorAll('.l2-sc-slot');
      slots.forEach(function(slotEl, idx) {
        var data = self.slots[idx];
        if (data && data.type === 'skill') {
          var orig = origSkillBtns[data.skillSlot];
          if (orig) {
            var em = orig.querySelector('em');
            var u = orig.querySelector('u');
            var cdFill = slotEl.querySelector('.l2-sc-cd-fill');
            var cdTxt = slotEl.querySelector('.l2-sc-cd-txt');
            if (cdFill && em) cdFill.style.height = em.style.height || '0%';
            if (cdTxt && u) cdTxt.textContent = u.textContent || '';
          }
        }
      });
    }, 100);
  },

  tec: function(i) {
    if (!isoPC()) return this.keys[i];
    if (i < 6) return ISO_KEYS[i];
    return ISO_KEYS.indexOf(this.keys[i]) >= 0 ? '' : this.keys[i];
  },

  keyOf: function(i) {
    return this.tec(i) || SLOT_KEYS_F[i % 12] || ('Slot ' + (i + 1));
  },

  setKey: function(i, k) {
    if (!k || k.length !== 1 || (isoPC() && i < 6)) return false;
    var kUp = k.toUpperCase();
    if (['W', 'A', 'S', 'D'].indexOf(kUp) >= 0) return false;
    this.keys[i] = kUp;
    this.saveSlots();
    this.sync();
    return true;
  },

  resetKeys: function() {
    this.keys = DEFAULT_SLOT_KEYS.concat(SLOT_KEYS_F);
    this.saveSlots();
    this.sync();
  },

  keyTrigger: function(k) {
    var kLow = (k || '').toLowerCase();
    for (var i = 0; i < 24; i++) {
      if ((this.tec(i) || '').toLowerCase() === kLow) {
        if (this.slots[i] && this.slots[i].type !== 'skill') return true;      /* [atalho-unico 26/12/2026] so avisa que a tecla e de um item: quem usa e o ouvinte da barra (antes o item era usado duas vezes) */
      }
    }
    return false;
  }
};

/* ==========================================================================
   L2Drag — Sistema de Janelas Móveis e Arrastáveis do Lineage 2 Interlude
   Suporta: #l2-status-wnd (Status), #inv (Inventário), #skp (Skills)
   Pointer Events universais (Mouse + Touch), Clamping na viewport,
   Z-Index dinâmico e persistência no localStorage.
   ========================================================================== */
var _topZ = 9050;

function bringWindowToFront(el) {
  if (!el) return;
  _topZ = Math.max(_topZ + 1, 9050);
  el.style.setProperty('z-index', _topZ, 'important');
}

export const L2Drag = {
  registry: {},

  bringToFront: bringWindowToFront,

  makeDraggable: function(el, opts) {
    if (!el || el._l2DraggableInitialized) return;
    el._l2DraggableInitialized = true;
    opts = opts || {};

    var self = this;
    var id = opts.id || el.id;
    var storageKey = opts.storageKey || ('isblade.pos_' + id);
    var defPos = opts.defaultPos || { x: 20, y: 20 };
    var canDrag = opts.canDrag || function() { return true; };
    var width = opts.width || 256;
    var height = opts.height || 300;

    function applyPos(x, y, save) {
      var winW = window.innerWidth || 1024;
      var winH = window.innerHeight || 768;
      var esc = el._escala || 1;      /* [mobile 25/12] js/mobile.js encolhe a janela que nao cabe na tela do celular */
      var w = (el.offsetWidth || width) * esc;
      var h = (el.offsetHeight || height) * esc;

      var minX = 0;
      var maxX = Math.max(0, winW - w);
      var minY = 0;
      var maxY = Math.max(0, winH - 34); // Permite ver pelo menos a barra superior

      var cx = Math.round(Math.max(minX, Math.min(maxX, x)));
      var cy = Math.round(Math.max(minY, Math.min(maxY, y)));

      el.style.setProperty('left', cx + 'px', 'important');
      el.style.setProperty('top', cy + 'px', 'important');
      el.style.setProperty('right', 'auto', 'important');
      el.style.setProperty('bottom', 'auto', 'important');
      el.style.setProperty('transform', esc < 1 ? 'scale(' + esc + ')' : 'none', 'important');

      if (save) {
        try {
          localStorage.setItem(storageKey, JSON.stringify({ x: cx, y: cy }));
        } catch (_) {}
      }
    }

    function restorePos() {
      try {
        var raw = localStorage.getItem(storageKey);
        if (raw) {
          var p = JSON.parse(raw);
          if (p && typeof p.x === 'number' && typeof p.y === 'number') {
            applyPos(p.x, p.y, false);
            return;
          }
        }
      } catch (_) {}

      var def = typeof defPos === 'function' ? defPos() : defPos;
      if (def && typeof def.x === 'number' && typeof def.y === 'number') {
        applyPos(def.x, def.y, false);
      }
    }

    self.registry[id] = {
      el: el,
      restore: restorePos,
      apply: applyPos
    };

    restorePos();

    el.addEventListener('pointerdown', function(e) {
      bringWindowToFront(el);

      if (!canDrag(e, el)) return;

      var rect = el.getBoundingClientRect();
      var startPointerX = e.clientX;
      var startPointerY = e.clientY;
      var startElX = rect.left;
      var startElY = rect.top;
      var isDragging = false;

      function onPointerMove(ev) {
        var dx = ev.clientX - startPointerX;
        var dy = ev.clientY - startPointerY;

        if (!isDragging && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
          isDragging = true;
          el.classList.add('l2-dragging');
          document.body.classList.add('l2-body-dragging');
          try {
            if (typeof el.setPointerCapture === 'function') {
              el.setPointerCapture(e.pointerId);
            }
          } catch (_) {}
        }

        if (isDragging) {
          ev.preventDefault();
          applyPos(startElX + dx, startElY + dy, false);
        }
      }

      function onPointerUp(ev) {
        window.removeEventListener('pointermove', onPointerMove, true);
        window.removeEventListener('pointerup', onPointerUp, true);
        window.removeEventListener('pointercancel', onPointerUp, true);

        if (isDragging) {
          el.classList.remove('l2-dragging');
          document.body.classList.remove('l2-body-dragging');
          try {
            if (typeof el.releasePointerCapture === 'function') {
              el.releasePointerCapture(e.pointerId);
            }
          } catch (_) {}
          var curRect = el.getBoundingClientRect();
          applyPos(curRect.left, curRect.top, true);
        }
      }

      window.addEventListener('pointermove', onPointerMove, { capture: true, passive: false });
      window.addEventListener('pointerup', onPointerUp, { capture: true });
      window.addEventListener('pointercancel', onPointerUp, { capture: true });
    });
  },

  restore: function(id) {
    if (!this.registry[id]) {
      this.bindTarget(id);
    }
    if (this.registry[id] && typeof this.registry[id].restore === 'function') {
      this.registry[id].restore();
    }
  },

  bindTarget: function(id) {
    var self = this;
    if (id === 'status') {
      var stEl = document.getElementById('l2-status-wnd');
      if (stEl) {
        self.makeDraggable(stEl, {
          id: 'status',
          storageKey: 'isblade.pos_l2_status',
          width: 176,
          height: 84,
          defaultPos: { x: 14, y: 14 },
          canDrag: function(e, el) {
            if (e.button !== 0 && e.pointerType === 'mouse') return false;
            if (e.target && e.target.closest('button, input, textarea, a, [data-no-drag]')) return false;
            return true;
          }
        });
      }
    } else if (id === 'skp') {
      var skEl = document.getElementById('skp');
      if (skEl) {
        self.makeDraggable(skEl, {
          id: 'skp',
          storageKey: 'isblade.pos_l2_skp',
          width: 256,
          height: 335,
          defaultPos: function() {
            var w = window.innerWidth || 1024;
            return (w >= 900)
              ? { x: 200, y: 100 }
              : { x: Math.max(10, Math.round((w - 256) / 2) - 20), y: 70 };
          },
          canDrag: function(e, el) {
            if (e.button !== 0 && e.pointerType === 'mouse') return false;
            if (!e.target) return false;
            if (e.target.closest('.l2-sk-close, .l2-sk-tab, .l2-sk-row, .l2-sk-list, button, input, textarea, a')) return false;
            var rect = el.getBoundingClientRect();
            var relY = e.clientY - rect.top;
            return relY >= 0 && relY <= 34;
          }
        });
      }
    } else if (id === 'inv') {
      var invEl = document.getElementById('inv');
      if (invEl) {
        self.makeDraggable(invEl, {
          id: 'inv',
          storageKey: 'isblade.pos_l2_inv',
          width: 256,
          height: 401,
          defaultPos: function() {
            var w = window.innerWidth || 1024;
            return (w >= 900)
              ? { x: Math.max(10, w - 256 - 20), y: 80 }
              : { x: Math.max(10, Math.round((w - 256) / 2) + 20), y: 80 };
          },
          canDrag: function(e, el) {
            if (e.button !== 0 && e.pointerType === 'mouse') return false;
            if (!e.target) return false;
            if (e.target.closest('.l2-inv-close, .l2-inv-tab, .l2-item-slot, .l2-slot-eq, .l2-inv-recipe, .l2-inv-trash, .l2-inv-tooltip, button, input, textarea, a')) return false;
            var rect = el.getBoundingClientRect();
            var relY = e.clientY - rect.top;
            return relY >= 0 && relY <= 34;
          }
        });
      }
    } else if (id === 'cfg') {
      var cfgEl = document.getElementById('cfg');
      if (cfgEl) {
        self.makeDraggable(cfgEl, {
          id: 'cfg',
          storageKey: 'isblade.pos_l2_cfg',
          width: 300,
          height: 480,
          defaultPos: function() {
            var w = window.innerWidth || 1024;
            return { x: Math.max(10, w - 320), y: 60 };
          },
          canDrag: function(e, el) {
            if (e.button !== 0 && e.pointerType === 'mouse') return false;
            if (!e.target) return false;
            if (e.target.closest('button, input, select, textarea, label, a, .row')) return false;
            var rect = el.getBoundingClientRect();
            var relY = e.clientY - rect.top;
            return relY >= 0 && relY <= 48;
          }
        });
      }
    }
  },

  init: function() {
    var self = this;
    self.bindTarget('status');
    self.bindTarget('skp');
    self.bindTarget('inv');
    self.bindTarget('cfg');

    // Clamping dinâmico se a viewport for redimensionada
    var resizeTimer = null;
    window.addEventListener('resize', function() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function() {
        Object.keys(self.registry).forEach(function(k) {
          if (self.registry[k] && typeof self.registry[k].restore === 'function') {
            self.registry[k].restore();
          }
        });
      }, 100);
    });
  }
};

window.L2Drag = L2Drag;

// Retrocompatibilidade total para chamadas legadas
export const MuHud = {
  get initialized() { return L2Hud.initialized; },
  get slots() { return L2Hud.slots; },
  set slots(v) { L2Hud.slots = v; },
  init: function() { L2Hud.init(); },
  update: function(S) {},
  sync: function() { L2Hud.sync(); },
  triggerSlot: function(i) { L2Hud.triggerSlot(i); },
  keyOf: function(i) { return L2Hud.keyOf(i); },
  setKey: function(i, k) { return L2Hud.setKey(i, k); },
  resetKeys: function() { L2Hud.resetKeys(); },
  keyTrigger: function(k) { return L2Hud.keyTrigger(k); }
};

window.L2Hud = L2Hud;
window.MuHud = MuHud;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', function() { L2Hud.init(); });
} else {
  L2Hud.init();
}
