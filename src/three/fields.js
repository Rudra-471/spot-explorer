/*
 * Ground colour used by both 3D scenes: a patchwork of paddy fields with raised
 * edges on flat land, grass and red soil on slopes, dark forest floor on hills.
 */
export const fieldsGLSL = `
float fh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float fn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(fh(i),fh(i+vec2(1,0)),f.x), mix(fh(i+vec2(0,1)),fh(i+vec2(1,1)),f.x), f.y); }
vec3 srgb(float r, float g, float b){ return pow(vec3(r,g,b)/255., vec3(2.2)); }
vec3 landColour(vec2 w, float y, vec3 n, float scale){
  float g = fn(w * scale * 3.) * .5 + fn(w * scale * 9.) * .3 + fn(w * scale * 27.) * .2;
  vec3 grass = mix(srgb(108.,150.,66.), srgb(163.,190.,88.), g);
  vec2 bend = w + vec2(fn(w * scale * .6), fn(w * scale * .6 + 9.)) / scale * .5;
  vec2 p = mat2(.94,.34,-.34,.94) * bend * scale;
  p.x += floor(p.y) * .41;
  p.x *= .72;
  vec2 c = floor(p), f = fract(p);
  float id = fh(c);
  vec3 crop = id < .28 ? srgb(132.,175.,86.) : id < .52 ? srgb(168.,192.,96.) : id < .64 ? srgb(214.,197.,120.) : id < .74 ? srgb(190.,148.,106.) : id < .93 ? srgb(106.,156.,86.) : srgb(232.,208.,96.);
  float rows = sin((id > .5 ? f.x : f.y) * 60.);
  crop *= 1. + rows * .05 + (g - .5) * .22;
  vec2 e = min(f, 1. - f);
  float edge = smoothstep(.02, .055, min(e.x * 1.35, e.y));
  crop = mix(srgb(112.,128.,62.), crop, edge);
  float farm = smoothstep(.40, .50, fn(w * scale * .33 + 4.));
  return mix(grass, crop, farm);
}
`
