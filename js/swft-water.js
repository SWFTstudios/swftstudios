/* ============================================================
   Water for the "one cut" scene (js/swft-cut.js). A small WebGL surface,
   no library: a dark river at night, open blue ocean by day.

   var water = SwftWater();               // null without WebGL
   water.draw(canvas2d, { day, chop, time, horizon, wake });
     day      0 river at night, 1 blue ocean
     chop     0 flat calm, 1 restless
     horizon  how far down the canvas the sky ends (0 to 1)
     wake     seconds since the blade went through, or -1
   One hidden WebGL canvas draws; the visible canvases just get a copy.
   ============================================================ */
(function () {
  "use strict";
  var FRAG = [
    "precision highp float;",
    "uniform vec2 R; uniform float T, D, C, H, K;",
    "float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }",
    "float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);",
    "  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }",
    "float sea(vec2 p){ float h=0.,a=.55; mat2 m=mat2(1.6,1.2,-1.2,1.6);",
    "  p.x*=.55; for(int i=0;i<4;i++){ h+=a*(1.-abs(2.*noise(p+vec2(T*.22,T*.4))-1.)); p=m*p; a*=.48; } return h; }",
    "void main(){",
    "  vec2 uv=gl_FragCoord.xy/R; float y=1.-uv.y, asp=R.x/R.y;",
    "  vec3 skyTop=mix(vec3(.010,.013,.020),vec3(.30,.62,.94),D), skyLow=mix(vec3(.045,.075,.115),vec3(.80,.92,.99),D);",
    "  if(y<H){ gl_FragColor=vec4(mix(skyTop,skyLow,pow(y/H,1.6)),1.); return; }",
    "  float d=y-H, z=1./(d+.09);",
    "  vec2 p=vec2((uv.x-.5)*asp*z*2.2, z*3.4);",
    "  float e=.03+.02*z, h=sea(p);",
    "  vec2 s=vec2(sea(p+vec2(e,0.))-h, sea(p+vec2(0.,e))-h)/e*C*clamp(d*5.+.25,0.,1.);",
    // the wake: a ripple leaving the line the blade took, on screen
    "  if(K>=0.){ float l=(y-mix(.68,.32,uv.x))/1.1, a=abs(l); float front=K*.55;",
    "    s.y+=sin((a-front)*70.)*exp(-pow((a-front)*9.,2.))*exp(-K*1.3)*1.6*sign(l); }",
    "  float far=exp(-d*5.5), lift=clamp(.42+s.y*.34+s.x*.16,0.,1.);",
    "  vec3 deep=mix(vec3(.010,.018,.030),vec3(.020,.215,.53),D), lit=mix(vec3(.060,.105,.155),vec3(.075,.385,.76),D);",
    "  vec3 c=mix(deep,lit,lift); c=mix(c,mix(skyLow*.8,vec3(.22,.56,.90),D),far*.55);",
    // light on the crests: a cool glint at night, sun on the right by day
    "  float glint=pow(clamp(lift*1.12,0.,1.),9.);",
    "  float path=exp(-pow((uv.x-.74)*(3.2-1.6*d),2.));",
    "  c+=glint*mix(vec3(.10,.15,.20),vec3(.30,.36,.36),D)*mix(.6,path*(.35+far*1.4),D);",
    "  gl_FragColor=vec4(c,1.);",
    "}"
  ].join("\n");

  window.SwftWater = function () {
    var cv = document.createElement("canvas");
    var gl = cv.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: true });
    if (!gl) return null;
    function shader(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    var prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}"));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(prog, 0, "a");
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(gl.getAttribLocation(prog, "a"), 2, gl.FLOAT, false, 0, 0);
    var u = {};
    ["R", "T", "D", "C", "H", "K"].forEach(function (n) { u[n] = gl.getUniformLocation(prog, n); });
    var cap = 1000; // widest the water is drawn; it steps down if frames come slowly

    return {
      slower: function () { cap = Math.max(420, cap * 0.72); },
      draw: function (canvas, o) {
        if (gl.isContextLost()) return;
        var cw = canvas.clientWidth, ch = canvas.clientHeight;
        if (!cw || !ch) return;
        var k = Math.min(1, cap / Math.max(cw, ch)), w = Math.round(cw * k), h = Math.round(ch * k);
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        gl.viewport(0, 0, w, h);
        gl.uniform2f(u.R, w, h);
        gl.uniform1f(u.T, o.time);
        gl.uniform1f(u.D, o.day);
        gl.uniform1f(u.C, o.chop);
        gl.uniform1f(u.H, Math.max(0.001, o.horizon));
        gl.uniform1f(u.K, o.wake == null ? -1 : o.wake);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        canvas.getContext("2d").drawImage(cv, 0, 0);
      }
    };
  };
})();
