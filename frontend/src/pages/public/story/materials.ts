import { ShaderMaterial, DoubleSide } from 'three'

// Coordinates stay in object space. Reflections move with the cover rather than the screen.
const vertexShader = `
  varying vec3 vN;
  varying vec3 vP;
  void main() {
    vP = position;
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`

export function acrylic(front: boolean) {
  return new ShaderMaterial({
    vertexShader,
    side: DoubleSide,
    transparent: front,
    depthWrite: !front,
    uniforms: { dark: { value: 0 }, front: { value: Number(front) }, h: { value: 6 } },
    fragmentShader: `
      varying vec3 vN;
      varying vec3 vP;
      uniform float front, dark, h;
      float line(float d, float w) {return 1.-smoothstep(0.,w,abs(d));}
      void main(){
        vec3 n=normalize(vN);
        vec2 p=vP.xy;
        vec2 uv=vec2(p.x/10.+.5,p.y/h);
        vec2 q=abs(vec2(p.x,p.y-h*.5))-vec2(4.61,h*.5-.39);
        float dist=.39-length(max(q,0.))-min(max(q.x,q.y),0.);
        float t=uv.x+.5*uv.y+.22*n.x+.17*n.y;
        float edge=1.-abs(n.z);
        float streak=exp(-pow(abs(t-.62)*5.,2.))+.76*exp(-pow(abs(t-1.3)*11.,2.));
        float ribs=p.x*78.;
        float fade=1.-smoothstep(1.35,4.8,fwidth(ribs));
        float waves=cos(ribs)*fade;
        float shine=pow(max(0.,cos(ribs+.74)),5.)*fade;
        float lip=front*smoothstep(.02,.15,dist);
        vec3 red=vec3(.92,.20,.005), amber=vec3(1.,.62,.028);
        float light=.14+.32*uv.y-.12*uv.x+.36*streak+.07*sin(p.y*2.3+p.x);
        light+=lip*(.155*waves+.14*shine);
        vec3 col=mix(red,amber,clamp(light,.0,1.));
        col.r+=.06;
        col*=1.-.30*dark;
        col+=lip*vec3(.22,.23,.11)*shine*(.35+streak+.4*dark);
        col+=vec3(.35,.23,.075)*exp(-pow(abs(uv.y-.93)*10.,2.))*front;
        float rim=.72*line(dist,.046)+.56*line(dist-.084,.035)+.24*line(dist-.175,.045);
        col*=1.-front*.35*line(dist-.044,.045);
        col+=vec3(.8,.7,.42)*rim*front;
        vec3 R=reflect(vec3(0.,0.,-1.),n);
        float spec=pow(abs(dot(R,normalize(vec3(-.45,.89,.12)))),14.)
                  +pow(abs(dot(R,normalize(vec3(.92,.15,.35)))),30.);
        col=mix(col,vec3(.98,.24,.005)+vec3(.28,.5,.04)*(.5+.5*sin(n.x*11.+n.y*13.)),smoothstep(.015,.6,edge));
        col+=min(1.,edge*14.)*vec3(1.,1.,.97)*(2.1*spec+.67*line(R.y-.65,.14)+.87*line(R.x+.42,.065));
        col+=vec3(.055,.175,.085)*pow(max(0.,1.-abs(t-.54)*7.),3.)*lip;
        col+=.022*(fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.)-.5);
        gl_FragColor=vec4(col,mix(1.,.87+.12*dark+.09*clamp(edge*8.+rim+shine,0.,1.),front));
      }`,
  })
}

export function metal(face: boolean) {
  return new ShaderMaterial({
    vertexShader,
    side: DoubleSide,
    uniforms: { face: { value: Number(face) }, turn: { value: 0 } },
    fragmentShader: `
      varying vec3 vN, vP;
      uniform float face,turn;
      void main(){
        vec2 p=vP.xy;
        float r=length(p);
        float a=atan(p.y,p.x)+vN.x*.45;
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
        float s=.58+.16*sin(3.*a+.45)+.17*cos(6.*a)+.06*cos(11.*a)
               +.034*cos(r*860.)+.022*cos(r*460.)+.09*grain;
        vec3 c=vec3(s*1.06,s,s*.94);
        if(face<.5) {
          c*=.35+.6*abs(vN.y)+.29*cos(a*9.);
          c+=vec3(.35,.12,.025)*(.64+.53*sin(a*5.));
        } else {
          c+=.55*smoothstep(.953,.997,r);
          c*=1.-.5*smoothstep(.975,.994,r);
          c+=.28*pow(max(0.,cos(a*2.+.88)),7.);
          vec2 b=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*p;
          float circle=length(b-vec2(0.,.105))-.245;
          float slot=max(abs(b.x)-(.082-.08*b.y),max(b.y,-.427-b.y));
          float d=min(circle,slot);
          float aa=max(.002,fwidth(d));
          c=mix(c,vec3(1.,.89,.74),1.-smoothstep(.004,.026+aa,abs(d-.009)));
          c=mix(vec3(.027,.022,.022)+smoothstep(-.07,0.,d)*.15,c,smoothstep(-aa,aa,d));
        }
        gl_FragColor=vec4(c,1.);
      }`,
  })
}
