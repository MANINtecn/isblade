/* status.js — Janela de STATUS igual ao Lineage 2 Interlude (Alt+T / tecla U / botao "Status" do HUD).
   Tudo tirado do cliente (dono 02/12/2026: "o interface.xdat entrega isso tudo junto com os comando do interface.u"):
   - LAYOUT: interface.xdat (exportado em XDAT_Editor_Source/xml/ct0/windows): MainWnd 256x401 (barra de abas L2UI_CH3.MainWndTabBack em y=20, 5 abas 45x41 em x=12+45*i, y=25)
     e DetailStatusWnd 256x335 em y=65 (fundo L2UI_CH3.PlayerStatusWnd.myinfo_back); cada texto/barra na posicao do xdat.
   - LOGICA: interface.u (DetailStatusWnd.uc): barras de 85 px (largura = 85 x valor / maximo), "HP/MaxHP", Exp em %, peso em % com 4 cores (ate 50 / 66,66 / 80 / acima), "PvP / PK".
   - TEXTOS: sysstring-e.dat do cliente (88 Lv, 93 Combat, 94 P. Atk. ... 1432 Status). Cores do xdat (rotulo 163,163,163; valor 176,155,121).
   - NUMEROS: os status nativos do L2 que o servidor calcula (servidor/status_l2.js -> prog.nat): P.Atk, M.Atk, P.Def, M.Def, Accuracy, Evasion, Crit, Atk. Spd, Casting, Speed, CP, STR..MEN.
   Atributos SO do L2 (dono 02/12/2026): STR..MEN do molde da classe; o sistema antigo de pontos (for/int/agi/vit) saiu. */
(function(){
  if(window.Status) return;
  var T = 'assets/ui/exported/L2UI_CH3/Texture/', TK = 'assets/ui/ikarustm/';      /* [hud-l2c 05/12/2026] TK = tema carmesim (IkarusTM do 300x): moldura, fechar e abas */
  var P = null, el = null, aberto = false, PESO = null, LOJA = null;
  function esc(t){ return String(t == null ? '' : t).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function S(){ try { if(window.Net && Net.getS) return Net.getS() || window.S || {}; } catch(e){} return window.S || {}; }

  /* ---------------- janela do L2 ---------------- */
  var ROT = '#a3a3a3', VAL = '#b09b79', CLARO = '#dcdcdc';
  var CSS = [
    '#stp{position:fixed;left:20px;top:80px;z-index:9050;width:256px;height:401px;display:none;user-select:none;-webkit-user-select:none;font:11px Tahoma,Arial,sans-serif;color:' + CLARO + ';touch-action:none;}',
    '#stp.on{display:block}',
    '#stp .tb{position:absolute;left:0;top:0;width:256px;height:20px;cursor:grab;background:url("' + TK + 'FrameBackLeft.png") no-repeat 0 0,url("' + TK + 'FrameBackRight.png") no-repeat 240px 0,url("' + TK + 'FrameBackMid.png") repeat-x 0 0;}',
    '#stp .tb b{position:absolute;left:12px;top:4px;font:bold 11px Tahoma,Arial,sans-serif;color:#e2d6b5;text-shadow:0 1px 1px #000;pointer-events:none;}',
    '#stp .tb .x{position:absolute;right:5px;top:3px;width:16px;height:16px;border:0;padding:0;background:url("' + TK + 'FrameCloseBtn.png") no-repeat;cursor:pointer;}',
    '#stp .tb .x:hover{background-image:url("' + TK + 'frameclosebtn_over.png");}',
    '#stp .abas{position:absolute;left:0;top:20px;width:256px;height:46px;background:url("' + TK + 'MainWndTabBack.png") no-repeat 0 0 / 256px 64px;}',
    '#stp .aba{position:absolute;top:5px;width:45px;height:41px;border:0;padding:0;cursor:pointer;background-repeat:no-repeat;background-position:0 0;background-size:64px 64px;}',
    '#stp .ds{position:absolute;left:0;top:65px;width:256px;height:335px;overflow:hidden;background:url("' + T + 'myinfo_back.png") no-repeat 0 0 / 256px 512px,rgba(8,8,10,.55);}',
    '#stp .t{position:absolute;white-space:nowrap;line-height:12px;height:12px;}',
    '#stp .r{color:' + ROT + ';}',
    '#stp .v{color:' + VAL + ';}',
    '#stp .bar{position:absolute;height:12px;background-repeat:repeat-x;background-size:8px 12px;}',
    '#stp .ms{position:absolute;left:0;top:65px;width:256px;height:335px;background:url("' + T + 'skill_back.png") no-repeat 0 0 / 256px 512px;}',
    '#stp .ms .tab{position:absolute;top:8px;width:94px;height:23px;border:0;padding:0;cursor:pointer;font:11px Tahoma,Arial,sans-serif;color:#b4b4b4;background:url("' + T + 'skill_tab2.png") no-repeat 0 0 / 128px 32px;}',
    '#stp .ms .tab.on{color:#f0e2bd;background-image:url("' + T + 'skill_tab1.png");}',
    '#stp .ms .tab:not(.on):hover{background-image:url("' + T + 'skill_tab2_over.png");}',
    '#stp .ms .gr{position:absolute;left:9px;top:40px;width:239px;height:280px;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;}',
    '#stp .ms .ic{position:absolute;width:32px;height:32px;background:#000 center/32px 32px no-repeat;cursor:pointer;}',
    '#stp .ms .ic.tr{filter:grayscale(1) brightness(.55);cursor:default;}',
    '#stp .ms .ic.sel{outline:1px solid #f5c451;}',
    '#stp .ms .ic b{position:absolute;right:0;bottom:-1px;font:bold 9px Tahoma,Arial;color:#fff;text-shadow:0 0 2px #000,0 0 2px #000;}',
    /* [descricao 26/12/2026] dono: "nao consigo clicar nelas e abrir a descricao": janela de informacao no molde da do item do L2 */
    '#skInf{position:fixed;z-index:10020;display:none;width:236px;max-width:calc(100vw - 16px);box-sizing:border-box;padding:8px 10px;background:rgba(10,9,8,.95);border:1px solid #6b5a3a;box-shadow:0 0 0 1px #000,0 6px 18px rgba(0,0,0,.6);font:11px/1.45 Tahoma,Arial,sans-serif;color:#dcdcdc;pointer-events:none;}',
    '#skInf .si-n{font-weight:bold;font-size:12px;color:#fff;}#skInf .si-n u{text-decoration:none;color:#ffd969;}#skInf .si-t{color:#b09b79;margin-bottom:3px;}#skInf i{font-style:normal;color:#a3a3a3;}#skInf .si-d{margin-top:5px;padding-top:5px;border-top:1px solid #3a3222;color:#e6dcc3;}#skInf .si-x{color:#ff8f7a;margin-top:3px;}',
    '#stp .ms .vz{position:absolute;left:0;top:120px;width:239px;text-align:center;color:#8a8a8a;}',
    '#stp .ac{position:absolute;left:0;top:65px;width:256px;height:335px;background:url("' + T + 'action_back.png") no-repeat 0 0 / 256px 512px;}',
    '#stp .ac .ic{position:absolute;width:32px;height:32px;background:#000 center/32px 32px no-repeat;cursor:pointer;}',
    '#stp .ac .ic:hover{outline:1px solid #b09b79;}',
    '#stp .ac .ic:active{filter:brightness(1.4);}',
    '#stp .bt{position:absolute;width:85px;height:12px;line-height:12px;text-align:center;color:' + CLARO + ';text-shadow:0 1px 1px #000;}'
  ].join('\n');

  /* abas do MainWnd (xdat: MainTabCtrl -> DetailStatusWnd, MagicSkillWnd, ActionWnd, ClanWnd, QuestTreeWnd; dica = sysstring 194/196/197/895/198) */
  var abaI = 0, skAba = 'a';      /* [skills 05/12/2026] aba da MainWnd (0 = DetailStatusWnd, 1 = MagicSkillWnd) e aba de dentro (a = Active, p = Passive) */
  var ABAS = [ ['Status (Alt+T)', function(){ abaI = 0; render(); }], ['Skills & Magic (Alt+K)', function(){ if(typeof window.__skJanela !== 'function' && typeof window.toggleSk === 'function'){ Status.toggle(false); window.toggleSk(true); return; } abaI = 1; render(); }],      /* arena: segue a janela antiga */
    ['Actions (Alt+C)', function(){ abaI = 2; el._acH = null; render(); }],
    ['Clan Action (Alt+N)', function(){ Status.toggle(false); if(window.Net && Net.abrirMenu) Net.abrirMenu('cla'); }],      /* clã: ainda o painel antigo (janela nativa do clã vem depois) */
    ['Quests (Alt+U)', null] ];

  /* [acoes 05/12/2026] ActionWnd do L2 (dono: "o atalho C leva para a maozinha, as actions de sentar, dancar, dar trade, dar PT, sair da PT... acabar com o menu P").
     Lista, nomes, icones (Icon.utx icon.actionNNN) e comandos tirados do actionname-e.dat do cliente; categoria 1 = Basic, 2 = Party, 3 = Social.
     Layout do xdat: fundo L2UI_CH3.ActionWnd.Action_Back; grades de 6 colunas, icone 32, gap 5 x 3 em (18,25) 3 linhas, (18,155) e (18,250) 2 linhas. */
  var ACOES = [
    [1, '001', 'sitstand', 'Sit/Stand', 'Senta ou levanta. (/sit, /stand)'], [1, '002', 'walkrun', 'Walk/Run', 'Alterna entre andar e correr. (/walk, /run)'],
    [1, '003', 'attack', 'Attack', 'Ataca o alvo selecionado.'], [1, '005', 'trade', 'Exchange', 'Pede troca ao jogador selecionado. (/trade)'],
    [1, '007', 'targetnext', 'Next Target', 'Seleciona o jogador mais próximo. (Tab)'], [1, '008', 'Pickup', 'Pick Up', 'Pega o item mais perto no chão. (Z)'],
    [1, '010', 'assist', 'Assist', 'Seleciona o alvo de quem você selecionou. (/assist)'], [1, '018', 'vendor', 'Private Store - Sell', 'Abre uma loja particular de venda. (/vendor)'],
    [1, '028', 'buy', 'Private Store - Buy', 'Abre uma loja particular de compra. (/buy)'], [1, '042', 'manufacture', 'Dwarven Manufacture', 'Oficina dos anões. (/dwarvenmanufacture)', 'dwarf'],
    [1, '036', 'mountdismount', 'Mount/Dismount', 'Monta ou desmonta. (/mount, /dismount)'], [1, '040', 'commend', 'Recommend', 'Recomenda o jogador selecionado. (/evaluate)'],
    [1, '043', 'manufacture2', 'General Manufacture', 'Oficina comum. (/generalmanufacture)'], [1, '044', 'recstartstop', 'Start/End Recording Replay', 'Grava o replay.'],
    [1, '046', 'storefind', 'Find Store', 'Procura lojas particulares. (/findprivatestore)'], [1, '047', 'challenge', 'Duel', 'Desafia o jogador selecionado para um duelo. (/duel)'],
    [1, '048', 'cancelchallenge', 'Withdraw', 'Desiste do duelo. (/withdraw)'],
    [2, '011', 'partyinvite', 'Invite', 'Convida o jogador selecionado para o grupo. (/invite)'], [2, '012', 'partyleave', 'Leave Party', 'Sai do grupo. (/leave)'],
    [2, '013', 'partydismiss', 'Dismiss Party Member', 'Tira o jogador selecionado do grupo (só o líder). (/dismiss)'], [2, '019', 'partymatching', 'Party Matching', 'Procura grupo. (/partymatching)'],
    [2, '041', 'leaderchange', 'Change of Party Leader', 'Passa a liderança ao jogador selecionado. (/changepartyleader)'],
    [2, '045', 'invitechannel', 'Guild Invitation', 'Convida o grupo selecionado para o canal de comando. (/channelinvite)'], [2, '049', 'partychallenge', 'Party Duel', 'Duelo de grupo contra o grupo selecionado. (/partyduel)'],
    [3, '015', 'socialhello', 'Greeting', '/socialhello'], [3, '016', 'socialvictory', 'Victory', '/socialvictory'], [3, '017', 'socialcharge', 'Advance', '/socialcharge'],
    [3, '024', 'socialyes', 'Yes', '/socialyes'], [3, '025', 'socialno', 'No', '/socialno'], [3, '026', 'socialbow', 'Bow', '/socialbow'],
    [3, '029', 'socialunaware', 'Unaware', '/socialunaware'], [3, '030', 'socialwaitinga', 'Social Waiting', '/socialwaiting'], [3, '031', 'sociallaugh', 'Laugh', '/sociallaugh'],
    [3, '032', 'socialapplause', 'Applaud', '/socialapplause'], [3, '033', 'socialdance', 'Dance', '/socialdance'], [3, '034', 'socialsad', 'Sorrow', '/socialsad']
  ];
  function executaAcao(cmd, nome){
    var ok = false; try { ok = !!(window.Net && Net.acao && Net.acao(cmd)); } catch(e){}
    if(!ok && window.Chat && Chat.sistema) Chat.sistema(nome + ': em breve.');
  }

  /* [acoes 29/12/2026] dono: arrastar a acao para a barra (PC) ou para os 3 espacos do celular */
  function cargaAcao(i){ var q = ACOES[i]; return q ? { type: 'acao', id: q[2], name: q[3], ico: 'assets/ui/acoes/action' + q[1] + '.png' } : null; }
  window.__acaoL2 = executaAcao; window.__acaoCarga = function(cmd){ for(var i = 0; i < ACOES.length; i++) if(ACOES[i][2] === cmd) return cargaAcao(i); return null; };

  function css(){ var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }
  function carrega(cb){
    var falta = 3, fim = function(){ if(--falta === 0) cb && cb(); };
    if(P) fim(); else fetch('data/progressao.json').then(function(r){ return r.json(); }).then(function(j){ P = j; fim(); }).catch(function(){ P = {}; fim(); });
    if(PESO) fim(); else fetch('data/l2_pesos.json').then(function(r){ return r.json(); }).then(function(j){ PESO = j; fim(); }).catch(function(){ PESO = {}; fim(); });
    if(LOJA) fim(); else fetch('data/loja.json').then(function(r){ return r.json(); }).then(function(j){ LOJA = j; fim(); }).catch(function(){ LOJA = {}; fim(); });
  }

  /* peso carregado: soma do peso do L2 de cada item (data/l2_pesos.json) + consumiveis; o inventario usa a mesma conta */
  function pesoCarregado(){
    var D = window.__invDados ? window.__invDados() : {}, inv = D.inv || window.INV || { items: [] }, itm = D.itm || {}, bases = {}, tot = 0, cons = D.consum || {};
    (itm.bases || []).forEach(function(b){ bases[b.id] = b; });
    (inv.items || []).forEach(function(it){ var b = bases[it.base]; if(b && b.l2 && b.l2.id) tot += (PESO[b.l2.id] || 0) * Math.max(1, it.q | 0 || 1); });
    var cd = (LOJA && LOJA.consumiveis) || {};
    for(var k in cons){ var c = cd[k]; if(c && c.l2) tot += (PESO[c.l2] || 0) * (cons[k] | 0); }
    return tot;
  }
  window.L2Peso = { carregado: function(){ return PESO ? pesoCarregado() : 0; }, pronto: function(){ return !!PESO; } };

  function build(){
    css(); el = document.createElement('div'); el.id = 'stp'; document.body.appendChild(el);
    el.addEventListener('pointerdown', function(ev){ ev.stopPropagation(); });
    el.addEventListener('click', function(ev){
      var b = ev.target.closest && ev.target.closest('[data-a]'); if(!b) return; ev.stopPropagation();
      var a = b.getAttribute('data-a');
      if(a === 'x') return Status.toggle(false);
      if(a === 'aba'){ var f = ABAS[+b.getAttribute('data-i')][1]; if(f){ el._skH = null; f(); } }
      if(a === 'ac'){ var q = ACOES[+b.getAttribute('data-i')]; if(q) executaAcao(q[2], q[3]); return; }
      if(a === 'ska' || a === 'skp'){ skAba = a === 'ska' ? 'a' : 'p'; el._skH = null; render(); }
      if(a === 'ic') infoSk(b, true);
      if(a === 'ic' && skAba === 'a' && !b.classList.contains('tr') && typeof window.__skParaBarra === 'function'){ var on = b.classList.contains('sel'); [].forEach.call(el.querySelectorAll('.ic.sel'), function(q){ q.classList.remove('sel'); }); window.__skParaBarra(on ? -1 : +b.getAttribute('data-i')); if(!on) b.classList.add('sel'); }
    });
    el.addEventListener('pointerover', function(ev){ if(ev.pointerType !== 'mouse') return; var b = ev.target.closest && ev.target.closest('.ms .ic'); if(b) infoSk(b); else if(infEl && !infEl._fixo) someInfo(); });
    el.addEventListener('pointerleave', function(ev){ if(ev.pointerType === 'mouse') someInfo(); });
    document.addEventListener('pointerdown', function(ev){ if(infEl && infEl.style.display !== 'none' && !(ev.target.closest && ev.target.closest('#stp .ms .ic'))) someInfo(); }, true);
    el.addEventListener('dragstart', someInfo);
    el.addEventListener('mouseover', function(ev){ var b = ev.target.closest && ev.target.closest('.aba'); if(b && !b.classList.contains('on')) b.style.backgroundImage = 'url("' + T + 'mainwndtabbtn' + (+b.getAttribute('data-i') + 1) + '_over.png")'; });
    el.addEventListener('mouseout', function(ev){ var b = ev.target.closest && ev.target.closest('.aba'); if(b) b.style.backgroundImage = 'url("' + TK + 'MainWndTabBtn' + (+b.getAttribute('data-i') + 1) + (b.classList.contains('on') ? 'On' : '') + '.png")'; });
    /* [arrasta-toque 26/12/2026] celular: puxa a skill com o dedo ate o botao de atalho */
    if(window.QUAL && QUAL.touch) el.addEventListener('pointerdown', function(ev){ var ba = ev.target.closest && ev.target.closest('.ac .ic'); if(ba){ if(window.__mbArrasta) window.__mbArrasta(ev, cargaAcao(+ba.getAttribute('data-i'))); return; } var b = ev.target.closest && ev.target.closest('.ms .ic:not(.tr)'), pl = b && skAba === 'a' && typeof window.__skPayload === 'function' && window.__skPayload(+b.getAttribute('data-i')); if(pl && window.__mbArrasta) window.__mbArrasta(ev, pl); });
    el.addEventListener('dragstart', function(ev){ if(window.QUAL && QUAL.touch){ ev.preventDefault(); return; } var b = ev.target.closest && ev.target.closest('.ic'); if(!b) return; var ac = b.getAttribute('data-a') === 'ac'; if(!ac && typeof window.__skPayload !== 'function') return; var pl = ac ? cargaAcao(+b.getAttribute('data-i')) : window.__skPayload(+b.getAttribute('data-i')); if(!pl){ ev.preventDefault(); return; } window._selectedSkillToPlace = pl; ev.dataTransfer.setData('text/plain', JSON.stringify(pl)); ev.dataTransfer.setData('application/json', JSON.stringify(pl)); });
    if(window.L2Drag && L2Drag.makeDraggable) L2Drag.makeDraggable(el, { id: 'stp', storageKey: 'isblade.pos_l2_stp', width: 256, height: 401, defaultPos: { x: 20, y: 80 },
      canDrag: function(e){ return !!(e.target && e.target.closest && e.target.closest('.tb') && !e.target.closest('button')); } });
  }

  function t(x, y, txt, cls, extra){ return '<div class="t ' + (cls || '') + '" style="left:' + x + 'px;top:' + y + 'px;' + (extra || '') + '">' + txt + '</div>'; }
  function tv(x, y, w, txt, al){ return '<div class="t v" style="left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;text-align:' + (al || 'right') + ';">' + txt + '</div>'; }
  function barra(x, y, val, max, tex){ var w = max > 0 ? (val < max ? Math.floor(85 * val / max) : 85) : 0; return '<div class="bar" style="left:' + x + 'px;top:' + y + 'px;width:' + Math.max(0, w) + 'px;background-image:url(\'' + T + tex + '\')"></div>'; }

  function render(){
    if(!el || !P) return;
    if(abaI === 1) return renderSk();
    if(abaI === 2) return renderAc();
    var s = S(), n = (typeof window.natComBuffL2 === 'function' ? window.natComBuffL2(s.nat || {}) : s.nat) || {}, at = n.atr || {}, c = (P.classes || {})[s.classe] || {};
    var nome = s.nome || (function(){ try { return localStorage.getItem('isblade.player_name'); } catch(e){ return ''; } })() || 'Ikarus';
    var hp = Math.max(0, Math.round(s.php !== undefined ? s.php : (s.pmax || 0))), hpM = Math.round(s.pmax || n.hp || 0);
    var mpM = s.mpMax || n.mp || 0, mp = Math.max(0, Math.round(s.mp !== undefined ? s.mp : mpM));
    var cpM = s.cpMax || n.cp || 0, cp = Math.max(0, Math.round(s.cp !== undefined ? s.cp : cpM));
    var need = s.need || 1, xp = Math.min(100, Math.max(0, (s.xp || 0) / need * 100)), xpTxt = (Math.floor(xp * 100) / 100).toFixed(2);
    var carga = n.carga || 69000, peso = pesoCarregado(), pp = carga > 0 ? 100 * peso / carga : 0;
    var wTex = pp <= 50 ? 'ps_weightbar1.png' : pp <= 66.66 ? 'ps_weightbar2.png' : pp <= 80 ? 'ps_weightbar3.png' : 'ps_weightbar4.png';
    var cla = s.cla || '', num = function(v){ return v === undefined || v === null ? '-' : String(Math.round(v)); };
    var h = [
      '<div class="tb"><b>' + esc('Status') + '</b><button type="button" class="x" data-a="x" title="Fechar (Esc)"></button></div>',
      '<div class="abas">'
    ];
    ABAS.forEach(function(a, i){ h.push('<button type="button" class="aba' + (i === 0 ? ' on' : '') + '" data-a="aba" data-i="' + i + '" title="' + esc(a[0]) + '" style="left:' + (12 + i * 45) + 'px;background-image:url(\'' + TK + 'MainWndTabBtn' + (i + 1) + (i === 0 ? 'On' : '') + '.png\');' + (a[1] || i === 0 ? '' : 'cursor:default;') + '"></button>'); });
    h.push('</div><div class="ds">',
      /* nome, cla, nivel (DetailStatusWnd: txtName1 15,9 | txtHeadPledge 15,25 + txtPledge 68,25 | txtLvHead 15,46 + txtLvName 33,46 | txtHeadRank 150,46 + txtRank 188,46) */
      t(15, 9, esc(nome), '', 'color:' + CLARO + ';font-weight:bold;'),
      t(15, 25, 'Clan', 'r'), t(68, 25, cla ? esc(cla) : 'No Clan', '', 'color:' + (cla ? VAL : '#fff') + ';'),
      t(15, 46, 'Lv', 'r'), t(33, 46, (s.lvl || 1) + ' ' + esc(c.nome || ''), 'v'),
      t(150, 46, 'Status', 'r'), t(188, 46, 'Normal', 'v'),
      /* barras (texHP 35,59 | texMP 35,73 | texExp 35,87 | texCP 156,59 | texWeight 156,73; 85 x 12) */
      barra(35, 59, hp, hpM, 'ps_hpbar.png'), barra(35, 73, mp, mpM, 'ps_mpbar.png'), barra(35, 87, Math.floor(xp), 100, 'ps_expbar.png'),
      barra(156, 59, cp, cpM, 'ps_cpbar.png'), barra(156, 73, Math.min(peso, carga), carga, wTex),
      '<div class="bt" style="left:35px;top:59px">' + hp + '/' + hpM + '</div>',
      '<div class="bt" style="left:35px;top:73px">' + mp + '/' + mpM + '</div>',
      '<div class="bt" style="left:35px;top:87px;color:#b4b4b4">' + xpTxt + '%</div>',
      '<div class="bt" style="left:156px;top:59px">' + cp + '/' + cpM + '</div>',
      '<div class="bt" style="left:156px;top:73px" title="' + peso + ' / ' + carga + '">' + (Math.floor(pp * 100) / 100).toFixed(2) + '%</div>',
      '<div class="bt" style="left:156px;top:87px;color:' + VAL + '">' + (s.sp | 0) + '</div>',
      /* Combat (93) */
      t(22, 110, 'Combat', '', 'color:' + CLARO + ';'),
      t(16, 132, 'P. Atk.', 'r'), t(16, 147, 'P. Def.', 'r'), t(16, 162, 'Accuracy', 'r'), t(16, 177, 'Crit. Rate', 'r'), t(16, 192, 'Atk. Spd.', 'r'),
      t(137, 132, 'M. Atk.', 'r'), t(137, 147, 'M. Def.', 'r'), t(137, 162, 'Evasion', 'r'), t(137, 177, 'Speed', 'r'), t(137, 192, 'Casting Spd.', 'r'),
      tv(65, 132, 49, num(n.pa)), tv(65, 147, 49, num(n.pd)), tv(65, 162, 49, num(n.acc)), tv(65, 177, 49, num(n.crj)), tv(65, 192, 49, num(n.spd)),
      tv(186, 132, 49, num(n.ma)), tv(186, 147, 49, num(n.md)), tv(186, 162, 49, num(n.eva)), tv(186, 177, 49, num(n.run)), tv(186, 192, 49, num(n.cast)),
      /* Basic (103) */
      t(22, 214, 'Basic', '', 'color:' + CLARO + ';'),
      t(16, 236, 'STR', 'r'), t(96, 236, 'DEX', 'r'), t(177, 236, 'CON', 'r'), t(16, 251, 'INT', 'r'), t(96, 251, 'WIT', 'r'), t(177, 251, 'MEN', 'r'),
      tv(30, 236, 70, num(at.str), 'center'), tv(113, 236, 70, num(at.dex), 'center'), tv(194, 236, 70, num(at.con), 'center'),
      tv(30, 251, 70, num(at.int), 'center'), tv(113, 251, 70, num(at.wit), 'center'), tv(194, 251, 70, num(at.men), 'center'),
      /* Social (100) */
      t(22, 273, 'Social', '', 'color:' + CLARO + ';'),
      t(16, 294, 'Karma', 'r'), t(137, 294, 'PvP/PK', 'r'), t(16, 310, 'Eval. Score', 'r'), t(137, 310, 'Rec. Remaining', 'r'),
      tv(64, 294, 50, String(s.karma | 0)), tv(185, 294, 50, (s.pvp | 0) + ' / ' + (s.pk | 0)), tv(64, 310, 50, '0'), tv(185, 310, 50, '0'),
      '</div>');
    el.innerHTML = h.join('');
  }

  /* [skills 05/12/2026] MagicSkillWnd do L2 (xdat: 256x335 em y=65 da MainWnd, fundo SkillWnd.skill_back, TabCtrl 12,8, grade ItemWindow 239x280 em 9,40:
     6 colunas de 32 px, passo 37 x 35). Ativas = skills aprendidas (arrastar para a barra ou clicar e tocar no slot); Passivas = passivas do aCis da classe. */
  var infEl = null, DESC = null, NUM = null, skLista = [];
  function carregaDesc(){ if(DESC) return; DESC = {}; NUM = {};
    fetch('data/skills_desc.json?v=2').then(function(r){ return r.json(); }).then(function(j){ DESC = j; }).catch(function(e){ console.warn('[skills]', e); });
    fetch('data/l2_skills.json?v=3').then(function(r){ return r.json(); }).then(function(j){ NUM = j.skills || {}; }).catch(function(e){ console.warn('[skills]', e); }); }
  function someInfo(){ if(infEl) infEl.style.display = 'none'; }
  function seg(ms){ return String(Math.round(ms / 100) / 10).replace('.', ',') + ' s'; }
  /* linhas na ordem da janela do L2: nome e nivel, tipo, MP, alcance, tempos e o texto da skill */
  function infoSk(b){
    var k = skLista[+b.getAttribute('data-j')]; if(!k) return; carregaDesc();
    if(!infEl){ infEl = document.createElement('div'); infEl.id = 'skInf'; document.body.appendChild(infEl); }
    var n = (NUM && NUM[k.id]) || {}, mp = n.mp && (n.mp[Math.min(n.mp.length, k.lv) - 1] | 0), h = '', lin = function(r, v){ h += '<div><i>' + r + ' :</i> ' + v + '</div>'; };
    h += '<div class="si-n">' + esc(k.name) + ' <u>Lv ' + k.lv + '</u></div><div class="si-t">' + (k.passiva ? 'Passive Skill' : 'Active Skill') + '</div>';
    if(!k.passiva){
      if(mp) lin('MP Consumption', mp);
      if(k.poder) lin('Power', k.poder);
      if(k.alcance) lin('Range', String(k.alcance).replace('.', ',') + ' m');
      if(k.hit || n.hit) lin('Casting Time', seg(k.hit || n.hit));
      if(k.cd) lin('Reuse Delay', seg(k.cd * 1000));
    }
    var d = (DESC && DESC[k.id]) || (k.desc && k.desc !== k.name ? k.desc : '');
    if(d) h += '<div class="si-d">' + esc(d) + '</div>'; if(k.trava) h += '<div class="si-x">' + esc(k.trava) + '</div>';
    infEl.innerHTML = h; infEl.style.display = 'block';
    var r = b.getBoundingClientRect(), J = el.getBoundingClientRect(), w = infEl.offsetWidth, a = infEl.offsetHeight, x = J.right + 6, y = r.top;
    if(x + w > innerWidth - 4) x = J.left - w - 6; if(x < 4){ x = Math.max(4, Math.min(innerWidth - w - 4, r.left)); y = r.bottom + 6; if(y + a > innerHeight - 4) y = r.top - a - 6; }
    infEl.style.left = x + 'px'; infEl.style.top = Math.max(4, Math.min(innerHeight - a - 4, y)) + 'px';
  }
  function renderSk(){ carregaDesc();
    var D = typeof window.__skJanela === 'function' ? window.__skJanela() : { ativas: [], passivas: [] }, L = skAba === 'a' ? D.ativas : D.passivas, h = [], NV = aberto && skAba === 'a' && window.L2Hud && L2Hud.viuNovas ? L2Hud.viuNovas() : {};      /* [skill-nova] */
    h.push('<div class="tb"><b>Skills &amp; Magic</b><button type="button" class="x" data-a="x" title="Fechar (Esc)"></button></div><div class="abas">');
    ABAS.forEach(function(a, i){ h.push('<button type="button" class="aba' + (i === 1 ? ' on' : '') + '" data-a="aba" data-i="' + i + '" title="' + esc(a[0]) + '" style="left:' + (12 + i * 45) + 'px;background-image:url(\'' + TK + 'MainWndTabBtn' + (i + 1) + (i === 1 ? 'On' : '') + '.png\');' + (a[1] ? '' : 'opacity:.55;cursor:default;') + '"></button>'); });
    h.push('</div><div class="ms">',
      '<button type="button" class="tab' + (skAba === 'a' ? ' on' : '') + '" data-a="ska" style="left:12px">Active Skills</button>',
      '<button type="button" class="tab' + (skAba === 'p' ? ' on' : '') + '" data-a="skp" style="left:107px">Passive Skills</button><div class="gr">');
    skLista = L;
    L.forEach(function(k, j){
      var x = 1 + (j % 6) * 37, y = 1 + Math.floor(j / 6) * 35, dica = k.name + ' (Lv ' + k.lv + ')' + (k.trava ? ' — travada: ' + k.trava : '') + (k.desc ? '\n' + k.desc : '');
      h.push('<div class="ic' + (k.trava ? ' tr' : '') + (NV[k.name] && !k.trava ? ' nova' : '') + '" data-a="ic" data-i="' + (k.i == null ? -1 : k.i) + '"' + (skAba === 'a' && !k.trava ? ' draggable="true"' : '') + ' data-j="' + j + '" aria-label="' + esc(dica) + '" style="left:' + x + 'px;top:' + y + 'px;background-image:url(\'' + esc(k.ico) + '\')"><b>' + k.lv + '</b></div>');
    });
    if(!L.length) h.push('<div class="vz">' + (skAba === 'a' ? 'Nenhuma skill aprendida.' : 'Nenhuma passiva aprendida.') + '</div>');
    h.push('</div></div>');
    var html = h.join(''); if(el._skH !== html){ el.innerHTML = html; el._skH = html; }
  }
  /* [acoes 05/12/2026] ActionWnd: 3 grades (Basic, Party, Social) no fundo nativo */
  function renderAc(){
    var s = S(), raca = String((window.Net && Net.minhaRaca && Net.minhaRaca()) || s.raca || '').toLowerCase(), h = [];
    h.push('<div class="tb"><b>Actions</b><button type="button" class="x" data-a="x" title="Fechar (Esc)"></button></div><div class="abas">');
    ABAS.forEach(function(a, i){ h.push('<button type="button" class="aba' + (i === 2 ? ' on' : '') + '" data-a="aba" data-i="' + i + '" title="' + esc(a[0]) + '" style="left:' + (12 + i * 45) + 'px;background-image:url(\'' + TK + 'MainWndTabBtn' + (i + 1) + (i === 2 ? 'On' : '') + '.png\');' + (a[1] ? '' : 'opacity:.55;cursor:default;') + '"></button>'); });
    h.push('</div><div class="ac">', t(22, 11, 'Basic Actions', '', 'color:' + CLARO + ';'), t(22, 141, 'Party Actions', '', 'color:' + CLARO + ';'), t(22, 235, 'Social Actions', '', 'color:' + CLARO + ';'));
    var y0 = { 1: 25, 2: 155, 3: 250 }, n = { 1: 0, 2: 0, 3: 0 };
    ACOES.forEach(function(q, i){
      if(q[5] && raca.indexOf(q[5]) < 0) return;      /* oficina dos anoes: so anao */
      var j = n[q[0]]++, x = 18 + (j % 6) * 37, y = y0[q[0]] + Math.floor(j / 6) * 35;
      h.push('<div class="ic" draggable="true" data-a="ac" data-i="' + i + '" title="' + esc(q[3] + '\n' + q[4]) + '" style="left:' + x + 'px;top:' + y + 'px;background-image:url(\'assets/ui/acoes/action' + q[1] + '.png\')"></div>');
    });
    h.push('</div>');
    var html = h.join(''); if(el._acH !== html){ el.innerHTML = html; el._acH = html; }
  }
  var timer = null;
  window.Status = {
    toggle: function(f){
      carrega(function(){
        if(!el) build();
        aberto = (f === undefined) ? !aberto : !!f;
        el.classList.toggle('on', aberto); if(!aberto) someInfo();
        clearInterval(timer); timer = null;
        if(aberto){
          try { document.exitPointerLock && document.exitPointerLock(); } catch(e){}
          render(); timer = setInterval(render, 500);       /* HP/MP/CP mudam em combate: a janela acompanha (o L2 atualiza a cada UserInfo) */
          if(window.L2Drag && L2Drag.bringToFront) L2Drag.bringToFront(el);
        }
        if(window.UIJanelas) UIJanelas.notificar('stp', aberto);
      });
    },
    abrir: function(){ Status.toggle(true); },
    fechar: function(){ Status.toggle(false); },
    refresh: function(){ if(aberto) render(); },
    isOpen: function(){ return aberto; },
    acoes: function(){ if(aberto && abaI === 2) return Status.toggle(false); abaI = 2; if(el) el._acH = null; if(aberto) render(); else Status.toggle(true); },
    aba: function(i){ return i === undefined ? abaI : (abaI = i, el && (el._skH = null, el._acH = null), aberto && render()); }
  };
})();
window.abreAcoesL2 = function(){ if(window.Status && Status.acoes) Status.acoes(); };      /* [acoes 05/12] tecla C = aba Actions */
