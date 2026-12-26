/* Janela de informacao do item igual a do L2 Interlude [26/12/2026] (dono: "nao viu o p-ataque dela, nao consegue ver os status... igual e no L2").
   Mesmas linhas e na mesma ordem da ToolTip do cliente: nome, melhoria, tipo / maos, P. Atk., M. Atk., Atk. Spd., Soulshot Used, Spiritshot Used, Weight, texto do item, pecas e bonus do conjunto.
   Rotulos = sysstring-e.dat; numeros = data/itens.json (l2); textos = data/l2_itens_info.json (tools/l2_dados/extrair_info_itens.py).
   Uso: ItemInfo.init({ base: function(id){}, veste: function(idL2){ return bool }, classe: function(){} });
        ItemInfo.html(baseId, encanto) -> HTML das linhas (sem o nome);  data-ii="baseId|encanto" em qualquer elemento = janela ao passar o mouse (no toque: tocar no nome, nas listas). */
window.ItemInfo = (function(){
  var I = {}, D = null, op = {}, cx = null, alvo = null;
  var TIPO = { SWORD: 'Sword', BIGSWORD: 'Sword', BLUNT: 'Blunt', BIGBLUNT: 'Blunt', DAGGER: 'Dagger', BOW: 'Bow', POLE: 'Pole', DUAL: 'Dual Sword', DUALFIST: 'Fist' }, DUAS = { BIGSWORD: 1, BIGBLUNT: 1, BOW: 1, POLE: 1, DUAL: 1, DUALFIST: 1 };
  var LUGAR = { chest: 'Upper Body', legs: 'Lower Body', helmet: 'Headgear', gloves: 'Gloves', boots: 'Boots', shield: 'Shield', neck: 'Necklace', rear: 'Earring', lear: 'Earring', rfinger: 'Ring', lfinger: 'Ring' }, MAT = { heavy: 'Heavy', light: 'Light', robe: 'Robe' };
  function esc(t){ return String(t).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function n(v){ return (v | 0).toLocaleString('en-US'); }
  function lin(r, v, mais){ return '<div class="ii-l"><i>' + r + ' :</i> ' + v + (mais ? ' <u>(+' + mais + ')</u>' : '') + '</div>'; }
  function vel(v){ return v >= 500 ? 'Very Fast' : v >= 400 ? 'Fast' : v >= 350 ? 'Normal' : v >= 250 ? 'Slow' : 'Very Slow'; }
  /* encantamento do L2 (FuncEnchant), igual ao servidor/status_l2.js: ate +3 vale um tanto; do +4 em diante o dobro na arma e o triplo na armadura, na joia e no escudo */
  var ENP = { S: [5, 6, 10], A: [4, 5, 8], B: [3, 4, 6], C: [3, 4, 6], D: [2, 2, 4] }, ENM = { S: 4, A: 3, B: 3, C: 3, D: 2 };
  function enA(v, en){ return en > 0 && v ? v * (Math.min(3, en) + 2 * Math.max(0, en - 3)) : 0; }
  function enP(g, arma, en){ return ENP[g] ? enA(ENP[g][arma === 'BOW' ? 2 : /^(BIGBLUNT|BIGSWORD|DUALFIST|DUAL)$/.test(arma || '') ? 1 : 0], en) : 0; }
  function enD(en){ return en > 0 ? Math.min(3, en) + 3 * Math.max(0, en - 3) : 0; }
  I.pronto = fetch('data/l2_itens_info.json?v=1').then(function(r){ return r.json(); }).then(function(j){ D = j; if(alvo) mostra(alvo); }).catch(function(e){ console.warn('[item-info]', e); });
  I.init = function(o){ op = o || {}; };
  I.html = function(id, en){
    var b = op.base && op.base(id), l = b && b.l2, h = ''; if(!l) return ''; en = en | 0;
    var x = (D && D.itens[l.id]) || {};
    if(x.x) h += '<div class="ii-x">' + esc(x.x) + '</div>';
    if(b.slot === 'weapon'){
      h += '<div class="ii-t">' + (TIPO[l.arma] || 'Etc') + ' / ' + (DUAS[l.arma] ? 'Two Handed' : 'One Handed') + '</div>' +
        lin('P. Atk.', n(l.pAtk), enP(b.grau, l.arma, en)) + lin('M. Atk.', n(l.mAtk), enA(ENM[b.grau], en)) + lin('Atk. Spd.', vel(l.pAtkSpd));      /* o encantamento soma o mesmo que o servidor usa no combate (status_l2.js) */
      if(x.s) h += lin('Soulshot Used', 'X ' + x.s); if(x.e) h += lin('Spiritshot Used', 'X ' + x.e);
    } else {
      h += '<div class="ii-t">' + (MAT[b.tipo] ? MAT[b.tipo] + ' / ' : '') + (b.full ? 'Upper and Lower Body' : LUGAR[b.slot] || '') + '</div>';
      if(x.d) h += lin('P. Def.', n(x.d), enD(en)) + lin('DEF Rate', n(x.r));
      if(l.pDef) h += lin('P. Def.', n(l.pDef), enD(en)); if(l.mDef) h += lin('M. Def.', n(l.mDef), enD(en)); if(l.maxMp) h += lin('MP Increase', n(l.maxMp));
    }
    if(x.p) h += lin('Weight', n(x.p));
    if(x.t) h += '<div class="ii-d">' + esc(x.t).replace(/\n/g, '<br>') + '</div>';
    if(x.b){
      var C = x.c !== undefined && D.conj[x.c]; h += '<div class="ii-c">';
      if(C) C[1].forEach(function(p){ h += '<span class="' + (op.veste && op.veste(p) ? 'on' : '') + '">' + esc(D.nomes[p] || '') + '</span>'; });
      h += '<div>' + esc(x.b) + '</div>' + (x.be ? '<div>' + esc(x.be) + '</div>' : '') + (x.bn ? '<div>' + esc(x.bn) + '</div>' : '') + '</div>';
    }
    return '<div class="ii">' + h + '</div>';
  };
  /* uma linha (aviso de drop): P. Atk. 10 - M. Atk. 9 */
  I.linha = function(id){ var b = op.base && op.base(id), l = b && b.l2; if(!l) return ''; var x = (D && D.itens[l.id]) || {}, o = []; if(l.pAtk) o.push('P. Atk. ' + n(l.pAtk)); if(l.mAtk) o.push('M. Atk. ' + n(l.mAtk)); if(x.d) o.push('P. Def. ' + n(x.d)); if(l.pDef) o.push('P. Def. ' + n(l.pDef)); if(l.mDef) o.push('M. Def. ' + n(l.mDef)); return o.join('  -  '); };
  I.saTexto = function(id){ var b = op.base && op.base(id), x = (b && b.l2 && D && D.itens[b.l2.id]) || {}; return String(x.t || '').replace(/<[^>]*>\s*/g, '').trim(); };      /* [sa] o que o efeito da arma faz (texto do L2) */
  /* consumivel: texto da loja.json (o efeito daqui) + peso do L2 */
  I.consumo = function(c){ var x = c && D && D.itens[c.l2]; return '<div class="ii">' + (x && x.p ? lin('Weight', n(x.p)) : '') + (c && c.desc ? '<div class="ii-d">' + esc(c.desc) + '</div>' : '') + '</div>'; };

  var st = document.createElement('style');
  st.textContent = '.ii{font:11px/1.45 Tahoma,Arial,sans-serif;color:#dcdcdc;margin-top:3px;text-align:left;font-weight:400;letter-spacing:0}.ii i{font-style:normal;color:#a3a3a3}.ii u{text-decoration:none;color:#7dc4ff}.ii-t{color:#b09b79}.ii-x{color:#ffd969}.ii-d{color:#b2b2b2;margin-top:5px}.ii-c{margin-top:5px;color:#7f8f6a}.ii-c span{display:block;color:#7a7a7a}.ii-c span.on{color:#ffd969}' +
    '.l2-inv-tooltip .ii{max-height:215px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#6b5a3a #1a1712}#lojaWin .info .ii{max-height:120px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#6b5a3a #1a1712}#iiCx{position:fixed;z-index:10020;display:none;width:max-content;max-width:240px;padding:7px 10px 8px;background:rgba(10,10,12,.94);border:1px solid #8a7038;box-shadow:0 0 0 1px #000,0 8px 24px rgba(0,0,0,.8);border-radius:2px;pointer-events:none}#iiCx>b{font:700 12px Tahoma,Arial,sans-serif;color:#fff}#iiCx>b em{font-style:normal;color:#ffd969}';
  document.head.appendChild(st);
  function some(){ alvo = null; if(cx) cx.style.display = 'none'; }
  function mostra(e){
    var p = e.getAttribute('data-ii').split('|'), b = op.base && op.base(p[0]), h = I.html(p[0], p[1]); if(!h) return some();
    if(!cx){ cx = document.createElement('div'); cx.id = 'iiCx'; document.body.appendChild(cx); }
    cx.innerHTML = '<b>' + ((p[1] | 0) ? '<em>+' + (p[1] | 0) + '</em> ' : '') + esc(b.name) + '</b>' + (b.grau && b.grau !== 'sem' ? ' <span style="color:#b09b79;font:700 11px Tahoma">[' + esc(b.grau) + ']</span>' : '') + h;
    alvo = e; cx.style.display = 'block'; var r = e.getBoundingClientRect(), w = cx.offsetWidth, a = cx.offsetHeight, x = r.right + 8, y = r.top;
    if(x + w > innerWidth - 4) x = r.left - w - 8; if(x < 4) x = Math.max(4, Math.min(innerWidth - w - 4, r.left)), y = r.bottom + 6;
    cx.style.left = x + 'px'; cx.style.top = Math.max(4, Math.min(innerHeight - a - 4, y)) + 'px';
  }
  function acha(ev){ return ev.target && ev.target.closest ? ev.target.closest('[data-ii]') : null; }
  document.addEventListener('pointerover', function(ev){ if(ev.pointerType !== 'mouse') return; var e = acha(ev); if(e === alvo) return; if(e) mostra(e); else if(alvo) some(); }, true);
  document.addEventListener('pointerdown', function(ev){ if(ev.pointerType === 'mouse'){ some(); return; } var e = acha(ev), ja = alvo; some(); if(e && e !== ja && e.hasAttribute('data-ii-toque')) mostra(e); }, true);
  document.addEventListener('keydown', function(){ if(alvo) some(); }, true);
  setInterval(function(){ if(alvo && (!alvo.isConnected || !alvo.offsetParent)) some(); }, 300);      /* janela fechou ou foi redesenhada */
  return I;
})();
