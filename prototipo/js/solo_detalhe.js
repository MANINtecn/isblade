/* >>> CLAUDE [solo-detalhe] 17/11/2026: nitidez do chao de perto.
   O chao do mundo (solo_*.png) e o dos mapas (terr_fortress, terr_curuma...) sao UMA imagem de 512 px do mapa inteiro esticada por centenas de metros
   (~57 cm por pixel no campo): de perto vira borrao. Aqui entra uma textura de DETALHE que repete (assets/mundo/solo_detalhe.png, tools/solo_detalhe.py),
   sem cor, que multiplica a cor que ja existe:
     R = folhas de grama a cada 6 m (some de 25 a 90 m, para nao aparecer o padrao repetido longe; some em encosta)
     G = tufos/torroes a cada 14 m, girado (quebra a repeticao do R)
     B = variacao larga de tom a cada 70 m (vale tambem longe)
   Uso: SoloDetalhe.aplica(THREE, material, { baixa })  -> encadeia com o onBeforeCompile que o material ja tiver.
        SoloDetalhe.seTerreno(THREE, material, { baixa })  -> so aplica se for o chao de um mapa (material "Terreno" ou textura terr_*). */
window.SoloDetalhe = (function(){
  var D = { tex: null };
  var U = { tSDet: { value: null }, uSDForca: { value: 1.0 } };
  function textura(THREE){
    if(D.tex) return D.tex;
    var t = new THREE.TextureLoader().load('assets/mundo/solo_detalhe.png?v=1');
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;      /* dado (nao cor): sem sRGB */
    D.tex = U.tSDet.value = t; return t;
  }
  D.aplica = function(THREE, mat, opt){
    if(!mat || mat.userData.soloDet || (window.__OFF && __OFF.solo)) return mat;
    opt = opt || {}; textura(THREE); mat.userData.soloDet = 1;
    var antes = mat.onBeforeCompile, chave = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '', baixa = !!opt.baixa;
    mat.onBeforeCompile = function(sh, rd){
      if(antes) antes.call(this, sh, rd);
      sh.uniforms.tSDet = U.tSDet; sh.uniforms.uSDForca = U.uSDForca;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSDW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSDW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      var corpo =
        '{ float sdD = distance(vSDW, cameraPosition), sdPerto = 1.0 - smoothstep(25.0, 90.0, sdD);\n' +
        '  vec2 sdP = vSDW.xz;\n' +
        (baixa ? '  float sdPl = 1.0;\n'
               : '  vec3 sdN = normalize(cross(dFdx(vSDW), dFdy(vSDW))); float sdPl = smoothstep(.55, .85, abs(sdN.y));\n') +
        '  float sdR = texture2D(tSDet, sdP / 6.0).r;\n' +
        (baixa ? '  float sdG = .5;\n' : '  float sdG = texture2D(tSDet, mat2(.8, -.6, .6, .8) * sdP / 14.0).g;\n') +
        '  float sdB = texture2D(tSDet, sdP / 70.0).b;\n' +
        '  float sdK = (sdR - .5) * 1.6 * sdPerto * sdPl + (sdG - .5) * 1.1 * (.35 + .65 * sdPerto);\n' +
        '  diffuseColor.rgb *= clamp(1.0 + sdK * uSDForca, .45, 1.6) * (1.0 + (sdB - .5) * .3 * uSDForca);\n}\n';
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tSDet; uniform float uSDForca; varying vec3 vSDW;')
        .replace('#include <color_fragment>', corpo + '#include <color_fragment>');
    };
    mat.customProgramCacheKey = function(){ return chave + '|soloDet' + (baixa ? 'B' : ''); };
    mat.needsUpdate = true;
    return mat;
  };
  /* [chao-dion 28/11/2026] Dion: o chao (material chao_dion, tools/dion/montar_chao.py) e a pintura das camadas REAIS do L2 numa imagem so de 4096 px para ~1310 m
     (cada pixel ~0,32 m): de perto vira mancha. Como no terreno do L2, as texturas das camadas repetem por cima, cada uma onde a mascara dela manda:
       assets/maps/dion/dion_chao_pesos.png   R grama, G terra, B pedra de rua, rocha = 1 - R - G - B (mesmas mascaras/ordem da pintura; 1024 px no tile inteiro)
       assets/maps/dion/dion_chao_detalhe.jpg R/G/B = desenho fino de DI_G2, DI_S4 e G_floor01 (so o brilho, sem a cor media que ja esta na pintura)
     Gerado por tools/dion/detalhe_chao.py. Repeticao alinhada com a pintura (mesma escala do L2: grama 5 m, terra 7 m, pedra 4 m, rocha 9 m do L2 = x2 no jogo). */
  var DD = { det: null, pes: null }; D.calmo = { value: window.__OFF && __OFF.sombra ? 0 : 1 };
  D.aplicaDion = function(THREE, mat, opt){
    if(!mat || mat.userData.soloDet || (window.__OFF && __OFF.solo)) return mat;
    opt = opt || {}; mat.userData.soloDet = 1;
    if(!DD.det){ DD.det = new THREE.TextureLoader().load('assets/maps/dion/dion_chao_detalhe.jpg?v=1'); DD.det.wrapS = DD.det.wrapT = THREE.RepeatWrapping; DD.det.flipY = false; DD.det.anisotropy = 8;
      DD.pes = new THREE.TextureLoader().load('assets/maps/dion/dion_chao_pesos.png?v=1'); DD.pes.flipY = false; DD.pes.wrapS = DD.pes.wrapT = THREE.ClampToEdgeWrapping; }      /* dados (nao cor): sem sRGB */
    var antes = mat.onBeforeCompile, chave = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '', baixa = !!opt.baixa, ox = (opt.x || 1500);
    mat.onBeforeCompile = function(sh, rd){
      if(antes) antes.call(this, sh, rd);
      sh.uniforms.tDDet = { value: DD.det }; sh.uniforms.tDPes = { value: DD.pes }; sh.uniforms.uCalmo = D.calmo; sh.uniforms.uGrama = window.CorViva ? CorViva.grama : { value: 0 }; sh.uniforms.uSDForca = U.uSDForca;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSDW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSDW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      var corpo =
        '{ vec2 dl = vec2(vSDW.x - ' + ox.toFixed(1) + ', vSDW.z);\n' +                                         /* local de Dion (o mapa fica em x = 1500) */
        '  vec3 dw = texture2D(tDPes, (dl + vec2(646.76, 632.32)) / 1310.72).rgb; float dr = clamp(1.0 - dw.r - dw.g - dw.b, 0.0, 1.0);\n' +
        '  vec2 dm = dl * 0.5 + vec2(323.38, 2937.6);\n' +                                                     /* metros do L2 (uu/50), como a pintura */
        '  float dD = distance(vSDW, cameraPosition), dPerto = 1.0 - smoothstep(35.0, 140.0, dD);\n' +
        '  float kg = texture2D(tDDet, dm / 5.0).r, kt = texture2D(tDDet, dm / 7.0).g, kp = texture2D(tDDet, dm / 4.0).b;\n' +
        (baixa ? '  float kr = kt;\n' : '  float kr = texture2D(tDDet, mat2(.8, -.6, .6, .8) * dm / 9.0).g;\n') +
        '  float dK = (dw.r * (kg - .5) + dw.g * (kt - .5) + dw.b * (kp - .5) + dr * (kr - .5)) * 2.0;\n' +
        '  diffuseColor.rgb *= clamp(1.0 + dK * .5 * dPerto * uSDForca, .5, 1.5);\n' +
        '  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(.92, 1.0, .82), vec3(.72, 1.04, .50), dw.r), uGrama * (1.0 - dw.b));\n' +
        '  float dC = dot(diffuseColor.rgb, vec3(.3, .59, .11)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(dC), diffuseColor.rgb, .97) * .9, uCalmo * (1.0 - dw.r));\n}\n';      /* [calmo 29/12] terra e pedra um pouco mais escuras, com a mesma cor: o personagem aparece; a grama fica como esta */      /* [cor-viva] onde a mascara diz grama, do bege para o verde; a terra so perde o laranja; pedra de rua fica igual */
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tDDet; uniform sampler2D tDPes; uniform float uSDForca, uGrama, uCalmo; varying vec3 vSDW;')
        .replace('#include <color_fragment>', corpo + '#include <color_fragment>');
    };
    mat.customProgramCacheKey = function(){ return chave + '|dionDet' + (baixa ? 'B' : ''); };
    mat.needsUpdate = true;
    return mat;
  };
  D.ehTerreno = function(m){ return !!m && (m.name === 'Terreno' || !!(m.map && /^terr/i.test(m.map.name || ''))); };
  D.seTerreno = function(THREE, m, opt){
    if(m && m.name === 'chao_dion'){ if(m.map){ m.map.anisotropy = opt && opt.baixa ? 4 : 8; m.map.needsUpdate = true; } D.aplicaDion(THREE, m, opt); return true; }      /* [chao-dion] */
    if(!D.ehTerreno(m)) return false;
    if(m.map && !(opt && opt.baixa)){ m.map.anisotropy = 8; m.map.needsUpdate = true; }
    D.aplica(THREE, m, opt); return true;
  };
  /* /solo no console: SoloDetalhe.forca(0) desliga, 1 normal, 1.5 forte (comparar antes/depois) */
  D.forca = function(v){ U.uSDForca.value = v; return v; };
  return D;
})();
/* <<< CLAUDE [solo-detalhe] */
