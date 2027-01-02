/* >>> CLAUDE [net] 2026-10-28 — cliente de rede (multiplayer): conecta ao servidor (servidor/server.js), mostra os outros jogadores, envia posicao e ataques e aplica o dano
   que o SERVIDOR decide (duelo na cidade, times no mapa de PvP). Uso: Net.init(ctx); Net.entrar('cidade' | 'pvp'); Net.tick(dt) a cada frame; Net.sair().
   Sem servidor (ex.: python -m http.server) o jogo continua funcionando sozinho; so nao ha outros jogadores. ?online=0 desliga.
   Teclas (so online): J desafia o jogador mais proximo para um duelo, U aceita, N recusa, H desiste do duelo. */
export const Net = (function(){
  var N = { hist: [], on: false, tentando: false, mapa: 'cidade', canal: 0, id: 0, eu: null, duelo: null }, ctx = null, THREE = null, ws = null, remotos = new Map();
  var tEnv = 0, tVis = 0, tHud = 0, reconectar = 0, desligado = false, pedido = null, hudEl = null, MAXV = 30, jaAvisou = false;
  var HERO = {
    human_fighter: 'human_fighter.glb?v=7', fighter: 'human_fighter.glb?v=7', starter: 'human_fighter.glb?v=7',
    human_m: 'human_fighter_nograde.glb?v=5', human_f: 'human_fighter_female_nograde.glb?v=2',
    imperial: 'human_fighter_imperial.glb?v=7', human_fighter_imperial: 'human_fighter_imperial.glb?v=7',
    human_fighter_brigandine: 'human_fighter_brigandine.glb?v=5', human_fighter_fullplate: 'human_fighter_fullplate.glb?v=4',
    human_fighter_doom: 'human_fighter_doom.glb?v=4', human_fighter_nograde: 'human_fighter_nograde.glb?v=5',
    human_fighter_female: 'human_fighter_female.glb?v=7', human_fighter_female_nograde: 'human_fighter_female_nograde.glb?v=2',
    elf_f: 'elf_f_nograde.glb?v=2', elf_f_nograde: 'elf_f_nograde.glb?v=2', elf_f_brigandine: 'elf_f_brigandine.glb?v=2',
    elf_f_fullplate: 'elf_f_fullplate.glb?v=2', elf_f_doom: 'elf_f_doom.glb?v=2', elf_f_tallum: 'elf_f_tallum.glb?v=2',
    dwarf_f: 'dwarf_f_nograde.glb?v=2', dwarf_f_nograde: 'dwarf_f_nograde.glb?v=2', dwarf_f_brigandine: 'dwarf_f_brigandine.glb?v=2',
    dwarf_f_fullplate: 'dwarf_f_fullplate.glb?v=2', dwarf_f_doom: 'dwarf_f_doom.glb?v=2', dwarf_f_tallum: 'dwarf_f_tallum.glb?v=2',
    magic_m: 'magic_m_nograde.glb?v=2', magic_m_nograde: 'magic_m_nograde.glb?v=2',
    magic_f: 'magic_f_nograde.glb?v=2', magic_f_nograde: 'magic_f_nograde.glb?v=2',
    elf_m: 'elf_m_nograde.glb?v=2', elf_m_nograde: 'elf_m_nograde.glb?v=2',
    orc_m: 'orc_m_nograde.glb?v=2', orc_m_nograde: 'orc_m_nograde.glb?v=2',
    orc_f: 'orc_f_nograde.glb?v=2', orc_f_nograde: 'orc_f_nograde.glb?v=2',
    dwarf_m: 'dwarf_m_nograde.glb?v=2', dwarf_m_nograde: 'dwarf_m_nograde.glb?v=2',
    darkelf_m: 'darkelf_m.glb?v=5', darkelf_f: 'darkelf_f.glb?v=5', darkelf: 'darkelf_f.glb?v=5'
  };
  var ONCE = /^(Social_|Sit$|Stand$|PicItem|m_cast|g_atk|g_skill|slash|punch|roll|g_roll|hit_|block_hit|parry|death|skill_|staff_|boss_|Atk0|ShieldAtk|SpAtk|C_CastShort|C_CastMid|C_CastLong|C_Magic)/;      /* [ataque-padrao 23/11/2026] clipes nativos de 1 mao do Guardiao tocam uma vez */
  var BASICOS = { sweep: 1, thrust: 1, spin: 1, up: 1, down: 1, wedge: 1 };
  var COR_TIME = { A: '#6fb4ff', B: '#ff7b6b' };
  function r2(v){ return Math.round(v * 100) / 100; }
  function sessao(){ var k = 'isblade.sid', v = null; try { v = localStorage.getItem(k); if(!v){ v = 'p' + Math.random().toString(36).slice(2, 12); localStorage.setItem(k, v); } } catch(e){} N.sid = v || ('p' + Math.random().toString(36).slice(2, 12)); return N.sid; }
  function heroUrl(t){
    if(!t) return 'assets/personagens/' + HERO.fighter;
    if(HERO[t]) return 'assets/personagens/' + HERO[t];
    if(t.indexOf('.glb') >= 0) return t.startsWith('assets/') ? t : 'assets/personagens/' + t;
    return 'assets/personagens/' + (HERO[t] || (t + '.glb?v=2') || HERO.fighter);
  }
  var SRV_PADRAO = 'wss://play.isblade.tecx.pro/ws';                                              /* endereco do servidor de jogo quando o cliente roda em outro lugar (ex.: Vercel): 'wss://play.seudominio.com/ws'. Vazio = mesmo endereco da pagina */
  function urlServidor(){
    try {
      var q = location.search.match(/[?&]srv=([^&]*)/);                       /* ?srv=wss://host/ws  guarda o servidor para as proximas paginas (cidade -> arena recarrega a pagina); ?srv=off volta ao padrao */
      if(q){ var v = decodeURIComponent(q[1]); if(v === 'off' || v === '') localStorage.removeItem('isblade.srv'); else { localStorage.setItem('isblade.srv', v); return v; } }
      var s = localStorage.getItem('isblade.srv'); if(s) return s;
    } catch(e){}
    if(SRV_PADRAO && !/^(localhost|127\.0\.0\.1|192\.168\.)/.test(location.hostname)) return SRV_PADRAO;
    return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  }
  function send(o){ if(o && o.t === 'atk' && (ctrlPk || N.pkModo) && ABERTOS[N.mapa]) o.pk = 1; if(ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }
  /* [pk] PvP estilo L2 nos mapas abertos: atacar quem nao e PK so forcando (Ctrl segurado no PC ou o botao PK, que liga/desliga, no celular e no PC).
     Nome roxo = flag (bateu em alguem ha pouco), vermelho = PK (karma). O servidor decide tudo (server.js [pk]). */
  var ABERTOS = { curuma: 1, fortress: 1, pantano: 1, dion: 1 }, ctrlPk = false, pkBtn = null;
  N.pkModo = false; N.pkSt = 0; N.karma = 0;
  window.addEventListener('keydown', function(e){ if(e.key === 'Control') ctrlPk = true; });
  window.addEventListener('keyup', function(e){ if(e.key === 'Control') ctrlPk = false; });
  window.addEventListener('blur', function(){ ctrlPk = false; });
  function pkBotao(){
    var mostra = N.on && !!ABERTOS[N.mapa] && N.mapa !== 'dion';       /* Dion e cidade de paz: so duelo */
    if(!pkBtn && mostra){
      pkBtn = document.createElement('button'); pkBtn.type = 'button'; pkBtn.id = 'pkBtn';
      pkBtn.style.cssText = 'position:fixed;right:12px;bottom:92px;z-index:61;pointer-events:auto;font:800 12px system-ui,sans-serif;letter-spacing:.08em;padding:7px 12px;border-radius:6px;cursor:pointer';
      pkBtn.title = 'Ataque forçado em jogadores (no PC: segure Ctrl). Matar quem não reagiu deixa você PK.';
      pkBtn.addEventListener('click', function(e){ e.stopPropagation(); N.pkModo = !N.pkModo; pkBotao(); if(ctx && ctx.sysMsg) ctx.sysMsg(N.pkModo ? 'PK ligado: seus ataques acertam outros jogadores.' : 'PK desligado.'); });
      document.body.appendChild(pkBtn);
    }
    if(!pkBtn) return;
    pkBtn.style.display = mostra ? 'block' : 'none';
    pkBtn.textContent = N.pkModo ? 'PK ON' : 'PK';
    pkBtn.style.background = N.pkModo ? '#7a1010' : 'rgba(10,16,30,.8)'; pkBtn.style.color = N.pkModo ? '#fff' : '#ff8a8a'; pkBtn.style.border = '1px solid ' + (N.pkModo ? '#ff4d4d' : '#7a2a2a');
  }
  function angLerp(a, b, k){ var d = b - a; while(d > Math.PI) d -= 6.2832; while(d < -Math.PI) d += 6.2832; return a + d * k; }

  /* ---------- HUD de rede (canto da tela) ---------- */
  function hud(){
    hudEl = document.createElement('div'); hudEl.id = 'netHud';
    hudEl.style.cssText = 'position:fixed;right:12px;top:10px;z-index:60;pointer-events:none;font:600 12px system-ui,sans-serif;color:#cfe6ff;text-align:right;text-shadow:0 1px 3px #000;line-height:1.5';
    document.body.appendChild(hudEl);
  }
  function atualizaHud(){
    if(!hudEl) return;
    if(!N.on){ hudEl.textContent = N.tentando ? 'Conectando...' : ''; return; }
    var nome = N.mapa === 'pvp' ? 'Arena PvP' : (N.mapa === 'masmorra' ? 'Masmorra (instância sua)' : ({ curuma: 'Torre de Cruma', fortress: 'Fortaleza', pantano: 'Pântano Flamejante', dion: 'Dion' })[N.mapa] || 'Cidade'), t = N.eu && N.eu.team ? ' · Time ' + (N.eu.team === 'A' ? 'Azul' : 'Vermelho') : '';
    var duelo = N.duelo ? '<br><span style="color:#ffd166">Duelo com ' + N.duelo.nome + (N.duelo.seg > 0 ? ' em ' + Math.ceil(N.duelo.seg) + '...' : '  (H desiste)') + '</span>' : '';
    if(N.mapa === 'masmorra'){ hudEl.innerHTML = ''; return; } var ajuda = (N.mapa === 'cidade' || N.mapa === 'dion') && !N.duelo ? '<br><span style="opacity:.65">J desafia para duelo</span>' : '';
    var pk = N.pkSt === 2 ? '<br><span style="color:#ff3b3b">PK · karma ' + N.karma + '</span>' : (N.pkSt === 1 ? '<br><span style="color:#a77bff">Em combate PvP (nome roxo)</span>' : '');
    hudEl.innerHTML = nome + ' · canal ' + N.canal + ' · ' + (remotos.size + 1) + ' online' + t + duelo + ajuda + pk; pkBotao();
  }

  /* ---------- plaquinha: nome + barra de vida + badge de time ---------- */
  function desenhaPill(g, x, y, w, h, r, corBg1, corBg2, corBorda){
    g.save();
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y);
    g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r);
    g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
    var grad = g.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, corBg2);
    grad.addColorStop(1, corBg1);
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = corBorda;
    g.lineWidth = 2.2;
    g.stroke();
    g.restore();
  }

  function atualizaTeamRing(e){
    var tm = e.team || (e.nome && e.nome.indexOf('Azul_') === 0 ? 'A' : (e.nome && e.nome.indexOf('Verm_') === 0 ? 'B' : ''));
    var isBot1v1 = !tm && e.sid && e.sid.indexOf('bot_') === 0;

    if(!tm && !isBot1v1){
      if(e.teamRing){ e.grp.remove(e.teamRing); e.teamRing = null; }
      return;
    }

    var corHex = tm === 'A' ? 0x0ea5e9 : (tm === 'B' ? 0xef4444 : 0xf59e0b);
    if(!e.teamRing){
      var geo = new THREE.RingGeometry(0.70, 1.25, 32);
      geo.rotateX(-Math.PI / 2);
      var mat = new THREE.MeshBasicMaterial({ color: corHex, transparent: true, opacity: 0.90, side: THREE.DoubleSide, depthWrite: false });
      var msh = new THREE.Mesh(geo, mat);
      msh.position.y = 0.04;
      e.grp.add(msh);
      e.teamRing = msh;
    } else {
      if(e.teamRing.material.color.getHex() !== corHex){
        e.teamRing.material.color.setHex(corHex);
      }
    }
  }

  var euTeamRing = null;
  function atualizaEuTeamRing(){
    var tm = (N.eu && N.eu.team) || '';
    if(!tm){
      if(euTeamRing){ ctx.scene.remove(euTeamRing); euTeamRing = null; }
      return;
    }
    var corHex = tm === 'A' ? 0x38bdf8 : 0xff4d4d;
    if(!euTeamRing){
      var geo = new THREE.RingGeometry(0.85, 1.05, 32);
      geo.rotateX(-Math.PI / 2);
      var mat = new THREE.MeshBasicMaterial({ color: corHex, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false });
      euTeamRing = new THREE.Mesh(geo, mat);
      ctx.scene.add(euTeamRing);
    } else {
      if(euTeamRing.material.color.getHex() !== corHex){
        euTeamRing.material.color.setHex(corHex);
      }
    }
    var S = ctx.getS();
    if(euTeamRing) euTeamRing.position.set(S.px, (ctx.chaoRemoto ? ctx.chaoRemoto(S.px, S.pz) : 0) + 0.04, S.pz);
  }

  function desenhaTag(e){
    if(!e.tag) return;
    e.tag.sp.refaz(); e.hpDes = e.hp; atualizaTeamRing(e);
  }
  function pintaTag(e, g){
    var tm = e.team || '';
    if(!tm && e.nome){
      if(e.nome.indexOf('Azul_') === 0) tm = 'A';
      else if(e.nome.indexOf('Verm_') === 0) tm = 'B';
    }
    var isBot1v1 = !tm && e.sid && e.sid.indexOf('bot_') === 0;

    // 1. Badge Luminoso de Time no topo (Pill HD com contorno reforçado)
    if(tm === 'A'){
      desenhaPill(g, 136, 4, 240, 32, 16, '#082f49', '#0284c7', '#38bdf8');
      g.font = '900 16px system-ui,Arial,sans-serif';
      g.textAlign = 'center';
      g.lineWidth = 4;
      g.strokeStyle = '#021827';
      g.strokeText('🛡️ TIME AZUL', 256, 26);
      g.fillStyle = '#f0f9ff';
      g.fillText('🛡️ TIME AZUL', 256, 26);
    } else if(tm === 'B'){
      desenhaPill(g, 126, 4, 260, 32, 16, '#450a0a', '#dc2626', '#f87171');
      g.font = '900 16px system-ui,Arial,sans-serif';
      g.textAlign = 'center';
      g.lineWidth = 4;
      g.strokeStyle = '#230404';
      g.strokeText('⚔️ TIME VERMELHO', 256, 26);
      g.fillStyle = '#fef2f2';
      g.fillText('⚔️ TIME VERMELHO', 256, 26);
    } else if(isBot1v1){
      desenhaPill(g, 146, 4, 220, 30, 15, '#3b2505', '#d97706', '#fbbf24');
      g.font = '900 15px system-ui,Arial,sans-serif';
      g.textAlign = 'center';
      g.lineWidth = 3;
      g.strokeStyle = '#1e1002';
      g.strokeText('⚔️ DESAFIANTE [1v1]', 256, 25);
      g.fillStyle = '#fef3c7';
      g.fillText('⚔️ DESAFIANTE [1v1]', 256, 25);
    } else if(e.cla){
      desenhaPill(g, 206, 6, 100, 26, 13, '#1e1b4b', '#4338ca', '#818cf8');
      g.font = '800 14px system-ui,Arial,sans-serif';
      g.textAlign = 'center';
      g.fillStyle = '#c7d2fe';
      g.fillText('[' + e.cla + ']', 256, 24);
    }

    // 2. Nome + Nível Nítido (Linha do meio)
    var nmLimpo = e.nome ? e.nome.replace(/^(Azul_|Verm_)/, '') : 'Heroi';
    var textoNome = (e.cla && tm ? '[' + e.cla + '] ' : '') + 'Lv ' + (e.lv || 1) + '  ' + nmLimpo;
    var yNome = (tm || isBot1v1 || e.cla) ? 70 : 52;

    g.font = '800 29px system-ui,Arial,sans-serif';
    g.textAlign = 'center';
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(0,0,0,0.96)';
    g.lineJoin = 'round';
    g.strokeText(textoNome, 256, yNome);

    var corNome = e.morto ? '#94a3b8' : (noGrupo(e.id) ? '#4ade80' : (tm === 'A' ? '#7dd3fc' : (tm === 'B' ? '#fca5a5' : (isBot1v1 ? '#fbbf24' : (e.pk === 2 ? '#ef4444' : (e.pk === 1 ? '#c084fc' : (N.mapa === 'pvp' ? '#fdba74' : '#f8fafc')))))));
    g.fillStyle = corNome;
    g.fillText(textoNome, 256, yNome);

    // 3. Barra de HP Estilizada (Linha inferior)
    var yBar = (tm || isBot1v1 || e.cla) ? 92 : 74;
    var barW = 330, barH = 19, barX = 91;
    var k = Math.max(0, Math.min(1, (e.hp || 0) / (e.pmax || 100)));

    // Caixa de fundo
    desenhaPill(g, barX - 2, yBar - 2, barW + 4, barH + 4, 8, 'rgba(10,15,28,0.94)', 'rgba(15,23,42,0.98)', tm === 'A' ? '#0284c7' : (tm === 'B' ? '#dc2626' : (isBot1v1 ? '#d97706' : '#334155')));

    // Miolo de vida preenchido
    if(k > 0 && !e.morto){
      var curW = Math.max(6, (barW - 2) * k);
      g.save();
      g.beginPath();
      var rB = 6;
      g.moveTo(barX + rB, yBar);
      g.lineTo(barX + curW - rB, yBar);
      g.quadraticCurveTo(barX + curW, yBar, barX + curW, yBar + rB);
      g.lineTo(barX + curW, yBar + barH - rB);
      g.quadraticCurveTo(barX + curW, yBar + barH, barX + curW - rB, yBar + barH);
      g.lineTo(barX + rB, yBar + barH);
      g.quadraticCurveTo(barX, yBar + barH, barX, yBar + barH - rB);
      g.lineTo(barX, yBar + rB);
      g.quadraticCurveTo(barX, yBar, barX + rB, yBar);
      g.closePath();

      var gradHp = g.createLinearGradient(barX, yBar, barX, yBar + barH);
      if(tm === 'A'){
        gradHp.addColorStop(0, '#38bdf8');
        gradHp.addColorStop(1, '#0284c7');
      } else if(tm === 'B'){
        gradHp.addColorStop(0, '#f87171');
        gradHp.addColorStop(1, '#dc2626');
      } else if(isBot1v1){
        gradHp.addColorStop(0, '#fde047');
        gradHp.addColorStop(1, '#ca8a04');
      } else {
        if(k > 0.5){ gradHp.addColorStop(0, '#4ade80'); gradHp.addColorStop(1, '#16a34a'); }
        else if(k > 0.25){ gradHp.addColorStop(0, '#facc15'); gradHp.addColorStop(1, '#ca8a04'); }
        else { gradHp.addColorStop(0, '#f87171'); gradHp.addColorStop(1, '#dc2626'); }
      }
      g.fillStyle = gradHp;
      g.fill();

      // Linha de brilho superior (gloss)
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(barX + 2, yBar + 1, curW - 4, 3);
      g.restore();
    }

    // Texto de HP centralizado sobre a barra
    g.font = '700 12px system-ui,Arial,sans-serif';
    g.textAlign = 'center';
    var hpTxt = Math.max(0, Math.round(e.hp || 0)) + ' / ' + (e.pmax || 100);
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(0,0,0,0.95)';
    g.strokeText(hpTxt, 256, yBar + 13);
    g.fillStyle = '#ffffff';
    g.fillText(hpTxt, 256, yBar + 13);

  }
  /* coroa dourada em cima do lider do grupo (sprite desenhado em canvas) */
  var coroaTex = null, coroaEu = null;
  function coroaMat(){
    if(!coroaTex){
      var cv = document.createElement('canvas'); cv.width = 128; cv.height = 96; var g = cv.getContext('2d');
      g.fillStyle = '#f5c451'; g.strokeStyle = '#7a5410'; g.lineWidth = 5; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(14, 78); g.lineTo(8, 24); g.lineTo(38, 50); g.lineTo(64, 12); g.lineTo(90, 50); g.lineTo(120, 24); g.lineTo(114, 78); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#ffe9a6'; g.fillRect(18, 66, 92, 10);
      [[8, 24], [64, 12], [120, 24]].forEach(function(p){ g.beginPath(); g.arc(p[0], p[1], 7, 0, 6.2832); g.fillStyle = '#fff3c4'; g.fill(); g.stroke(); });
      g.fillStyle = '#e0453a'; g.beginPath(); g.arc(64, 58, 6, 0, 6.2832); g.fill();
      coroaTex = new THREE.CanvasTexture(cv);
    }
    return new THREE.SpriteMaterial({ map: coroaTex, transparent: true, depthTest: false, depthWrite: false });
  }
  function novaCoroa(){ var sp = new THREE.Sprite(coroaMat()); sp.scale.set(.85, .64, 1); sp.renderOrder = 1000; sp.visible = false; return sp; }
  function atualizaCoroas(){
    var g = N.grupo, ativo = !!(N.on && g && g.m && g.m.length > 1);
    remotos.forEach(function(e){
      if(!e.coroa){ e.coroa = novaCoroa(); e.coroa.position.y = 3.72; e.grp.add(e.coroa); }
      e.coroa.visible = ativo && g.lider === e.sid && !e.morto;
    });
    if(!coroaEu){ coroaEu = novaCoroa(); ctx.scene.add(coroaEu); }
    var S = ctx.getS(); coroaEu.visible = ativo && g.lider === N.sid && !S.pdead; if(coroaEu.visible) coroaEu.position.set(S.px, 2.75, S.pz);
  }
  /* o lider entrou na dungeon: leva este membro JUNTO, na hora (uma vez por dungeon; a mensagem pode chegar 2x: direta e pelo estado do grupo) */
  function puxar(key, id, canal){
    if(!key || !ctx.irDg) return; if(N.mapa === 'masmorra' && canal && N.canal === canal) return;
    var ult = ''; try { ult = localStorage.getItem('isblade.dgid.' + N.sid) || ''; } catch(e){} if(ult === String(id)) return;
    try { localStorage.setItem('isblade.dgid.' + N.sid, String(id)); } catch(e){}
    ctx.banner('O LIDER ENTROU NA DUNGEON', 'Voce esta sendo levado junto...', '#7fe08a'); ctx.irDg(key);
  }
  N._remotos = remotos;      /* so para depuracao/testes */
  N.hostil = function(e){ return !!e && !(e.team && N.eu && N.eu.team === e.team) && !noGrupo(e.id); };      /* [vis-remota] so inimigo ganha marca de aviso no chao */
  function noGrupo(id){ return !!(N.grupo && N.grupo.m && N.grupo.m.some(function(m){ return m.id === id; })); }
  function criaTag(e){
    /* [nomes-nitidos 29/12] desenhado na resolucao da tela (js/nomes_tela.js); antes era placa 3D */
    var toque = !!(window.QUAL && QUAL.touch), sp = window.NomesTela.cria(THREE, { w: 512, h: 144, mundo: 3.8, min: 200, max: toque ? 230 : 330, longe: 70, prio: 1, pinta: function(g){ pintaTag(e, g); } });
    sp.larg = 340; sp.position.y = 2.78; e.grp.add(sp); e.tag = { sp: sp }; desenhaTag(e);
  }

  /* ---------- jogadores remotos ---------- */
  function aplicaArma(e){
    var r = e.rig; if(!r) return; var a = e.arma;
    if(r.swd2h) r.swd2h.visible = a === 'sword' || /^(l2fighter|humanfighter|elvenfighter|darkfighter|warrior|rogue|gladiator|warlord|treasurehunter|hawkeye|duelist|dreadnought|adventurer|sagittarius|elvenscout|swordsinger|plainswalker|silverranger|swordmuse|windrider|moonlightsentinel|assassin|bladedancer|abysswalker|phantomranger|spectraldancer|ghosthunter|ghostsentinel)$/.test(a); if(r.swd1h) r.swd1h.visible = false; if(r.shd) r.shd.visible = a === 'shield' || /^(paladin|darkavenger|templeknight|shillienknight|knight|elfknight|palusknight|phoenixknight|hellknight|evastemplar|shillientemplar)$/.test(a); if(r.stf) r.stf.visible = /^(staff|book|elemental|spellsinger|spellhowler|bishop|l2mystic|humanmystic|elvenmystic|darkmystic|humanwizard|cleric|elvenwizard|darkwizard|necromancer|warlock|prophet|archmage|soultaker|arcanalord|cardinal|hierophant|elvenoracle|elementalsummoner|elvenelder|mysticmuse|elementalmaster|evassaint|shillienoracle|phantomsummoner|shillienelder|stormscreamer|spectralmaster|shilliensaint)$/.test(a); if(ctx.livroRemoto) ctx.livroRemoto(r, false);      /* [clerigo] Healer usa cajado (L2), sem livro */
    if(ctx.armaRemota) ctx.armaRemota(r, e.wb || '');      /* [graus] modelo da arma pelo grau */
  }
  function addRemoto(p){
    if(remotos.has(p.id)) return;
    var e = { id: p.id, sid: p.sid || '', lv: p.lv || 1, nome: p.nome, cla: p.cla || '', wb: p.wb || '', raca: p.raca, cls: p.cls, arma: p.arma, team: p.team || '', hp: p.hp, pmax: p.pmax, x: p.x, z: p.z, f: p.f, tx: p.x, tz: p.z, tf: p.f, a: 'idle', ts: 1, g: 0, morto: false, grp: new THREE.Group(), rig: null, tag: null, curA: '', vis: true, dentro: true, hpDes: -1 };
    var initY = ctx.chaoRemoto ? ctx.chaoRemoto(p.x, p.z) : (typeof p.y === 'number' && ctx.alturaRemota ? ctx.alturaRemota(p.y) : 0);
    e.grp.position.set(p.x, initY, p.z); e.gy = initY; e.grp.rotation.y = p.f; ctx.scene.add(e.grp); remotos.set(p.id, e); e.en = p.en | 0; brilho(e);
    ctx.loadL2(heroUrl(p.raca), function(r){
      if(!remotos.has(e.id)){ return; }
      e.rig = r; e.grp.add(r.root); r.drv = { mixer: new THREE.AnimationMixer(r.root), actions: {}, cur: null, curName: '', hold: 0 }; r.tipo = e.raca; ctx.anexar(r, THREE);
      aplicaArma(e); criaTag(e); tocar(e, e.morto ? 'death' : 'idle');
    });
  }
  function brilho(e){ if(window.Brilho) Brilho.aplica('r' + e.id, function(){ return e.rig; }, e.en | 0); }      /* arma encantada +4: brilha para todos */
  function removeRemoto(id){
    var e = remotos.get(id); if(!e) return; ctx.scene.remove(e.grp); if(window.Brilho) Brilho.tira('r' + id);
    if(e.teamRing){ e.grp.remove(e.teamRing); if(e.teamRing.geometry) e.teamRing.geometry.dispose(); if(e.teamRing.material) e.teamRing.material.dispose(); e.teamRing = null; }
    if(e.tag) e.tag.sp.apaga();
    /* [l2-cache] geometrias e texturas do modelo sao COMPARTILHADAS (js/l2_cache.js): so os materiais copiados deste jogador sao descartados */
    e.grp.traverse(function(o){ if(o.isMesh && o.material && o !== (e.tag && e.tag.sp)){ (Array.isArray(o.material) ? o.material : [o.material]).forEach(function(m){ try{ m.dispose(); }catch(_){} }); } });
    if(e.cj) ConjuraL2.fimRemoto(e.cj);
    remotos.delete(id);
  }
  /* [conjuracao-l2 23/12/2026] outro jogador (ou bot) conjurando: o corpo dele segue a mesma linha de tempo do nosso (js/conjura_l2.js); os quadros C_* que ainda chegam pelo snapshot depois do fim sao ignorados */
  function conjRemota(e, m){
    fimConjR(e); var sk = ctx.skDe && ctx.skDe(m.ar, m.i | 0), S = ctx.getS(); if(!sk || !window.ConjuraL2 || !e.rig || !e.vis || Math.hypot(e.x - S.px, e.z - S.pz) > 80) return; e.tf = m.f;
    e.cj = ConjuraL2.remoto(sk, { T: +m.d, rig: e.rig, toca: ctx.playClip, voz: window.Voz && Voz.MAPA[e.raca], pernas: function(){ return ctx.clipeMago ? ctx.clipeMago(e.rig, 'run') : ''; },
      volume: function(){ var P = ctx.getS(); return Math.max(0, 1 / (1 + Math.hypot(e.x - P.px, e.z - P.pz) / 9) - .1); },
      corpo: function(){ var vx = (e.tx - e.x) * 11, vz = (e.tz - e.z) * 11; return { x: e.x, y: e.gy || 0, z: e.z, f: e.f, vx: vx, vz: vz, anda: Math.hypot(vx, vz) > 1.5 }; } });
    if(e.cj && e.cj.an.conj && e.cj.an.conj.velho) e.cjVelho = true; else e.cjVelho = false;
    if(e.cj) e.cjT = performance.now() + e.cj.an.hitT * 1000;
  }
  function fimConjR(e){ if(!e.cj) return; ConjuraL2.fimRemoto(e.cj); if(!e.cjVelho) e.curA = ''; e.cjFim = performance.now(); }
  function tocar(e, nome){
    if(/^C_/.test(nome) && performance.now() - (e.cjFim || -9e9) < 900) nome = e.loco || 'idle'; else if(/^L_/.test(nome)) e.loco = nome;
    var r = e.rig; if(!r || !r.drv || !r.clips) return; var c = nome, vel = e.ts || 1;
    /* [pose-remota] o bot (e quem manda o nome da pose) usa w_n0/g_s1/c_s2...: converte para o clipe real do modelo, com a velocidade da pose; sem isso a skill do outro ficava parada */
    if(!r.clips[c] && ctx.clipDaPose && /^[wgmc]_[sn]?\d|^dash$/.test(c)){ var q = ctx.clipDaPose(c, e); if(q && r.clips[q.c]){ c = q.c; vel = q.sp || vel; } }
    if(!r.clips[c] && /^[wgmc]_[sn]?\d|^dash$/.test(c)) c = r.clips.slash2 ? 'slash2' : (r.clips.slash1 ? 'slash1' : c);      /* conjurador sem clipe de cast na raca: golpe generico (melhor que ficar parado) */
    if(!r.clips[c] && !r._social && /^(Social_|Sit|Stand$|PicItem)/.test(c) && ctx.social){ r._social = 1; ctx.social(r); }      /* [acoes] baixa as sociais da raca; no quadro seguinte ja toca */
    if(!r.clips[c]) c = /^g_/.test(c) ? (/atk|skill/.test(c) ? 'slash1' : 'idle') : 'idle'; if(!r.clips[c]) return;
    if(e.curA === c && !(e.curP !== nome && ONCE.test(c))) return; e.curA = c; e.curP = nome; ctx.playClip(r, c, { once: ONCE.test(c), speed: vel, fade: .12, hold: ONCE.test(c) ? 0 : 0 });
  }
  function atualizaRemotos(dt){
    tVis -= dt; var recalc = tVis <= 0; if(recalc) tVis = .4; var S = ctx.getS(), lista = null;
    if(recalc){ lista = []; remotos.forEach(function(e){ lista.push({ e: e, d: Math.hypot(e.x - S.px, e.z - S.pz) }); }); lista.sort(function(a, b){ return a.d - b.d; }); lista.forEach(function(o, i){ o.e.vis = i < MAXV && o.e.dentro; o.e.grp.visible = o.e.vis; }); }
    remotos.forEach(function(e){
      var k = Math.min(1, dt * 11); e.x += (e.tx - e.x) * k; e.z += (e.tz - e.z) * k; e.f = angLerp(e.f, e.tf, Math.min(1, dt * 12)); e.grp.position.x = e.x; e.grp.position.z = e.z; e.grp.rotation.y = e.f;
      if(ctx.alturaRemota || ctx.chaoRemoto){
        var yy;
        if(ctx.chaoRemoto && ((e.sid && e.sid.indexOf('bot_') === 0) || e.ty === null || e.ty === undefined || e.ty === 0)){
          yy = ctx.chaoRemoto(e.x, e.z);
        } else if(typeof e.ty === 'number' && ctx.alturaRemota){
          yy = ctx.alturaRemota(e.ty);
        } else if(ctx.chaoRemoto){
          yy = ctx.chaoRemoto(e.x, e.z);
        } else if(typeof e.ty === 'number'){
          yy = e.ty;
        } else {
          yy = 0;
        }
        e.gy = (e.gy === undefined || Math.abs(yy - e.gy) > 6) ? yy : e.gy + (yy - e.gy) * k;
        e.grp.position.y = e.gy;
      }      /* [mapas-multi] relevo: altura que o outro mandou ou snap no chão */
      if(!e.vis || !e.rig) return;
      if(e.hp !== e.hpDes) desenhaTag(e);
      var cjV = false; if(e.cj){ if(e.morto) fimConjR(e); cjV = ConjuraL2.tickRemoto(e.cj, dt) && !e.cjVelho; if(!cjV && !e.cjVelho && !e.cj.saiu){ e.cj.saiu = true; e.curA = ''; e.cjFim = performance.now(); } if(!cjV && !e.cj.pn.act && (e.cj.morto || e.cj.an.hit)) e.cj = null; }
      if(!cjV) tocar(e, e.morto ? 'death' : e.a); if(!cjV && e.rig.drv.cur && e.rig.drv.cur.timeScale !== (e.ts || 1)) e.rig.drv.cur.timeScale = e.ts || 1;
      e.rig.drv.mixer.update(dt); ctx.ajusteRemoto(e.rig, e.arma, e.morto ? 'idle' : e.a, e.raca, dt);
    });
    atualizaEuTeamRing();
  }
  function maisProximo(maxD){
    var S = ctx.getS(), best = null, bd = maxD;
    remotos.forEach(function(e){ var d = Math.hypot(e.x - S.px, e.z - S.pz); if(d < bd && !e.morto){ bd = d; best = e; } });
    return best;
  }

  /* ---------- mensagens do servidor ---------- */
  function msg(m){
    var e; if(m.t !== 's'){ N.hist.push(m.t + ' ' + JSON.stringify(m).slice(0, 90)); if(N.hist.length > 60) N.hist.shift(); }
    if(m.alc && window.AlcanceL2) AlcanceL2.cfg(m.alc);      /* [alcance-l2] regulagem do painel: vem na entrada e quando muda */
    if(m.re !== undefined) window.RE_S = !!m.re;      /* [re-no-s] chave do painel: vem na entrada e quando muda */
    if(m.t === 'w'){ if(!N.fxItem) N.fxItem = setInterval(function(){ if(window.L2FX && L2FX.carregado && L2FX.carregado('it_healing_potion_ta')) clearInterval(N.fxItem); }, 2500);      /* baixa o efeito da pocao antes do 1o uso */
      N.adm = !!m.adm;      /* [trava-admin] o servidor diz se esta conta e' super admin (F10/F8/B so abrem para ela; o servidor tambem recusa os comandos) */
      N.on = true; N.tentando = false; if(perdido){ perdido = false; tentativas = 0; avisoNet(false); } N.id = m.id; if(m.sid) N.sid = m.sid; if(m.prog && ctx.prog) ctx.prog(m.prog, true); N.grupo = m.grp || null; N.eu = m.eu; N.canal = m.canal; N.mapa = m.mapa; N.duelo = null; jaAvisou = false;
      if(ctx.chaoLimpa) ctx.chaoLimpa(); m.jog.forEach(addRemoto); ctx.onEntrou(m); atualizaHud(); ctx.sysMsg((m.mapa === 'pvp' ? 'Arena PvP' : 'Cidade') + ' - canal ' + m.canal + (m.eu.team ? ' - Time ' + (m.eu.team === 'A' ? 'Azul' : 'Vermelho') : ''));
    } else if(m.t === 's'){
      var vistos = {}; m.p.forEach(function(p){
        e = remotos.get(p[0]); if(!e) return; vistos[p[0]] = 1; e.dentro = true; e.tx = p[1]; e.tz = p[2]; e.tf = p[3]; e.a = p[4]; e.hp = p[5]; e.g = p[6]; var morreu = !!p[7]; e.ts = p[8] || 1; e.ty = p[9]; if((p[10] | 0) !== (e.pk | 0)){ e.pk = p[10] | 0; if(e.tag) desenhaTag(e); }
        if(morreu !== e.morto){ e.morto = morreu; e.curA = ''; if(e.tag) desenhaTag(e); }
      });
      remotos.forEach(function(r, id){ if(!vistos[id]){ r.dentro = false; r.grp.visible = false; } });
    } else if(m.t === 'erro' && m.k === 'outro'){ outroLogin();
    } else if(m.t === 'erro' && !N.voltando && (m.m === 'Personagem invalido.' || (m.m === 'Entre na conta.' && localStorage.getItem('isblade.conta_token'))) && !/[?&]dev=1/.test(location.search)){      /* [29/12/2026] personagem que o servidor nao conhece (servidor zerado, apagado em outro aparelho) ou conta vencida: volta para a selecao em vez de seguir sozinho, sem mobs e com itens de mentira */
      N.voltando = true; desligado = true; perdido = false; if(bannerEl) bannerEl.style.opacity = '0'; ctx.banner(m.m === 'Entre na conta.' ? 'ENTRE NA CONTA DE NOVO' : 'PERSONAGEM NÃO EXISTE MAIS', 'Voltando para a seleção de personagens...', '#ff6b6b'); try { Conta.puxar(); } catch(_){} setTimeout(function(){ location.replace('selecao.html'); }, 2500);
    } else if(m.t === 'erro'){ desligado = true; ctx.banner('SEM ACESSO', m.m || 'Conexao recusada', '#ff6b6b'); ctx.sysMsg(m.m || 'Conexao recusada');
    } else if(m.t === 'dgs'){ if(ctx.dgs) ctx.dgs(m);      /* [dg-servidor] ondas da DG da Torre vindas do servidor */

    } else if(m.t === 'dg'){ if(ctx.dg) ctx.dg(m);
    } else if(m.t === 'dgconvite'){ puxar(m.key, m.id);
    } else if(m.t === 'recanal'){ if(N.mapa === 'masmorra') N.entrar('masmorra', 0);
    } else if(m.t === 'mp'){ if(ctx.mp) ctx.mp(m);      /* [fase5] MP do L2 (o servidor gasta e regenera) */
    } else if(m.t === 'mdan'){ if(ctx.mdan) ctx.mdan(m);      /* [fase5] dano que o servidor calculou no mob (numero na tela) */
    } else if(m.t === 'prog'){ if(ctx.prog) ctx.prog(m);
    } else if(m.t === 'ssfx'){ if(ctx.ssFx) ctx.ssFx(m);      /* [soulshot-grau] brilho do tiro dos outros: na mao e no alvo */
    } else if(m.t === 'proj'){ if(ctx.projRemoto) ctx.projRemoto(m);
    } else if(m.t === 'atk'){ e = remotos.get(m.id); if(e && !e.morto){ if(m.k === 's' && ctx.fxSkill) ctx.fxSkill(e, m.v, m.f, m); else if(m.k === 'b' && ctx.fxBasico) ctx.fxBasico(e, m.v, m.f, m); }
    } else if(m.t === 'conj'){ e = remotos.get(m.id); if(e && !e.morto) conjRemota(e, m);      /* [conjuracao-l2] */
    } else if(m.t === 'conjfim'){ if(m.id === N.id){ if(ctx.conjQuebra) ctx.conjQuebra(); } else { e = remotos.get(m.id); if(e){ fimConjR(e); e.cjT = 0; } }
    } else if(m.t === 'j'){ addRemoto(m.p); atualizaHud();
    } else if(m.t === 'l'){ removeRemoto(m.id); atualizaHud();
    } else if(m.t === 'cc'){ if(ctx.cc) ctx.cc(m);      /* paralisia / zona de espinhos (servidor) */
    } else if(m.t === 'dreno'){ if(ctx.dreno) ctx.dreno(m);      /* vida roubada: sai do alvo e volta para quem lancou */
    } else if(m.t === 'poca' || m.t === 'pocaf'){ if(window.VenenoL2){ if(m.t === 'poca') VenenoL2.poca(m); else VenenoL2.fim(m.id); }      /* [area-veneno] area envenenada no chao */
    } else if(m.t === 'hit' && m.dot){      /* dano continuo: numero pequeno a cada batida, sem tranco */
      if(m.v === N.id){ ctx.meHit(m.d, m.hp / (N.eu.pmax || 100), false, true); if(m.cp !== undefined && ctx.mp) ctx.mp({ cp: m.cp, cpm: m.cpm }); } else { e = remotos.get(m.v); if(e){ e.hp = m.hp; if(window.DanoTela && ctx.camera) DanoTela.num(m.d, { x: e.x, y: 1.9, z: e.z, seg: e }, 'v', 'dj' + m.v, '', ctx.camera()); } }
      if(m.fx && window.VenenoL2) VenenoL2.noJogador(m.v, m.fx);
    } else if(m.t === 'hit'){
      if(m.p && ctx.projFim) ctx.projFim(m.p);
      var ratio = 0;
      if(m.v === N.id){ ctx.meHit(m.d, m.hp / (N.eu.pmax || 100), !!m.b, false, !!m.esq); if(m.cp !== undefined && ctx.mp) ctx.mp({ cp: m.cp, cpm: m.cpm }); }      /* [fase5] CP do L2: golpe de jogador tira o CP primeiro */
      else { e = remotos.get(m.v); if(e){ if(ctx.hitFx) ctx.hitFx(e.x, e.z); e.hp = m.hp; if(window.DanoTela && ctx.camera) DanoTela.num(m.d, { x: e.x, y: 2.8, z: e.z, seg: e }, m.c ? 'c' : 'n', 'j' + m.v, m.esq ? 'Evaded' : m.b ? 'Blocked' : '', ctx.camera()); else ctx.floatText((m.b ? 'BLOQ ' : '') + '-' + m.d, m.b ? '#8bc1ff' : '#ffd166', m.b ? 16 : 22, { x: e.x, z: e.z, y: 2.6 });      /* [dano-tela] dano em outro jogador */ } if(m.a === N.id) ctx.iHit(m.d); }
    } else if(m.t === 'die'){
      if(m.v === N.id) ctx.sysMsg(m.na + ' derrotou voce'); else { e = remotos.get(m.v); if(e){ e.morto = true; e.curA = ''; if(e.tag) desenhaTag(e); } ctx.sysMsg(m.na + ' derrotou ' + m.nv); }
    } else if(m.t === 'resp'){
      if(m.id === N.id){ if(window.MorteL2) MorteL2.cancela(); ctx.meResp(m.x, m.z, m.hp / (m.pm || N.eu.pmax || 100), !!m.keep, m.y, !!m.tp); }
      else { e = remotos.get(m.id); if(e){ e.morto = false; e.hp = m.hp; e.curA = ''; if(!m.keep){ e.x = e.tx = m.x; e.z = e.tz = m.z; } if(e.tag) desenhaTag(e); } }
    } else if(m.t === 'resreq'){      /* [morte-l2 25/12] alguem quer me ressuscitar: a pergunta nativa do L2 */
      if(window.MorteL2) MorteL2.pergunta(m.n || '', function(v){ send({ t: 'resresp', ok: v }); }); else send({ t: 'resresp', ok: 1 });
    } else if(m.t === 'duelreq'){
      pedDuelo = { de: m.de, nome: m.nome, ate: Date.now() + 15000 }; pedido = pedDuelo; ctx.banner('DESAFIO DE DUELO', m.nome + ' desafia voce', '#ffd166'); desenhaPed();
    } else if(m.t === 'duelsent'){ ctx.sysMsg('Desafio enviado para ' + m.nome + '...');
    } else if(m.t === 'ms'){ if(ctx.ms) ctx.ms(m.m);                   /* [mobs-servidor] mobs do mapa aberto */
    } else if(m.t === 'mfxr'){ if(ctx.mfxr) ctx.mfxr(m);      /* [puxao] resultado do efeito (puxou / resistiu / imune) */
    } else if(m.t === 'mdmg'){ if(ctx.mdmg) ctx.mdmg(m);
    } else if(m.t === 'mtiro'){ if(ctx.mtiro) ctx.mtiro(m);
    } else if(m.t === 'mhab'){ if(ctx.mhab) ctx.mhab(m);              /* [skills-mob] habilidade nativa do mob: conjura, marca no chao, cancela */
    } else if(m.t === 'mtele'){ if(ctx.mtele) ctx.mtele(m);            /* [chefes-marcados] marcas no chao dos golpes do chefe */
    } else if(m.t === 'cla'){ N.cla = m.cla; N.claCfg = { nv: m.nv, adena: m.adena, max: m.max }; if(menuAberto) renderMenu(); if(window.ClaUI) ClaUI.atualiza();      /* [cla] */
    } else if(m.t === 'clatag'){ e = remotos.get(m.id); if(e){ e.cla = m.cla || ''; if(e.tag) desenhaTag(e); }
    } else if(m.t === 'clareq'){ pedCla = { de: m.de, nome: m.nome, cla: m.cla, alianca: m.alianca ? 1 : 0, ate: Date.now() + 20000 }; ctx.banner(m.alianca ? 'CONVITE DE ALIANÇA' : 'CONVITE DE CLÃ', m.nome + ' convida você para ' + m.cla, '#ffd166'); desenhaPed();
    } else if(m.t === 'morinfo'){ if(window.Moradores) Moradores.info(m.l);      /* [moradores] */
    } else if(m.t === 'mor'){ if(window.Moradores) Moradores.snap(m.m);
    } else if(m.t === 'mfala'){ if(window.Moradores) Moradores.fala(m.n, m.m);
    } else if(m.t === 'mresp'){ if(window.Moradores) Moradores.resposta(m.n, m.m);
    } else if(m.t === 'pkst'){                                          /* [pk] meu estado: 0 normal, 1 flag (roxo), 2 PK (karma) */
      var antes = N.pkSt; N.pkSt = m.st | 0; N.karma = m.karma | 0;
      if(N.pkSt === 1 && antes === 0) ctx.sysMsg('Você atacou um jogador: nome roxo por 30 s (outros podem atacar você).');
      if(N.pkSt === 2 && antes !== 2) ctx.banner('VOCÊ É PK', 'Nome vermelho. Se morrer, pode perder um item. Mate monstros para limpar o karma.', '#ff3b3b');
    } else if(m.t === 'pkmsg'){ try { if(window.Chat) Chat.sistema(m.m); else ctx.sysMsg(m.m); } catch(e){}
    } else if(m.t === 'anuncio'){                                       /* [anuncio] aviso do servidor: banner na hora; ao trocar de mapa so no chat (uma vez por sessao) */
      var ja = ''; try { ja = sessionStorage.getItem('isblade.anuncio') || ''; } catch(e){}
      if(m.novo || ja !== m.txt){ ctx.banner(m.prime ? 'PRIME DE DION' : 'AVISO DO SERVIDOR', m.txt, '#f5c451'); if(m.som && window.PrimeUI) PrimeUI.som(m.som); try { sessionStorage.setItem('isblade.anuncio', m.txt); } catch(e){} }
      try { if(window.Chat) Chat.sistema((m.prime ? '[Prime] ' : '[Servidor] ') + m.txt); else ctx.sysMsg(m.txt); } catch(e){}
    } else if(m.t === 'duelrecusou'){ ctx.sysMsg(m.nome + ' recusou o duelo');
    } else if(m.t === 'duelstart'){
      if(m.a === N.id || m.b === N.id){ N.duelo = { nome: m.a === N.id ? m.nb : m.na, seg: m.seg, ini: Date.now() + m.seg * 1000 }; ctx.banner('DUELO', 'contra ' + N.duelo.nome, '#ffd166'); ctx.sysMsg('Duelo contra ' + N.duelo.nome + ' - comeca em ' + m.seg + ' s'); }
      else ctx.sysMsg('Duelo: ' + m.na + ' x ' + m.nb);
    } else if(m.t === 'duelend'){
      if(N.duelo && (m.v === N.id || m.l === N.id)){ ctx.banner(m.v === N.id ? 'VITORIA!' : 'DERROTA', m.v === N.id ? 'Voce venceu ' + m.nl : m.nv + ' venceu o duelo', m.v === N.id ? '#f5c451' : '#ff4d6d'); N.duelo = null; }
      else ctx.sysMsg((m.nv || '?') + ' venceu o duelo contra ' + m.nl);
    } else if(m.t === 'preq'){ pedGrupo = { de: m.de, nome: m.nome, ate: Date.now() + 20000 }; ctx.banner('CONVITE DE GRUPO', m.nome + ' convida você', '#7fd2ff'); desenhaPed();
    } else if(m.t === 'psent'){ ctx.sysMsg('Convite de grupo enviado para ' + m.nome);
    } else if(m.t === 'prec'){ ctx.sysMsg(m.nome + ' recusou o convite de grupo');
    } else if(m.t === 'party'){ var tinha = N.grupo; N.grupo = m; if(m.dg && m.lider !== N.sid) puxar(m.dg.key, m.dg.id, m.dg.canal); if(!tinha) ctx.sysMsg('Você entrou no grupo (' + m.m.length + ' membros)'); renderParty(); renderMenu();
    } else if(m.t === 'partyfim'){ N.grupo = null; ctx.sysMsg(m.m === 'expulso' ? 'Você foi expulso do grupo' : (m.m === 'dissolvido' ? 'O grupo foi desfeito' : 'Você saiu do grupo')); renderParty(); renderMenu();
    } else if(m.t === 'inv'){ if(ctx.inv) ctx.inv(m);
    } else if(m.t === 'gkok'){ if(window.__gkOk) window.__gkOk(m.dest); }
    else if(m.t === 'drop'){ if(ctx.drop) ctx.drop(m); }
    else if(m.t === 'chao' || m.t === 'chaosai' || m.t === 'chaonao'){ if(ctx.chaoSrv) ctx.chaoSrv(m); }      /* [chao 29/12/2026] itens no chao */
    else if(m.t === 'sahp' || m.t === 'saok' || m.t === 'cristal' || m.t === 'scuso'){ if(ctx.sa) ctx.sa(m); }      /* [sa 26/12/2026] SA da arma e Soul Crystal */
    else if(m.t === 'prime'){ if(window.PrimeUI) PrimeUI.msg(m); }      /* [prime] */
    else if(m.t === 'primebau'){ if(window.PrimeUI) PrimeUI.bau(m, ctx); }
    else if(m.t === 'siege'){ if(window.SiegeUI) SiegeUI.msg(m); }
    else if(m.t === 'novato'){ if(N._novato) N._novato(m.m || ''); }      /* [01/01/2027] Newbie Guide: recusa (nivel) */
    else if(m.t === 'trono' || m.t === 'selo'){ if(window.TronoUI) TronoUI.msg(m, N); }      /* [siege etapa 4] */
    else if(m.t === 'canalsiege'){ if(N.mapa === 'cidade' && N.canal !== 1) N.entrar('cidade', 1); }
    else if(m.t === 'obras'){ if(ctx.obras) ctx.obras(m.l || []); }      /* [siege etapa 2] portoes e torres de pe */
    else if(m.t === 'claerro'){ if(window.ClaUI) ClaUI.erro(m.m); }
    else if(m.t === 'usafx'){ e = m.id === N.id ? null : remotos.get(m.id); if(ctx.usaFx && (e ? e.vis : m.id === N.id)) ctx.usaFx(m.fx, e && e.grp); }      /* efeito nativo do item em quem usou */
    else if(m.t === 'usou'){ if(ctx.usou) ctx.usou(m); }
    else if(m.t === 'enc'){ if(ctx.enc) ctx.enc(m); }
    else if(m.t === 'arm'){ if(ctx.arm) ctx.arm(m); }
    else if(m.t === 'ss'){ if(ctx.ss) ctx.ss(m); }
    else if(m.t === 'cargas'){ if(ctx.cargas) ctx.cargas(m); }      /* [humanos 04/12] cargas da espada (Sonic Focus) */
    else if(m.t === 'skfalha'){ if(ctx.skfalha) ctx.skfalha(m); }
    else if(m.t === 'pets'){ if(ctx.pets) ctx.pets(m); }      /* [pets 05/12/2026] servitors e cubics em volta */
    else if(m.t === 'pet'){ if(ctx.pet) ctx.pet(m); }
    else if(m.t === 'cubo'){ if(ctx.cubo) ctx.cubo(m); }
    else if(m.t === 'bfim'){ if(ctx.bfim) ctx.bfim(m); }      /* [buffs 05/12] Invocation saiu ao levar dano */
    else if(m.t === 'hpc' || m.t === 'refl'){ if(ctx.hpc) ctx.hpc(m); }      /* [05/12/2026] custo de vida da skill / dano devolvido */
    else if(m.t === 'en'){ e = remotos.get(m.v); if(e){ e.en = m.en | 0; brilho(e); } }
    else if(m.t === 'wb'){ e = remotos.get(m.v); if(e){ e.wb = m.b || ''; aplicaArma(e); } }
    else if(m.t === 'sup'){ if(ctx.suporte) ctx.suporte(m); }      /* [clerigo] escudo / purificacao / prece */
    else if(m.t === 'cura' && m.dr){ e = remotos.get(m.v); if(e){ e.hp = m.hp; if(e.tag) desenhaTag(e); } }      /* vida roubada que chegou: so a barra (o efeito e o dreno) */
    else if(m.t === 'cura'){ if(m.v === N.id){ if(ctx.curaSrv) ctx.curaSrv(m.hp, m); if(ctx.curaFx){ var S0 = ctx.getS(); ctx.curaFx(m, S0.px, S0.pz); } } else { e = remotos.get(m.v); if(e){ e.hp = m.hp; if(e.tag) desenhaTag(e); if(ctx.curaFx) ctx.curaFx(m, e.x, e.z); } } }      /* [clerigo] cura de jogador: valor e efeito no alvo */
    else if(m.t === 'bot_painel'){ if(window.PainelBots && window.PainelBots.toggle) window.PainelBots.toggle(m.open); }
    else if(m.t === 'bot_info'){ if(window.PainelBots && window.PainelBots.atualizaInfo) window.PainelBots.atualizaInfo(m); }
    else if(m.t === 'admin_abrir'){ if(window.PainelAdmin && window.PainelAdmin.abrir) window.PainelAdmin.abrir(m); }
    else if(m.t === 'dion_portoes' || m.t === 'dion_portao'){ if(window.PortoesDion) PortoesDion.msg(m); }      /* [portoes-dion] estado dos portoes do castelo/fortaleza */
    else if(m.t === 'dion_obj' || m.t === 'dion_obj_add' || m.t === 'dion_obj_del'){ if(window.DionObjetos) DionObjetos.msg(m); }      /* [dion] NPCs/feixes colocados pelo GM */
    else if(m.t === 'admin_info'){ if(window.PainelAdmin && window.PainelAdmin.atualizar) window.PainelAdmin.atualizar(m); }
    else if(m.t === 'admin_speed'){ if(window.PainelAdmin && window.PainelAdmin.aplicarSpeed) window.PainelAdmin.aplicarSpeed(m.speed); }
    else if(m.t === 'admin_teleport'){ if(window.PainelAdmin && window.PainelAdmin.onTeleport) window.PainelAdmin.onTeleport(m); }
    else if(m.t === 'admin_renomeado'){
      if(m.id === N.id){
        localStorage.setItem('isblade.player_name', m.nome);
        try { if(window.Chat) Chat.sistema('👑 Seu nick foi alterado para ' + m.nome); else ctx.sysMsg('Você foi renomeado para ' + m.nome); } catch(e){}
        atualizaHud();
      }
      e = remotos.get(m.id);
      if(e){
        e.nome = m.nome;
        if(e.tag) desenhaTag(e);
      }
      if(window.PainelAdmin && PainelAdmin.atualizarListaAlvos) PainelAdmin.atualizarListaAlvos();
    }
    else if(m.t === 'admin_classe'){      /* [troca-na-hora 26/12/2026] F10 deu a classe: o corpo muda na hora (skills e barra ja vieram no 'prog'); a arena ainda entra de novo */
      if(window.trocaClasseAoVivo){ trocaClasseAoVivo(m.classe, m.raca); try { if(window.PainelAdmin && PainelAdmin.prepPronto) PainelAdmin.prepPronto(); } catch(e){} try { ctx.sysMsg('Agora você é ' + m.nome + ' Nv ' + m.lv + '.'); } catch(e){} }
      else { try { localStorage.setItem('isblade.weapon', m.classe); localStorage.setItem('isblade.char_type', m.raca); } catch(e){} setTimeout(function(){ location.reload(); }, 800); }
    }
    else if(m.t === 'classe_fx'){ e = remotos.get(m.id); if(e && e.grp && window.L2FX) L2FX.toca('e_u544_levelup_ca', { segue: e.grp }); }      /* outro jogador trocou de classe: a aura do L2 aparece nele */
    else if(m.t === 'admin_sexo'){
      if(m.id === N.id || m.eu){
        localStorage.setItem('isblade.char_type', m.raca);
        try { if(window.Chat) Chat.sistema('👑 Seu modelo/sexo foi alterado para ' + m.raca); } catch(e){}
        if(window.switchCharacter) window.switchCharacter(m.raca);
        else if(window.atualizaModeloArmadura3D) window.atualizaModeloArmadura3D();
      }
      e = remotos.get(m.id);
      if(e){
        e.raca = m.raca;
        if(e.rig && e.rig.root){
          e.grp.remove(e.rig.root);
          e.rig = null;
          ctx.loadL2(heroUrl(m.raca), function(r){
            if(!remotos.has(e.id)) return;
            e.rig = r;
            e.grp.add(r.root);
            r.drv = { mixer: new THREE.AnimationMixer(r.root), actions: {}, cur: null, curName: '', hold: 0 };
            r.tipo = e.raca;
            ctx.anexar(r, THREE);
            aplicaArma(e);
            criaTag(e);
            tocar(e, e.morto ? 'death' : 'idle');
            brilho(e);
          });
        }
      }
      if(window.PainelAdmin && PainelAdmin.atualizarListaAlvos) PainelAdmin.atualizarListaAlvos();
    }
    else if(m.t === 'ent_update'){
      e = remotos.get(m.id);
      if(e){
        if(m.nome) e.nome = m.nome;
        if(typeof m.lv === 'number') e.lv = m.lv;
        if(typeof m.hp === 'number') e.hp = m.hp;
        if(typeof m.pmax === 'number') e.pmax = m.pmax;
        if(typeof m.en === 'number'){ e.en = m.en; brilho(e); }
        if(m.wb !== undefined){ e.wb = m.wb; aplicaArma(e); }
        if(m.raca && m.raca !== e.raca){
          e.raca = m.raca;
          if(e.rig && e.rig.root){
            e.grp.remove(e.rig.root);
            e.rig = null;
            ctx.loadL2(heroUrl(m.raca), function(r){
              if(!remotos.has(e.id)) return;
              e.rig = r;
              e.grp.add(r.root);
              r.drv = { mixer: new THREE.AnimationMixer(r.root), actions: {}, cur: null, curName: '', hold: 0 };
              r.tipo = e.raca;
              ctx.anexar(r, THREE);
              aplicaArma(e);
              criaTag(e);
              tocar(e, e.morto ? 'death' : 'idle');
              brilho(e);
            });
          }
        }
        if(e.tag) desenhaTag(e);
        if(N.alvo === e.id) desenhaAlvo();
      }
      if(window.PainelAdmin && PainelAdmin.atualizarListaAlvos) PainelAdmin.atualizarListaAlvos();
    }
    else if(m.t === 'team_st'){
      if(m.id === N.id){
        if(N.eu) N.eu.team = m.team || '';
        atualizaHud();
      } else {
        e = remotos.get(m.id);
        if(e){
          e.team = m.team || '';
          if(e.tag) desenhaTag(e);
        }
      }
    }
    else if(m.t === 'chat'){ if(window.Chat && Chat.recebe) Chat.recebe(m); else ctx.sysMsg(m.n + ': ' + m.m); }
  }

  /* ---------- MENU (tecla P ou botao): so CSS, sem nenhuma imagem. O que funciona fica em destaque; o resto aparece apagado ("em breve") ---------- */
  var pedDg = null, pedEl = null, alvoEl = null, anelAlvo = null, menuEl = null, btnEl = null, partyEl = null, aba = 'resumo', menuAberto = false, tMenu = 0, pedDuelo = null, pedGrupo = null, pedCla = null;
  var ITENS = [{ k: 'duelo', nome: 'Duelo', ativo: true, dica: 'Desafie um jogador por perto' }, { k: 'grupo', nome: 'Grupo', ativo: true, dica: 'Party de até 6 jogadores' },
    { k: 'canal', nome: 'Canal', ativo: true, dica: 'Escolha em qual canal jogar' }, { k: 'troca', nome: 'Troca', ativo: false }, { k: 'loja', nome: 'Loja', ativo: false }, { k: 'amigos', nome: 'Amigos', ativo: false }, { k: 'cla', nome: 'Clã', ativo: true, dica: 'Seu clã: membros, convites, chat com @' },
    { k: 'msg', nome: 'Mensagem', ativo: false }, { k: 'rank', nome: 'Ranking', ativo: true, dica: 'Top por nível, PvP e chefes' }];
  var RANK = null, rankK = 'nivel', claConf = '';
  function carregaRank(){ var m = /^(wss?):\/\/([^\/]+)/.exec(urlServidor() || ''); if(!m) return; var u = (m[1] === 'wss' ? 'https://' : 'http://') + m[2]; fetch(u + '/api/ranking').then(function(r){ return r.json(); }).then(function(j){ RANK = j; renderMenu(); }).catch(function(){}); }
  function esc(t){ return String(t).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function bonito(r){
    if(!r) return 'Humano';
    var s = String(r).replace(/_/g, ' ');
    if(s.indexOf('brigandine') >= 0) return s.replace('brigandine', '[Brigandine]');
    if(s.indexOf('fullplate') >= 0) return s.replace('fullplate', '[Full Plate]');
    if(s.indexOf('doom') >= 0) return s.replace('doom', '[Doom]');
    if(s.indexOf('tallum') >= 0) return s.replace('tallum', '[Tallum]');
    if(s.indexOf('imperial') >= 0) return s.replace('imperial', '[Imperial Crusader]');
    if(s.indexOf('nograde') >= 0) return s.replace('nograde', '');
    return s;
  }
  function injetaCss(){
    var st = document.createElement('style'); st.textContent =
      '#netBtn{position:fixed;left:12px;top:52px;z-index:62;padding:9px 14px;border-radius:8px;border:1px solid #f5c24a;background:rgba(8,10,20,.9);color:#f5c24a;font:700 12px system-ui,sans-serif;letter-spacing:.06em;cursor:pointer}' +
      '#netMenu{position:fixed;left:12px;top:90px;z-index:63;width:min(92vw,430px);max-height:calc(100vh - 210px);overflow:auto;display:none;background:rgba(8,10,20,.96);border:1px solid #6b5522;border-radius:10px;color:#dbe6ff;font:13px system-ui,sans-serif;box-shadow:0 0 24px rgba(0,0,0,.7)}' +
      '#netMenu .h{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid #3a3320;color:#f5c24a;font-weight:700;letter-spacing:.12em}' +
      '#netMenu .h small{color:#8d96ad;font-weight:400;letter-spacing:0}#netMenu .h button{background:none;border:0;color:#8d96ad;font-size:18px;cursor:pointer}' +
      '#netMenu .g{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:10px 12px}' +
      '#netMenu .it{position:relative;padding:9px 4px 14px;text-align:center;border-radius:7px;border:1px solid #2a3042;background:#10142a;color:#6f788f;font:600 12px system-ui,sans-serif;cursor:default}' +
      '#netMenu .it.on{border-color:#f5c24a;color:#ffe08a;background:#241d0b;cursor:pointer;box-shadow:inset 0 0 10px rgba(245,194,74,.18)}#netMenu .it.sel{background:#3a2d0c}' +
      '#netMenu .it i{position:absolute;left:0;right:0;bottom:2px;font:normal 600 9px system-ui,sans-serif;letter-spacing:.05em;color:#6f788f}#netMenu .it.on i{color:#7fe08a}' +
      '#netMenu .b{padding:4px 14px 12px}#netMenu .b h4{margin:8px 0 6px;color:#f5c24a;font-size:12px;letter-spacing:.1em}#netMenu .b p{margin:4px 0;color:#9aa5c0;line-height:1.5}' +
      '#netMenu .r{display:flex;align-items:center;gap:8px;padding:6px 8px;margin:3px 0;border-radius:6px;background:#10142a}#netMenu .r .n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#netMenu .r small{color:#7c86a0}' +
      '#netMenu .r button,#netMenu .bt{padding:5px 10px;border-radius:6px;border:1px solid #f5c24a;background:#2a2210;color:#ffe08a;font:600 11px system-ui,sans-serif;cursor:pointer}#netMenu .r button:disabled{opacity:.35;cursor:default}' +
      '#netMenu .bar{width:70px;height:7px;border-radius:4px;background:#222a40;overflow:hidden}#netMenu .bar b{display:block;height:100%;background:#5cd65c}' +
      '#netMenu .ped{border:1px solid #ffd166;background:#2a220c}#netMenu kbd{padding:1px 5px;border:1px solid #3a4260;border-radius:4px;background:#161b33;color:#cfe6ff;font:11px system-ui}' +
      '#netParty{position:fixed;left:12px;top:8px;z-index:61;pointer-events:none;font:600 12px system-ui,sans-serif;color:#dbe6ff;text-shadow:0 1px 3px #000}' +
      '#netParty .m{display:flex;align-items:center;gap:6px;margin:3px 0;padding:3px 8px;border-radius:6px;background:rgba(8,10,20,.72)}#netParty .bar{width:64px;height:6px;border-radius:3px;background:#222a40;overflow:hidden}#netParty .bar b{display:block;height:100%;background:#5cd65c}#netParty .off{opacity:.45}#netParty .m{padding:2px 7px;margin:2px 0;font-size:11px}#netParty .bar{width:56px;height:5px}' +
      '#btnReturnCity,#netBtn,#mbfs,#btnFightBaiumDirect{margin-top:var(--party-h,0px)!important}' +
      '#netPed{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:66;display:none;min-width:250px;max-width:94vw;padding:10px 12px;border-radius:10px;background:rgba(8,12,24,.94);box-shadow:inset 0 0 0 2px #ffd166,0 8px 24px rgba(0,0,0,.7);color:#fff;font:600 13px system-ui,sans-serif;text-align:center}' +
      '#netPed b{color:#ffd166}#netPed .a{display:flex;gap:8px;margin-top:8px}#netPed button{flex:1;padding:10px 6px;border-radius:8px;border:0;font:800 12px system-ui,sans-serif;letter-spacing:.06em;cursor:pointer}#netPed .ok{background:#2fae5a;color:#fff}#netPed .no{background:#3a4260;color:#dbe6ff}#netPed small{display:block;color:#8fa6c4;font-weight:500;margin-top:2px}' +
      '#netAlvo{position:fixed;left:50%;top:74px;transform:translateX(-50%);z-index:64;display:none;width:310px;max-width:92vw;padding:8px 12px 10px 12px;border-radius:4px;background:linear-gradient(180deg, rgba(22,28,42,0.96) 0%, rgba(10,14,24,0.98) 100%);border:2px solid #5a4828;box-shadow:inset 0 0 0 1px #a4823e, inset 0 0 16px rgba(0,0,0,0.85), 0 8px 24px rgba(0,0,0,0.75);color:#eaf2ff;font-family:"Cinzel", Georgia, "Times New Roman", serif;user-select:none}' +
      '#netAlvo .t{display:flex;align-items:center;gap:9px;margin-bottom:6px}' +
      '#netAlvo .l2-brasao{width:32px;height:32px;border-radius:50%;flex-shrink:0;border:1px solid #d4af37;background:radial-gradient(circle, #22324f 0%, #0d1422 100%);display:flex;align-items:center;justify-content:center;font-size:16px;box-shadow:inset 0 0 6px rgba(0,0,0,0.8), 0 0 6px rgba(212,175,55,0.4)}' +
      '#netAlvo .l2-info{flex:1;min-width:0}' +
      '#netAlvo .l2-nome-linha{display:flex;align-items:baseline;justify-content:space-between;gap:6px}' +
      '#netAlvo .t b{font-size:13px;font-weight:700;letter-spacing:0.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 3px #000, 0 0 8px rgba(0,0,0,0.9);color:#fff}' +
      '#netAlvo .l2-badge-nv{font-size:10px;font-weight:800;padding:1px 5px;border-radius:3px;background:rgba(0,0,0,0.65);border:1px solid #4a3a1f;flex-shrink:0;font-family:system-ui, sans-serif;color:#ffd166}' +
      '#netAlvo .t small{font-size:10px;font-weight:600;color:#8fa4c2;letter-spacing:0.03em;font-family:system-ui, sans-serif;display:block;margin-top:1px}' +
      '#netAlvo .x{width:18px;height:18px;border-radius:3px;background:rgba(0,0,0,0.45);border:1px solid #5a4828;color:#a4823e;font-size:12px;line-height:1;cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;transition:all 0.15s ease}' +
      '#netAlvo .x:hover{background:#a4823e;color:#000}' +
      '#netAlvo .hp{height:9px;border-radius:2px;background:#140507;border:1px solid #45151a;box-shadow:inset 0 1px 3px rgba(0,0,0,0.95);position:relative;overflow:hidden;margin-bottom:7px}' +
      '#netAlvo .hp b{display:block;height:100%;background:linear-gradient(180deg, #ff7a6b 0%, #e61c1c 42%, #a80808 55%, #590000 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,0.45), 0 0 8px rgba(230,28,28,0.5);transition:width 0.15s ease}' +
      '#netAlvo .a{display:flex;gap:6px;flex-wrap:wrap}' +
      '#netAlvo .a button{flex:1;min-width:64px;padding:6px 4px;border-radius:3px;border:1px solid #5a4828;box-shadow:inset 0 0 0 1px #8a6c32;background:linear-gradient(180deg, #24334f 0%, #101826 100%);color:#eaf2ff;font:700 11px system-ui,sans-serif;cursor:pointer;letter-spacing:.04em;transition:all 0.15s ease}' +
      '#netAlvo .a button:hover:not(:disabled){background:linear-gradient(180deg, #354b73 0%, #182338 100%);border-color:#d4af37}' +
      '#netAlvo .a button:disabled{opacity:.35;cursor:default}' +
      '#netAlvo .a button:active{background:linear-gradient(180deg, #101826 0%, #24334f 100%)}';
    document.head.appendChild(st);
  }
  function criaMenu(){
    injetaCss();
    btnEl = document.createElement('button'); btnEl.id = 'netBtn'; btnEl.type = 'button'; btnEl.textContent = '☰ MENU (P)'; btnEl.onclick = function(){ alterna(); }; btnEl.style.display = 'none'; document.body.appendChild(btnEl);      /* [acoes 05/12] menu P saiu: as acoes nativas ficam na aba Actions (C) e o cla na aba Clan */
    menuEl = document.createElement('div'); menuEl.id = 'netMenu'; document.body.appendChild(menuEl);
    partyEl = document.createElement('div'); partyEl.id = 'netParty'; document.body.appendChild(partyEl);
    partyEl.addEventListener('pointerdown', function(e){ if(e.target.closest && e.target.closest('[data-loot]') && N.grupo && N.grupo.lider === N.sid){ e.preventDefault(); e.stopPropagation(); send({ t: 'ploot', r: ((N.grupo.loot | 0) + 1) % 3 }); } });
    alvoEl = document.createElement('div'); alvoEl.id = 'netAlvo'; document.body.appendChild(alvoEl);
    pedEl = document.createElement('div'); pedEl.id = 'netPed'; document.body.appendChild(pedEl);
    pedEl.addEventListener('click', function(e){ var el = e.target.closest ? e.target.closest('[data-a]') : null; if(!el) return; var v = el.getAttribute('data-v'); if(el.getAttribute('data-a') === 'sim') aceitar(v); else recusar(v); desenhaPed(); });
    alvoEl.addEventListener('click', function(e){
      var el = e.target.closest ? e.target.closest('[data-a]') : null; if(!el || el.disabled) return; var a = el.getAttribute('data-a'), al = alvo();
      if(a === 'x'){ selecionar(0); return; } if(!al){ selecionar(0); return; }
      if(a === 'grupo') send({ t: 'pinvite', to: al.id }); else if(a === 'duelo') send({ t: 'duel', to: al.id });
      else if(a === 'perfil') ctx.sysMsg(al.nome + ' · ' + bonito(al.raca) + ' · Nv ' + (al.lv || 1) + ' · ' + (al.arma === 'shield' ? 'Guardião' : 'Espadachim'));
      else if(a === 'mais') ctx.sysMsg('Troca, amigo e cochicho: em breve');
      desenhaAlvo();
    });
    if(window.MarcaAlvo) anelAlvo = MarcaAlvo.cria('pvp');      /* [marca-alvo 05/12] jogador como alvo: marca de PvP (anel duplo vermelho com mira) */
    else { anelAlvo = new THREE.Mesh(new THREE.RingGeometry(.85, 1.0, 40), new THREE.MeshBasicMaterial({ color: 0xf5c451, transparent: true, opacity: .85, side: THREE.DoubleSide, depthTest: false })); anelAlvo.rotation.x = -Math.PI / 2; anelAlvo.renderOrder = 998; } anelAlvo.visible = false; ctx.scene.add(anelAlvo);
    menuEl.addEventListener('click', function(e){
      var el = e.target.closest ? e.target.closest('[data-a]') : null; if(!el || el.disabled) return; var a = el.getAttribute('data-a'), v = el.getAttribute('data-v');
      if(a === 'aba'){ var it = ITENS.filter(function(i){ return i.k === v; })[0]; if(it && it.ativo){ aba = v; if(v === 'canal') carregaCanais(); if(v === 'rank') carregaRank(); if(v === 'cla') send({ t: 'cla', k: 'ver' }); } else ctx.sysMsg((it ? it.nome : 'Isso') + ': em breve'); }
      else if(a === 'fechar') alterna(false);
      else if(a === 'dueldes'){ if(N.duelo) send({ t: 'dueldesiste' }); alterna(false); }
      else if(a === 'rankk'){ rankK = v; }
      else if(a === 'canal'){ preferirCanal(N.mapa, +v | 0); N.entrar(N.mapa, +v | 0); alterna(false); ctx.sysMsg('Entrando no canal ' + v + '...'); }
      else if(a === 'canalauto'){ preferirCanal(N.mapa, 0); N.entrar(N.mapa, 0); alterna(false); }
      else if(a === 'duelar') send({ t: 'duel', to: +v | 0 });
      else if(a === 'convidar') send({ t: 'pinvite', to: +v | 0 });
      else if(a === 'expulsar') send({ t: 'pkick', to: +v | 0 });
      else if(a === 'sairgrupo') send({ t: 'pleave' });
      else if(a === 'clainv') send({ t: 'cla', k: 'convidar', to: +v | 0 });
      else if(a === 'claali') send({ t: 'cla', k: 'aliar', to: +v | 0 });
      else if(a === 'claromper'){ if(claConf !== 'romper'){ claConf = 'romper'; renderMenu(); return; } claConf = ''; send({ t: 'cla', k: 'romper' }); }
      else if(a === 'claexp'){ if(claConf !== v){ claConf = v; renderMenu(); return; } claConf = ''; send({ t: 'cla', k: 'expulsar', pid: v }); }
      else if(a === 'clasair'){ if(claConf !== 'sair'){ claConf = 'sair'; renderMenu(); return; } claConf = ''; send({ t: 'cla', k: 'sair' }); }
      else if(a === 'aceitar') aceitar(v);
      else if(a === 'recusar') recusar(v);
      renderMenu();
    });
  }
  var TQ = !!(window.QUAL && QUAL.touch);      /* [mobile 25/12] textos e botoes sem tecla */
  function alterna(forca){
    menuAberto = forca === undefined ? !menuAberto : !!forca; if(!menuEl) return; menuEl.style.display = menuAberto ? 'block' : 'none'; menuEl._h = '';
    if(menuAberto){ try { document.exitPointerLock(); } catch(e){} renderMenu(); }
    if(window.UIJanelas) UIJanelas.notificar('net_menu', menuAberto);
  }
  function aceitar(tipo){
    if(tipo === 'cla' && pedCla){ send({ t: 'cla', k: pedCla.alianca ? 'aceitar_alianca' : 'aceitar' }); pedCla = null; desenhaPed(); return; }
    if(tipo === 'duelo' && pedDuelo){ send({ t: 'duelok' }); pedDuelo = null; } else if(tipo === 'grupo' && pedGrupo){ send({ t: 'pok' }); pedGrupo = null; } else if(tipo === 'dg' && pedDg){ var kd = pedDg.key; pedDg = null; if(ctx.irDg) ctx.irDg(kd); }
  }
  function recusar(tipo){
    if(tipo === 'cla' && pedCla){ send({ t: 'cla', k: 'recusar' }); pedCla = null; desenhaPed(); return; }
    if(tipo === 'duelo' && pedDuelo){ send({ t: 'duelno' }); pedDuelo = null; } else if(tipo === 'grupo' && pedGrupo){ send({ t: 'pno' }); pedGrupo = null; } else if(tipo === 'dg'){ pedDg = null; }
  }
  function perto(maxD){
    var S = ctx.getS(), l = []; remotos.forEach(function(e){ var d = Math.hypot(e.x - S.px, e.z - S.pz); if(d <= maxD && !e.morto) l.push({ e: e, d: d }); }); l.sort(function(a, b){ return a.d - b.d; }); return l.slice(0, 12);
  }
  function linhaPed(tipo, p){
    return '<div class="r ped"><span class="n">' + esc(p.nome) + (tipo === 'duelo' ? ' desafiou você para um duelo' : ' convidou você para o grupo') + '</span><button data-a="aceitar" data-v="' + tipo + '">Aceitar</button><button data-a="recusar" data-v="' + tipo + '">Recusar</button></div>';
  }
  function renderMenu(){
    if(!menuEl || !menuAberto) return; var h = '<div class="h"><span>MENU</span><small>P ou Esc fecha</small><button data-a="fechar">×</button></div><div class="g">';
    ITENS.forEach(function(i){ h += '<div class="it' + (i.ativo ? ' on' : '') + (aba === i.k ? ' sel' : '') + '" data-a="aba" data-v="' + i.k + '" title="' + esc(i.dica || 'Em breve') + '">' + i.nome + '<i>' + (i.ativo ? 'ATIVO' : 'em breve') + '</i></div>'; });
    h += '</div><div class="b">';
    if(!N.on){ h += '<p>Sem conexão com o servidor. O jogo segue sozinho; duelo e grupo precisam do servidor online.</p>'; }
    else if(aba === 'duelo'){
      h += '<h4>DUELO</h4>'; if(pedDuelo && Date.now() < pedDuelo.ate) h += linhaPed('duelo', pedDuelo);
      if(N.mapa !== 'cidade') h += '<p>Duelo só na cidade.' + (N.mapa === 'pvp' ? ' Aqui a arena é livre: todos contra todos.' : '') + '</p>';
      else if(N.duelo) h += '<p>Em duelo com <b>' + esc(N.duelo.nome) + '</b>. ' + (TQ ? '<button class="bt" data-a="dueldes">Desistir</button>' : '<kbd>H</kbd> desiste.') + '</p>';
      else { var L = perto(40); if(!L.length) h += '<p>Ninguém por perto (até 40 m).</p>'; L.forEach(function(o){ h += '<div class="r"><span class="n">' + esc(o.e.nome) + ' <small>' + esc(bonito(o.e.raca)) + ' · ' + Math.round(o.d) + ' m</small></span><button data-a="duelar" data-v="' + o.e.id + '"' + (o.d > 20 ? ' disabled title="Chegue a 20 m"' : '') + '>Desafiar</button></div>'; }); h += '<p>O duelo não mata: quem chega a 1 de vida perde. Vida cheia ao fim.</p>'; }
    } else if(aba === 'cla'){                                          /* [cla] */
      var CL = N.cla, cf = N.claCfg || { nv: 10, adena: 2000, max: 30 }; if(pedCla && Date.now() < pedCla.ate) h += linhaPed('cla', pedCla);
      if(!CL){
        h += '<h4>CLÃ</h4><p>Você não está em um clã. Para fundar um, fale com o <b>Mestre de Clãs</b>, no centro de Dion. Ou peça um convite ao líder de um clã.</p>';
      } else {
        h += '<h4>' + esc(CL.nome) + ' [' + esc(CL.sigla) + ']</h4><p>' + CL.membros.length + '/' + cf.max + ' membros · chat do clã: comece a mensagem com <b>@</b></p>';
        if(CL.progresso) h += '<p>Nível do clã: <b>' + CL.progresso.nivel + '</b> · para evoluir, fale com o <b>Mestre de Clãs</b>, no centro de Dion.</p>';
        CL.membros.slice().sort(function(a, b){ return (b.on - a.on) || (b.lider - a.lider); }).forEach(function(mb){
          h += '<div class="r"><span class="n">' + (mb.lider ? '★ ' : '') + esc(mb.nome) + ' <small>' + (mb.on ? 'online' : 'offline') + '</small></span>' +
            (CL.souLider && !mb.lider ? '<button data-a="claexp" data-v="' + esc(mb.pid) + '">' + (claConf === mb.pid ? 'CONFIRMAR' : 'EXPULSAR') + '</button>' : '') + '</div>';
        });
        if(CL.souLider){ var LC = perto(30).filter(function(o){ return !o.e.cla; }); h += '<h4>CONVIDAR</h4>'; if(!LC.length) h += '<p>Ninguém sem clã por perto (até 30 m).</p>';
          LC.forEach(function(o){ h += '<div class="r"><span class="n">' + esc(o.e.nome) + ' <small>' + Math.round(o.d) + ' m</small></span><button data-a="clainv" data-v="' + o.e.id + '">CONVIDAR</button></div>'; }); }
        if(CL.alianca) h += '<h4>ALIANÇA</h4><p>' + (CL.alianca.souPrincipal ? 'Seu clã é o principal. Aliado: ' : 'Seu clã é aliado de ') + '<b>' + esc(CL.alianca.nome) + ' [' + esc(CL.alianca.sigla) + ']</b> (' + CL.alianca.membros + ' membros). Na siege, o aliado soma para o principal.</p>' +
          (CL.souLider ? '<button class="bt" data-a="claromper">' + (claConf === 'romper' ? 'CONFIRMAR: ROMPER ALIANÇA' : 'ROMPER ALIANÇA') + '</button>' : '');
        else if(CL.souLider){ var LA = perto(30).filter(function(o){ return o.e.cla && o.e.cla !== CL.sigla; }); h += '<h4>ALIANÇA</h4>'; if(!LA.length) h += '<p>Para convidar, o líder do outro clã precisa estar por perto (até 30 m). O aliado pode ter até 15 membros.</p>';
          LA.forEach(function(o){ h += '<div class="r"><span class="n">' + esc(o.e.nome) + ' <small>[' + esc(o.e.cla) + '] ' + Math.round(o.d) + ' m</small></span><button data-a="claali" data-v="' + o.e.id + '">ALIAR</button></div>'; }); }
        if(CL.siege){ var SG = CL.siege; h += '<h4>SIEGE: ENTREGAS DA SEMANA</h4><p>Total <b>' + SG.total + '</b> Insígnias · líder <b>' + SG.lider + '</b> · membros <b>' + SG.membros + '</b> · aliança <b>' + SG.alianca + '</b></p>';
          SG.quem.forEach(function(q){ h += '<div class="r"><span class="n">' + (q.lider ? '★ ' : '') + esc(q.nome) + (q.aliado ? ' <small>aliado</small>' : '') + '</span><b>' + q.n + '</b></div>'; }); }
        h += '<button class="bt" data-a="clasair" style="margin-top:8px">' + (claConf === 'sair' ? 'CONFIRMAR: SAIR DO CLÃ' : 'SAIR DO CLÃ') + '</button>';
      }
    } else if(aba === 'rank'){                                         /* [ranking] top 10 (pagina completa: ranking.html) */
      h += '<h4>RANKING</h4><div style="display:flex;gap:6px;margin-bottom:6px">' + [['nivel', 'Nível'], ['pvp', 'PvP'], ['chefes', 'Chefes']].map(function(x){ return '<button class="bt" data-a="rankk" data-v="' + x[0] + '"' + (rankK === x[0] ? ' style="border-color:#f5c451;color:#f5c451"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>';
      var RL = RANK && RANK[rankK]; if(!RL) h += '<p>Carregando...</p>'; else if(!RL.length) h += '<p>Ninguém ainda.</p>';
      else RL.slice(0, 10).forEach(function(p, i){ h += '<div class="r"><span class="n">' + (i + 1) + '. ' + esc(p.nome) + ' <small>Nv ' + p.nivel + '</small></span><b>' + (rankK === 'nivel' ? '' : p[rankK]) + '</b></div>'; });
      h += '<p><a href="ranking.html" target="_blank" style="color:#f5c451">Ver o ranking completo</a></p>';
    } else if(aba === 'canal'){
      h += '<h4>CANAL</h4><p>Automático: você entra no primeiro canal com vaga e, quando enche (' + (N.mapa === 'pvp' ? 'sem limite no PvP' : '50 jogadores') + '), os próximos vão para o canal seguinte. Para jogar com um amigo, escolham o <b>mesmo canal</b> abaixo.</p>';
      if(N.mapa === 'masmorra') h += '<p>A masmorra é uma instância só sua; o canal vale na cidade e no PvP.</p>';
      else { var cs = (N.canais || []).filter(function(c){ return c.mapa === N.mapa; }), n = Math.max(cs.length, N.canal || 1, 3);
        for(var i = 1; i <= Math.min(10, n + 1); i++){ var c = cs.filter(function(x){ return x.n === i; })[0], q = c ? c.jogadores : 0, atual = i === N.canal;
          h += '<div class="r"><span class="n">Canal ' + i + (atual ? ' <small>(você está aqui)</small>' : '') + ' <small>' + q + (N.mapa === 'pvp' ? '' : '/50') + ' jogadores</small></span><button data-a="canal" data-v="' + i + '"' + (atual ? ' disabled' : '') + '>ENTRAR</button></div>'; }
        h += '<button class="bt" data-a="canalauto" style="margin-top:6px">AUTOMÁTICO</button>'; }
    } else if(aba === 'grupo'){
      h += '<h4>GRUPO</h4>'; if(pedGrupo && Date.now() < pedGrupo.ate) h += linhaPed('grupo', pedGrupo);
      var g = N.grupo, souLider = g && g.lider === N.sid;
      if(g && g.m.length > 1){ g.m.forEach(function(m){ var r = m.id === N.id ? ctx.getS().php / Math.max(1, ctx.getS().pmax) : (m.pmax ? m.hp / m.pmax : 0); h += '<div class="r"><span class="n">' + (m.sid === g.lider ? '★ ' : '') + esc(m.nome) + ' <small>' + (m.on ? (m.mapa === N.mapa && m.canal === N.canal ? 'aqui' : esc(m.mapa) + ' c' + m.canal) : 'offline') + '</small></span><span class="bar"><b style="width:' + Math.round(Math.max(0, Math.min(1, r)) * 100) + '%"></b></span>' + (souLider && m.sid !== N.sid && m.id ? '<button data-a="expulsar" data-v="' + m.id + '">Expulsar</button>' : '') + '</div>'; }); h += '<button class="bt" data-a="sairgrupo">Sair do grupo</button>'; }
      else h += '<p>Você não está em um grupo.</p>';
      if(!g || souLider){ var L2 = perto(60); h += '<h4>CONVIDAR</h4>'; if(!L2.length) h += '<p>Ninguém por perto (até 60 m).</p>'; L2.forEach(function(o){ var jaNoGrupo = g && g.m.some(function(m){ return m.id === o.e.id; }); h += '<div class="r"><span class="n">' + esc(o.e.nome) + ' <small>' + esc(bonito(o.e.raca)) + ' · ' + Math.round(o.d) + ' m</small></span><button data-a="convidar" data-v="' + o.e.id + '"' + (jaNoGrupo ? ' disabled' : '') + '>Convidar</button></div>'; }); }
      else h += '<p>Só o líder convida.</p>';
      h += '<p>No PvP livre, quem está no mesmo grupo não se machuca.</p>';
    } else {
      h += '<h4>RESUMO</h4><p>' + (N.mapa === 'pvp' ? 'Arena PvP' : 'Cidade') + ' · canal ' + N.canal + ' · ' + (remotos.size + 1) + ' online</p>' +
        (TQ ? '<p><b>Toque em um jogador</b> para selecioná-lo e abrir as ações (grupo, duelo, perfil).</p>' : '<p><kbd>P</kbd> menu &nbsp; <kbd>J</kbd> duelo no mais próximo &nbsp; <kbd>U</kbd> aceita &nbsp; <kbd>N</kbd> recusa &nbsp; <kbd>H</kbd> desiste</p><p><b>Clique ou toque em um jogador</b> para selecioná-lo e abrir as ações (grupo, duelo, perfil). <kbd>Tab</kbd> seleciona o mais próximo.</p>');
    }
    h += '</div>'; if(menuEl._h === h) return; menuEl._h = h; menuEl.innerHTML = h;           /* so redesenha se mudou: senao o clique perde o elemento entre apertar e soltar */
  }
  /* ---------- selecionar outro jogador (clique/toque) e menu de acoes ---------- */
  function alvo(){ return N.alvo ? remotos.get(N.alvo) || null : null; }
  function selecionar(id){
    N.alvo = id || 0;
    if(alvoEl) alvoEl.dataset.id = N.alvo ? String(N.alvo) : '';
    if(!id && anelAlvo) anelAlvo.visible = false;
    desenhaAlvo();
    if(window.PainelAdmin && PainelAdmin.atualizarAlvo){
      PainelAdmin.atualizarAlvo(alvo());
    }
  }
  function desenhaAlvo(){
    if(!alvoEl) return; var e = alvo(); if(!e){ alvoEl.style.display = 'none'; alvoEl._h = ''; return; }
    var g = N.grupo, souLider = !g || g.lider === N.sid, jaNoGrupo = noGrupo(e.id), k = Math.max(0, Math.min(1, e.hp / (e.pmax || 100)));
    var ico = e.arma === 'shield' ? '🛡️' : (e.arma === 'staff' ? '🔮' : '⚔️');
    var h = '<div class="t"><div class="l2-brasao">' + ico + '</div><div class="l2-info"><div class="l2-nome-linha"><b>' + esc(e.nome) + '</b><span class="l2-badge-nv">Nv ' + (e.lv || 1) + '</span></div><small>' + esc(bonito(e.raca)) + (e.arma === 'shield' ? ' · Guardião' : (e.arma === 'staff' ? ' · Mago' : ' · Espadachim')) + '</small></div><button class="x" data-a="x" title="Fechar alvo">×</button></div>' +
      '<div class="hp"><b style="width:' + Math.round(k * 100) + '%"></b></div><div class="a">' +
      '<button data-a="grupo"' + ((jaNoGrupo || !souLider || e.party) ? ' disabled' : '') + '>' + (jaNoGrupo ? 'NO GRUPO' : 'GRUPO') + '</button>' +
      '<button data-a="duelo"' + ((N.mapa !== 'cidade' || N.duelo) ? ' disabled' : '') + '>DUELO</button><button data-a="perfil">PERFIL</button><button data-a="mais">MAIS</button></div>';
    if(alvoEl._h !== h){ alvoEl._h = h; alvoEl.innerHTML = h; } alvoEl.style.display = 'block';
  }
  function projeta(x, y, z){ var v = new THREE.Vector3(x, y, z).project(ctx.camera()); return { x: (v.x * .5 + .5) * innerWidth, y: (-v.y * .5 + .5) * innerHeight, ok: v.z < 1 }; }
  function achaNaTela(px, py){
    var melhor = null, bd = 1e9; if(!ctx.camera) return null;
    remotos.forEach(function(e){
      if(!e.vis || !e.rig) return; var a = projeta(e.x, .1, e.z), b = projeta(e.x, 2.1, e.z); if(!a.ok || !b.ok) return;
      var vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((px - a.x) * vx + (py - a.y) * vy) / l2)), dx = px - (a.x + vx * t), dy = py - (a.y + vy * t), d = Math.hypot(dx, dy), raio = Math.max(24, Math.sqrt(l2) * .3);
      if(d <= raio && d < bd){ bd = d; melhor = e; }
    });
    return melhor;
  }
  function aoToque(ev){
    if(!N.on || document.pointerLockElement || (ev.button && ev.button !== 0)) return;
    var t = ev.target; if(t && t.closest && t.closest('#netMenu,#netPed,#netAlvo,#netParty,#mb,#mbsys,#mbbar,#mbedit,#mbfs,#netBtn,#diff,.mu-hotbar-slot,.mu-sys-btn,#mu-slot-picker,button,input,select')) return;
    var e = achaNaTela(ev.clientX, ev.clientY); if(!e) return;
    ev.stopImmediatePropagation(); ev.preventDefault(); selecionar(e.id);
  }
  function selecionaMaisPerto(){ var S = ctx.getS(), melhor = null, bd = 40; remotos.forEach(function(e){ if(!e.vis || e.morto) return; var d = Math.hypot(e.x - S.px, e.z - S.pz); if(d < bd){ bd = d; melhor = e; } }); if(melhor) selecionar(melhor.id); else ctx.sysMsg('Ninguém por perto (até 40 m)'); }
  /* convite de grupo/duelo: cartao com Aceitar/Recusar enquanto valer (no celular nao ha tecla U/N) */
  function desenhaPed(){
    if(!pedEl) return; var t = Date.now(), tipo = '', p = null;
    if(pedCla && t < pedCla.ate){ tipo = 'cla'; p = pedCla; } else if(pedGrupo && t < pedGrupo.ate){ tipo = 'grupo'; p = pedGrupo; } else if(pedDuelo && t < pedDuelo.ate){ tipo = 'duelo'; p = pedDuelo; } else if(pedDg && t < pedDg.ate){ tipo = 'dg'; p = pedDg; }
    if(!p){ pedEl.style.display = 'none'; pedEl._h = ''; return; }
    var seg = Math.max(0, Math.ceil((p.ate - t) / 1000)), h = '<b>' + esc(p.nome) + '</b> ' + (tipo === 'cla' ? (p.alianca ? 'convidou o seu clã para a aliança <b>' : 'convidou você para o clã <b>') + esc(p.cla) + '</b>' : tipo === 'grupo' ? 'convidou você para o <b>grupo</b>' : (tipo === 'dg' ? 'entrou na <b>dungeon</b>: entre junto com o grupo?' : 'desafiou você para um <b>duelo</b>')) + '<small>expira em <span id="netPedS"></span> s</small><div class="a"><button class="ok" data-a="sim" data-v="' + tipo + '">' + (tipo === 'dg' ? 'ENTRAR' : 'ACEITAR') + '</button><button class="no" data-a="nao" data-v="' + tipo + '">' + (tipo === 'dg' ? 'DEPOIS' : 'RECUSAR') + '</button></div>';
    if(pedEl._h !== h){ pedEl._h = h; pedEl.innerHTML = h; } pedEl.style.display = 'block'; var sp = document.getElementById('netPedS'); if(sp) sp.textContent = seg;
  }
  function atualizaAlvo(){
    desenhaPed();
    var e = alvo(); if(N.alvo && !e){ selecionar(0); return; } if(!e){ return; }
    var S = ctx.getS(); if(Math.hypot(e.x - S.px, e.z - S.pz) > 90 || !e.dentro){ selecionar(0); return; }
    if(anelAlvo){ anelAlvo.visible = !!e.vis; anelAlvo.position.set(e.x, (typeof e.gy === 'number' ? e.gy + .04 : .15), e.z); if(!anelAlvo.userData.tick){ var k = 1 + Math.sin(performance.now() / 220) * .06; anelAlvo.scale.set(k, k, k); } }
    if(--tAlvo <= 0){ tAlvo = 6; desenhaAlvo(); }
  }
  var tAlvo = 0;
  function renderParty(){
    if(!partyEl) return; var g = N.grupo; if(!N.on || !g || g.m.length < 2){ partyEl.innerHTML = ''; document.body.style.setProperty('--party-h', '0px'); return; } var S = ctx.getS(), h = '';
    g.m.forEach(function(m){ var r = m.id === N.id ? S.php / Math.max(1, S.pmax) : (m.pmax ? m.hp / m.pmax : 0); h += '<div class="m' + (m.on ? '' : ' off') + '"><span>' + (m.sid === g.lider ? '★ ' : '') + esc(m.nome) + '</span><span class="bar"><b style="width:' + Math.round(Math.max(0, Math.min(1, r)) * 100) + '%"></b></span></div>'; });
    h += '<div class="m" style="pointer-events:' + (g.lider === N.sid ? 'auto;cursor:pointer' : 'none') + '" data-loot="1"' + (g.lider === N.sid ? ' title="Trocar a divisão dos itens"' : '') + '><span>Itens: ' + ['quem pega fica', 'sorteio', 'por vez'][g.loot | 0] + (g.lider === N.sid ? ' ⟳' : '') + '</span></div>';      /* [chao] regra do lider, como no L2 */
    partyEl.innerHTML = h; document.body.style.setProperty('--party-h', (partyEl.offsetHeight + 4) + 'px'); remotos.forEach(function(e){ e.hpDes = -1; });
  }

  /* ---------- conexao ---------- */
  var perdido = false, tentativas = 0, bannerEl = null, tBanner = 0;
  function avisoNet(perdeu){
    try {
      if(!bannerEl){
        var st = document.createElement('style');
        st.textContent = '#net-banner{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:2147483000;min-width:300px;max-width:92vw;padding:10px 20px 10px 46px;box-sizing:border-box;border-radius:6px;font:600 14px "Segoe UI",system-ui,sans-serif;letter-spacing:.02em;color:#fbe9e9;text-align:center;pointer-events:none;background:linear-gradient(#2a0d12,#14070a);border:1px solid #5a5a60;box-shadow:0 0 0 1px #05050a,0 8px 30px rgba(0,0,0,.75),0 0 24px rgba(200,40,55,.35),inset 0 1px 0 rgba(255,255,255,.08);transition:opacity .35s,transform .35s}'
          + '#net-banner:before{content:"";position:absolute;left:16px;top:50%;width:16px;height:16px;margin-top:-8px;border-radius:50%;border:3px solid rgba(255,255,255,.25);border-top-color:#ff4b57;animation:netgira 1s linear infinite}'
          + '#net-banner.ok{background:linear-gradient(#0f2a17,#07140b);box-shadow:0 0 0 1px #05050a,0 8px 30px rgba(0,0,0,.75),0 0 24px rgba(60,200,110,.35)}#net-banner.ok:before{animation:none;border-color:#4ade80;border-top-color:#4ade80;width:10px;height:10px;margin-top:-5px;left:19px;background:#4ade80}'
          + '#net-banner small{display:block;font-weight:400;font-size:11.5px;opacity:.8;margin-top:2px}@keyframes netgira{to{transform:rotate(360deg)}}';
        document.head.appendChild(st);
        bannerEl = document.createElement('div'); bannerEl.id = 'net-banner'; bannerEl.style.opacity = '0'; document.body.appendChild(bannerEl);
      }
      clearTimeout(tBanner);
      if(perdeu){
        bannerEl.className = ''; bannerEl.style.opacity = '1'; bannerEl.style.transform = 'translateX(-50%)';
        bannerEl.innerHTML = 'Conexão perdida. Reconectando ao servidor...<small>Tentativa ' + Math.max(1, tentativas) + ' · reconecta sozinho</small>';
      } else {
        bannerEl.className = 'ok'; bannerEl.style.opacity = '1'; bannerEl.innerHTML = 'Reconectado ao servidor';
        tBanner = setTimeout(function(){ bannerEl.style.opacity = '0'; }, 2500);
      }
    } catch(e){}
  }
  window.addEventListener('online', function(){ if(perdido && !N.on && !desligado){ tentativas = 0; conectar(); } });
  document.addEventListener('visibilitychange', function(){ if(!document.hidden && perdido && !N.on && !desligado && !N.tentando){ tentativas = 0; conectar(); } });
  /* [um-login 02/01/2027] dono: 'era para identificar que era outro login e dar disconnect'. Aviso do L2 (systemmsg), sem reconectar; o jogo para de responder e o OK volta para a selecao */
  function outroLogin(){
    if(N.expulso) return; N.expulso = N.voltando = true; N.sair(); desligado = true;
    var ve = document.createElement('div'), ido = false; ve.style.cssText = 'position:fixed;inset:0;z-index:10049;background:rgba(0,0,0,.55)'; document.body.appendChild(ve);
    var vai = function(){ if(ido) return; ido = true; location.replace('selecao.html'); };
    ['keydown', 'keyup', 'mousedown', 'pointerdown', 'touchstart', 'wheel'].forEach(function(n){ window.addEventListener(n, function(e){
      if(e.target && e.target.closest && e.target.closest('#perguntaItem') && n.indexOf('key') < 0) return;
      e.stopImmediatePropagation(); if(n === 'keydown' && (e.key === 'Enter' || e.key === 'Escape')) vai(); }, true); });
    try { document.exitPointerLock(); } catch(e){}
    try { MorteL2.dialogo('Another person has logged in with the same account. You have been disconnected from the server.', 0, vai); } catch(e){ ctx.banner('OUTRO LOGIN', 'Esta conta entrou em outro aparelho.', '#ff6b6b'); setTimeout(vai, 4000); }
  }
  function conectar(){
    if(desligado) return;
    if(reconectar){ clearTimeout(reconectar); reconectar = 0; }
    N.tentando = true; atualizaHud(); var s;
    try { s = new WebSocket(urlServidor()); } catch(e){ N.tentando = false; if(perdido){ if(reconectar) clearTimeout(reconectar); tentativas++; avisoNet(true); reconectar = setTimeout(function(){ if(!N.on && !desligado) conectar(); }, Math.min(8000, 1000 + tentativas * 1000)); } return; }
    ws = s;
    s.onopen = function(){
      if(reconectar){ clearTimeout(reconectar); reconectar = 0; }
      var S = ctx.getS(); send({ t: 'join', tk: (function(){ try { return localStorage.getItem('isblade.conta_token') || ''; } catch(e){ return ''; } })(), cid: (function(){ try { return localStorage.getItem('isblade_active_character_id') || ''; } catch(e){ return ''; } })(), sid: sessao(), nome: ctx.nome(), raca: ctx.tipo(), cls: /magic/.test(ctx.tipo()) ? 'magic' : 'fighter', arma: ctx.getWPN(), pmax: S.pmax, mapa: N.mapaAlvo, canal: N.canalAlvo | 0, x: r2(S.px), z: r2(S.pz) });
    };
    s.onmessage = function(ev){ if(ws !== s) return; try { msg(JSON.parse(ev.data)); } catch(e){ console.warn('net:', e); } };
    s.onclose = function(){
      if(ws !== s) return;      /* [fantasma 30/12/2026] conexao antiga que so terminou de fechar agora: nao mexe na nova (com a internet ruim isso apagava os outros jogadores e parava o envio) */
      var estava = N.on; N.on = false; N.tentando = false; remotos.forEach(function(e, id){ removeRemoto(id); }); remotos.clear(); N.duelo = null; N.alvo = 0; N.grupo = null; desenhaAlvo(); atualizaHud();
      if(estava || perdido){      /* [19/12] conexao perdida: aviso NA FRENTE da tela e tenta de novo ate voltar (antes tentava 1 vez so) */
        if(!perdido){ perdido = true; tentativas = 0; }
        avisoNet(true);
        if(reconectar) clearTimeout(reconectar);
        var espera = Math.min(8000, 1000 + tentativas * 1000); tentativas++;
        reconectar = setTimeout(function(){
          if(!N.on && !desligado){
            console.log('Net: tentando reconectar (' + tentativas + ')...');
            conectar();
          }
        }, espera);
      } else if(!jaAvisou){
        jaAvisou = true;
        console.log('Net: sem servidor online (jogo segue sozinho).');
      }
    };
    s.onerror = function(){};
  }
  N.init = function(c){
    ctx = c; THREE = c.THREE; window.Net = N; try { desligado = /[?&]online=0/.test(location.search); } catch(e){}
    hud(); criaMenu();
    window.addEventListener('pointerdown', aoToque, true); setInterval(desenhaPed, 500);
    window.addEventListener('keydown', function(ev){
      if(ev.repeat) return; var t = ev.target && ev.target.tagName; if(t === 'INPUT' || t === 'TEXTAREA') return; var k = ev.key.toLowerCase();
      if(k === 'tab'){ ev.preventDefault(); if(N.on) selecionaMaisPerto(); return; }      /* Tab: o T e skill (slot 4) */
      if(k === 'escape' && menuAberto){ alterna(false); return; } if(k === 'escape' && N.alvo){ selecionar(0); return; }
      if(!N.on) return;
      if(k === 'j' && (N.mapa === 'cidade' || N.mapa === 'dion') && !N.duelo){ var al = maisProximo(20); if(al) send({ t: 'duel', to: al.id }); else ctx.sysMsg('Ninguem por perto para desafiar (ate 20 m)'); }
      else if(k === 'u'){ var tp = (pedGrupo && Date.now() < pedGrupo.ate && (!pedDuelo || pedGrupo.ate >= pedDuelo.ate)) ? 'grupo' : ((pedDuelo && Date.now() < pedDuelo.ate) ? 'duelo' : ''); if(tp) aceitar(tp); }
      else if(k === 'n'){ var tn = (pedGrupo && Date.now() < pedGrupo.ate && (!pedDuelo || pedGrupo.ate >= pedDuelo.ate)) ? 'grupo' : ((pedDuelo && Date.now() < pedDuelo.ate) ? 'duelo' : ''); if(tn) recusar(tn); }
      else if(k === 'h' && N.duelo) send({ t: 'dueldesiste' });
    });
  };
  function preferirCanal(mapa, n){ try { if(n) localStorage.setItem('isblade.canal.' + mapa, String(n)); else localStorage.removeItem('isblade.canal.' + mapa); } catch(e){} }
  function canalPreferido(mapa){ try { return +localStorage.getItem('isblade.canal.' + mapa) | 0; } catch(e){ return 0; } }
  function carregaCanais(){
    var u = urlServidor().replace(/^wss:/, 'https:').replace(/^ws:/, 'http:').replace(/\/ws$/, '/status');
    fetch(u, { cache: 'no-store' }).then(function(r){ return r.json(); }).then(function(d){ N.canais = d.canais || []; if(menuAberto && aba === 'canal') renderMenu(); }).catch(function(){});
  }
  N.entrar = function(mapa, canal){ if(!ctx || desligado) return; N.sair(); N.mapaAlvo = mapa; N.canalAlvo = (canal | 0) || (mapa === 'masmorra' ? 0 : canalPreferido(mapa)); conectar(); };
  N.sair = function(){ perdido = false; if(bannerEl) bannerEl.style.opacity = '0'; if(reconectar){ clearTimeout(reconectar); reconectar = 0; } if(ws){ var s = ws; ws = null; try { s.close(); } catch(e){} } N.on = false; N.grupo = null; remotos.forEach(function(e, id){ removeRemoto(id); }); remotos.clear(); N.duelo = null; atualizaHud(); renderParty(); };
  N.tick = function(dt){
    if(!ctx || !N.on) return; tEnv += dt; tHud += dt;
    if(tEnv >= 1 / 12){
      tEnv = 0; var S = ctx.getS(), v = ctx.getVrm(), d = v && v.drv;
      send({ t: 'st', x: r2(S.px), z: r2(S.pz), f: r2(S.face), h: Math.round(S.php), pm: Math.round(S.pmax || 0) || undefined, a: d ? d.curName : 'idle', ts: d && d.cur ? r2(d.cur.timeScale || 1) : 1, g: S.guard ? 1 : 0, w: ctx.getWPN(), y: ctx.getY ? r2(ctx.getY()) : undefined });
    }
    if(N.duelo && N.duelo.seg > 0){ N.duelo.seg = Math.max(0, (N.duelo.ini - Date.now()) / 1000); }
    if(pedido && Date.now() > pedido.ate) pedido = null;
    if(tHud > .5){ tHud = 0; atualizaHud(); renderParty(); if(menuAberto) renderMenu(); }
    atualizaRemotos(dt); atualizaAlvo(); atualizaCoroas(); if(window.RemoteVis) RemoteVis.tick(dt);
  };
  /* chamados pelo jogo */
  N.inv = function(k, uid, slot, qtd){ if(!N.on) return false; send({ t: 'inv', k: k, uid: uid || '', slot: slot || '', qtd: qtd || undefined }); return true; };      /* inventario: o servidor decide */
  N.loja = function(k, o){ if(!N.on) return false; send(Object.assign({ t: 'loja', k: k }, o || {})); return true; };
  N.claPede = function(k, o){ if(!N.on) return false; send(Object.assign({ t: 'cla', k: k }, o || {})); return true; };      /* [cla-npc] janela do Mestre de Clas */
  N.siege = function(k, o){ if(!N.on) return false; send(Object.assign({ t: 'siege', k: k }, o || {})); return true; };      /* [siege] Arauto de Dion */
  N.novato = function(f){ N._novato = f; if(N.on) send({ t: 'novato' }); };      /* [01/01/2027] Newbie Guide: pede a magia de apoio */
  N.arm = function(k, o){ if(!N.on) return false; send(Object.assign({ t: 'arm', k: k }, o || {})); return true; };
  N.usar = function(id, alvo){ if(!N.on) return false; send({ t: 'usar', id: id, m: alvo || undefined }); return true; };
  N.chat = function(txt, c){ if(N.on) send({ t: 'chat', m: String(txt).slice(0, 120), c: c || '' }); return N.on; };      /* chat: '' geral, 'g' grupo */
  if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname)){ N._dbgSend = send; N._dbgRemotos = remotos; }      /* so testes locais */
  N.mhit = function(id, d, an){      /* [fase5] alem do dano do cliente (usado so em mob que nao e do L2), diz QUAL golpe acertou: o servidor calcula o dano pela formula do L2 */
    if(!N.on) return; var o = { t: 'mhit', id: id, d: Math.round(d) };
    if(an){ if(an.skill && an.skill.bas) o.k = 'b';      /* [dano-tela 25/12] ataque padrao que voa (Wind Strike do mago, flecha, Lamina de Luz): ia sem dizer o golpe, entao nao tinha numero nem a formula do L2 */
      else if(an.skill){ var sk = ctx.skills(), i = -1; for(var j = 0; j < sk.length; j++) if(sk[j].name === an.skill.name){ i = j; break; } if(i >= 0){ o.k = 's'; o.i = i; if(typeof an.mc === 'number') o.mc = an.mc; } } else if(an.id && BASICOS[an.id]) o.k = 'b'; if(an.meia) o.h = 1; }      /* [golpe-duplo] metade do golpe */
    send(o); };
  N.mfx = function(id, o){ if(N.on) send({ t: 'mfx', id: id, k: o.k, x: Math.round((o.x || 0) * 100) / 100, z: Math.round((o.z || 0) * 100) / 100, s: o.s || 0, so: o.so || undefined, a: o.a || undefined }); };
  N.refleteMob = function(de){ if(N.on) send({ t: 'mrefl', de: de }); };      /* [24/12/2026] o golpe do mob entrou com Reflect ligado */
  N.fenix = function(){ if(N.on) send({ t: 'fenix' }); };      /* [05/12/2026] Soul of the Phoenix gasto na morte por mob */      /* [puxao] efeito de skill num mob do servidor */      /* [mobs-servidor] dano num mob do servidor */
  N.mconv = function(n, txt){ if(N.on) send({ t: 'mconv', n: n, m: String(txt || '').slice(0, 160) }); };      /* [moradores] conversa */
  N.classe = function(c){ if(N.on) send({ t: 'classe', c: String(c || '') }); };      /* [classes-l2] escolha da classe no Nv 20 */
  N.mtaunt = function(r){ if(N.on) send({ t: 'mtaunt', r: r }); };
  N.conj = function(i){ if(!N.on) return; var S = ctx.getS(), s = ctx.skills()[i]; send({ t: 'conj', i: i, f: r2(S.face), co: s && s.suporte && s.suporte.tipo === 'corpo' ? S.corpoId || 0 : undefined }); }; N.conjFim = function(){ if(N.on) send({ t: 'conjfim' }); };      /* [conjuracao-l2] comecou / cancelou a conjuracao */
  N.mago = function(id, x, z, f, d){ if(N.on) send({ t: 'atk', k: 'b', id: id, f: r2(f), x: r2(x), z: r2(z), d: r2(d) }); };      /* ataque padrao do mago: ponto mirado + tempo ate os cristais brotarem */
  N.atacou = function(an){
    if(!N.on || !an) return; if(an.clerB){ send({ t: 'atk', k: 'b', id: an.id, f: r2(ctx.getS().face) }); return; }      /* [clerigo] Lamina de Luz: o servidor faz o projetil voar */ if(an.magoB || an._tarde) return; if(an.noRange && an.skill) return;      /* acerto do proprio projetil em mob/chefe nao e um novo disparo */ var S = ctx.getS();
    if(an.skill){ var sk = ctx.skills(), i = -1; for(var j = 0; j < sk.length; j++) if(sk[j].name === an.skill.name){ i = j; break; } if(i < 0) return; var om = { t: 'atk', k: 's', i: i, f: r2(S.face), p: an.part || 1 }; if(typeof an.mc === 'number') om.mc = an.mc;      /* [feixe-escudo] multiplicador da carga (o servidor limita pelo "carga" do JSON) */ if(an.skill.suporte && ctx.alvoSuporte) om.al = ctx.alvoSuporte(an.skill) || 0; if(an.skill.suporte && an.skill.suporte.tipo === 'corpo') om.co = S.corpoId || 0;      /* corpo mirado */      /* [clerigo] aliado na mira */ if(an.skill.area && an.alvo){ om.x = r2(an.alvo.x); om.z = r2(an.alvo.z); om.d = r2(an.skill.area.delay || .8); } if(an.skill.caminho && an.p0){ om.x0 = r2(an.p0.x); om.z0 = r2(an.p0.z); } send(om); }      /* [caminho] Investida: ponto de partida (para o servidor conferir o corredor) */      /* skill de area (meteoro, coluna): ponto mirado + tempo do aviso */
    else if(an.id && BASICOS[an.id]) send({ t: 'atk', k: 'b', id: an.id, f: r2(S.face), h: an.meia ? 1 : undefined });
  };
  /* ---- dungeon em grupo ---- */
  N.dg = function(o){ if(!N.on) return false; o.t = 'dg'; send(o); return true; };

  N.dgs = function(o){ if(!N.on) return false; o.t = 'dgs'; send(o); return true; };      /* [dg-servidor] */
  N.alvos = function(){ var l = []; remotos.forEach(function(e){ l.push({ id: e.id, x: e.x, z: e.z, morto: e.morto, nome: e.nome, hp: e.hp }); }); return l; };
  N.soyLider = function(){ return !!(N.grupo && N.grupo.lider === N.sid); };
  N.soyHost = function(){ return !!(N.on && N.mapa === 'masmorra' && N.soyLider() && N.grupo.m.length > 1); };      /* lider de um grupo: dono da dungeon mesmo que os outros ainda estejam entrando */
  N.soyConvidado = function(){ return !!(N.on && N.mapa === 'masmorra' && N.grupo && !N.soyLider() && remotos.size > 0); };
  N.morte = function(){ if(!N.on) return false; send({ t: 'morte' }); return true; };       /* [morte-l2] morreu num mapa aberto: o servidor tira o XP */
  N.xp = function(tipo, dif){ if(!N.on) return false; send({ t: 'xp', tipo: tipo, dif: dif || 'normal' }); return true; };
  N.attr = function(v){ if(!N.on) return false; send({ t: 'attr', v: v }); return true; };               /* distribuir pontos (servidor valida) */
  N.attrReset = function(){ if(!N.on) return false; send({ t: 'attrreset' }); return true; };         /* reset de pontos, sempre gratis */               /* servidor decide o ganho */
  N.rolou = function(){ if(N.on) send({ t: 'roll' }); };
  N.controlaMorte = function(){ return N.on && (N.mapa === 'pvp' || !!(window.TronoUI && TronoUI.morteSiege())); };           /* no mapa de PvP o reaparecimento e do servidor */
  N.botCmd = function(o){ if(N.on) send(Object.assign({ t: 'bot_cmd' }, o || {})); };
  N.adminCmd = function(o){ if(N.on) send(Object.assign({ t: 'admin_cmd' }, o || {})); };
  N.selo = function(op){ if(N.on) send({ t: 'selo', op: op }); };      /* [siege etapa 4] */
  N.setTeam = function(team){ if(N.on) send({ t: 'set_team', team: team || '' }); };
  N.focarAlvo = function(id){
    if(!id || id === 'eu'){
      selecionar(0);
      return;
    }
    selecionar(parseInt(id, 10));
  };
  N.obterListaEntidades = function(){
    var l = [];
    remotos.forEach(function(e){
      if(!e) return;
      l.push({
        id: e.id,
        nome: e.nome || 'Desconhecido',
        lv: e.lv || 1,
        hp: e.hp || 0,
        pmax: e.pmax || 100,
        raca: e.raca || '',
        cls: e.cls || '',
        arma: e.arma || 'sword',
        team: e.team || '',
        isBot: !!(e.sid && e.sid.indexOf('bot_') === 0)
      });
    });
    return l;
  };
  N.alvoAtual = function(){ return N.alvo || (alvoEl && alvoEl.dataset && alvoEl.dataset.id ? parseInt(alvoEl.dataset.id, 10) : 0) || 0; };
  N.status = function(){ return { on: N.on, mapa: N.mapa, canal: N.canal, id: N.id, remotos: remotos.size, duelo: N.duelo }; };
  N.alterna = function(forca){ alterna(forca); };
  N.abrirMenu = function(k){ if(k){ aba = k; if(k === 'cla' && N.on) send({ t: 'cla', k: 'ver' }); } alterna(true); };
  N.minhaRaca = function(){ try { return ctx && ctx.tipo ? String(ctx.tipo() || '') : ''; } catch(e){ return ''; } };
  /* [acoes 05/12/2026] acoes nativas do L2 (aba Actions da janela de status): age no jogador selecionado (clique nele ou Tab), como no L2.
     Devolve false para o que ainda nao existe no jogo (a janela avisa "em breve"). */
  N.enviar = function(o){ send(o); };
  N.acao = function(cmd){
    if(cmd === 'Pickup'){ if(window.ChaoItens) ChaoItens.perto(20); return true; }      /* [chao] acao nativa Pick Up */
    if(window.AcoesL2 && AcoesL2.faz(cmd)) return true;      /* [acoes 29/12/2026] sociais e sentar */
    if(cmd === 'attack'){ if(window.__atkToque){ window.__atkToque(true); setTimeout(function(){ window.__atkToque(false); }, 120); } return true; }
    var al = alvo(), g = N.grupo, souLider = !!(g && g.lider === N.sid), sem = function(m){ ctx.sysMsg(m); return true; };
    if(cmd === 'targetnext'){ if(!N.on) return sem('Sem conexão com o servidor.'); selecionaMaisPerto(); if(!N.alvo) ctx.sysMsg('Ninguém por perto.'); return true; }
    if(cmd === 'partyinvite'){ if(!N.on) return sem('Sem conexão com o servidor.'); if(!al) return sem('Selecione um jogador (clique nele ou Tab).'); if(noGrupo(al.id)) return sem(al.nome + ' já está no seu grupo.'); if(g && !souLider) return sem('Só o líder do grupo convida.'); send({ t: 'pinvite', to: al.id }); return true; }
    if(cmd === 'partyleave'){ if(!g || !g.m || g.m.length < 2) return sem('Você não está em um grupo.'); send({ t: 'pleave' }); return true; }
    if(cmd === 'partydismiss'){ if(!g || !g.m || g.m.length < 2) return sem('Você não está em um grupo.'); if(!souLider) return sem('Só o líder do grupo pode expulsar.'); if(!al || !noGrupo(al.id)) return sem('Selecione um membro do seu grupo.'); send({ t: 'pkick', to: al.id }); return true; }
    if(cmd === 'challenge'){ if(!N.on) return sem('Sem conexão com o servidor.'); if(!al) return sem('Selecione um jogador (clique nele ou Tab).'); if(N.mapa !== 'cidade' && N.mapa !== 'dion') return sem('Duelo só na cidade.'); if(N.duelo) return sem('Você já está em um duelo.'); send({ t: 'duel', to: al.id }); return true; }
    if(cmd === 'cancelchallenge'){ if(!N.duelo) return sem('Você não está em um duelo.'); send({ t: 'dueldesiste' }); return true; }
    return false;
  };
  return N;
})();
/* <<< CLAUDE [net] */
