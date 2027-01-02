/* inventario_ui.js — Interface Oficial 1:1 do Lineage 2 Interlude (Fiel ao interface.xdat & InventoryWnd.uc).
   Geometria nativa exata do XDAT: Janela 256x401 px (barra de titulo 20 + fundo L2UI_CH3.InventoryWnd.Inventory_Back 256x381), grade com rolagem, (itens/80), peso e Adena com virgula (InventoryWnd.uc),
   Coordenadas de slots milimétricas do XDAT original (Paperdoll 15 slots + Grade 6x4 de 24 slots visíveis).
   Equipamento e Desequipamento:
   1. Click Direito (Right Click): Equipa da bolsa ou desequipa do paperdoll instantaneamente (como no L2).
   2. Duplo Clique: Equipa da bolsa ou desequipa do paperdoll instantaneamente.
   3. Arrastar e Soltar (Drag & Drop): Arrastar da bolsa para o boneco equipa; arrastar do boneco para a bolsa desequipa; arrastar para a lixeira descarta. */
(function(){
  var TOQ = !!(window.QUAL && QUAL.touch);      /* celular: sem botao direito nem arrastar */
  var U = window.InvUI = {}, sel = null, conf = '', css = false, aba = 'inv', LIMITE = 80;      /* limite do inventario do L2 (anao 100; o jogo nao tem anao) */
  function esc(t){ return String(t == null ? '' : t).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Mapeamento dos 15 slots oficiais de equipamento do Lineage 2 (InventoryWnd.uc & 0046_InventoryWnd.xml)
  var XDAT_SLOTS = {
    hair:      { x: 14,  y: 16, name: 'Hair' },
    helmet:    { x: 53,  y: 16, name: 'Head' },
    hair2:     { x: 92,  y: 16, name: 'Hair2' },
    underwear: { x: 137, y: 16, name: 'Underwear' },
    neck:      { x: 176, y: 16, name: 'Neck' },
    weapon:    { x: 14,  y: 54, name: 'RHand' },
    chest:     { x: 53,  y: 54, name: 'Chest' },
    shield:    { x: 92,  y: 54, name: 'LHand' },
    rear:      { x: 137, y: 54, name: 'REar' },
    lear:      { x: 176, y: 54, name: 'LEar' },
    gloves:    { x: 14,  y: 92, name: 'Gloves' },
    legs:      { x: 53,  y: 92, name: 'Legs' },
    boots:     { x: 92,  y: 92, name: 'Feet' },
    rfinger:   { x: 137, y: 92, name: 'RFinger' },
    lfinger:   { x: 176, y: 92, name: 'LFinger' }
  };

  function tipoDe(b, it){
    var id = (b && (b.id || b.base)) || (it && it.base);
    if(id) return id;
    if(!b) return 'sword_long';
    if(b.slot === 'weapon') return b.weapon === 'shield' ? 'shield_guardian' : (b.weapon === 'staff' ? 'staff_arcane' : 'sword_long');
    var map = { helmet: 'helmet_iron', chest: 'chest_plate', legs: 'legs_plate', gloves: 'gloves_hide', boots: 'boots_swift' };
    return map[b.slot] || b.id || 'sword_long';
  }

  U.icone = function(b, o){
    o = o || {};
    var id = typeof b === 'string' ? b : (b && (b.id || b.base));
    var t = typeof b === 'string' ? b : tipoDe(b);
    var tam = o.tam || 32;
    var iconKey = (b && b.ico) || id || t || 'sword_long';      /* [26/12/2026] ico = icone nativo do L2 (assets/icones/n), ligado por tools/exportar_icones_itens.py */
    var slot = (b && b.slot) || o.slot;
    if(!slot && typeof b === 'string'){
      if(b.indexOf('pant') >= 0 || b.indexOf('leg') >= 0 || b.indexOf('gaiter') >= 0) slot = 'legs';
      else if(b.indexOf('boot') >= 0) slot = 'boots';
      else if(b.indexOf('glove') >= 0) slot = 'gloves';
      else if(b.indexOf('chest') >= 0 || b.indexOf('plate') >= 0) slot = 'chest';
      else if(b.indexOf('helm') >= 0) slot = 'helmet';
      else if(b.indexOf('shield') >= 0) slot = 'shield';
    }
    // Mapeamentos diretos de sinonimos
    if(iconKey === 'pants' || iconKey === 'calca' || iconKey === 'legs') iconKey = 'legs_plate';
    if(iconKey === 'boots' || iconKey === 'bota') iconKey = 'boots_swift';
    if(iconKey === 'gloves' || iconKey === 'luva') iconKey = 'gloves_hide';
    if(iconKey === 'chest' || iconKey === 'peitoral') iconKey = 'chest_plate';
    if(iconKey === 'helmet' || iconKey === 'capacete') iconKey = 'helmet_iron';
    if(iconKey === 'shield' || iconKey === 'escudo') iconKey = 'round_shield';

    var slotMap = { helmet: 'helmet_iron', chest: 'chest_plate', legs: 'legs_plate', gloves: 'gloves_hide', boots: 'boots_swift', shield: 'round_shield', weapon: 'sword_long' };
    var fallback = (slot && slotMap[slot]) ? slotMap[slot] : 'sword_long';

    return '<img src="assets/icones/' + iconKey + '.png" width="' + tam + '" height="' + tam + '" alt="" style="display:block;width:' + tam + 'px;height:' + tam + 'px;object-fit:cover;pointer-events:none;" onerror="this.onerror=null;this.src=\'assets/icones/' + fallback + '.png\';"/>';
  };

  function estilo(){
    if(css) return; css = true;
    var s = document.createElement('style');
    s.textContent = [
      '#inv, #inv.invui{',
      '  position:fixed !important;left:50%;top:50%;transform:translate(-50%,-50%);z-index:9000;',
      '  width:256px !important;height:401px !important;max-height:none !important;box-sizing:border-box !important;',      /* [lixeira 02/01/2027] o max-height de 90vh antigo cortava a adena e a lixeira no celular; quem encolhe e o encaixa() do mobile.js */
      '  background:url("assets/ui/ikarustm/FrameBackLeft.png") no-repeat 0 0,url("assets/ui/ikarustm/FrameBackRight.png") no-repeat 240px 0,url("assets/ui/ikarustm/FrameBackMid.png") repeat-x 0 0 !important;',
      '  background-size:16px 32px !important;',
      '  border:none !important;border-radius:0 !important;',
      '  box-shadow:0 12px 36px rgba(0,0,0,0.95), 0 0 1px rgba(0,0,0,0.8) !important;',
      '  padding:0 !important;margin:0 !important;overflow:visible !important;',
      '  color:#eaf2ff !important;font-family:Tahoma, Arial, sans-serif !important;user-select:none !important;pointer-events:all !important;',
      '  touch-action:none;',
      '}',
      '#inv.open{display:block !important;}',
      '.l2-inv-corpo{position:absolute;left:0;top:20px;width:256px;height:381px;background:url("assets/ui/exported/L2UI_CH3/Texture/inventory_back.png") no-repeat 0 0 / 256px 512px,rgba(8,8,10,.55);}',
      '.l2-inv-title{position:absolute;left:12px;top:4px;font:700 11px Tahoma,Arial,sans-serif;color:#e2d6b5;text-shadow:0 1px 1px #000;pointer-events:all;cursor:grab;}',
      '.l2-inv-title:active{cursor:grabbing;}',
      '.l2-inv-close{position:absolute;right:5px;top:3px;width:16px;height:16px;border:none;padding:0;background:transparent url("assets/ui/ikarustm/FrameCloseBtn.png") no-repeat;cursor:pointer;outline:none;}',
      '.l2-inv-close:hover{background-image:url("assets/ui/ikarustm/frameclosebtn_over.png");}',
      '.l2-inv-tab{position:absolute;top:139px;width:94px;height:23px;line-height:23px;text-align:center;font:11px Tahoma,sans-serif;color:#a3a3a3;cursor:pointer;background:url("assets/ui/exported/L2UI_CH3/Texture/inventory_tab2.png") no-repeat 0 0 / 128px 32px;}',
      '.l2-inv-tab:hover{background-image:url("assets/ui/exported/L2UI_CH3/Texture/inventory_tab2_over.png");}',
      '.l2-inv-tab.tab-inv{left:12px;}',
      '.l2-inv-tab.tab-quest{left:106px;}',
      '.l2-inv-tab.ativa{color:#dcdcdc;background-image:url("assets/ui/exported/L2UI_CH3/Texture/inventory_tab1.png");}',
      '.l2-inv-count{position:absolute;right:15px;top:142px;font:11px Tahoma,sans-serif;color:#b09b79;}',
      '.l2-inv-grade{position:absolute;left:9px;top:168px;width:236px;height:139px;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:#6b5a3a #1a1712;}',
      '.l2-inv-grade::-webkit-scrollbar{width:8px}.l2-inv-grade::-webkit-scrollbar-track{background:#1a1712}.l2-inv-grade::-webkit-scrollbar-thumb{background:#6b5a3a;border:1px solid #2a2418}',
      '.l2-inv-peso{position:absolute;left:117px;top:352px;height:12px;background-repeat:repeat-x;background-size:8px 12px;pointer-events:none;}',
      '.l2-inv-pesot{position:absolute;left:117px;top:352px;width:85px;height:12px;line-height:12px;text-align:center;font:10px Tahoma,sans-serif;color:#dcdcdc;text-shadow:0 1px 1px #000;}',
      '.l2-item-slot{position:absolute;width:32px;height:32px;box-sizing:border-box;cursor:pointer;background:transparent;}',
      '.l2-item-slot:hover::after{content:"";position:absolute;inset:-1px;border:1px solid rgba(255,226,150,.75);border-radius:2px;pointer-events:none;}',      /* [05/12/2026] dono: o quadrado claro por cima do icone poluia; agora so a moldura */
      '.l2-item-slot.sel::after{content:"";position:absolute;inset:-1px;border:1px solid #ffd166;border-radius:2px;box-shadow:0 0 4px rgba(255,209,102,.8);pointer-events:none;}',
      '.l2-item-slot.empty-slot{cursor:default;}',
      '.l2-item-slot.empty-slot:hover::after{content:"";position:absolute;inset:0;background:rgba(255,209,102,0.15);border:1px dashed rgba(255,209,102,0.4);pointer-events:none;}',
      '.l2-item-slot .en{position:absolute;right:1px;top:1px;font:800 9px Tahoma,sans-serif;color:#7dff9a;text-shadow:0 1px 2px #000;pointer-events:none;}',
      '.l2-item-slot .gr{position:absolute;left:1px;bottom:1px;font:800 8.5px Tahoma,sans-serif;text-shadow:0 1px 2px #000;pointer-events:none;}',
      '.l2-item-slot[draggable="true"]{cursor:grab;}',
      '.l2-item-slot[draggable="true"]:active{cursor:grabbing;}',
      '.l2-adena-txt{position:absolute;left:110px;top:336px;width:90px;text-align:right;font:11px Tahoma,Arial,sans-serif;color:#dcdcdc;text-shadow:0 1px 2px #000;pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.l2-inv-recipe{position:absolute;left:14px;top:331px;width:34px;height:34px;cursor:pointer;background:transparent;}',
      '.l2-inv-trash{position:absolute;left:208px;top:331px;width:34px;height:34px;cursor:pointer;background:url("assets/ui/exported/L2UI_CH3/Texture/inventory_trash.png") no-repeat 0 0;}',      /* [lixeira 02/01/2027] textura nativa: faltava, a lixeira era invisivel */
      '.l2-inv-trash:hover{background-image:url("assets/ui/exported/L2UI_CH3/Texture/inventory_trash_over.png");}.l2-inv-trash.solta{background-image:url("assets/ui/exported/L2UI_CH3/Texture/inventory_trash_drag.png");}',
      '.l2-inv-tooltip{position:absolute;left:262px;top:0;width:210px;padding:8px 10px;background:#090d16 url("assets/ui/TargetBack.png") repeat;border:1px solid #3c301c;border-radius:2px;box-shadow:0 8px 24px rgba(0,0,0,0.9), inset 0 0 0 1px #8a7038;z-index:9999;pointer-events:all;}',
      '.l2-inv-tooltip b{display:block;font-size:12px;color:#ffd166;font-family:"Cinzel", Georgia, serif;}',
      '.l2-inv-tooltip small{display:block;font-size:10px;color:#8fa4c2;margin-top:2px;}',
      '.l2-inv-tooltip-bts{display:flex;gap:4px;margin-top:8px;}',
      '.l2-inv-btn{flex:1;min-height:22px;background:url("assets/ui/SystemWindowButton.png") no-repeat center / 100% 100%;border:1px solid #3c301c;color:#f0e6c8;font:700 9.5px Tahoma, sans-serif;cursor:pointer;text-shadow:0 1px 2px #000;}',
      'body.is-touch .l2-inv-btn{min-height:32px;font-size:11px}',
      '.l2-inv-btn:hover:not(:disabled){background-image:url("assets/ui/SystemWindowButton_click.png");color:#fff;border-color:#d4af37;}',
      '.l2-inv-btn:disabled{opacity:0.35;cursor:default;}',
      '.l2-inv-btn.pe{color:#ff9a9a;filter:hue-rotate(330deg);}'
    ].join('\n');
    document.head.appendChild(s);
  }

  U.render = function(box, E, op){
    estilo();
    if(box && box.classList) box.classList.add('invui');
    var G = (E.itm && E.itm.graus) || { sem: { name: 'Sem grau', css: '#c9d1de' }, D: { name: 'Grau D', css: '#9fe6b8' }, C: { name: 'Grau C', css: '#ffe08a' } };
    var R = (E.itm && E.itm.rarities) || {};
    var base = function(id){
      if(!id) return null;
      if(E.itm && E.itm.bases){
        if(Array.isArray(E.itm.bases)){
          for(var bi = 0; bi < E.itm.bases.length; bi++){
            if(E.itm.bases[bi].id === id) return E.itm.bases[bi];
          }
        } else if(E.itm.bases[id]){
          return E.itm.bases[id];
        }
      }
      return null;
    };
    var acha = function(uidOrIt){
      if(!uidOrIt) return null;
      if(typeof uidOrIt === 'object') return uidOrIt;
      if(E.inv && Array.isArray(E.inv.items)){
        for(var i = 0; i < E.inv.items.length; i++){
          if(E.inv.items[i] && E.inv.items[i].uid === uidOrIt) return E.inv.items[i];
        }
      }
      return null;
    };
    var eqUid = {};
    if(E.inv && E.inv.equip){
      for(var k in E.inv.equip){
        var val = E.inv.equip[k];
        if(val){
          var itemUid = (typeof val === 'object' && val.uid) ? val.uid : String(val);
          eqUid[itemUid] = k;
        }
      }
    }

    /* [lixeira 02/01/2027] como no InventoryWnd.uc: pergunta antes de destruir (systemmsg 74) e, na pilha, quantos (systemmsg 73) */
    function jogaFora(u){
      var c = u && u.indexOf('__c_') === 0 ? u.slice(4) : '', it = c ? null : acha(u), n = c === 'adena' ? E.adena | 0 : c ? (consums[c] | 0) : 1; if(c ? !n : !it) return;
      var nome = c ? (consumDefs[c] || { name: c }).name : op.nome(it) + ((it.en | 0) ? ' +' + (it.en | 0) : '');
      MorteL2.dialogo(n > 1 ? 'How many of your ' + nome + '(s) do you wish to destroy?' : 'Do you wish to destroy your ' + nome + '?', n, function(q){ if(q > 0){ sel = null; op.descartar(u, q); } });
    }
    window.__invLixo = jogaFora;
    /* [adena 02/01/2027] soltar fora da janela = jogar no chao (systemmsg 71 com o NumberPad; 1 so = "You are attempting to drop"). x, y = ponto da tela; sem ele, cai na frente do personagem */
    window.__invChao = function(k, x, y){
      var n = E.adena | 0, p = null; if(k !== 'adena' || n < 1 || !op.jogar) return; if(x !== undefined && op.chaoEm) try { p = op.chaoEm(x, y); } catch(_){}
      MorteL2.dialogo(n > 1 ? 'How many of your Adena(s) do you wish to discard?' : 'You are attempting to drop Adena. Do you wish to continue?', n, function(q){ if(q > 0){ sel = null; op.jogar(q, p); } });
    };
    if(!U._fora){ U._fora = 1;
      var noMundo = function(e){ var d = window._l2DragItem, t = e.target; return d && d.uid === '__c_adena' && t && (t.tagName === 'CANVAS' || t.id === 'nomesTela'); };
      window.addEventListener('dragover', function(e){ if(noMundo(e)){ e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } });
      window.addEventListener('drop', function(e){ if(noMundo(e)){ e.preventDefault(); window._l2DragItem = null; window.__invChao('adena', e.clientX, e.clientY); } });
    }
    var h = [
      '<div class="l2-inv-title">Inventory</div>',
      '<button type="button" class="l2-inv-close" data-a="fechar" title="Fechar (I)"></button>',
      '<div class="l2-inv-corpo">',
      '<div class="l2-inv-tab tab-inv ' + (aba === 'inv' ? 'ativa' : '') + '" data-a="tab-inv">Item</div>',
      '<div class="l2-inv-tab tab-quest ' + (aba === 'quest' ? 'ativa' : '') + '" data-a="tab-quest">Quest</div>'
    ];

    if(aba === 'inv'){
      // 1. PAPERDOLL OFICIAL LINEAGE 2: 15 Slots com posições exatas do interface.xdat
      for(var sKey in XDAT_SLOTS){
        var pos = XDAT_SLOTS[sKey];
        var eqIt = acha(E.inv.equip[sKey]);
        if(eqIt){
          var b = base(eqIt.base), r = R[eqIt.rar] || {}, g = G[(b && b.grau) || 'sem'] || {};
          var iconItem = b || eqIt.base || 'sword_long';
          h.push(
            '<div class="l2-item-slot' + (sel === eqIt.uid ? ' sel' : '') + '" draggable="true" data-u="' + esc(eqIt.uid) + '" data-slot="' + sKey + '" data-eq="1" data-ii="' + esc(eqIt.base) + '|' + (eqIt.en | 0) + '" style="left:' + pos.x + 'px;top:' + pos.y + 'px;">' +
              U.icone(iconItem, { tam: 32, slot: sKey }) +
              ((eqIt.en | 0) ? '<span class="en">+' + (eqIt.en | 0) + '</span>' : '') +
              ((b && b.grau && b.grau !== 'sem') ? '<span class="gr" style="color:' + (g.css || '#fff') + '">' + esc(b.grau) + '</span>' : '') +
            '</div>'
          );
        } else {
          // Slot vazio do Paperdoll (pode receber arrastar e soltar de item da bolsa)
          h.push(
            '<div class="l2-item-slot empty-slot" data-slot="' + sKey + '" data-eq="1" title="' + esc(pos.name) + '" style="left:' + pos.x + 'px;top:' + pos.y + 'px;"></div>'
          );
        }
      }

      // 2. GRADE DA MOCHILA (InventoryItem do XDAT: x=9, y=168, col=6, row=4, gapX=5, gapY=3)
      var bagItens = E.inv.items.filter(function(i){ return !eqUid[i.uid]; });

      // Inclui consumíveis do jogador (Soulshots, Poções) na mochila com ícones oficiais
      var consums = E.consum || window.CONSUM || {};
      var consumDefs = {
        pocao_vida: { name: 'Poção de Vida', ico: 'pocao_vida', id: 'pocao_vida' },
        pergaminho_res: { name: 'Pergaminho de Ressurreição', ico: 'pergaminho_res', id: 'pergaminho_res' },
        pergaminho_volta: { name: 'Pergaminho de Retorno', ico: 'pergaminho_volta', id: 'pergaminho_volta' }
      };
      var ldC = (E.lojaDados && E.lojaDados.consumiveis) || {}, ssAuto = E.ssAuto || [];      /* [soulshot 05/12/2026] todos os tiros (grau, Blessed) vem da loja.json */
      Object.keys(ldC).forEach(function(k){ if(ldC[k].ss || ldC[k].siege || ldC[k].bau || ldC[k].flecha || ldC[k].gema || ldC[k].esp || ldC[k].encanta || ldC[k].cristal !== undefined) consumDefs[k] = { name: ldC[k].nome, ico: k, id: k, ss: ldC[k].ss ? 1 : 0, fl: ldC[k].flecha ? 1 : 0, esp: ldC[k].esp ? 1 : 0 }; });      /* [siege] a Insignia do Trono tambem aparece na mochila */
      /* [adena 02/01/2027] dono: a adena existe como item, com o icone e a pilha, e o total continua embaixo */
      consumDefs.adena = { name: 'Adena', ico: 'adena', id: 'adena', esp: 1, moeda: 1 };
      if((E.adena | 0) > 0) bagItens.unshift({ uid: '__c_adena', base: 'adena', id: 'adena', name: 'Adena', ico: 'adena', isConsum: true, qtd: E.adena | 0 });
      for(var cKey in consumDefs){
        if(cKey === 'adena') continue;
        var qtd = consums[cKey];
        if(qtd !== undefined && qtd > 0){
          bagItens.push({
            uid: '__c_' + cKey,
            base: cKey,
            id: consumDefs[cKey].id,
            name: consumDefs[cKey].name,
            ico: consumDefs[cKey].ico,
            isConsum: true,
            qtd: qtd
          });
        }
      }

      h.push('<div class="l2-inv-count">(' + bagItens.length + '/' + LIMITE + ')</div>');

      var gx = 0, gy = 1, nSlots = Math.max(24, Math.ceil(bagItens.length / 6) * 6);      /* grade do xdat (InventoryItem 236x139 em 9,168): 6 por linha, rola quando passa de 4 linhas (antes so mostrava 24) */
      h.push('<div class="l2-inv-grade">', '<div style="position:relative;width:224px;height:' + (Math.ceil(nSlots / 6) * 35 + 2) + 'px;">');
      for(var idx = 0; idx < nSlots; idx++){
        var col = idx % 6;
        var row = Math.floor(idx / 6);
        var sx = gx + col * 37;
        var sy = gy + row * 35;
        if(idx < bagItens.length){
          var it = bagItens[idx];
          if(it.isConsum){
            var ssOn = ssAuto.indexOf(it.base) >= 0;
            h.push(
              '<div class="l2-item-slot' + (sel === it.uid ? ' sel' : '') + '" draggable="true" data-u="' + esc(it.uid) + '" data-bag="1" title="' + esc(it.name) + ' (x' + it.qtd + ') - ' + (consumDefs[it.base] && consumDefs[it.base].ss ? 'Clique direito liga/desliga o uso automático' + (ssOn ? ' (LIGADO)' : '') : consumDefs[it.base] && consumDefs[it.base].fl ? 'Munição do arco do mesmo grau (gasta sozinha)' : 'Clique direito para usar') + '" style="left:' + sx + 'px;top:' + sy + 'px;' + (TOQ ? 'touch-action:none;' : '') + (ssOn ? 'box-shadow:0 0 0 2px #ffe066,0 0 8px rgba(255,224,102,.85);' : '') + '">' +
                '<img src="assets/icones/' + it.ico + '.png" width="32" height="32" alt="" style="display:block;width:32px;height:32px;pointer-events:none;" onerror="this.onerror=null;this.src=\'assets/icones/pocao_vida.png\';"/>' +
                '<span class="en" style="color:#ffd166;font-size:8px;">' + (it.qtd > 999999 ? Math.floor(it.qtd / 1e5) / 10 + 'm' : it.qtd > 999 ? Math.floor(it.qtd / 1000) + 'k' : it.qtd) + '</span>' +
              '</div>'
            );
          } else {
            var b = base(it.base), r = R[it.rar] || {}, g = G[(b && b.grau) || 'sem'] || {};
            var iconItem = b || it.base || 'sword_long';
            h.push(
              '<div class="l2-item-slot' + (sel === it.uid ? ' sel' : '') + '" draggable="true" data-u="' + esc(it.uid) + '" data-bag="1" data-ii="' + esc(it.base) + '|' + (it.en | 0) + '" style="left:' + sx + 'px;top:' + sy + 'px;">' +
                U.icone(iconItem, { tam: 32, slot: sKey }) +
                ((it.en | 0) ? '<span class="en">+' + (it.en | 0) + '</span>' : '') +
                ((b && b.grau && b.grau !== 'sem') ? '<span class="gr" style="color:' + (g.css || '#fff') + '">' + esc(b.grau) + '</span>' : '') +
              '</div>'
            );
          }
        } else {
          // Slot vazio na mochila (pode receber arrastar e soltar de item do paperdoll para desequipar)
          h.push(
            '<div class="l2-item-slot empty-slot" data-bag="1" style="left:' + sx + 'px;top:' + sy + 'px;"></div>'
          );
        }
      }

      h.push('</div></div>');

      // 3. TOOLTIP / POPUP LATERAL DE INFORMAÇÕES DO ITEM SELECIONADO
      if(sel){
        if(sel.indexOf('__c_') === 0){
          var cKey = sel.replace('__c_', '');
          var cDef = consumDefs[cKey] || { name: cKey, ico: cKey, id: cKey };
          var qtdC = (cDef.moeda ? E.adena | 0 : consums[cKey] || 1).toLocaleString('pt-BR');
          h.push(
            '<div class="l2-inv-tooltip">',
            '  <b style="color:#ffd166">' + esc(cDef.name) + '</b>',
            '  <small>' + (cDef.moeda ? 'Moeda' : cDef.esp ? 'Material' : 'Consumível') + ' · Quantidade: ' + qtdC + '</small>',
            (window.ItemInfo ? ItemInfo.consumo(ldC[cKey]) : ''),
            '  <small style="color:#8fa4c2;margin-top:4px;display:block;">' + (cDef.ss ? (TOQ ? 'Uso automático (' : 'Clique direito liga/desliga o uso automático (') + (ssAuto.indexOf(cKey) >= 0 ? 'LIGADO' : 'desligado') + '). Só vale no grau da sua arma.' : cDef.fl ? 'Munição do arco do mesmo grau: gasta 1 por tiro.' : cDef.esp ? '' : TOQ ? '' : 'Dica: Clique com o botão direito para usar imediatamente.') + '</small>',
            '  <div class="l2-inv-tooltip-bts">',
            cDef.esp ? '' : '    <button type="button" class="l2-inv-btn" data-a="usar" data-v="' + esc(cDef.id) + '">' + (cDef.ss ? (ssAuto.indexOf(cKey) >= 0 ? 'DESLIGAR' : 'LIGAR') : 'USAR') + '</button>',
            (TOQ && !cDef.esp ? '    <button type="button" class="l2-inv-btn" data-a="atalho" data-v="' + esc(sel) + '">ATALHO</button>' : ''),
            cDef.moeda ? '    <button type="button" class="l2-inv-btn" data-a="chao" data-v="adena">JOGAR NO CHÃO</button>' : '',
            '    <button type="button" class="l2-inv-btn pe" data-a="desc" data-v="' + esc(sel) + '">DESCARTAR</button>',
            '  </div>',
            '</div>'
          );
        } else {
          var it = acha(sel);
          if(it){
            var b = base(it.base), r = R[it.rar] || {}, g = G[(b && b.grau) || 'sem'] || {};
            var slotEq = eqUid[it.uid];
            h.push(
              '<div class="l2-inv-tooltip">',
              '  <b style="color:' + (r.css || '#ffd166') + '">' + esc(op.nome(it)) + ((it.en | 0) ? ' +' + (it.en | 0) : '') + '</b>',
              '  <small>' + esc(g.name || 'Sem Grau') + '</small>',
              (window.ItemInfo ? ItemInfo.html(it.base, it.en) : ''),      /* [item-info 26/12] status como no L2 */
              TOQ ? '' : '  <small style="color:#8fa4c2;margin-top:4px;display:block;">Dica: Botão direito para ' + (slotEq ? 'desequipar' : 'equipar') + ' ou arraste para ' + (slotEq ? 'a bolsa' : 'o corpo') + '.</small>',
              '  <div class="l2-inv-tooltip-bts">',
              (slotEq ? '<button type="button" class="l2-inv-btn" data-a="tirar" data-v="' + slotEq + '">TIRAR</button>' : '<button type="button" class="l2-inv-btn" data-a="equip" data-v="' + esc(it.uid) + '">EQUIPAR</button>'),
              (slotEq ? '' : '<button type="button" class="l2-inv-btn pe" data-a="desc" data-v="' + esc(it.uid) + '">DESCARTAR</button>'),
              '  </div>',
              '</div>'
            );
          }
        }
      }
    } else {
      // Aba Quest
      h.push(
        '<div style="position:absolute;left:14px;top:170px;width:228px;text-align:center;font-size:10px;color:#8fa4c2;">',
        '  Nenhum item de missão.',
        '</div>'
      );
    }

    // 4. RODAPÉ OFICIAL LINEAGE 2: Adena, Receita e Lixeira nas coordenadas do XDAT
    h.push(
      '<div class="l2-adena-txt" title="' + (E.adena | 0) + ' Adena">' + (E.adena | 0).toLocaleString('en-US') + '</div>',
      '<div class="l2-inv-recipe" title="Livro de Receitas (Crystallize / Recipe)"></div>',
      '<div class="l2-inv-trash" data-a="lixo" title="Lixeira: arraste o item até aqui"></div>'
    );
    /* peso (InvenWeight do xdat em 117,372: barra de 85 px com as 4 cores do DetailStatusWnd.uc - ate 50%, 66,66%, 80% e acima) */
    var carga = (window.S && S.nat && S.nat.carga) || 0, peso = (window.L2Peso && L2Peso.pronto()) ? L2Peso.carregado() : -1;
    if(carga > 0 && peso >= 0){
      var pp = 100 * peso / carga, wt = pp <= 50 ? 1 : pp <= 66.66 ? 2 : pp <= 80 ? 3 : 4;
      h.push('<div class="l2-inv-peso" style="width:' + Math.min(85, Math.floor(85 * peso / carga)) + 'px;background-image:url(assets/ui/exported/L2UI_CH3/Texture/ps_weightbar' + wt + '.png)"></div>',
        '<div class="l2-inv-pesot" title="Peso: ' + peso + ' / ' + carga + '">' + (Math.floor(pp * 100) / 100).toFixed(2) + '%</div>');
    }
    h.push('</div>');

    box.innerHTML = h.join('');

    // Previne que cliques no inventário vazem para o mundo ou fechem a mira
    box.onpointerdown = function(ev){ ev.stopPropagation(); };
    box.onmousedown = function(ev){ ev.stopPropagation(); };

    // =========================================================================
    // 1. CLIQUE COM BOTÃO DIREITO (RIGHT CLICK) — 100% FIEL AO LINEAGE 2 INTERLUDE
    // =========================================================================
    box.oncontextmenu = function(ev){
      ev.preventDefault();
      ev.stopPropagation();
      var t = ev.target.closest('[data-u]');
      if(!t || !box.contains(t)) return;
      var u = t.getAttribute('data-u');
      if(!u) return;

      // Consumível -> Usa imediatamente
      if(u.indexOf('__c_') === 0){
        var cKey = u.replace('__c_', '');
        if(cKey !== 'adena') op.usar && op.usar(cKey);
        sel = null; conf = '';
        return;
      }

      var item = acha(u);
      if(!item) return;

      var isEquipped = (t.getAttribute('data-eq') === '1') || !!eqUid[item.uid];
      var slotEq = t.getAttribute('data-slot') || eqUid[item.uid];
      if(isEquipped && slotEq){
        // Item equipado no Paperdoll -> Desequipa para a bolsa
        op.tirar(slotEq);
      } else {
        // Item na bolsa -> Equipa no Paperdoll
        op.equip(item.uid);
      }
      sel = null; conf = '';
    };

    // =========================================================================
    // 2. DUPLO CLIQUE (DOUBLE CLICK) — EQUIPA DA BOLSA OU TIRA DO PAPERDOLL
    // =========================================================================
    box.ondblclick = function(ev){
      ev.preventDefault();
      ev.stopPropagation();
      var t = ev.target.closest('[data-u]');
      if(!t || !box.contains(t)) return;
      var u = t.getAttribute('data-u');
      if(!u) return;

      if(u.indexOf('__c_') === 0){
        var cKey = u.replace('__c_', '');
        if(cKey !== 'adena') op.usar && op.usar(cKey);
        sel = null; conf = '';
        return;
      }

      var item = acha(u);
      if(!item) return;

      var isEquipped = (t.getAttribute('data-eq') === '1') || !!eqUid[item.uid];
      var slotEq = t.getAttribute('data-slot') || eqUid[item.uid];
      if(isEquipped && slotEq){
        op.tirar(slotEq);
      } else {
        op.equip(item.uid);
      }
      sel = null; conf = '';
    };

    // =========================================================================
    // 3. ARRASTAR E SOLTAR (DRAG & DROP) — DA BOLSA PRO CORPO E DO CORPO PRA BOLSA
    // =========================================================================
    /* [arrasta-toque 26/12/2026] dono: no celular nao dava para arrastar a pocao ate a skill. O dedo puxa o consumivel da mochila e solta no botao de atalho (o arrastar do navegador nao existe no toque) */
    if(TOQ) box.onpointerdown = function(ev){
      if(ev.pointerType === 'mouse') return;
      var t = ev.target.closest('.l2-item-slot[data-u^="__c_"]'); if(!t) return;
      var k = t.getAttribute('data-u').slice(4), d = consumDefs[k];
      if(d && window.__mbArrasta) window.__mbArrasta(ev, { type: 'item', id: d.id, name: d.name, ico: 'assets/icones/' + d.ico + '.png', isConsum: true, consumKey: k });
    };

    box.ondragstart = function(ev){
      if(TOQ && !(window.matchMedia && matchMedia('(pointer:fine)').matches)){ ev.preventDefault(); return; }
      var t = ev.target.closest('.l2-item-slot'); if(!t) return;
      var u = t.getAttribute('data-u'); if(!u) return;
      var slot = t.getAttribute('data-slot') || eqUid[u] || null;
      var isEquipped = t.hasAttribute('data-eq') && !!slot;
      var it = acha(u);
      var payload = null;

      if(it){
        var b = base(it.base);
        var iconKey = (b && b.id) || it.base || 'sword_long';
        payload = JSON.stringify({
          type: 'item',
          uid: it.uid,
          id: iconKey,
          base: it.base,
          name: op.nome(it),
          ico: 'assets/icones/' + ((b && b.ico) || iconKey) + '.png',
          slot: slot || (b && b.slot) || '',
          isEquipped: isEquipped
        });
      } else if(u.indexOf('__c_') === 0){
        var cKey = u.replace('__c_', '');
        var def = consumDefs[cKey] || { name: cKey, ico: cKey, id: cKey };
        payload = JSON.stringify({
          type: def.moeda ? 'moeda' : 'item',
          id: def.id,
          name: def.name,
          ico: 'assets/icones/' + def.ico + '.png',
          isConsum: true,
          consumKey: cKey
        });
      }

      if(payload){
        ev.dataTransfer.setData('text/plain', payload);
        ev.dataTransfer.setData('application/json', payload);
        ev.dataTransfer.effectAllowed = 'copyMove';
        window._l2DragItem = {
          uid: u,
          slot: slot,
          isEquipped: isEquipped,
          isConsum: u.indexOf('__c_') === 0
        };
      }
    };

    box.ondragover = function(ev){
      ev.preventDefault();
      ev.dataTransfer.dropEffect = 'move';
      var lx = box.querySelector('.l2-inv-trash'); if(lx) lx.classList.toggle('solta', ev.target === lx);
    };

    box.ondrop = function(ev){
      ev.preventDefault();
      ev.stopPropagation();

      var dragInfo = window._l2DragItem;
      if(!dragInfo && ev.dataTransfer){
        try {
          var raw = ev.dataTransfer.getData('application/json') || ev.dataTransfer.getData('text/plain');
          if(raw){
            var d = JSON.parse(raw);
            if(d.uid) dragInfo = { uid: d.uid, slot: d.slot, isEquipped: d.isEquipped, isConsum: d.isConsum };
          }
        } catch(_){}
      }
      if(!dragInfo || !dragInfo.uid) return;

      // 1. Soltar na Lixeira (Descartar)
      var trashEl = ev.target.closest('.l2-inv-trash');
      if(trashEl){
        trashEl.classList.remove('solta'); jogaFora(dragInfo.uid);
        window._l2DragItem = null;
        return;
      }

      // 2. Destino do Drop (Paperdoll ou Bolsa)
      var targetSlotEl = ev.target.closest('.l2-item-slot');
      var targetEq = targetSlotEl && targetSlotEl.hasAttribute('data-eq');
      var targetBag = targetSlotEl && targetSlotEl.hasAttribute('data-bag');

      var rect = box.getBoundingClientRect();
      var relY = ev.clientY - rect.top;

      var droppedOnPaperdoll = targetEq || (relY < 155);
      var droppedOnBag = targetBag || (relY >= 155);

      if(dragInfo.isEquipped){
        // Item estava equipado no Paperdoll e foi arrastado para a bolsa -> Desequipa!
        if(droppedOnBag){
          var s = dragInfo.slot || eqUid[dragInfo.uid];
          if(s) op.tirar(s);
        }
      } else if(!dragInfo.isConsum){
        // Item estava na bolsa e foi arrastado para o Paperdoll -> Equipa!
        if(droppedOnPaperdoll){
          op.equip(dragInfo.uid);
        }
      }

      window._l2DragItem = null;
      sel = null; conf = '';
    };

    // =========================================================================
    // 4. CLIQUE COM BOTÃO ESQUERDO — SELEÇÃO E BOTÕES DO TOOLTIP
    // =========================================================================
    box.onclick = function(ev){
      var t = ev.target.closest('[data-a],[data-u]'); if(!t || !box.contains(t)) return; ev.stopPropagation();
      var a = t.getAttribute('data-a'), v = t.getAttribute('data-v');
      if(a === 'fechar'){ sel = null; conf = ''; op.fechar(); return; }
      if(a === 'tab-inv'){ aba = 'inv'; U.render(box, E, op); return; }
      if(a === 'tab-quest'){ aba = 'quest'; U.render(box, E, op); return; }
      if(a === 'equip'){ op.equip(v); sel = null; conf = ''; return; }
      if(a === 'tirar'){ op.tirar(v); sel = null; conf = ''; return; }
      if(a === 'atalho'){      /* [mobile 25/12] no celular nao da para arrastar: escolhe aqui e toca no botao de atalho */
        var kA = v.replace('__c_', ''), dA = consumDefs[kA] || { name: kA, ico: kA, id: kA };
        window._selectedSkillToPlace = { type: 'item', id: dA.id, name: dA.name, ico: 'assets/icones/' + dA.ico + '.png', isConsum: true, consumKey: kA };
        sel = null; U.render(box, E, op); try { if(window.banner) window.banner(dA.name.toUpperCase(), 'Toque em um atalho para guardar', '#ffd166'); } catch(_){}
        return;
      }
      if(a === 'usar'){ op.usar && op.usar(v); sel = null; conf = ''; return; }
      if(a === 'desc'){
        jogaFora(v); return;
      }
      if(a === 'chao'){ window.__invChao(v); return; }
      if(a === 'lixo'){ if(sel) jogaFora(sel); return; }      /* toque: escolhe o item e toca na lixeira */
      var u = t.getAttribute('data-u');
      if(u){
        sel = (sel === u ? null : u);
        conf = '';
        U.render(box, E, op);
        return;
      }
    };

    if (window.L2Drag && typeof window.L2Drag.restore === 'function') {
      window.L2Drag.restore('inv');
    }
  };
})();
