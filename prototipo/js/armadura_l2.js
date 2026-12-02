/* Armadura do L2 PECA POR PECA (itens do L2, fase 4 - dono 29/11/2026).
   Cada peca do L2 (peitoral, calca, luvas, botas) e uma malha no MESMO esqueleto do corpo da raca (partes _u/_l/_g/_b). O corpo e o do personagem sem armadura
   (assets/personagens/<raca>.glb); ao equipar, carrega-se o .glb da peca (data/itens.json -> bases[].vest[raca], gerado por tools/l2_dados/exportar_pecas_armadura.py),
   religa os ossos pelo NOME ao esqueleto do corpo e esconde so aquela parte do corpo. Peca inteira (full) tambem cobre a calca.
   Raca sem a peca (Dark Elf: o cliente nao tem as malhas) continua pelo modelo de set por grau (arma_grau.js).
   Uso:  ArmaduraL2.cobre(raca, equip, baseOf, findItem) -> true se ALGUMA peca equipada tem malha para a raca
         ArmaduraL2.aplica(rig, equip, baseOf, findItem)  -> encaixa as pecas no rig (chamado por ArmaGrau.aplicaArmadura) */
(function(){
  if(window.ArmaduraL2) return;
  var PARTE = { chest: 'u', legs: 'l', gloves: 'g', boots: 'b' }, CACHE = {};

  function raca(rig){ return (window.ArmaGrau && ArmaGrau.detectRace) ? ArmaGrau.detectRace(rig) : ''; }
  function vestDe(equip, slot, baseOf, findItem){
    var it = equip && equip[slot] && findItem(equip[slot]), b = it && baseOf(it.base); return b || null;
  }
  function cobre(r, equip, baseOf, findItem){
    if(!r || !equip) return false;
    return Object.keys(PARTE).some(function(s){ var b = vestDe(equip, s, baseOf, findItem); return !!(b && b.vest && b.vest[r]); });
  }
  function carrega(url, ok){
    if(CACHE[url]){ if(CACHE[url].gltf) ok(CACHE[url].gltf); else CACHE[url].fila.push(ok); return; }
    CACHE[url] = { fila: [ok] };
    var ld = window.L2Cache ? L2Cache.loader() : new THREE.GLTFLoader();
    ld.load(url, function(g){ CACHE[url].gltf = g; CACHE[url].fila.forEach(function(f){ f(g); }); CACHE[url].fila = []; },
      undefined, function(e){ console.warn('[armadura-l2] nao carregou', url, e); delete CACHE[url]; });
  }
  function corpoDe(rig, parte){
    if(!rig._pcL2){
      rig._pcL2 = {};
      rig.root.traverse(function(o){
        if(!o.isSkinnedMesh || o.userData.pecaL2) return;
        var n = (o.name || '').toLowerCase(), k = { chest: 'u', legs: 'l', gloves: 'g', boots: 'b' }[n];      /* o jogo renomeia as partes do corpo (Chest/Legs/Gloves/Boots); o glb cru usa o sufixo _u/_l/_g/_b */
        if(!k){ var m = /_([ulgb])$/i.exec(o.name || ''); if(m) k = m[1].toLowerCase(); }
        if(k && !rig._pcL2[k]) rig._pcL2[k] = o;
      });
    }
    return rig._pcL2[parte];
  }
  function tira(rig, slot){
    var e = rig._armL2 && rig._armL2[slot]; if(!e) return;
    if(e.mesh && e.mesh.parent) e.mesh.parent.remove(e.mesh);
    var c = corpoDe(rig, PARTE[slot]); if(c) c.visible = true;
    delete rig._armL2[slot];
  }
  function enxerta(rig, slot, url, g){
    var c = corpoDe(rig, PARTE[slot]); if(!c || !c.skeleton) return;
    var src = null; g.scene.traverse(function(o){ if(o.isSkinnedMesh && !src) src = o; }); if(!src) return;
    tira(rig, slot);
    var geo = src.geometry.clone(), nomes = src.skeleton.bones.map(function(b){ return b.name; }), ossos = c.skeleton.bones;
    var mapa = nomes.map(function(n){ var k = -1; for(var i = 0; i < ossos.length; i++) if(ossos[i].name === n){ k = i; break; } return k; });
    var si = geo.getAttribute('skinIndex'), perdidos = 0;
    for(var i = 0; i < si.array.length; i++){ var v = mapa[si.array[i]]; if(v === undefined || v < 0){ v = 0; perdidos++; } si.array[i] = v; }
    si.needsUpdate = true;
    var m = new THREE.SkinnedMesh(geo, src.material); m.name = 'L2_' + slot; m.frustumCulled = false; m.userData.pecaL2 = true;
    c.parent.add(m); m.bind(c.skeleton, c.bindMatrix); c.visible = false;
    (rig._armL2 = rig._armL2 || {})[slot] = { url: url, mesh: m };
    if(perdidos > 0 && !window._armL2Aviso){ window._armL2Aviso = 1; console.warn('[armadura-l2] ossos nao achados no corpo:', perdidos, 'vertices (peca ' + url + ')'); }
  }
  function aplica(rig, equip, baseOf, findItem){
    if(!rig || !rig.root || !equip) return;
    var r = raca(rig); if(!r) return;
    var full = false;
    Object.keys(PARTE).forEach(function(slot){
      var b = vestDe(equip, slot, baseOf, findItem), url = b && b.vest && b.vest[r];
      if(slot === 'chest' && b && b.full && url) full = true;
      if(slot === 'legs' && full){ tira(rig, 'legs'); var cl = corpoDe(rig, 'l'); if(cl) cl.visible = false; return; }      /* peca inteira: cobre a calca */
      if(!url){ tira(rig, slot); var cc = corpoDe(rig, PARTE[slot]); if(cc && !(rig._armL2 && rig._armL2[slot])) cc.visible = true; return; }
      if(rig._armL2 && rig._armL2[slot] && rig._armL2[slot].url === url) return;
      (rig._wantL2 = rig._wantL2 || {})[slot] = url;
      carrega(url, function(g){ if(rig._wantL2[slot] === url && rig.root) enxerta(rig, slot, url, g); });
    });
  }
  window.ArmaduraL2 = { cobre: function(r, e, bo, fi){ return cobre(r, e, bo, fi); }, aplica: aplica };
})();
