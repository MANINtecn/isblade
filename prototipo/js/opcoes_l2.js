/* opcoes_l2.js — Opcoes e menu Sistema nativos do L2 Interlude no tema carmesim (dono 05/12/2026:
   "configuracoes ainda usa uma janela do prototipo; tem que ser a janela nativa de configuracoes do L2").
   - SystemMenuWnd (botao de sistema do MenuWnd): Opcoes, Reiniciar (= trocar personagem) e Sair (= logout).
   - OptionWnd 256x480 (interface.xdat): barra de titulo, abas Video / Audio / Jogo (ssq_back + normal_tab do IkarusTM),
     paginas option1/2/3_back e botao OK em (11,402). Os controles do #cfg antigo sao MOVIDOS para as paginas
     (os mesmos elementos, com os mesmos eventos); o que nao tem lugar no L2 fica escondido.
   Visual em css/hud_l2c.css (secao OPCOES). */
(function(){
  'use strict';
  var I = 'assets/ui/l2c/', VERSAO = '01/01-3';      /* subir a cada publicacao: o jogador le em Opcoes > Video */
  function $(id){ return document.getElementById(id); }
  function el(tag, cls, html){ var e = document.createElement(tag); if(cls) e.className = cls; if(html != null) e.innerHTML = html; return e; }

  /* ---------------- menu Sistema ---------------- */
  var menu = null;
  function montaMenu(){
    if(menu) return menu;
    menu = el('div', 'ui', null); menu.id = 'l2-sysmenu';
    menu.innerHTML = '<div class="tb"><b>Sistema</b><button type="button" class="x" title="Fechar"></button></div><div class="co"></div>';
    var co = menu.querySelector('.co');
    [[5, 'Opções', function(){ fechaMenu(); if(window.toggleCfg) toggleCfg(true); }],
     [6, 'Trocar personagem', function(){ fechaMenu(); var b = $('cfgSelectChar'); if(b) b.click(); }],
     [7, 'Sair', function(){ fechaMenu(); var b = $('cfgLogout'); if(b) b.click(); }]].forEach(function(it, i){
      var r = el('div', 'it', '<i style="background-image:url(\'' + I + 'systemicon' + it[0] + '.png\')"></i><span>' + it[1] + '</span>');
      r.style.top = (8 + i * 37) + 'px'; r.dataset.n = it[0];
      r.addEventListener('mouseenter', function(){ r.firstChild.style.backgroundImage = "url('" + I + 'systemicon' + it[0] + "_over.png')"; });
      r.addEventListener('mouseleave', function(){ r.firstChild.style.backgroundImage = "url('" + I + 'systemicon' + it[0] + ".png')"; });
      r.addEventListener('click', function(e){ e.stopPropagation(); it[2](); });
      co.appendChild(r);
    });
    menu.querySelector('.x').addEventListener('click', function(e){ e.stopPropagation(); fechaMenu(); });
    menu.addEventListener('pointerdown', function(e){ e.stopPropagation(); });
    document.body.appendChild(menu);
    document.addEventListener('pointerdown', function(e){ if(menu.classList.contains('on') && !menu.contains(e.target) && !(e.target.closest && e.target.closest('#l2BtnSys'))) fechaMenu(); });
    return menu;
  }
  function abreMenu(){
    montaMenu(); try { document.exitPointerLock(); } catch(_){}
    var mn = $('l2-menu-wnd'), r = mn ? mn.getBoundingClientRect() : { right: innerWidth, top: innerHeight - 46 };
    menu.classList.add('on');
    var w = menu.offsetWidth, h = menu.offsetHeight;      /* SystemMenuWnd: canto inferior direito, logo acima do menu (anchor BOTTOM_RIGHT, -46) */
    menu.style.left = Math.max(0, Math.min(innerWidth - w, r.right - w)) + 'px';
    menu.style.top = Math.max(0, (r.top - h < 0 ? r.bottom : r.top - h)) + 'px';
    if(window.L2Drag && L2Drag.bringToFront) L2Drag.bringToFront(menu);
  }
  function fechaMenu(){ if(menu) menu.classList.remove('on'); }

  /* ---------------- janela de Opcoes ---------------- */
  var feito = false;
  function linha(pg, y, rot, ctrl, x){
    var l = el('div', 'rot', rot); l.style.top = y + 'px'; pg.appendChild(l);
    if(ctrl){ ctrl.style.position = 'absolute'; ctrl.style.left = (x || 107) + 'px'; ctrl.style.top = (y - 3) + 'px'; ctrl.style.margin = '0'; pg.appendChild(ctrl); }
  }
  function caixa(pg, y, inp, rot, x){      /* CheckBox do L2: caixinha + texto ao lado */
    if(!inp) return;
    var l = el('label', 'ck', ''); l.style.top = y + 'px'; l.style.left = (x || 25) + 'px';
    l.appendChild(inp); l.appendChild(el('span', null, rot)); pg.appendChild(l);
  }
  function montaOpcoes(){
    var cfg = $('cfg'); if(!cfg || feito) return; feito = true;
    var guarda = el('div', null, null); guarda.style.display = 'none';
    while(cfg.firstChild) guarda.appendChild(cfg.firstChild);      /* tudo do prototipo sai da vista; os controles voltam abaixo nas paginas */
    cfg.classList.add('l2opt');
    var tb = el('div', 'tb', '<b>Opções</b>'), x = guarda.querySelector('#cfgCloseBtn');
    if(x){ x.textContent = ''; x.removeAttribute('style'); x.className = 'x'; tb.appendChild(x); }
    tb.id = 'cfgHeader'; cfg.appendChild(tb);
    var abas = el('div', 'abas', null); cfg.appendChild(abas);
    var pgs = [], nomes = ['Vídeo', 'Áudio', 'Jogo'];
    nomes.forEach(function(n, i){
      var a = el('button', 'aba' + (i ? '' : ' on'), n); a.type = 'button'; a.style.left = (12 + i * 74) + 'px';
      a.addEventListener('click', function(e){ e.stopPropagation(); abas.querySelectorAll('.aba').forEach(function(b, k){ b.classList.toggle('on', k === i); pgs[k].style.display = k === i ? 'block' : 'none'; }); if(i === 2 && window.__renderKeysCfg) try { __renderKeysCfg(); } catch(_){} });
      abas.appendChild(a);
      var pg = el('div', 'pg', null); pg.style.backgroundImage = "url('" + I + 'opt' + (i + 1) + ".png')"; if(i) pg.style.display = 'none';
      var ok = el('button', 'btn ok', 'OK'); ok.type = 'button'; ok.addEventListener('click', function(e){ e.stopPropagation(); if(window.toggleCfg) toggleCfg(false); });
      pg.appendChild(ok); pgs.push(pg); cfg.appendChild(pg);
    });
    /* Video (option1_back: 4 quadros) */
    linha(pgs[0], 14, 'Qualidade', guarda.querySelector('#cfgQual'));
    linha(pgs[0], 38, 'Interface', guarda.querySelector('#cfgHud'));
    caixa(pgs[0], 66, guarda.querySelector('#cfgBloom'), 'Brilho nos efeitos (bloom)');
    caixa(pgs[0], 86, guarda.querySelector('#cfgCombo') || null, 'Modo combo');
    var TQ = !!(window.QUAL && QUAL.touch), so = el('input'); so.type = 'checkbox'; so.id = 'cfgSombra'; try { so.checked = localStorage.getItem('isblade.sombra') !== '0'; } catch(_){ so.checked = true; }      /* [30/12/2026] sombra do sol (js/sombra_sol.js) */
    so.addEventListener('change', function(){ try { localStorage.setItem('isblade.sombra', so.checked ? '1' : '0'); } catch(_){} if(window.QUAL) QUAL.recarrega(); else location.reload(); });
    caixa(pgs[0], TQ ? 84 : 106, so, 'Sombras');
    var vs = el('div', 'dica', ''); vs.style.setProperty('top', TQ ? '164px' : '198px', 'important'); pgs[0].appendChild(vs); setInterval(function(){ if(!pgs[0].offsetParent) return; var q = window.SombraSol, t = 'Versão ' + VERSAO + ' · sombra ' + (q && q.on ? 'ligada' : q && q.erro ? 'com erro' : 'desligada'); if(vs.textContent !== t) vs.textContent = t; }, 700);
    var at = guarda.querySelector('#cfgAtualizar');
    if(at){ at.removeAttribute('style'); at.className = 'btn largo'; at.textContent = 'Atualizar o jogo'; at.style.top = '150px'; pgs[0].appendChild(at);
      var d = el('div', 'dica', 'Ao trocar a qualidade, você volta ao mesmo ponto.'); d.style.top = '180px'; pgs[0].appendChild(d); }
    /* Audio (option2_back: quadro de cima) */
    var vol = guarda.querySelector('#cfgVol'), vv = guarda.querySelector('#cfgVolV');
    linha(pgs[1], 14, 'Volume', vol);
    if(vv){ vv.removeAttribute('style'); vv.className = 'vv'; vv.style.top = '14px'; pgs[1].appendChild(vv); }
    var temAmb = 0, ivAmb = setInterval(function(){      /* [30/12/2026] o volume do Ambiente (js/sons_l2.js) nasce depois e ficava preso na janela antiga */
      ['cfgMus', 'cfgAmb'].forEach(function(id, i){ var r = guarda.querySelector('#' + id), v = guarda.querySelector('#' + id + 'V'); if(!r) return; var y = i ? 34 : 54; linha(pgs[1], y, i ? 'Ambiente' : 'Música', r); if(v){ v.removeAttribute('style'); v.className = 'vv'; v.style.top = y + 'px'; pgs[1].appendChild(v); } if(i) clearInterval(ivAmb); });
      if(++temAmb > 60) clearInterval(ivAmb); }, 500);
    caixa(pgs[1], 78, guarda.querySelector('#cfgMute'), 'Sem som');
    /* Jogo (option3_back): teclas dos 12 slots da barra */
    var tk = guarda.querySelector('#cfgKeys'), TOQUE = !!(window.QUAL && QUAL.touch);
    linha(pgs[2], 14, 'Câmera', guarda.querySelector('#cfgCam'));      /* [29/12] tinha ficado so na janela antiga */
    caixa(pgs[2], 40, guarda.querySelector('#cfgTelegrafo'), 'Mostrar alcance das skills no chão', 14);
    if(TOQUE && window.MobileHud){      /* [30/12/2026] dono: camera que segue a mira e mover botoes sairam da tela */
      var cs = el('input'); cs.type = 'checkbox'; cs.checked = !!MobileHud.segue(); cs.addEventListener('change', function(){ MobileHud.segue(cs.checked); }); caixa(pgs[2], 66, cs, 'Câmera segue a mira', 14);
      var mv = el('button', 'btn largo', 'Mover os botões da tela'); mv.type = 'button'; mv.style.top = '96px'; mv.addEventListener('click', function(e){ e.stopPropagation(); MobileHud.editar(); }); pgs[2].appendChild(mv);
      if(window.InstalarIOS){ var ib = el('button', 'btn largo', 'Instalar no iPhone'); ib.type = 'button'; ib.style.top = '126px'; ib.addEventListener('click', function(e){ e.stopPropagation(); InstalarIOS.abre(); }); pgs[2].appendChild(ib); } }
    if(TOQUE){ cfg.classList.add('toque'); cfg.appendChild(guarda); return; }      /* celular nao tem teclado: sem a lista de teclas */
    pgs[2].appendChild(Object.assign(el('div', 'rot tit', 'Teclas da barra de atalhos'), { style: 'top:66px' }));
    if(tk){ tk.classList.add('lista'); pgs[2].appendChild(tk); }
    var rs = guarda.querySelector('#cfgKeysReset');
    if(rs){ rs.removeAttribute('style'); rs.className = 'btn padrao'; rs.textContent = 'Padrão'; pgs[2].appendChild(rs); }
    cfg.appendChild(guarda);
  }

  function liga(){
    montaOpcoes();
    var b = $('l2BtnSys');      /* botao de sistema do menu abre o SystemMenuWnd (como no L2); O continua abrindo as Opcoes direto */
    if(b && !b._sysL2){ b._sysL2 = true; b.onclick = null;
      b.addEventListener('click', function(e){ e.stopImmediatePropagation(); e.preventDefault(); if(menu && menu.classList.contains('on')) fechaMenu(); else abreMenu(); }, true); }
    else if(!b) setTimeout(liga, 500);
  }
  window.OpcoesL2 = { abreMenu: abreMenu, fechaMenu: fechaMenu };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ setTimeout(liga, 300); }); else setTimeout(liga, 300);
})();
