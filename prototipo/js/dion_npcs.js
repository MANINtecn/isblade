/* NPCs NATIVOS da cidade de Dion (dono 03/12/2026: "vamos portar os npcs nativos de dion").
   Dados: data/npcs_dion.json (tools/dion/gerar_npcs_dion.py: posicao/direcao reais do aCis, nome, titulo e fala do L2). Coordenadas = Dion local; no mundo da cidade x + 1500.
   Cada um nasce pelo L2Npcs.criarNativo (js/l2_npcs.js) quando Dion terminou de carregar. Os NPCs de Talking Island que o GM tinha posto em Dion
   (Clarissa, Altran, Wilford, Galladucci) saem: os nativos fazem o mesmo servico (js/dion_objetos.js pula esses tipos). Mammon e os feixes continuam. */
window.DionNpcs = (function(){
  var D = { ativo: false, lista: [] }, DX = 1500, dados = null, timer = null;
  if(/[?&]talking=1/.test(location.search)) return D;                    /* vila antiga: sem os nativos de Dion */
  D.ativo = true;
  D.substitui = { clarissa: 1, altran: 1, wilford: 1, galladucci: 1 };
  function pronto(){ return !!(dados && window.THREE && window.L2Npcs && L2Npcs.criarNativo && window.__DION_PRONTO); }
  function chaoPerto(x, z, yL2){                                            /* chao andavel do jogo no ponto; se nao bater com a altura do L2, fica a do L2 */
    /* [03/12 altura] o fxChao procura o piso a partir da altura do JOGADOR (S.py): com ele em outro nivel da cidade a busca falhava e o NPC ficava
       na altura crua do L2 (uns 0,3-0,6 m acima do chao = flutuando). Agora a busca parte da altura do proprio NPC. */
    try {
      var h = window.chaoNoNivel ? chaoNoNivel(x, z, yL2 + 1) : (window.fxChao ? fxChao(x, z) : null);
      if(typeof h === 'number' && isFinite(h) && Math.abs(h - yL2) < 3) return h;
    } catch(e){}
    return yL2;
  }
  /* [03/12 piso visivel] em alguns pontos (o balcao da loja de armas/armaduras, Sabrin/Casey/Sonia/Lara) o piso de colisao do L2 fica ate 1,2 m ACIMA
     do piso que aparece na tela. Um raio para baixo nas malhas do mapa acha o piso visivel; o NPC so desce (nunca sobe), ate 1,8 m. */
  var rc = null, BAIXO = null;
  function malhasDoMapa(cena){
    var npc = new Set(), lista = [];
    (window.L2Npcs && L2Npcs.list ? L2Npcs.list() : []).forEach(function(n){ if(n.group) n.group.traverse(function(q){ npc.add(q); }); });
    cena.traverse(function(q){ if(q.isMesh && !q.isSkinnedMesh && q.visible && !npc.has(q) && !(q.material && q.material.transparent && q.material.opacity < 0.5)) lista.push(q); });
    return lista;
  }
  function pisoVisivel(x, z, y, malhas){
    if(!rc){ rc = new THREE.Raycaster(); rc.layers.enable(1);      /* [oclusao] peca escondida esta na camada 1 e continua valendo como piso */ BAIXO = new THREE.Vector3(0, -1, 0); }
    rc.set(new THREE.Vector3(x, y + 0.3, z), BAIXO); rc.far = 2.1;
    var h = rc.intersectObjects(malhas, false)[0];
    if(h && h.point.y < y - 0.25 && h.point.y > y - 1.8) return h.point.y;
    return y;
  }
  function reassenta(){                                                     /* o relevo fino (MapaVivo) termina de carregar depois: confere de novo */
    var cena = null; D.lista.some(function(o){ var q = o && o.group; while(q && q.parent) q = q.parent; cena = q && q.isScene ? q : null; return cena; });
    var malhas = cena ? malhasDoMapa(cena) : null;
    D.lista.forEach(function(o){
      if(!o || !o.group || o._yL2 === undefined) return;
      var p = o.group.position, y = chaoPerto(p.x, p.z, o._yL2);
      if(malhas) try { y = pisoVisivel(p.x, p.z, y, malhas); } catch(e){}
      p.y = y;
    });
  }
  /* [destaque 05/12/2026] dono: "um efeito visual em cima dos NPCs que vendem, da GK... que chame a atencao" e "pesquisa como o pessoal faz... na mesma pegada".
     Referencia dos servidores de L2 (NPC Effects): coluna de luz translucida subindo de um circulo brilhante no chao e um emblema flutuando sobre a cabeca.
     Aqui no padrao refinado (skill estilo-fx-refinado): coluna aditiva com raios finos subindo (sem cilindro macico), circulo de chao em anel fino + disco
     suave girando devagar, cristal lapidado com Optical Lens Flare no topo e poucas luzes subindo. Anima no onBeforeRender (so quando esta na tela).
     Cor por servico: GK azul, loja ouro, ferreiro brasa, armazem esmeralda, mestre lilas. */
  var DUO = { loja: 0xff9a3a };      /* [cor 05/12] dono: 'amarelo e feio, que tal azul com laranjado': loja = coluna azul com circulo, brilho e lens flare laranja */
  var COR = { gk: 0x5fb8ff, loja: 0x3f9bff, ferreiro: 0xff8a3a, armazem: 0x4fe0a0, mestre: 0xc49bff, siege: 0xff3a4a, cla: 0xff4fd8, novato: 0xffe2a0 }, TX = null;
  function tela(n, f, m){ var c = document.createElement('canvas'); c.width = n; c.height = m || n; f(c.getContext('2d'), n, m || n); var t = new THREE.CanvasTexture(c); return t; }
  function texturas(){
    if(TX) return TX;
    TX = {
      flare: tela(256, function(g, n){ var h = n / 2; g.globalCompositeOperation = 'lighter';
        var r = g.createRadialGradient(h, h, 0, h, h, h * .34); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n);
        [[1, .035, 1], [.045, .62, .7]].forEach(function(q){ g.save(); g.translate(h, h); g.scale(q[0], q[1]); var s = g.createRadialGradient(0, 0, 0, 0, 0, h); s.addColorStop(0, 'rgba(255,255,255,' + q[2] + ')'); s.addColorStop(.35, 'rgba(255,255,255,' + q[2] * .35 + ')'); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.beginPath(); g.arc(0, 0, h, 0, 6.2832); g.fill(); g.restore(); }); }),
      glow: tela(128, function(g, n){ var h = n / 2, r = g.createRadialGradient(h, h, 0, h, h, h); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(.4, 'rgba(255,255,255,.28)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); }),
      /* raios da coluna: faixas verticais finas e irregulares (repete na horizontal e rola para cima); o sumico para o alto vem do degrade 'sobe' (cinza opaco: o alphaMap le o canal verde) */
      raios: tela(128, function(g, w, hh){ g.globalCompositeOperation = 'lighter'; var sd = 7; function rnd(){ sd = (sd * 16807) % 2147483647; return sd / 2147483647; }
        for(var i = 0; i < 26; i++){ var x = rnd() * w, lw = 1 + rnd() * 5, y0 = rnd() * hh, len = hh * (.35 + rnd() * .6), a = .25 + rnd() * .6;
          for(var k = 0; k < 2; k++){ var yy = y0 - k * hh, lg = g.createLinearGradient(0, yy, 0, yy + len); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(.5, 'rgba(255,255,255,' + a + ')'); lg.addColorStop(1, 'rgba(255,255,255,0)');
            g.fillStyle = lg; g.save(); g.globalAlpha = 1; g.beginPath(); g.rect(x - lw, yy, lw * 2, len); g.clip(); g.fillRect(x - lw, yy, lw * 2, len); g.restore(); } } }, 256),
      sobe: tela(8, function(g, w, hh){ var lg = g.createLinearGradient(0, hh, 0, 0); lg.addColorStop(0, '#fff'); lg.addColorStop(.25, '#8c8c8c'); lg.addColorStop(1, '#000'); g.fillStyle = lg; g.fillRect(0, 0, w, hh); }, 128),
      /* circulo do chao: dois aneis finos + disco suave + oito pontos de luz no anel externo (nada de dente de serra) */
      anel: tela(256, function(g, n){ var h = n / 2; g.globalCompositeOperation = 'lighter';
        var d = g.createRadialGradient(h, h, 0, h, h, h * .8); d.addColorStop(0, 'rgba(255,255,255,.35)'); d.addColorStop(.7, 'rgba(255,255,255,.12)'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(0, 0, n, n);
        [[.86, 3, .95], [.62, 1.6, .6]].forEach(function(q){ g.strokeStyle = 'rgba(255,255,255,' + q[2] + ')'; g.lineWidth = q[1]; g.shadowColor = 'white'; g.shadowBlur = 10; g.beginPath(); g.arc(h, h, h * q[0], 0, 6.2832); g.stroke(); });
        for(var i = 0; i < 8; i++){ var a = i / 8 * 6.2832, x = h + Math.cos(a) * h * .86, y = h + Math.sin(a) * h * .86, r = g.createRadialGradient(x, y, 0, x, y, 9); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(x - 9, y - 9, 18, 18); } })
    };
    TX.logo = new THREE.TextureLoader().load('icons/is-labs-npc.png?v=1'); if('SRGBColorSpace' in THREE) TX.logo.colorSpace = THREE.SRGBColorSpace; else TX.logo.encoding = THREE.sRGBEncoding;
    TX.raios.wrapS = TX.raios.wrapT = THREE.RepeatWrapping; TX.raios.repeat.set(3, 1);
    return TX;
  }
  function aditivo(o){ return Object.assign({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }, o); }
  function marcador(o, papel, alt){
    var cor = new THREE.Color(COR[papel]), cor2 = new THREE.Color(DUO[papel] || COR[papel]), T = texturas(), ph = Math.random() * 6.28, topo = new THREE.Group(), base = alt + .95, H = alt + 1.7;
    /* [logo 05/12/2026] dono: "todo servidor usa a logo com efeito em cima da cabeca do NPC": logo da IS Labs (icons/is-labs-npc.png: a is-labs.png sem a sombra preta esfumacada em volta, letras e partes pretas internas mantidas; sem o fundo
       preto e com as sombras pretas da propria logo) no lugar do cristal; atras dela o brilho e o lens flare na cor do servico */
    var logo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.logo, transparent: true, depthWrite: false, alphaTest: .02 })); logo.scale.set(1.1, 1.1, 1); logo.renderOrder = 6;
    var flare = new THREE.Sprite(new THREE.SpriteMaterial(aditivo({ map: T.flare, color: cor2, opacity: .8 }))); flare.scale.set(1.9, 1.9, 1); flare.position.y = -.05; flare.renderOrder = 5;
    var halo = new THREE.Sprite(new THREE.SpriteMaterial(aditivo({ map: T.glow, color: cor2, opacity: .45 }))); halo.scale.set(1.25, 1.25, 1); halo.renderOrder = 5;
    topo.add(halo, flare, logo); topo.position.y = base + .1; o.group.add(topo); var casca = logo;
    /* coluna de luz: cilindro aberto, raios finos que rolam para cima, multiplicados pelo degrade que some no alto (alphaMap) */
    var raios = T.raios.clone(); raios.needsUpdate = true; raios.wrapS = raios.wrapT = THREE.RepeatWrapping; raios.repeat.set(3, 1);
    var colGeo = new THREE.CylinderGeometry(.62, .7, H, 28, 1, true); colGeo.translate(0, H / 2, 0);
    var coluna = new THREE.Mesh(colGeo, new THREE.MeshBasicMaterial(aditivo({ map: raios, alphaMap: T.sobe, color: cor, opacity: .55, side: THREE.DoubleSide })));
    var veu = new THREE.Mesh(colGeo, new THREE.MeshBasicMaterial(aditivo({ map: T.sobe, color: cor, opacity: .16, side: THREE.DoubleSide }))); veu.scale.set(1.04, 1, 1.04);
    coluna.renderOrder = veu.renderOrder = 3; o.group.add(veu, coluna);
    var chao = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.MeshBasicMaterial(aditivo({ map: T.anel, color: cor2, opacity: .75 })));
    chao.rotation.x = -Math.PI / 2; chao.position.y = .05; chao.renderOrder = 2; o.group.add(chao);
    var brilho = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial(aditivo({ map: T.glow, color: cor, opacity: .22 })));
    brilho.rotation.x = -Math.PI / 2; brilho.position.y = .04; brilho.renderOrder = 2; o.group.add(brilho);
    var N = 14, pos = new Float32Array(N * 3), fase = []; for(var i = 0; i < N; i++) fase.push([Math.random() * 6.28, .3 + Math.random() * .38, Math.random()]);
    var geoP = new THREE.BufferGeometry(); geoP.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var luzes = new THREE.Points(geoP, new THREE.PointsMaterial(aditivo({ map: T.glow, color: cor2, size: .13, opacity: .85 }))); luzes.frustumCulled = false; o.group.add(luzes);
    casca.onBeforeRender = function(){
      var t = performance.now() / 1000;
      topo.position.y = base + .1 + Math.sin(t * 1.5 + ph) * .07;
      flare.material.opacity = .7 + Math.sin(t * 2.3 + ph) * .15; flare.material.rotation = Math.sin(t * .5 + ph) * .08;
      raios.offset.y = -((t * .18 + ph) % 1); raios.offset.x = (t * .015) % 1;
      coluna.material.opacity = .5 + Math.sin(t * 1.2 + ph) * .08;
      chao.rotation.z = t * .12 + ph; chao.material.opacity = .65 + Math.sin(t * 1.5 + ph) * .12;
      for(var i = 0; i < N; i++){ var f = fase[i], k = (t * .2 + f[2]) % 1, a = f[0] + t * .4; pos[i * 3] = Math.sin(a) * f[1]; pos[i * 3 + 1] = .1 + k * H; pos[i * 3 + 2] = Math.cos(a) * f[1]; }
      geoP.attributes.position.needsUpdate = true; luzes.material.opacity = .85;
    };
    o.destaque = topo;
  }
  D.DESTAQUE = COR;
  /* [siege 08/12] NPC colocado em tempo real (Arauto de Dion): mesmo assentamento no chao e destaque dos nativos */
  D.coloca = function(n){
    var c = Object.assign({}, n, { y: chaoPerto(n.x, n.z, n.y) }), o = L2Npcs.criarNativo(c); if(!o) return null;
    o._yL2 = n.y; D.lista.push(o); if(COR[n.papel]) try { marcador(o, n.papel, n.alt || 2.2); } catch(e){ console.warn('[destaque npc]', e); }
    [1500, 5000].forEach(function(t){ setTimeout(reassenta, t); }); return o;
  };
  /* [01/01/2027] o GM mudou um NPC NATIVO de lugar pelo F10 (Trisha, a GK): o mesmo NPC vai para o ponto novo, com destaque, conversa e icone do mapa */
  D.mudou = {};
  D.move = function(id, x, y, z, rot){
    D.mudou[id] = { x: x, y: y, z: z, rot: rot || 0 };
    D.lista.forEach(function(o){ if(!o.data || o.data.id !== 'dion_' + id) return; var q = chaoPerto(x, z, y); o.group.position.set(x, q, z); o.group.rotation.y = rot || 0; o.pos.set(x, q, z); o._yL2 = y; });
    D.noMapa(window.MapaL2 && MapaL2._dados()); [300, 1500, 5000].forEach(function(t){ setTimeout(reassenta, t); });
  };
  D.noMapa = function(m){ ((m && m.npcs) || []).forEach(function(n){ var k = D.mudou[n.id]; if(k){ n.x = k.x - DX; n.z = k.z; } }); };
  D.tira = function(o){ var i = D.lista.indexOf(o); if(i >= 0) D.lista.splice(i, 1); L2Npcs.remover(o); };
  D.mestreDe = function(classe){ var n = dados && dados.npcs.filter(function(q){ return q.papel === 'mestre' && (q.classes || []).indexOf(classe) >= 0; })[0]; return n ? { nome: n.nome, titulo: n.titulo, x: n.x + DX, z: n.z } : null; };      /* [troca-no-npc] qual mestre de Dion cuida dessa classe */
  function nasce(){
    if(!pronto()) return; clearInterval(timer); timer = null;
    dados.npcs.forEach(function(n){
      var k = D.mudou[n.id]; if(k) n = Object.assign({}, n, { x: k.x - DX, y: k.y, z: k.z, rot: k.rot });
      var x = n.x + DX, c = Object.assign({}, n, { x: x, y: chaoPerto(x, n.z, n.y) });
      var o = L2Npcs.criarNativo(c); if(o){ o._yL2 = n.y; D.lista.push(o); if(COR[n.papel]) try { marcador(o, n.papel, n.alt || 2.2); } catch(e){ console.warn('[destaque npc]', e); } }
    });
    [1500, 5000, 12000].forEach(function(t){ setTimeout(reassenta, t); });
  }
  fetch('data/npcs_dion.json?v=7').then(function(r){ return r.json(); }).then(function(j){ dados = j; if(pronto()) nasce(); else timer = setInterval(nasce, 500); })
    .catch(function(e){ console.warn('DionNpcs: sem data/npcs_dion.json', e); });
  return D;
})();
