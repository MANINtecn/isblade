/* [dano-tela 28/12/2026] Dano na tela NATIVO do L2 no estilo Essence, portado do cliente 300x do Icaro (OnScreenDamageWnd.uc + TargetDamage.uc + TargetDamageDigits.uc), com as texturas originais dele
   (assets/ui/dano/dano_l2.webp, feita por tools/gerar_dano_tela.py). Substitui a coluna do modelo Cabal.
   Como no original: numero branco no alvo; critico em dourado, 25% maior, com 'Critical!' ao lado; recebido em vermelho; cura '+' verde; MP azul; XP '+' dourado. Nasce pequeno, cresce, SOBE em diagonal e some em 2,2 s.
   Golpes seguidos nascem em degraus (ciclo de 4). O numero fica preso no mundo e acompanha o alvo; o tamanho na tela nao muda com a distancia da camera.
   Uso: DanoTela.num(valor, {x,y,z[,seg:alvo]}, tipo, chave, rotulo, camera)
   tipo: n normal | c critico | q golpe perfeito (dourado, sem a palavra) | r recebido | v continuo no alvo | s continuo recebido | h cura | m MP | x XP
   rotulo: 'Blocked' | 'Resisted' | 'Evaded' | 'OverHit!' (texturas originais). valor 0 com rotulo = so a palavra. */
(function(){
  var W=64,H=104,PAL={'Critical!':[0,208],'OverHit!':[256,208],'Blocked':[512,208],'Resisted':[0,312],'Evaded':[256,312]};
  /* cor (null = textura pura), linha da folha, tamanho, sinal de + : cores do FlushDamageBuffer */
  var TIPO={n:[null,0,1],c:[null,1,1.25],q:[null,1,1.25],r:['rgb(255,70,70)',0,1],v:['rgb(214,160,255)',0,.75],s:['rgb(255,70,70)',0,.75],h:['rgb(90,230,90)',0,.9,1],m:['rgb(90,150,255)',0,.9,1],x:['rgb(255,215,90)',0,.8,1]};
  /* unidades do L2 em metros: o personagem tem 46 u e aqui uns 1,8 m */
  var U=.039,SOBE=60*U,LADO=34*U,DEGRAU=26*U,DURA=2.2,VOO=.12,JUNTO=450,MAX=28;
  var EU=/^(p|pdot|cura|xp)$/;      /* tudo do proprio jogador usa a mesma fila de degraus, como no original */
  var FOLHA=new Image(),L=[],SEQ={},rodando=false,v3=null,TOQ=!!(window.QUAL&&QUAL.touch);
  FOLHA.src='assets/ui/dano/dano_l2.webp?v=1';

  function camada(){return document.getElementById('floats')||document.body;}
  /* altura da celula na tela: no PC 5,6% da altura; no celular o numero e um pouco maior em proporcao, senao nao se le */
  function alto(){return TOQ?Math.max(25,Math.min(44,innerHeight*.07)):Math.max(40,Math.min(76,innerHeight*.058));}

  /* algarismos brancos multiplicados pela cor (ColorScale do original): uma tira por cor, feita uma vez */
  var TIRAS={};
  function tira(cor){
    if(!cor)return FOLHA;if(TIRAS[cor])return TIRAS[cor];
    var m=TIRAS[cor]=document.createElement('canvas'),g=m.getContext('2d');m.width=11*W;m.height=H;
    g.drawImage(FOLHA,0,0,11*W,H,0,0,11*W,H);g.globalCompositeOperation='multiply';g.fillStyle=cor;g.fillRect(0,0,m.width,H);
    g.globalCompositeOperation='destination-in';g.drawImage(FOLHA,0,0,11*W,H,0,0,11*W,H);return m;
  }

  /* desenha uma vez num canvas pequeno; dai em diante so o navegador move (transform/opacity) */
  function desenha(txt,T,rotulo,h){
    var dpr=Math.min(2,window.devicePixelRatio||1),k=h*dpr/H,cv=document.createElement('canvas'),g,i,c,
      pal=PAL[rotulo]||null,kp=k*.92,lp=pal?Math.ceil(246*kp):0,larg=Math.ceil(txt.length*W*k);
    cv.width=Math.max(1,lp+larg);cv.height=Math.ceil(H*k);g=cv.getContext('2d');
    for(i=0;i<txt.length;i++){c=txt[i]==='+'?10:+txt[i];g.drawImage(tira(T[0]),c*W,(T[0]||c===10?0:T[1])*H,W,H,lp+i*W*k,0,W*k,H*k);}
    if(pal)g.drawImage(FOLHA,pal[0],pal[1],256,H,0,(H*k-H*kp)*.5,256*kp,H*kp);
    cv.className='dn';cv.style.cssText='position:fixed;left:0;top:0;z-index:3;pointer-events:none;will-change:transform,opacity;opacity:0;width:'+cv.width/dpr+'px;height:'+cv.height/dpr+'px';
    cv._cx=(larg?lp+larg/2:lp/2)/dpr;cv._cy=cv.height/2/dpr;      /* o NUMERO fica centrado no alvo; a palavra vai ao lado */
    return cv;
  }

  function alvoDe(chave,pos){
    if(pos.seg)return pos.seg;
    try{
      if(EU.test(chave))return {get x(){return S.px;},get z(){return S.pz;}};
      if(chave==='boss'||chave==='dboss')return {get x(){return S.ex;},get z(){return S.ez;}};
    }catch(_){}
    return null;
  }

  function quadro(){
    var agora=performance.now(),i,o,t,e,p,x,y,cam;
    for(i=L.length-1;i>=0;i--){o=L[i];t=(agora-o.t0)/1000;if(t>=DURA||!o.el.isConnected){o.el.remove();L.splice(i,1);}}
    if(!L.length){rodando=false;return;}
    requestAnimationFrame(quadro);
    for(i=0;i<L.length;i++){
      o=L[i];t=(agora-o.t0)/1000;p=t/DURA;cam=o.cam;e=cam.matrixWorld.elements;
      if(o.alvo){x=o.alvo.x-o.ax;y=o.alvo.z-o.az;if(x*x+y*y<64){o.dx=x;o.dz=y;}else o.alvo=null;}      /* alvo sumiu ou foi teleportado: o numero fica onde estava */
      var hl=Math.hypot(e[0],e[2])||1,l=p*LADO;
      v3.set(o.x+o.dx+e[0]/hl*l,o.y+p*SOBE,o.z+o.dz+e[2]/hl*l).project(cam);
      if(v3.z>1){o.el.style.opacity=0;continue;}
      x=(v3.x*.5+.5)*innerWidth;y=Math.max(o.h*.5+4,(-v3.y*.5+.5)*innerHeight);      /* chefe grande colado na camera: o numero nao sai pelo topo */
      var q=Math.min(1,t/VOO),s=(1+.65*q*q)/1.65*(t<.5?.5+t:t<1.75?1-(t-.5)*.2:.75);
      o.el.style.transform='translate('+(x-o.el._cx).toFixed(1)+'px,'+(y-o.el._cy).toFixed(1)+'px) scale('+s.toFixed(3)+')';
      o.el.style.opacity=(Math.min(1,t/.08)*(t<1?1:Math.max(0,1-(t-1)/(DURA-1)))).toFixed(3);
    }
  }

  window.DanoTela={
    total:function(){},      /* o dono nao quer a soma da skill (25/11/2026); a chamada antiga continua valendo */
    num:function(valor,pos,tipo,chave,rotulo,camera){
      try{
        if(!camera||!window.THREE||!pos||!FOLHA.complete||!FOLHA.naturalWidth)return;
        v3=v3||new THREE.Vector3();
        var T=TIPO[tipo]||TIPO.n,n=Math.round(+valor||0),txt=n>0?(T[3]?'+':'')+n:'',agora=performance.now(),k=chave||'_',f=EU.test(k)?'p':k,s=SEQ[f];
        if(tipo==='c')rotulo='Critical!';
        if(!txt&&!PAL[rotulo])return;
        if(!s||agora-s.t>JUNTO)s=SEQ[f]={n:0};else s.n=(s.n+1)%4;s.t=agora;      /* HIT_STEP_HEIGHT / HIT_STEP_CYCLE */
        var h=alto()*T[2],el=desenha(txt,T,rotulo,h),a=alvoDe(k,pos);el.style.transformOrigin=el._cx+'px '+el._cy+'px';
        while(L.length>=MAX)L.shift().el.remove();
        L.push({el:el,h:h,cam:camera,x:pos.x,y:pos.y+s.n*DEGRAU,z:pos.z,dx:0,dz:0,alvo:a,ax:a?a.x:0,az:a?a.z:0,t0:agora});
        camada().appendChild(el);
        if(!rodando){rodando=true;requestAnimationFrame(quadro);}
      }catch(_){}
    }
  };
})();
