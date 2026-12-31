/* instalar_ios.js — [iphone 31/12/2026] o iPhone nao deixa o site abrir a janela de instalar nem esconder as barras do Safari: so' o app da Tela de Inicio
   abre em tela inteira. Aqui o jogo ENSINA: janela nativa (tema carmesim) que abre uma vez por visita na selecao, botao na capa "Gire o celular"
   e em Opcoes > Jogo. So' iPhone/iPad fora do app instalado. Uso: InstalarIOS.abre(). */
(function(){
  'use strict';
  var ua = navigator.userAgent, ios = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var app = navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  if(!ios || app || window.InstalarIOS) return;
  var U = 'assets/ui/ikarustm/', LINK = 'https://isblade.tecx.pro', ver = +((/Version\/(\d+)/.exec(ua) || [])[1] || 0);      /* o Safari 26 ainda diz "OS 18" no texto: vale o Version/ */
  var chrome = /CriOS|EdgiOS|FxiOS/.test(ua), dentro = !chrome && (/FBAN|FBAV|Instagram|WhatsApp|Line\/|TikTok|musical_ly/i.test(ua) || (!/Safari\//.test(ua)));      /* navegador de dentro de outro app nao instala */
  var SH = '<svg viewBox="0 0 24 24"><path d="M12 15V3M8 6.5L12 2.8l4 3.7M8 10H5.5v11h13V10H16"/></svg>', PT = '<svg viewBox="0 0 24 24"><g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></g></svg>',
      MA = '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/></svg>', IC = '<img src="icons/icon-180.png?v=2" alt="">';
  var passos = dentro
    ? [[PT, 'Você está dentro de outro aplicativo. Toque em <b>Copiar o link</b> aqui embaixo.'], [SH, 'Abra o <b>Safari</b> e cole o link na barra de endereço.'], [MA, 'Entre no jogo: este passo a passo aparece de novo lá.']]
    : [(!chrome && ver >= 26) ? [PT, 'Toque nos <b>três pontinhos</b> da barra do Safari e depois em <b>Compartilhar</b>.'] : [SH, 'Toque em <b>Compartilhar</b>, o quadrado com a seta, na barra do ' + (chrome ? 'navegador' : 'Safari') + '.'],
       [MA, 'Role a lista e toque em <b>Adicionar à Tela de Início</b>. Depois, em <b>Adicionar</b>.'],
       [IC, 'Saia daqui e abra pelo ícone <b>L2 Ikarus</b>. Na primeira vez, entre na conta de novo.']];
  var CSS = '#iosInst{position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.72);touch-action:manipulation;font:12px/1.45 Tahoma,Arial,sans-serif;color:#d8d0c2}' +
    '#iosInst .jan{width:min(600px,calc(100vw - 20px));max-height:calc(100vh - 12px);max-height:calc(100dvh - 12px);overflow:auto;background:#0b0a0b;border:1px solid #3d3026;box-shadow:0 10px 30px #000}' +
    '#iosInst .tb{position:relative;height:32px;display:flex;align-items:center;justify-content:center;background:url(' + U + 'FrameBackLeft.png) left/16px 32px no-repeat,url(' + U + 'FrameBackRight.png) right/16px 32px no-repeat,url(' + U + 'FrameBackMid.png) center/16px 32px repeat-x;color:#e8e0d0;font-weight:bold;font-size:13px;text-shadow:0 1px 2px #000}' +
    '#iosInst .fx{position:absolute;right:0;top:-6px;width:44px;height:44px;border:0;background:url(' + U + 'FrameCloseBtn.png) center/18px no-repeat;padding:0}' +
    '#iosInst .fx:active{background-image:url(' + U + 'FrameCloseOnBtn.png)}#iosInst p{margin:10px 14px 0;text-align:center;font-size:13px}#iosInst ol{list-style:none;margin:10px 12px 4px;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:8px}' +
    '#iosInst li{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;padding:10px 8px;background:#141012;border:1px solid #32271f}#iosInst li i{width:34px;height:34px;color:#d9b777;flex:none}#iosInst li b{color:#fff}' +
    '#iosInst svg{width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}#iosInst li img{width:100%;height:100%;border-radius:8px;display:block}' +
    '#iosInst .bts{display:flex;justify-content:center;gap:10px;padding:6px 12px 12px}#iosInst .bt,.iosBt{min-width:150px;height:44px;border:0;padding:0 14px;color:#e8e0d0;font:bold 13px Tahoma,Arial,sans-serif;text-shadow:0 1px 1px #000;background:url(' + U + 'Btn1_normal.png) 0 0/168.42% 139.13% no-repeat}' +
    '#iosInst .bt:active,.iosBt:active{background-image:url(' + U + 'Btn1_normalOn.png)}.iosBt{margin-top:10px;pointer-events:auto}@media (orientation:portrait){#iosInst ol{grid-template-columns:1fr}#iosInst li{flex-direction:row;text-align:left;padding:10px 12px;gap:12px}}';
  function estilo(){ if(document.getElementById('iosInstCss')) return; var s = document.createElement('style'); s.id = 'iosInstCss'; s.textContent = CSS; document.head.appendChild(s); }
  function fecha(){ var w = document.getElementById('iosInst'); if(w) w.remove(); }
  function abre(){
    fecha(); estilo(); var w = document.createElement('div'); w.id = 'iosInst'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', 'Instalar o jogo');
    w.innerHTML = '<div class="jan"><div class="tb">Instalar no iPhone<button type="button" class="fx" aria-label="Fechar"></button></div><p>Instalado, o jogo abre em <b style="color:#fff">tela inteira</b>, sem as barras do navegador.</p><ol>' +
      passos.map(function(x){ return '<li><i>' + x[0] + '</i><span>' + x[1] + '</span></li>'; }).join('') + '</ol><div class="bts">' + (dentro ? '<button type="button" class="bt cp">Copiar o link</button>' : '') + '<button type="button" class="bt nao">Agora não</button></div></div>';
    ['pointerdown', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'click'].forEach(function(ev){ w.addEventListener(ev, function(e){ e.stopPropagation(); }, { passive: true }); });
    w.querySelector('.fx').addEventListener('click', fecha); w.querySelector('.nao').addEventListener('click', fecha);
    var cp = w.querySelector('.cp'); if(cp) cp.addEventListener('click', function(){ var ok = function(){ cp.textContent = 'Link copiado'; }, ruim = function(){ cp.textContent = LINK.replace('https://', ''); }; try { navigator.clipboard.writeText(LINK).then(ok, ruim); } catch(_){ ruim(); } });
    document.body.appendChild(w);
  }
  window.InstalarIOS = { abre: abre, fecha: fecha };
  function ini(){
    estilo(); var n = 0, iv = setInterval(function(){                /* capa "Gire o celular" (giro.js ou mobile.js) */
      var c = document.getElementById('giroAviso') || document.getElementById('mbgira');
      if(c && !c.querySelector('.iosBt')){ var b = document.createElement('button'); b.type = 'button'; b.className = 'iosBt'; b.textContent = 'Instalar no iPhone'; b.addEventListener('click', function(e){ e.stopPropagation(); abre(); }); c.appendChild(b); }
      if(c || ++n > 40) clearInterval(iv); }, 250);
    if(/selecao/.test(location.pathname)) try { if(!sessionStorage.getItem('isblade.iosVisto')){ sessionStorage.setItem('isblade.iosVisto', '1'); abre(); } } catch(_){ abre(); }
  }
  if(document.body) ini(); else document.addEventListener('DOMContentLoaded', ini);
})();
