/* status.js — Janela de STATUS igual ao Lineage 2 Interlude (Alt+T / tecla U / botao "Status" do HUD).
   Tudo tirado do cliente (dono 02/12/2026: "o interface.xdat entrega isso tudo junto com os comando do interface.u"):
   - LAYOUT: interface.xdat (exportado em XDAT_Editor_Source/xml/ct0/windows): MainWnd 256x401 (barra de abas L2UI_CH3.MainWndTabBack em y=20, 5 abas 45x41 em x=12+45*i, y=25)
     e DetailStatusWnd 256x335 em y=65 (fundo L2UI_CH3.PlayerStatusWnd.myinfo_back); cada texto/barra na posicao do xdat.
   - LOGICA: interface.u (DetailStatusWnd.uc): barras de 85 px (largura = 85 x valor / maximo), "HP/MaxHP", Exp em %, peso em % com 4 cores (ate 50 / 66,66 / 80 / acima), "PvP / PK".
   - TEXTOS: sysstring-e.dat do cliente (88 Lv, 93 Combat, 94 P. Atk. ... 1432 Status). Cores do xdat (rotulo 163,163,163; valor 176,155,121).
   - NUMEROS: os status nativos do L2 que o servidor calcula (servidor/status_l2.js -> prog.nat): P.Atk, M.Atk, P.Def, M.Def, Accuracy, Evasion, Crit, Atk. Spd, Casting, Speed, CP, STR..MEN.
   Os pontos antigos (for/int/agi/vit) continuam no painel "Pontos" (botao na barra de titulo so quando ha ponto livre). */
(function(){
  if(window.Status) return;
  var T = 'assets/ui/exported/L2UI_CH3/Texture/';
  var P = null, el = null, aberto = false, PESO = null, LOJA = null;
  function esc(t){ return String(t == null ? '' : t).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function S(){ try { if(window.Net && Net.getS) return Net.getS() || window.S || {}; } catch(e){} return window.S || {}; }

  /* ---------------- janela do L2 ---------------- */
  var ROT = '#a3a3a3', VAL = '#b09b79', CLARO = '#dcdcdc';
  var CSS = [
    '#stp{position:fixed;left:20px;top:80px;z-index:9050;width:256px;height:401px;display:none;user-select:none;-webkit-user-select:none;font:11px Tahoma,Arial,sans-serif;color:' + CLARO + ';touch-action:none;}',
    '#stp.on{display:block}',
    '#stp .tb{position:absolute;left:0;top:0;width:256px;height:20px;cursor:grab;background:url("' + T + 'FrameBackLeft.png") no-repeat 0 0,url("' + T + 'FrameBackRight.png") no-repeat 240px 0,url("' + T + 'FrameBackMid.png") repeat-x 0 0;}',
    '#stp .tb b{position:absolute;left:12px;top:4px;font:bold 11px Tahoma,Arial,sans-serif;color:#e2d6b5;text-shadow:0 1px 1px #000;pointer-events:none;}',
    '#stp .tb .x{position:absolute;right:5px;top:3px;width:16px;height:16px;border:0;padding:0;background:url("' + T + 'FrameCloseBtn.png") no-repeat;cursor:pointer;}',
    '#stp .tb .x:hover{background-image:url("' + T + 'frameclosebtn_over.png");}',
    '#stp .tb .pts{position:absolute;right:26px;top:3px;height:14px;padding:0 5px;border:1px solid #8a7038;background:#2a2418;color:#ffd166;font:bold 9px Tahoma,sans-serif;cursor:pointer;line-height:12px;}',
    '#stp .abas{position:absolute;left:0;top:20px;width:256px;height:46px;background:url("' + T + 'MainWndTabBack.png") no-repeat 0 0 / 256px 64px;}',
    '#stp .aba{position:absolute;top:5px;width:45px;height:41px;border:0;padding:0;cursor:pointer;background-repeat:no-repeat;background-position:0 0;background-size:64px 64px;}',
    '#stp .ds{position:absolute;left:0;top:65px;width:256px;height:335px;overflow:hidden;background:url("' + T + 'myinfo_back.png") no-repeat 0 0 / 256px 512px,rgba(8,8,10,.55);}',
    '#stp .t{position:absolute;white-space:nowrap;line-height:12px;height:12px;}',
    '#stp .r{color:' + ROT + ';}',
    '#stp .v{color:' + VAL + ';}',
    '#stp .bar{position:absolute;height:12px;background-repeat:repeat-x;background-size:8px 12px;}',
    '#stp .bt{position:absolute;width:85px;height:12px;line-height:12px;text-align:center;color:' + CLARO + ';text-shadow:0 1px 1px #000;}'
  ].join('\n');

  /* abas do MainWnd (xdat: MainTabCtrl -> DetailStatusWnd, MagicSkillWnd, ActionWnd, ClanWnd, QuestTreeWnd; dica = sysstring 194/196/197/895/198) */
  var ABAS = [ ['Status (Alt+T)', null], ['Skills & Magic (Alt+K)', function(){ if(typeof window.toggleSk === 'function'){ Status.toggle(false); window.toggleSk(true); } }],
    ['Actions (Alt+C)', null], ['Clan Action (Alt+N)', null], ['Quests (Alt+U)', null] ];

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
      if(a === 'pts') return Pontos.toggle();
      if(a === 'aba'){ var f = ABAS[+b.getAttribute('data-i')][1]; if(f) f(); }
    });
    el.addEventListener('mouseover', function(ev){ var b = ev.target.closest && ev.target.closest('.aba'); if(b && !b.classList.contains('on')) b.style.backgroundImage = 'url("' + T + 'mainwndtabbtn' + (+b.getAttribute('data-i') + 1) + '_over.png")'; });
    el.addEventListener('mouseout', function(ev){ var b = ev.target.closest && ev.target.closest('.aba'); if(b) b.style.backgroundImage = 'url("' + T + 'MainWndTabBtn' + (+b.getAttribute('data-i') + 1) + (b.classList.contains('on') ? 'On' : '') + '.png")'; });
    if(window.L2Drag && L2Drag.makeDraggable) L2Drag.makeDraggable(el, { id: 'stp', storageKey: 'isblade.pos_l2_stp', width: 256, height: 401, defaultPos: { x: 20, y: 80 },
      canDrag: function(e){ return !!(e.target && e.target.closest && e.target.closest('.tb') && !e.target.closest('button')); } });
  }

  function t(x, y, txt, cls, extra){ return '<div class="t ' + (cls || '') + '" style="left:' + x + 'px;top:' + y + 'px;' + (extra || '') + '">' + txt + '</div>'; }
  function tv(x, y, w, txt, al){ return '<div class="t v" style="left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;text-align:' + (al || 'right') + ';">' + txt + '</div>'; }
  function barra(x, y, val, max, tex){ var w = max > 0 ? (val < max ? Math.floor(85 * val / max) : 85) : 0; return '<div class="bar" style="left:' + x + 'px;top:' + y + 'px;width:' + Math.max(0, w) + 'px;background-image:url(\'' + T + tex + '\')"></div>'; }

  function render(){
    if(!el || !P) return;
    var s = S(), n = s.nat || {}, at = n.atr || {}, c = (P.classes || {})[s.classe] || {};
    var nome = s.nome || (function(){ try { return localStorage.getItem('isblade.player_name'); } catch(e){ return ''; } })() || 'Ikarus';
    var hp = Math.max(0, Math.round(s.php !== undefined ? s.php : (s.pmax || 0))), hpM = Math.round(s.pmax || n.hp || 0);
    var mpM = s.mpMax || n.mp || 0, mp = Math.max(0, Math.round(s.mp !== undefined ? s.mp : mpM));
    var cpM = s.cpMax || n.cp || 0, cp = Math.max(0, Math.round(s.cp !== undefined ? s.cp : cpM));
    var need = s.need || 1, xp = Math.min(100, Math.max(0, (s.xp || 0) / need * 100)), xpTxt = (Math.floor(xp * 100) / 100).toFixed(2);
    var carga = n.carga || 69000, peso = pesoCarregado(), pp = carga > 0 ? 100 * peso / carga : 0;
    var wTex = pp <= 50 ? 'ps_weightbar1.png' : pp <= 66.66 ? 'ps_weightbar2.png' : pp <= 80 ? 'ps_weightbar3.png' : 'ps_weightbar4.png';
    var cla = s.cla || '', num = function(v){ return v === undefined || v === null ? '-' : String(Math.round(v)); };
    var h = [
      '<div class="tb"><b>' + esc('Status') + '</b>' + ((s.pontos | 0) > 0 ? '<button type="button" class="pts" data-a="pts" title="Pontos de atributo (sistema antigo do IS BLADE)">Pontos ' + (s.pontos | 0) + '</button>' : '') + '<button type="button" class="x" data-a="x" title="Fechar (Esc)"></button></div>',
      '<div class="abas">'
    ];
    ABAS.forEach(function(a, i){ h.push('<button type="button" class="aba' + (i === 0 ? ' on' : '') + '" data-a="aba" data-i="' + i + '" title="' + esc(a[0]) + '" style="left:' + (12 + i * 45) + 'px;background-image:url(\'' + T + 'MainWndTabBtn' + (i + 1) + (i === 0 ? 'On' : '') + '.png\');' + (a[1] || i === 0 ? '' : 'cursor:default;') + '"></button>'); });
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

  var timer = null;
  window.Status = {
    toggle: function(f){
      carrega(function(){
        if(!el) build();
        aberto = (f === undefined) ? !aberto : !!f;
        el.classList.toggle('on', aberto);
        clearInterval(timer); timer = null;
        if(aberto){
          try { document.exitPointerLock && document.exitPointerLock(); } catch(e){}
          render(); timer = setInterval(render, 500);       /* HP/MP/CP mudam em combate: a janela acompanha (o L2 atualiza a cada UserInfo) */
          if(window.L2Drag && L2Drag.bringToFront) L2Drag.bringToFront(el);
        } else Pontos.toggle(false);
        if(window.UIJanelas) UIJanelas.notificar('stp', aberto);
      });
    },
    abrir: function(){ Status.toggle(true); },
    fechar: function(){ Status.toggle(false); },
    refresh: function(){ if(aberto) render(); Pontos.refresh(); },
    isOpen: function(){ return aberto; }
  };

  /* ---------------- painel antigo de pontos (for/int/agi/vit) ---------------- */
  var Pontos = (function(){
    var pel = null, pab = false, pend = { for: 0, int: 0, agi: 0, vit: 0 }, ATTRS = ['for', 'int', 'agi', 'vit'];
    var PCSS = [
      '#stpPts{position:fixed;z-index:9600;width:300px;background:#0c101a url("assets/ui/statusback.png") repeat;border:2px solid #3c301c;box-shadow:inset 0 0 0 1px #8a7038,0 12px 36px rgba(0,0,0,.85);color:#eaf2ff;font:12px Tahoma,Arial,sans-serif;padding:10px 12px;display:none;}',
      '#stpPts.on{display:block}',
      '#stpPts .hd{display:flex;justify-content:space-between;align-items:center;color:#ffd166;font-weight:bold;margin-bottom:6px}',
      '#stpPts .row{display:flex;align-items:center;gap:4px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,.06)}',
      '#stpPts .row .nm{flex:1}', '#stpPts .row .val{min-width:40px;text-align:right;color:#ffd166;font-weight:bold}',
      '#stpPts button{background:url("assets/ui/SystemWindowButton.png") no-repeat center / 100% 100%;border:1px solid #3c301c;color:#f0e6c8;font:bold 10px Tahoma,sans-serif;min-width:26px;min-height:22px;cursor:pointer;padding:0 5px}',
      '#stpPts button:disabled{opacity:.35;cursor:default}', '#stpPts .foot{display:flex;gap:6px;margin-top:8px}', '#stpPts .foot button{flex:1}'
    ].join('\n');
    function livres(){ return Math.max(0, (S().pontos | 0) - gastos()); }
    function gastos(){ return pend.for + pend.int + pend.agi + pend.vit; }
    function build(){
      var st = document.createElement('style'); st.textContent = PCSS; document.head.appendChild(st);
      pel = document.createElement('div'); pel.id = 'stpPts'; document.body.appendChild(pel);
      pel.addEventListener('pointerdown', function(ev){ ev.stopPropagation(); });
      pel.addEventListener('click', function(ev){
        var b = ev.target.closest && ev.target.closest('button'); if(!b) return; ev.stopPropagation();
        var a = b.getAttribute('data-a'), k = b.getAttribute('data-k');
        if(a === 'x') return toggle(false);
        if(a === 'mais') pend[k] += Math.min(+b.getAttribute('data-n'), livres());
        else if(a === 'menos') pend[k] = Math.max(0, pend[k] - 1);
        else if(a === 'max') pend[k] += livres();
        else if(a === 'ok'){ if(gastos() > 0 && window.Net && Net.attr(pend)) pend = { for: 0, int: 0, agi: 0, vit: 0 }; }
        else if(a === 'reset'){ if(window.Net && Net.attrReset()) pend = { for: 0, int: 0, agi: 0, vit: 0 }; }
        render();
      });
    }
    function render(){
      if(!pel || !pab) return;
      var s = S(), st = s.atr || s.attr || {}, on = !!(window.Net && Net.on), h = ['<div class="hd"><span>Pontos livres: ' + livres() + '</span><button data-a="x">X</button></div>'];
      ATTRS.forEach(function(k){
        var meta = ((P && P.atributos) || {})[k] || { nome: k }, v = (st[k] | 0) + pend[k];
        h.push('<div class="row"><div class="nm">' + esc(meta.nome) + '</div><div class="val">' + v + (pend[k] ? ' +' + pend[k] : '') + '</div>' +
          '<button data-a="menos" data-k="' + k + '"' + (pend[k] ? '' : ' disabled') + '>-</button><button data-a="mais" data-n="1" data-k="' + k + '"' + (livres() && on ? '' : ' disabled') + '>+</button>' +
          '<button data-a="mais" data-n="10" data-k="' + k + '"' + (livres() > 1 && on ? '' : ' disabled') + '>+10</button><button data-a="max" data-k="' + k + '"' + (livres() && on ? '' : ' disabled') + '>Max</button></div>');
      });
      h.push('<div class="foot"><button data-a="ok"' + (gastos() && on ? '' : ' disabled') + '>Confirmar</button><button data-a="reset"' + (on ? '' : ' disabled') + '>Resetar</button></div>');
      pel.innerHTML = h.join('');
    }
    function toggle(f){
      if(!pel){ if(f === false) return; build(); }
      pab = (f === undefined) ? !pab : !!f; pel.classList.toggle('on', pab);
      if(pab){ pend = { for: 0, int: 0, agi: 0, vit: 0 }; var r = el && el.getBoundingClientRect(); pel.style.left = Math.min(window.innerWidth - 310, (r ? r.right : 280) + 6) + 'px'; pel.style.top = (r ? r.top + 20 : 100) + 'px'; render(); }
    }
    return { toggle: toggle, refresh: function(){ if(pab){ if(gastos() > (S().pontos | 0)) pend = { for: 0, int: 0, agi: 0, vit: 0 }; render(); } } };
  })();
})();
