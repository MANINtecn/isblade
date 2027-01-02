/* Loja dos NPCs (Galladucci, Mammon) e consumiveis (data/loja.json). Tudo passa pelo servidor (servidor/inventario.js): aqui so se mostra e se pede.
   Uso na pagina:  Loja.init({ estado: function(){ return { srv, adena, consum: {id: qtd}, bolsa: [{uid, nome, rar, cor, raridade}] }; },
                               comprar: function(loja, id, qtd){}, vender: function(uid){}, usar: function(id){} });
   Loja.abrir('galladucci') abre a janela; Loja.atualiza() redesenha (chamar quando o inventario muda).
   Tecla H = Pocao de Vida (PC); no celular aparece o botao POCAO com a quantidade.
   Loja.abrir('altran') = ferreiro: encantar arma/armadura (estado().todos = [{uid, nome, rar, cor, raridade, en, slot, equip}]; op.encantar(uid)).
   Loja.abrir('wilford') = armazem da conta (op.arm(k, {uid|qtd}); op.desc(item) -> {nome, cor, raridade}); o servidor manda o bau em Loja.armazem({arm}).
   [graus] op.equip(id) -> {nome, slot, grau, tag, stats, tipo} ou null (arma de outra classe): o comerciante vende equipamento (data/loja.json -> equip); estado().bolsa[].vm = multiplicador de venda do grau.
   Loja.stats(item) = status do item com o bonus do encantamento (a pagina usa nos status e no inventario). */
(function(){
  var L = window.Loja = {}, D = null, op = {}, el = null, lojaAtual = '', quemAtual = '', aba = 'comprar', btn = null;
  var cesta = [], vendaSel = [], selG = null, toqueAnt = {};      /* [grade L2] lista de compra [{id, q}], lista de venda [uid], item marcado na grade ('c:id' / 'v:uid' / 'k:i') */
  fetch('data/loja.json?v=' + Date.now().toString().slice(0, -5)).then(function(r){ return r.json(); }).then(function(j){ D = j; L.atualiza(); }).catch(function(e){ console.warn('Loja: sem data/loja.json', e); });
  L.dados = function(){ return D; };
  /* [30/12/2026 dono] arma Sem grau e D pela metade (data/loja.json -> descontoArma): mesma conta do servidor, na compra e na revenda */
  function baseL2(b){ return b.preco * ((b.slot === 'weapon' && D && D.descontoArma && +D.descontoArma[b.grau || 'sem']) || 1); }
  L.precoL2 = function(b){ return Math.max(1, Math.round(baseL2(b) * 1.15)); };
  L.revendaL2 = function(b){ return Math.floor(baseL2(b) / 2); };
  /* encantamento (data/loja.json -> encantar): bonus nos status, chance e custo da proxima tentativa (o servidor usa as mesmas regras) */
  function E(){ return D && D.encantar; }
  L.bonusEnc = function(n){ var e = E(); n = n | 0; if(!e || !n) return 0; return Math.min(n, e.seguro) * e.bonus.ate_seguro + Math.max(0, n - e.seguro) * e.bonus.acima; };
  L.stats = function(it){ if(!it || !it.stats) return {}; var f = 1 + L.bonusEnc(it.en), o = {}; for(var k in it.stats) o[k] = Math.round(it.stats[k] * f * 10) / 10; return o; };
  function chanceEnc(alvo){ var e = E(); if(alvo <= e.seguro) return 1; for(var i = 0; i < e.chance.length; i++) if(alvo <= e.chance[i][0]) return e.chance[i][1]; return e.chance[e.chance.length - 1][1]; }
  function custoEnc(slot, alvo){ var e = E(); return (slot === 'weapon' ? e.custo.arma : e.custo.armadura) * alvo; }
  var ARM = null; L.armazem = function(m){ ARM = m && m.arm; desenha(); };
  L.nome = function(id){ return (D && D.consumiveis[id] && D.consumiveis[id].nome) || id; };
  function esc(t){ return String(t).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toque(){ return !!(window.QUAL && QUAL.touch); }
  function digitando(){ var a = document.activeElement; return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable)) || !!(window.Chat && Chat.aberto); }
  function monta(){
    if(el) return;
    var st = document.createElement('style');
    st.textContent = '#lojaWin.l2g{width:auto;min-width:318px;padding:10px 12px;border-radius:2px;background:rgba(14,14,14,.97);border-style:solid;border-width:10px 7px 7px 7px;border-image:url("assets/ui/exported/L2UI_CH3/Texture/l2_npc_window.png") 10 7 7 7 fill stretch;box-shadow:0 10px 35px rgba(0,0,0,.9);color:#b8b0a2;font:11px Tahoma,Arial,sans-serif}#lojaWin.l2g .hd b{color:#e8d9b0;letter-spacing:.08em}#lojaWin.l2g button{background:url("assets/ui/SystemWindowButton.png") no-repeat center / 100% 100%;border:1px solid #3c301c;border-radius:2px;color:#f0e6c8;font:700 11px Tahoma,sans-serif;text-shadow:0 1px 2px #000;padding:5px 12px}#lojaWin.l2g button:hover:not(:disabled){background-image:url("assets/ui/SystemWindowButton_click.png");border-color:#d4af37;color:#fff}#lojaWin.l2g button.on{border-color:#d4af37;color:#ffd166}#lojaWin.l2g button:disabled{opacity:.4;cursor:default}' +
      '#lojaWin{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(520px,94vw);max-height:84vh;overflow:auto;z-index:10001;display:none;padding:12px 14px;border-radius:10px;' +
      'background:linear-gradient(rgba(16,26,48,.98),rgba(6,10,20,.98));box-shadow:inset 0 0 0 2px #5a7ea6,0 0 30px rgba(0,0,0,.8);color:#e4edf8;font:13px system-ui,sans-serif}' +
      '#lojaWin .hd{display:flex;align-items:center;gap:10px;margin-bottom:8px}#lojaWin .hd b{letter-spacing:.15em}#lojaWin .ad{margin-left:auto;color:#f5c451;font-weight:700}' +
      '#lojaWin button{pointer-events:auto;cursor:pointer;font:inherit;font-weight:700;color:#e8f0ff;background:#16223d;border:1px solid #2b3a63;border-radius:6px;padding:6px 10px}#lojaWin button.on{background:#2b3a63}' +
      '#lojaWin .ln{display:flex;align-items:center;gap:8px;padding:7px 4px;border-bottom:1px solid rgba(90,126,166,.25)}#lojaWin .ln .n{flex:1}#lojaWin .ln small{display:block;color:#9fb0cc}#lojaWin .pr{color:#f5c451;min-width:70px;text-align:right}#lojaWin .ico{flex:none;display:flex;align-items:center;justify-content:center;width:40px;height:40px;background:rgba(6,10,20,.85);border:1px solid #2c3a5c;clip-path:polygon(0 5px,5px 0,calc(100% - 5px) 0,100% 5px,100% calc(100% - 5px),calc(100% - 5px) 100%,5px 100%,0 calc(100% - 5px))}' +
      '#lojaWin .gr{display:grid;grid-template-columns:repeat(8,36px);grid-auto-rows:36px;gap:2px;padding:4px;background:rgba(0,0,0,.55);border:1px solid #3c301c;box-shadow:inset 0 0 0 1px #000;max-height:156px;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:#6b5a3a #1a1712}' +
      '#lojaWin .gr.min{max-height:80px;min-height:80px}#lojaWin .cel{position:relative;width:36px;height:36px;box-sizing:border-box;background:linear-gradient(#1b1b1d,#111113);border:1px solid #2e2a22;box-shadow:inset 0 0 0 1px #000,inset 0 2px 4px rgba(0,0,0,.8);cursor:pointer;display:flex;align-items:center;justify-content:center}' +
      '#lojaWin .cel.vz{cursor:default;opacity:.55}#lojaWin .cel:not(.vz):hover{border-color:#d4af37}#lojaWin .cel.sel{border-color:#ffd166;box-shadow:0 0 6px #ffd166,inset 0 0 0 1px #000}#lojaWin .cel img{width:32px;height:32px;display:block;pointer-events:none}#lojaWin .cel .ico{width:32px;height:32px;border:none;background:none;clip-path:none}#lojaWin .cel .ico img,#lojaWin .cel svg{max-width:32px;max-height:32px}' +
      '#lojaWin .cel .qt{position:absolute;right:1px;bottom:0;font:700 9px Tahoma,sans-serif;color:#fff;text-shadow:0 0 2px #000,0 1px 1px #000;pointer-events:none}#lojaWin .cel.caro::after{content:"";position:absolute;inset:0;background:rgba(120,0,0,.35);pointer-events:none}' +
      '#lojaWin .tt{font:11px Tahoma,sans-serif;color:#b09b79;margin:8px 0 3px;display:flex;justify-content:space-between}#lojaWin .info{min-height:52px;margin-top:6px;padding:6px 8px;background:rgba(9,13,22,.9);border:1px solid #3c301c;font:11px Tahoma,sans-serif;color:#cfc6b4}#lojaWin .info b{color:#ffd166;font-size:12px}#lojaWin .info small{display:block;color:#8fa4c2;margin-top:2px}' +
      /* [janela-fixa 01/01/2027] dono: a loja mudava de tamanho a cada item clicado. Largura e caixa de descricao fixas: texto comprido rola dentro dela e os botoes ficam sempre no mesmo lugar */
      '#lojaWin.l2g{width:352px;max-width:94vw;max-height:96vh;box-sizing:border-box;scrollbar-width:none}#lojaWin.l2g::-webkit-scrollbar{display:none}#lojaWin .info.fx{height:210px;box-sizing:border-box;display:flex;flex-wrap:wrap;align-content:flex-start;align-items:flex-end}#lojaWin .info.fx .tx .ii{max-height:none;overflow:visible}#lojaWin .info.fx .tx{flex:0 0 100%;height:166px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#6b5a3a #1a1712}@media(max-height:690px){#lojaWin .info.fx{height:150px}#lojaWin .info.fx .tx{height:106px}}@media(max-height:480px){#lojaWin .info.fx{height:104px}#lojaWin .info.fx .tx{height:60px}}' +
      '#lojaWin .pe{display:flex;align-items:center;gap:6px;margin-top:8px;font:11px Tahoma,sans-serif}#lojaWin .pe .tot{margin-right:auto;color:#dcdcdc}#lojaWin .pe .tot b{color:#f5c451}#lojaWin .info button{padding:3px 8px;margin:5px 4px 0 0;font-size:11px}' +
      '#lojaWin .msg{min-height:16px;margin-top:6px;color:#9fb0cc}#lojaPocao{position:fixed;left:84px;top:138px;z-index:61;pointer-events:auto;font:700 11px system-ui,sans-serif;color:#d8ffe2;background:rgba(10,30,20,.78);border:1px solid #2f7a4a;border-radius:6px;padding:6px 10px}';
    document.head.appendChild(st);
    el = document.createElement('div'); el.id = 'lojaWin'; document.body.appendChild(el);
    ['keydown', 'keyup', 'keypress'].forEach(function(t){ el.addEventListener(t, function(e){ e.stopPropagation(); if(t === 'keydown' && e.key === 'Escape') L.fechar(); }); });
  }
  /* [grade L2] itens que a loja vende, com icone, nome, linha de detalhe e preco (equipamento sai por op.equip; consumivel por data/loja.json) */
  function itensLoja(s){
    var out = [];
    (D.lojas[lojaAtual] || []).forEach(function(id){
      var c = D.consumiveis[id];
      if(!c){ var q = op.equip && op.equip(id), P = q && D.equip && D.equip[q.grau], pr = q && q.preco ? q.preco : P && (q.slot === 'weapon' ? P.arma : P.armadura); if(!pr) return;
        out.push({ id: id, nome: q.nome, ico: q.ico || '', preco: pr, eq: true, det: q.tag, ii: window.ItemInfo ? ItemInfo.html(id, 0) : '' });      /* tag do grau ja vem em HTML */ return; }
      out.push({ id: id, nome: c.nome, ico: window.InvUI ? InvUI.icone(id, { tam: 32 }) : '', preco: c.preco, eq: false, det: esc(c.desc || '') + ' · você tem ' + ((s.consum && s.consum[id]) | 0) });
    });
    return out;
  }
  /* [sa 26/12/2026] SA (Special Ability) no ferreiro, como no L2: arma + Soul Crystal da cor e do nivel + Gemstones + adena. data/l2_sa.json so e baixado quando a aba abre */
  var SAD = null, saPed = false, saArma = '', CORC = { red: ['Vermelho', '#ff7a6b'], green: ['Verde', '#7ddc8a'], blue: ['Azul', '#7fb6ff'] };
  function icoSA(id){ return window.InvUI ? InvUI.icone(id, { tam: 32 }) : '<img src="assets/icones/' + id + '.png" width="32" height="32" alt="">'; }
  function abaSA(s){
    if(!SAD){ if(!saPed){ saPed = true; fetch('data/l2_sa.json?v=1').then(function(r){ return r.json(); }).then(function(j){ SAD = j.armas; desenha(); }).catch(function(){ saPed = false; }); } return '<div class="msg">Carregando...</div>'; }
    var cons = s.consum || {}, meu = Object.keys(cons).filter(function(k){ return /^sc_/.test(k) && cons[k] > 0; }), h = '';
    h += '<div class="tt"><span>Seu Soul Crystal</span></div>';
    if(!meu.length) h += '<div class="info"><small>Escolha a cor do cristal que a sua arma pede. Ele sobe de nível absorvendo a alma dos monstros: até o nível 5 em Dion (monstros 30 ou mais) e acima disso só na Prime.</small><div style="display:flex;gap:6px;margin-top:6px">' + ['red', 'green', 'blue'].map(function(c){ return '<button type="button" data-sc="' + c + '" style="color:' + CORC[c][1] + '">' + CORC[c][0] + '</button>'; }).join('') + '</div></div>';
    else meu.forEach(function(k){ var c = D.consumiveis[k] || {}; h += '<div class="ln"><span class="ico">' + icoSA(k) + '</span><div class="n"><b style="color:' + (CORC[c.cor] || ['', '#fff'])[1] + '">' + esc(c.nome || k) + '</b><small>Nível ' + (c.cristal | 0) + '. ' + ((c.cristal | 0) < 5 ? 'Use no monstro nível 30 ou mais com menos da metade da vida e derrube-o.' : (c.cristal | 0) < 10 ? 'Sobe nos chefes e nos monstros da Prime.' : (c.cristal | 0) < 12 ? 'Sobe só com Zaken e Baium.' : (c.cristal | 0) < 15 ? 'Sobe só com o Baium.' : 'Nível máximo.') + '</small></div></div>'; });
    var P = {}; for(var a in SAD){ var x = SAD[a]; if(x.de && !x.sem) (P[x.de] = P[x.de] || []).push([a, x]); }
    var L2 = (s.todos || []).filter(function(i){ return /^l2_/.test(i.base || '') && P[i.base.slice(3)]; });
    h += '<div class="tt"><span>Armas que recebem SA</span><span>' + L2.length + '</span></div>';
    if(!L2.length) return h + '<div class="msg">Nenhuma arma sua recebe SA. No L2 ele entra em armas de grau C, B, A e S.</div>';
    if(!L2.some(function(i){ return i.uid === saArma; })) saArma = L2[0].uid;
    h += '<div class="gr" style="min-height:44px">' + L2.map(function(i){ return '<div class="cel' + (i.uid === saArma ? ' sel' : '') + '" data-saa="' + esc(i.uid) + '" data-ii="' + esc(i.base) + '|' + (i.en | 0) + '">' + (i.ico || icoSA(i.base)) + ((i.en | 0) ? '<span class="qt">+' + (i.en | 0) + '</span>' : '') + '</div>'; }).join('') + '</div>';
    var it = L2.filter(function(i){ return i.uid === saArma; })[0]; h += '<div class="tt"><span style="color:#ffd166">' + ((it.en | 0) ? '+' + (it.en | 0) + ' ' : '') + esc(it.nome) + '</span><span>o encantamento fica</span></div>';
    P[it.base.slice(3)].forEach(function(q){
      var e = q[1], cid = 'sc_' + e.cor + '_' + e.nv, g = e.gem || [], tg = cons[g[0]] | 0, okC = (cons[cid] | 0) > 0, okG = tg >= g[1], okA = (s.adena | 0) >= (e.ad || 0), pode = okC && okG && okA, v = function(b){ return b ? '#7dff9a' : '#ff9a7a'; }, tx = window.ItemInfo && ItemInfo.saTexto ? ItemInfo.saTexto('l2_' + q[0]) : '';
      h += '<div class="ln" style="align-items:flex-start"><div class="n"><b style="color:#ffd166">' + esc(e.n) + '</b>' + (tx ? '<small style="color:#cfc6b4">' + esc(tx) + '</small>' : '') +
        '<small><span style="color:' + v(okC) + '">Cristal ' + CORC[e.cor][0].toLowerCase() + ' nível ' + e.nv + '</span> · <span style="color:' + v(okG) + '">' + tg.toLocaleString('pt-BR') + '/' + (g[1] | 0).toLocaleString('pt-BR') + ' ' + esc((D.consumiveis[g[0]] || {}).nome || '') + '</span>' + (e.ad ? ' · <span style="color:' + v(okA) + '">' + e.ad.toLocaleString('pt-BR') + ' A</span>' : '') + '</small></div>' +
        '<button type="button" data-sam="' + esc(q[0]) + '"' + (pode ? '' : ' disabled style="opacity:.45"') + '>Colocar</button></div>'; });
    return h;
  }
  function vazias(n, col, li){ var r = Math.max(col * (li || 2), Math.ceil(n / col) * col) - n, h = ''; for(var i = 0; i < r; i++) h += '<div class="cel vz"></div>'; return h; }
  function poe(id, q){ var cc = D.consumiveis[id]; if(cc && cc.lote) q = q * cc.lote; var x = null;      /* [soulshot 05/12/2026] tiro entra de lote em lote (100) */ cesta.forEach(function(c){ if(c.id === id && D.consumiveis[id]) x = c; }); if(x) x.q += q; else cesta.push({ id: id, q: q }); desenha(); }
  function info(sel, it8, s){
    var x = null, k = -1;
    if(sel && sel[0] === 'c') x = it8.filter(function(y){ return 'c:' + y.id === sel; })[0];
    if(sel && sel[0] === 'k'){ k = +sel.slice(2); var c = cesta[k]; x = c && it8.filter(function(y){ return y.id === c.id; })[0]; }
    if(!x) return '<div class="info fx"><small>Toque num item para ver; toque duas vezes (ou "Pôr na lista") para comprar.</small></div>';
    return '<div class="info fx"><div class="tx"><b>' + esc(x.nome) + '</b><small>' + x.det + '</small>' + (x.ii || '') + '<small style="color:#f5c451">' + x.preco.toLocaleString('pt-BR') + ' A' + (k >= 0 && cesta[k].q > 1 ? ' x' + cesta[k].q : '') + '</small></div>' +
      (k >= 0 ? '<button type="button" data-rem="' + k + '">Tirar da lista</button>' : '<button type="button" data-add="' + esc(x.id) + '" data-q="1">Pôr na lista</button>' + (x.eq ? '' : '<button type="button" data-add="' + esc(x.id) + '" data-q="10">x10</button>')) + '</div>';
  }
  function desenha(){
    if(!el || el.style.display === 'none') return;
    el.classList.toggle('l2g', lojaAtual !== 'altran' && lojaAtual !== 'wilford');
    var s = op.estado ? op.estado() : {}, fer = lojaAtual === 'altran', falta = '', h = '<div class="hd"><b>' + (quemAtual ? quemAtual.toUpperCase() + (fer ? ' · FORJA' : lojaAtual === 'wilford' ? ' · ARMAZÉM' : '') : fer ? 'ALTRAN · FORJA' : lojaAtual === 'wilford' ? 'WILFORD · ARMAZÉM' : lojaAtual === 'mammon' ? 'MAMMON' : 'GALLADUCCI') + '</b><span class="ad">Adena: ' + ((s.adena | 0).toLocaleString('pt-BR')) + '</span><button type="button" data-x="1">Fechar</button></div>' +
      (fer || lojaAtual === 'wilford' ? '' : '<div style="display:flex;gap:6px;margin-bottom:6px"><button type="button" data-aba="comprar" class="' + (aba === 'comprar' ? 'on' : '') + '">Comprar</button><button type="button" data-aba="vender" class="' + (aba === 'vender' ? 'on' : '') + '">Vender</button></div>');
    if(fer) h += '<div style="display:flex;gap:6px;margin-bottom:6px"><button type="button" data-aba="comprar" class="' + (aba !== 'sa' ? 'on' : '') + '">Encantar</button><button type="button" data-aba="sa" class="' + (aba === 'sa' ? 'on' : '') + '">Special Ability (SA)</button></div>';
    if(!s.srv) h += '<div class="msg">' + (fer ? 'A forja' : 'A loja') + ' só funciona conectado ao servidor.</div>';
    else if(!D) h += '<div class="msg">Carregando...</div>';
    else if(lojaAtual === 'wilford'){
      var C = D.armazem || { max: 60, taxa: 10 }, bau = (ARM && ARM.items) || [], dsc = op.desc || function(i){ return { nome: i.base, cor: '#fff', raridade: i.rar }; };
      if(!ARM) h += '<div class="msg">Abrindo o baú...</div>';
      else {
        h += '<div class="msg" style="margin:0 0 6px">Baú da conta: todos os seus personagens usam o mesmo. Guardar custa ' + C.taxa + ' A por item; retirar é grátis.</div>';
        h += '<div class="ln"><div class="n"><b>Adena no baú: <span style="color:#f5c451">' + ((ARM.adena | 0).toLocaleString('pt-BR')) + '</span></b></div><input id="armQtd" type="number" min="1" placeholder="quantia" style="width:90px;font:inherit;background:#0b1428;color:#fff;border:1px solid #2b3a63;border-radius:6px;padding:5px"><button type="button" data-a="guardarA">Guardar</button><button type="button" data-a="retirarA">Retirar</button></div>';
        h += '<div style="margin:8px 0 2px;font-weight:700;letter-spacing:.1em">NO BAÚ (' + bau.length + '/' + C.max + ')</div>';
        if(!bau.length) h += '<div class="msg">Vazio.</div>';
        bau.forEach(function(it){ var d = dsc(it); h += '<div class="ln"><div class="n"><b' + (it.base ? ' data-ii-toque="1" data-ii="' + esc(it.base) + '|' + (it.en | 0) + '"' : '') + ' style="color:' + esc(d.cor || '#fff') + '">' + ((it.en | 0) ? '+' + (it.en | 0) + ' ' : '') + esc(d.nome) + '</b> <small>' + esc(d.raridade || it.rar) + '</small></div><button type="button" data-r="' + esc(it.uid) + '">Retirar</button></div>'; });
        h += '<div style="margin:8px 0 2px;font-weight:700;letter-spacing:.1em">NA MOCHILA</div>';
        var mo = (s.todos || []).filter(function(i){ return !i.equip; });
        if(!mo.length) h += '<div class="msg">Nada para guardar (o que está equipado não aparece).</div>';
        mo.forEach(function(it){ h += '<div class="ln"><div class="n"><b' + (it.base ? ' data-ii-toque="1" data-ii="' + esc(it.base) + '|' + (it.en | 0) + '"' : '') + ' style="color:' + esc(it.cor || '#fff') + '">' + ((it.en | 0) ? '+' + (it.en | 0) + ' ' : '') + esc(it.nome) + '</b> <small>' + esc(it.raridade || it.rar) + '</small></div><span class="pr">' + C.taxa + ' A</span><button type="button" data-g="' + esc(it.uid) + '">Guardar</button></div>'; });
      }
    }
    else if(fer && aba === 'sa') h += abaSA(s);
    else if(fer){
      var e = E();
      h += '<div class="msg" style="margin:0 0 6px">Até +' + e.seguro + ' é seguro. Depois, se falhar, o item <b style="color:#ff8a5a">quebra</b>. A arma brilha a partir de +4.</div>';
      (s.todos || []).forEach(function(it){
        var n = it.en | 0, alvo = n + 1, max = n >= e.max, ch = max ? 0 : chanceEnc(alvo), cu = max ? 0 : custoEnc(it.slot, alvo), bc = window.Brilho ? Brilho.cor(n) : null;
        h += '<div class="ln"><div class="n"><b' + (it.base ? ' data-ii-toque="1" data-ii="' + esc(it.base) + '|' + (it.en | 0) + '"' : '') + ' style="color:' + esc(it.cor || '#fff') + '">' + (n ? '+' + n + ' ' : '') + esc(it.nome) + '</b>' + (bc ? ' <span style="color:' + bc + '">◆</span>' : '') + (it.equip ? ' <small style="display:inline;color:#7dff9a">equipado</small>' : '') +
          '<small>' + (max ? 'Máximo' : '+' + alvo + ': ' + (ch >= 1 ? '<span style="color:#7dff9a">seguro</span>' : '<span style="color:#ffb35a">' + Math.round(ch * 100) + '% (falha quebra)</span>') + ' · bônus +' + Math.round(L.bonusEnc(alvo) * 100) + '% nos status') + '</small></div>' +
          '<span class="pr">' + (max ? '' : cu + ' A') + '</span>' + (max ? '' : '<button type="button" data-e="' + esc(it.uid) + '"' + (ch < 1 ? ' data-risco="1"' : '') + '>Encantar</button>') + '</div>';
        if(!max) Object.keys(s.consum || {}).forEach(function(k){ var c = D.consumiveis[k], b = op.equip && it.base && D && window.__invDados && __invDados().itm.bases.filter(function(q){ return q.id === it.base; })[0]; if(!c || !c.encanta || !(s.consum[k] > 0) || !b || (b.grau || 'sem') !== c.grau || c.encanta !== (it.slot === 'weapon' ? 'arma' : 'armadura')) return;      /* [espolios] Scroll: Enchant que o chefe de campo deixa */
          h += '<div class="ln" style="padding-left:14px"><span class="ico">' + icoSA(k) + '</span><div class="n"><b>' + esc(c.nome) + '</b> x' + s.consum[k] + '<small>' + (c.bless ? 'Sem Adena. Se falhar, volta para +0.' : 'Sem Adena. Se falhar, quebra.') + '</small></div><button type="button" data-ep="' + esc(k) + '" data-u="' + esc(it.uid) + '">Usar</button></div>'; });
      });
    }
    else if(aba === 'comprar'){                                         /* [grade L2] 03/12/2026 (dono: "mostra em lista e nao em multicell igual ao L2"): grade da loja em cima, lista de compra embaixo */
      var it8 = itensLoja(s), tot = 0;
      h += '<div class="tt"><span>Itens da loja</span><span>' + it8.length + '</span></div><div class="gr">';
      it8.forEach(function(x){ h += '<div class="cel' + (selG === 'c:' + x.id ? ' sel' : '') + (x.preco > (s.adena | 0) ? ' caro' : '') + '" data-gc="' + esc(x.id) + '" ' + (x.eq ? 'data-ii="' + esc(x.id) + '|0"' : 'title="' + esc(x.nome + ' · ' + x.preco.toLocaleString('pt-BR') + ' A') + '"') + '>' + x.ico + '</div>'; });
      h += vazias(it8.length, 8, 4) + '</div>';
      h += '<div class="tt"><span>Lista de compra</span><span>' + cesta.length + '</span></div><div class="gr min">';
      cesta.forEach(function(c, k){ var x = it8.filter(function(y){ return y.id === c.id; })[0]; if(!x) return; tot += x.preco * c.q;
        h += '<div class="cel' + (selG === 'k:' + k ? ' sel' : '') + '" data-gk="' + k + '" ' + (x.eq ? 'data-ii="' + esc(x.id) + '|0"' : 'title="' + esc(x.nome) + '"') + '>' + x.ico + (c.q > 1 ? '<span class="qt">' + c.q + '</span>' : '') + '</div>'; });
      h += vazias(cesta.length, 8) + '</div>';
      h += info(selG, it8, s);
      h += '<div class="pe"><span class="tot">Total: <b>' + tot.toLocaleString('pt-BR') + '</b> A</span><button type="button" data-lp="1"' + (cesta.length ? '' : ' disabled') + '>Limpar</button><button type="button" data-ok="c"' + (!cesta.length || tot > (s.adena | 0) ? ' disabled' : '') + '>Comprar</button></div>';
      if(tot > (s.adena | 0)) falta = 'Adena insuficiente para a lista.';
    } else {
      var b = s.bolsa || [], tv = 0, prV = function(it){ return it.vl || Math.round(((D.venda && D.venda[it.rar]) || 1) * (it.vm || 1)); };
      vendaSel = vendaSel.filter(function(u){ return b.some(function(it){ return it.uid === u; }); });
      var livres = b.filter(function(it){ return vendaSel.indexOf(it.uid) < 0; });
      var EP = Object.keys(s.consum || {}).filter(function(k){ var c = D.consumiveis[k]; return c && (c.esp || c.encanta || c.gema) && (s.consum[k] | 0) > 0; }).sort(function(x, y){ return D.consumiveis[y].preco - D.consumiveis[x].preco; }), tE = 0;      /* [espolios 29/12/2026] materiais que os mobs deixam: o comerciante paga a metade do preco de tabela */
      EP.forEach(function(k){ if(D.consumiveis[k].esp) tE += Math.floor(D.consumiveis[k].preco / 2) * s.consum[k]; });
      if(EP.length){
        h += '<div class="tt"><span>Espólios</span><span>' + EP.length + '</span></div><div class="gr min">' + EP.map(function(k){ var c = D.consumiveis[k], q = s.consum[k]; return '<div class="cel' + (selG === 'e:' + k ? ' sel' : '') + '" data-ge="' + esc(k) + '" title="' + esc(c.nome + ' · ' + Math.floor(c.preco / 2).toLocaleString('pt-BR') + ' A cada') + '">' + (window.InvUI ? InvUI.icone(k, { tam: 32 }) : '') + '<span class="qt">' + (q > 9999 ? Math.floor(q / 1000) + 'k' : q) + '</span></div>'; }).join('') + vazias(EP.length, 8) + '</div>';
        h += '<div class="pe"><span class="tot">Espólios: <b>' + tE.toLocaleString('pt-BR') + '</b> A</span><button type="button" data-etudo="1"' + (tE ? '' : ' disabled') + '>Vender todos os espólios</button></div>';
      }
      h += '<div class="tt"><span>Sua mochila</span><span>' + livres.length + '</span></div><div class="gr">';
      livres.forEach(function(it){ h += '<div class="cel' + (selG === 'v:' + it.uid ? ' sel' : '') + '" data-gv="' + esc(it.uid) + '" data-ii="' + esc(it.base) + '|' + (it.en | 0) + '" style="border-color:' + esc(it.cor || '#2e2a22') + '">' + (it.ico || '') + ((it.en | 0) ? '<span class="qt">+' + (it.en | 0) + '</span>' : '') + '</div>'; });
      h += vazias(livres.length, 8, 4) + '</div>';
      h += '<div class="tt"><span>Lista de venda</span><span>' + vendaSel.length + '</span></div><div class="gr min">';
      vendaSel.forEach(function(u){ var it = b.filter(function(q){ return q.uid === u; })[0]; tv += prV(it);
        h += '<div class="cel' + (selG === 'w:' + u ? ' sel' : '') + '" data-gw="' + esc(u) + '" data-ii="' + esc(it.base) + '|' + (it.en | 0) + '" style="border-color:' + esc(it.cor || '#2e2a22') + '">' + (it.ico || '') + '</div>'; });
      h += vazias(vendaSel.length, 8) + '</div>';
      var sv = selG && /^[vw]:/.test(selG) ? b.filter(function(q){ return q.uid === selG.slice(2); })[0] : null;
      var se = selG && selG.slice(0, 2) === 'e:' && (s.consum[selG.slice(2)] | 0) > 0 ? selG.slice(2) : '', ce = se && D.consumiveis[se], qe = se ? s.consum[se] | 0 : 0, ve = ce ? Math.floor(ce.preco / 2) : 0;
      h += '<div class="info fx">' + (ce ? '<div class="tx"><b>' + esc(ce.nome) + '</b><small>Você tem ' + qe.toLocaleString('pt-BR') + ' · vende por ' + ve.toLocaleString('pt-BR') + ' A cada</small></div><button type="button" data-e1="' + esc(se) + '" data-q="1">Vender 1</button>' + (qe > 1 ? '<button type="button" data-e1="' + esc(se) + '" data-q="' + qe + '">Vender ' + qe.toLocaleString('pt-BR') + ' por ' + (ve * qe).toLocaleString('pt-BR') + ' A</button>' : '') : sv ? '<div class="tx"><b style="color:' + esc(sv.cor || '#ffd166') + '">' + ((sv.en | 0) ? '+' + (sv.en | 0) + ' ' : '') + esc(sv.nome) + '</b><small>' + 'Vende por ' + prV(sv) + ' A</small>' + (window.ItemInfo ? ItemInfo.html(sv.base, sv.en) : '') + '</div>' +
        (selG[0] === 'v' ? '<button type="button" data-addv="' + esc(sv.uid) + '">Pôr na lista</button>' : '<button type="button" data-remv="' + esc(sv.uid) + '">Tirar da lista</button>') :
        '<small>' + (b.length ? 'Toque num item para ver; toque duas vezes (ou "Pôr na lista") para vender.' : 'Nada para vender. O que está equipado e o kit inicial não aparecem.') + '</small>') + '</div>';
      h += '<div class="pe"><span class="tot">Total: <b>' + tv.toLocaleString('pt-BR') + '</b> A</span><button type="button" data-lp="1"' + (vendaSel.length ? '' : ' disabled') + '>Limpar</button><button type="button" data-ok="v"' + (vendaSel.length ? '' : ' disabled') + '>Vender</button></div>';
    }
    h += '<div class="msg" id="lojaMsg"' + (falta ? ' style="color:#ff8a5a"' : '') + '>' + esc(falta || L._msg || '') + '</div>';
    var rol = [].map.call(el.querySelectorAll('.gr'), function(g){ return g.scrollTop; }); el.innerHTML = h;
    if(el._rol === lojaAtual + aba) [].forEach.call(el.querySelectorAll('.gr'), function(g, i){ if(rol[i]) g.scrollTop = rol[i]; }); el._rol = lojaAtual + aba;      /* a grade nao volta para o topo ao clicar num item */
    el.querySelector('[data-x]').onclick = L.fechar;
    [].forEach.call(el.querySelectorAll('[data-aba]'), function(x){ x.onclick = function(){ aba = x.getAttribute('data-aba'); L._msg = ''; selG = null; desenha(); }; });
    [].forEach.call(el.querySelectorAll('[data-sc]'), function(x){ x.onclick = function(){ if(op.cristal) op.cristal(x.getAttribute('data-sc')); }; });
    [].forEach.call(el.querySelectorAll('[data-saa]'), function(x){ x.onclick = function(){ saArma = x.getAttribute('data-saa'); desenha(); }; });
    [].forEach.call(el.querySelectorAll('[data-sam]'), function(x){ x.onclick = function(){ if(!x.getAttribute('data-ok')){ x.setAttribute('data-ok', '1'); x.textContent = 'Confirmar?'; return; } if(op.sa) op.sa(saArma, x.getAttribute('data-sam')); }; });
    [].forEach.call(el.querySelectorAll('[data-c]'), function(x){ x.onclick = function(){ if(op.comprar) op.comprar(lojaAtual, x.getAttribute('data-c'), +x.getAttribute('data-q')); }; });
    [].forEach.call(el.querySelectorAll('[data-v]'), function(x){ x.onclick = function(){ if(op.vender) op.vender(x.getAttribute('data-v')); }; });
    function dois(x, um, dois_){ var k = [].map.call(x.attributes, function(a){ return a.name + a.value; }).filter(function(v){ return /^data-g/.test(v); })[0]; x.onclick = function(){ var n = performance.now(); if(toqueAnt.k === k && n - toqueAnt.t < 350){ toqueAnt = {}; dois_(); } else { toqueAnt = { k: k, t: n }; um(); } }; }      /* toque = marca; dois toques = move (como o duplo clique do L2); a grade e redesenhada no 1o toque, por isso a memoria fica fora */
    [].forEach.call(el.querySelectorAll('[data-gc]'), function(x){ var id = x.getAttribute('data-gc'); dois(x, function(){ selG = 'c:' + id; desenha(); }, function(){ poe(id, 1); }); });
    [].forEach.call(el.querySelectorAll('[data-gk]'), function(x){ var k = +x.getAttribute('data-gk'); dois(x, function(){ selG = 'k:' + k; desenha(); }, function(){ cesta.splice(k, 1); selG = null; desenha(); }); });
    [].forEach.call(el.querySelectorAll('[data-gv]'), function(x){ var u = x.getAttribute('data-gv'); dois(x, function(){ selG = 'v:' + u; desenha(); }, function(){ vendaSel.push(u); selG = null; desenha(); }); });
    [].forEach.call(el.querySelectorAll('[data-ge]'), function(x){ x.onclick = function(){ selG = 'e:' + x.getAttribute('data-ge'); desenha(); }; });
    [].forEach.call(el.querySelectorAll('[data-e1]'), function(x){ x.onclick = function(){ if(op.venderEsp) op.venderEsp({ l: [[x.getAttribute('data-e1'), +x.getAttribute('data-q')]] }); }; });
    [].forEach.call(el.querySelectorAll('[data-etudo]'), function(x){ x.onclick = function(){ if(op.venderEsp) op.venderEsp({ tudo: 1 }); }; });
    [].forEach.call(el.querySelectorAll('[data-ep]'), function(x){ x.onclick = function(){ if(!x.getAttribute('data-ok')){ x.setAttribute('data-ok', '1'); x.textContent = 'Confirmar?'; return; } if(op.encantar) op.encantar(x.getAttribute('data-u'), x.getAttribute('data-ep')); }; });
    [].forEach.call(el.querySelectorAll('[data-gw]'), function(x){ var u = x.getAttribute('data-gw'); dois(x, function(){ selG = 'w:' + u; desenha(); }, function(){ vendaSel = vendaSel.filter(function(q){ return q !== u; }); selG = null; desenha(); }); });
    [].forEach.call(el.querySelectorAll('[data-add]'), function(x){ x.onclick = function(){ poe(x.getAttribute('data-add'), +x.getAttribute('data-q') || 1); }; });
    [].forEach.call(el.querySelectorAll('[data-rem]'), function(x){ x.onclick = function(){ cesta.splice(+x.getAttribute('data-rem'), 1); selG = null; desenha(); }; });
    [].forEach.call(el.querySelectorAll('[data-addv]'), function(x){ x.onclick = function(){ vendaSel.push(x.getAttribute('data-addv')); selG = null; desenha(); }; });
    [].forEach.call(el.querySelectorAll('[data-remv]'), function(x){ x.onclick = function(){ var u = x.getAttribute('data-remv'); vendaSel = vendaSel.filter(function(q){ return q !== u; }); selG = null; desenha(); }; });
    [].forEach.call(el.querySelectorAll('[data-lp]'), function(x){ x.onclick = function(){ cesta = []; vendaSel = []; selG = null; desenha(); }; });
    [].forEach.call(el.querySelectorAll('[data-ok]'), function(x){ x.onclick = function(){
      if(x.getAttribute('data-ok') === 'c'){ var c = cesta; cesta = []; selG = null; if(op.comprar){ if(c.length > 1) op.comprar(lojaAtual, c.map(function(q){ return [q.id, q.q]; })); else op.comprar(lojaAtual, c[0].id, c[0].q); } }      /* [lixeira 02/01/2027] a lista vai num pedido so */
      else { var v = vendaSel; vendaSel = []; selG = null; if(op.vender) op.vender(v.length > 1 ? v : v[0]); }
      desenha(); }; });
    [].forEach.call(el.querySelectorAll('[data-g]'), function(x){ x.onclick = function(){ if(op.arm) op.arm('guardar', { uid: x.getAttribute('data-g') }); }; });
    [].forEach.call(el.querySelectorAll('[data-r]'), function(x){ x.onclick = function(){ if(op.arm) op.arm('retirar', { uid: x.getAttribute('data-r') }); }; });
    [].forEach.call(el.querySelectorAll('[data-a]'), function(x){ x.onclick = function(){ var q = Math.floor(+((el.querySelector('#armQtd') || {}).value) || 0); if(q < 1){ L.aviso('Digite a quantia de adena.'); return; } if(op.arm) op.arm(x.getAttribute('data-a'), { qtd: q }); }; });
    [].forEach.call(el.querySelectorAll('[data-e]'), function(x){ x.onclick = function(){
      if(x.getAttribute('data-risco') && !x.getAttribute('data-ok')){ x.setAttribute('data-ok', '1'); x.textContent = 'Confirmar?'; x.style.background = '#5a2416'; return; }   /* com risco: 2o toque confirma */
      if(op.encantar) op.encantar(x.getAttribute('data-e')); }; });
  }
  function botao(){
    if(!toque() || !document.body) return;
    var s = op.estado ? op.estado() : null, n = (s && s.consum && s.consum.pocao_vida) | 0;
    if(!btn){ btn = document.createElement('button'); btn.id = 'lojaPocao'; btn.type = 'button'; btn.addEventListener('click', function(e){ e.stopPropagation(); if(op.usar) op.usar('pocao_vida'); }); document.body.appendChild(btn); }
    btn.textContent = 'POÇÃO ' + n; btn.style.display = (s && s.srv) ? 'block' : 'none';
  }
  L.init = function(o){
    op = o || {};
    window.addEventListener('keydown', function(e){ if((e.key === 'h' || e.key === 'H') && !e.repeat && !digitando() && op.usar){ op.usar('pocao_vida'); } });
    if(document.body) botao(); else document.addEventListener('DOMContentLoaded', botao);
  };
  L.abrir = function(loja, quem, abaIni){ if(window.SomL2 && !L.aberta()) SomL2.ui('janela_abre'); monta(); lojaAtual = loja || 'galladucci'; quemAtual = quem || ''; aba = abaIni === 'vender' ? 'vender' : 'comprar'; cesta = []; vendaSel = []; selG = null;      /* quem = nome do NPC nativo que abriu (Dion: Poitan, Holvas, Sabrin...) */ L._msg = ''; el.style.display = 'block'; if(lojaAtual === 'wilford'){ ARM = null; if(op.arm) op.arm('ver'); } try { if(document.pointerLockElement) document.exitPointerLock(); } catch(e){} desenha(); if(window.UIJanelas) UIJanelas.notificar('loja', true); };
  L.fechar = function(){ if(el && el.style.display !== 'none'){ el.style.display = 'none'; if(window.SomL2) SomL2.ui('janela_fecha'); if(window.UIJanelas) UIJanelas.notificar('loja', false); } };
  L.aberta = function(){ return !!(el && el.style.display !== 'none'); };
  L.aviso = function(t){ L._msg = t || ''; var m = el && el.querySelector('#lojaMsg'); if(m) m.textContent = L._msg; };
  L.atualiza = function(){ desenha(); botao(); };
})();
