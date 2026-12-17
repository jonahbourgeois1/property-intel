import * as T from 'three';

// Project registered rasters from above using local east/south, independently of OBJ UVs.
export function makeDrape(info,ground,heights,render,notify) {
  const [left,top,width,height]=info.texture;
  const dem=new T.DataTexture(heights,info.cols,info.rows,T.RedFormat,T.FloatType);
  dem.needsUpdate=true;
  const uniforms={
    survey:{value:null}, strength:{value:0},
    bounds:{value:new T.Vector4(left,top,width,height)},
    relief:{value:dem},cellSize:{value:info.cell}
  };
  const header=`
    uniform sampler2D survey;
    uniform float strength;
    uniform vec4 bounds;
    vec3 blendSurvey(vec3 base,vec2 uv){
      if (strength<=0.) return base;
      vec4 pixel = texture2D(survey,uv);
      return mix(base,pixel.rgb,pixel.a*strength);
    }`;
  const material=ground.material;
  Object.assign(material.uniforms,uniforms);
  material.fragmentShader=header+material.fragmentShader.replace('vec4(color,1.)','vec4(blendSurvey(color,tex),1.)');
  material.needsUpdate=true;
  function attach(model) {
    model.traverse(o=>{
      if (!o.isMesh) return;
      o.material.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,uniforms);
        shader.vertexShader='varying vec3 localPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',`
          localPoint=(modelMatrix*vec4(transformed,1.)).xyz;
          #include <project_vertex>`);
        shader.fragmentShader=header+`
          varying vec3 localPoint;
          uniform highp sampler2D relief;
          uniform float cellSize;
        `+shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          vec2 surveyUV=(localPoint.xz-bounds.xy)/bounds.zw;
          vec2 demUV=(localPoint.xz/cellSize+.5)/vec2(textureSize(relief,0));
          float above=abs(localPoint.y-texture2D(relief,demUV).r);
          vec3 painted=blendSurvey(diffuseColor.rgb,vec2(surveyUV.x,1.-surveyUV.y));
          if(above<1.25) diffuseColor.rgb=mix(painted,diffuseColor.rgb,smoothstep(.4,1.25,above));`);
      };
    });
  }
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
      if (!layers.has(key)) layers.set(key,new T.TextureLoader().loadAsync(`hole1/${key}.webp`));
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
  return {set,opacity,attach};
}
