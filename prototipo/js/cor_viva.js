/* Cores vivas de Dion [24/12/2026] (dono: 'as cores nao estao vivas ... o verde nao e tao verde'; alvo = a imagem de carregamento, que e a mesma Dion com outra luz).
   1) TRATAMENTO DE COR igual em todo aparelho: antes a qualidade alta (com brilho) mostrava a cor crua e a media/baixa passava pelo filtro ACES do three, que lava a cor. O mesmo GLSL entra nos dois caminhos.
   2) LUZ do dia (cidade.html, cicloDia): sol mais forte e quente, luz de preenchimento mais fraca e sem azul (era ela que apagava o verde e as sombras).
   3) CHAO: onde a mascara de Dion diz grama, a cor vai do bege para o verde (js/solo_detalhe.js). */
(function(){
  var C = window.CorViva = {
    sat: 1.12, vib: .20, con: 1.08,
    tudo: { value: 1 },       /* 0 = cor crua, so para comparar (caminho com brilho) */
    grama: { value: 1 },      /* forca do verde no chao (0 = como era) */
    dia: { ceu: 0x6ba3d6, sol: 0xfff4e4, key: 3.1, amb: .52, hemi: 1.75,      /* [sombra 29/12] preenchimento maior: o sol passou para o lado da sombra pintada e as fachadas da frente escureciam */
       hemiCeu: 0xdde9f2, hemiChao: 0x4a4e30, nevoa: .0014 },
    glsl: function(nome){ return 'vec3 ' + (nome || 'corViva') + '(vec3 c){ c = max(c, 0.0); float l = dot(c, vec3(.2126, .7152, .0722)), mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), s = mx > 0.0 ? (mx - mn) / mx : 0.0;' +
      ' c = max(mix(vec3(l), c, ' + C.sat.toFixed(3) + ' + ' + C.vib.toFixed(3) + ' * (1.0 - s)), 0.0);' +      /* cor fraca ganha mais; cor ja forte (magia, roupa) quase nao muda */
      ' c = .18 * pow(c / .18, vec3(' + C.con.toFixed(3) + ')); vec3 a = max(c - .8, 0.0); return min(c, vec3(.8)) + .2 * (1.0 - exp(-a / .2)); }'; },      /* clarao arredonda em vez de estourar */
    /* caminho sem brilho (media e baixa): entra no lugar do filtro do three. Chamar antes de compilar qualquer material */
    liga: function(THREE, renderer){
      var k = 'tonemapping_pars_fragment', s = THREE.ShaderChunk[k], a = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
      if(s.indexOf(a) < 0){ console.warn('[cor-viva] three sem CustomToneMapping'); return; }
      THREE.ShaderChunk[k] = s.replace(a, C.glsl('corVivaTM') + '\nvec3 CustomToneMapping( vec3 color ) { return corVivaTM(color); }'); renderer.toneMapping = THREE.CustomToneMapping;
    }
  };
})();
