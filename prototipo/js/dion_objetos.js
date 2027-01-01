/* Objetos de Dion colocados pelo GM (F10 > Mobs / Bosses > NPCs e objetos), 22/11/2026.
   O servidor guarda a lista (dados/dion_objetos.json) e manda para quem entra ('dion_obj') e a cada mudanca ('dion_obj_add', 'dion_obj_del').
   Tipos: npc_clarissa, npc_altran, npc_mammon, npc_wilford, npc_galladucci (js/l2_npcs.js) e feixe (a coluna de luz dourada da praca de Talking Island).
   Uso: DionObjetos.msg(m) (chamado pelo js/net.js). Coordenadas = mundo da cidade (Dion fica em x ~1500). */
window.DionObjetos = (function(){
  var D = {}, vivos = {}, fila = [], timer = null, anim = false;
  function pronto(){ return !!(window.THREE && window.L2Npcs && L2Npcs.tipos && window.colunaCidade && colunaCidade.parent && window.__DION_PRONTO); }
  function cria(o){
    if(vivos[o.uid]) return true;
    if(o.tipo === 'feixe'){
      var m = new THREE.Mesh(colunaCidade.geometry, colunaCidade.material); m.position.set(o.x, o.y, o.z); m.renderOrder = 5; m.name = 'FEIXE_DION'; colunaCidade.parent.add(m);
      vivos[o.uid] = { m: m, tipo: o.tipo }; ligaAnim();
    } else if(o.tipo === 'npc_siege'){      /* [siege 08/12] Arauto de Dion: o GM posiciona pelo F10 */
      var a = window.DionNpcs && DionNpcs.coloca ? DionNpcs.coloca({ id: 'siege', nome: 'Arauto de Dion', titulo: 'Siege', papel: 'siege', modelo: 'npc_a_chamberlain_MHuman', alt: 2.3, x: o.x, y: o.y, z: o.z, rot: o.rot || 0,
        fala: 'O castelo de Dion ainda não tem um senhor digno. Junte as Insígnias do Trono dos monstros e traga-as em nome do seu clã.' }) : null;
      if(!a) return false; vivos[o.uid] = { npc: a, tipo: o.tipo, siege: 1 };
    } else if(o.tipo === 'npc_cla'){      /* [cla-npc 08/12] Mestre de Clas: onde se funda e se evolui o cla */
      var k = window.DionNpcs && DionNpcs.coloca ? DionNpcs.coloca({ id: 'cla', nome: 'Mestre de Clãs', titulo: 'Clã', papel: 'cla', modelo: 'npc_a_casino_MHuman', alt: 2.3, x: o.x, y: o.y, z: o.z, rot: o.rot || 0,
        fala: 'Um guerreiro sozinho vence batalhas; um clã vence guerras. Funde o seu aqui, e volte para torná-lo maior.' }) : null;
      if(!k) return false; vivos[o.uid] = { npc: k, tipo: o.tipo, siege: 1 };
    } else if(o.tipo === 'npc_gk'){      /* [01/01/2027] a Trisha nativa muda de lugar (nao nasce outra) */
      if(!window.DionNpcs || !DionNpcs.move) return false; DionNpcs.move(30059, o.x, o.y, o.z, o.rot); vivos[o.uid] = { tipo: o.tipo };
    } else if(o.tipo === 'npc_novato'){      /* [01/01/2027] Newbie Guide (30598): magia de apoio do nivel 8 ao 24; o GM posiciona pelo F10 */
      var g = window.DionNpcs && DionNpcs.coloca ? DionNpcs.coloca({ id: 30598, nome: 'Newbie Guide', titulo: '', papel: 'novato', modelo: 'npc_a_sanctuary_teacher_MHuman', alt: 2.25, x: o.x, y: o.y, z: o.z, rot: o.rot || 0,
        fala: 'Se precisar de conselhos, pergunte a qualquer momento! Darei toda a ajuda que puder.' }) : null;
      if(!g) return false; vivos[o.uid] = { npc: g, tipo: o.tipo, siege: 1 };
    } else if(/^npc_/.test(o.tipo)){
      if(!o.gm && window.DionNpcs && DionNpcs.ativo && DionNpcs.substitui[o.tipo.slice(4)]){ vivos[o.uid] = { tipo: o.tipo, oculto: true }; return true; }      /* [dion-nativos 03/12] o nativo de Dion faz o servico (Trisha, Poitan, Holvas/Aldo, Traders) */
      var h = L2Npcs.criar(o.tipo.slice(4), o.x, o.y, o.z, o.rot || 0); if(!h) return false; vivos[o.uid] = { npc: h, tipo: o.tipo };
    }
    return true;
  }
  function tira(uid){
    var v = vivos[uid]; if(!v) return;
    if(v.m && v.m.parent) v.m.parent.remove(v.m);
    if(v.npc && v.siege && window.DionNpcs && DionNpcs.tira) DionNpcs.tira(v.npc); else if(v.npc && window.L2Npcs) L2Npcs.remover(v.npc);
    delete vivos[uid];
  }
  function ligaAnim(){                                  /* o feixe gira so no eixo vertical para ficar de frente para a camera (o desenho original faz isso so na coluna da vila) */
    if(anim) return; anim = true;
    (function loop(){
      requestAnimationFrame(loop);
      var cam = window.camera || (window.__dbg && __dbg.camera); if(!cam) return;
      for(var k in vivos){ var v = vivos[k]; if(v.m) v.m.rotation.y = Math.atan2(cam.position.x - v.m.position.x, cam.position.z - v.m.position.z); }
    })();
  }
  function drena(){
    if(!pronto()) return;
    if(window.colunaCidade && !/[?&]talking=1/.test(location.search)) colunaCidade.visible = false;      /* a coluna da vila antiga some: em Dion so os feixes colocados */
    var f = fila; fila = [];
    f.forEach(function(q){ if(q.op === 'add') cria(q.o); else if(q.op === 'del') tira(q.uid); else if(q.op === 'tudo'){ Object.keys(vivos).forEach(tira); q.lista.forEach(cria); } });
    if(timer){ clearInterval(timer); timer = null; }
  }
  function enfileira(q){ fila.push(q); if(pronto()) drena(); else if(!timer) timer = setInterval(drena, 500); }
  D.msg = function(m){
    if(m.t === 'dion_obj') enfileira({ op: 'tudo', lista: m.lista || [] });
    else if(m.t === 'dion_obj_add' && m.o) enfileira({ op: 'add', o: m.o });
    else if(m.t === 'dion_obj_del') (m.uids || []).forEach(function(u){ enfileira({ op: 'del', uid: u }); });
  };
  D.lista = function(){ return Object.keys(vivos).map(function(k){ return { uid: k, tipo: vivos[k].tipo }; }); };
  return D;
})();
