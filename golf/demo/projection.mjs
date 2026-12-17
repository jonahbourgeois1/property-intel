import * as T from 'three';

// Project registered rasters from above using local east/south, independently of OBJ UVs.
export function makeDrape(info,ground,heights,render,notify) {

  const uniforms={survey:{value:null},strength:{value:0}};
  const header=`
    uniform sampler2D survey;
    uniform float strength;

    vec3 blendSurvey(vec3 base,vec2 uv){
      if (strength<=0.) return base;
      vec4 pixel = texture2D(survey,uv);
      return mix(base,pixel.rgb,pixel.a*strength);
    }`;
  const material=ground.material;
  Object.assign(material.uniforms,uniforms);
  material.fragmentShader=header+material.fragmentShader.replace('vec4(color,1.)','vec4(blendSurvey(color,tex),1.)');
  material.needsUpdate=true;
  const layers=new Map();
  let current=null,amount=.85;
  async function set(key) {
    current=key;
    delete document.body.dataset.drape;
    uniforms.strength.value=0;
    if (!key) return;
    if (key.isTexture) {
      uniforms.survey.value=key;
      uniforms.strength.value=.8;
      render();
      return;
    }
    try {
      if (!layers.has(key)) layers.set(key,new T.TextureLoader().loadAsync(`media/${key}.webp`));
      const texture=await layers.get(key);
      texture.colorSpace=T.SRGBColorSpace;
      texture.anisotropy=4;
      if (current!==key) return;
      uniforms.survey.value=texture;
      uniforms.strength.value=amount;
      render();
      document.body.dataset.drape=key;
    } catch {
      layers.delete(key);
      if (current===key) notify('Overlay unavailable · showing the base map');
    }
  }
  function opacity(value) {
    amount=value;
    set(current);
  }
  return {set,opacity};
}
