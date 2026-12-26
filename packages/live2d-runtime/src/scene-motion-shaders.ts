// Mirrors the native FrameData layout (48 vec4 slots). UV and noise
// coordinates both use D3D's top-left origin.
const frame = `#version 300 es
precision highp float;
precision highp int;
const float TAU = 6.28318530718;
layout(std140) uniform Frame {
    float uTNorm, durationSec;
    vec2 uPointer;
    vec2 invSize;
    float pinCount, uDebugView;
    float depthStrength, cameraBreatheAmp, cameraSwayAmp, focusDepth;
    float aperture, windAmplitude, windFrequency, windAngle;
    float windCycles, rippleAmplitude, rippleCycles, breathAmplitude;
    vec2 breathAnchor;
    float breathCycles, glowIntensity;
    vec2 godRaysOrigin;
    float raysIntensity, particlePreset;
    vec4 blinkBounds, mouthBounds;
    float blinkDepth, mouthDepth, haveBlink, haveMouth;
    vec3 particleColor;
    float particleSpeed;
    float vignette, grain, aberration, exposure;
    vec2 uSpringImpulse, uGaze;
    vec4 uEyeKitBounds, uEyeKitParams; // range.xy, depth, enabled
    float uBlinkOverride;
    vec2 uPendant;
    vec4 uPinsPosRad[16];
    vec4 uPinsMotion[16];
};
float saturate(float x) { return clamp(x,0.,1.); }
vec2 saturate(vec2 x) { return clamp(x,0.,1.); }
vec3 saturate(vec3 x) { return clamp(x,0.,1.); }
// Attached strands follow the camera at the top. Ease to full compliance
// over several mesh rows, with zero slope and curvature at both ends.
float strandFlex(float y) {
    float t = saturate((y-.09)/.25);
    return t*t*t*(10.0+t*(6.0*t-15.0));
}
`;

export const sceneMotionShaders = {
  sceneVertex: frame + `out vec2 vUv;
out float vFree;
float clearance(vec2 uv, vec4 box) {
    vec2 outside = abs(uv-box.xy-.5*box.zw)-.5*box.zw;
    // One mesh cell of margin keeps interpolation outside the expression.
    return smoothstep(.034,.165,max(outside.x,outside.y));
}
void main() {
    vec2 uv = vec2(gl_VertexID % 33, gl_VertexID / 33) / 32.0;
    float anchor = 1.0;
    float freeWeight = 1.0, spring = 0.0;
    if (uEyeKitParams.w + haveBlink + haveMouth > 0.0) {
        vec4 face = uEyeKitParams.w > 0.0 ? uEyeKitBounds : haveBlink > 0.0 ? blinkBounds : mouthBounds;
        vec2 lo = face.xy, hi = face.xy+face.zw;
        if (haveBlink > 0.0) { lo = min(lo,blinkBounds.xy); hi = max(hi,blinkBounds.xy+blinkBounds.zw); }
        if (haveMouth > 0.0) { lo = min(lo,mouthBounds.xy); hi = max(hi,mouthBounds.xy+mouthBounds.zw); }
        freeWeight = clearance(uv,vec4(lo,hi-lo));
    }
    vec2 motion = vec2(0.);
    for (int i = 0; i < int(pinCount); ++i) {
        vec4 pin = uPinsPosRad[i];
        vec2 d = uv - pin.xy;
        float influence = exp(-dot(d,d)/(2.0*pin.z*pin.z));
        if (pin.w == 0.0) {
            anchor *= 1.0-influence;
            freeWeight *= smoothstep(.85,1.45,length(d)/pin.z);
        }
        else {
            vec4 m = uPinsMotion[i];
            float softness = saturate(length(m.xy)/.012);
            motion += sin(TAU*m.w*uTNorm+m.z)*m.xy*influence;
            spring += softness*influence;
        }
    }
    // Keep the outermost vertices on the viewport even for pins near a corner.
    vec2 edge = min(uv,1.0-uv);
    float flex = strandFlex(uv.y);
    vec2 deformed = uv + motion*anchor*flex*smoothstep(0.0,.08,min(edge.x,edge.y));
    vFree = freeWeight;
    deformed += uSpringImpulse*(.22*saturate(spring)*vFree*flex*smoothstep(.033,.13,min(edge.x,edge.y)));
    gl_Position = vec4(deformed*vec2(2.0,-2.0)+vec2(-1.0,1.0),0.0,1.0);
    vUv = uv;
}`,
  sceneFragment: frame + `in vec2 vUv;
in float vFree;
out vec4 outColor;
uniform highp sampler2D tBase, tDepth, tMask, tBlink, tMouth;
uniform highp sampler2D tSclera, tIris, tUpperLash, tLowerLash;
vec2 parallax(vec2 uv, float flex) {
    vec2 ray = uPointer*depthStrength;
    // Bracket the nearest crossing, then halve its interval four times.
    float lo = 0.0, hi = .125;
    for (int k=1; k<=8; ++k) {
        float z = 1.0-float(k)*.125;
        float gap = z-textureLod(tDepth,uv+ray*z,0.0).r;
        if (gap <= 0.0) {
            lo = z;
            hi = z+.125;
            break;
        }
    }
    for (int i=0; i<4; ++i) {
        float mid = .5*(lo+hi);
        if (mid > textureLod(tDepth,uv+ray*mid,0.0).r) hi = mid;
        else lo = mid;
    }
    float hit = .5*(lo+hi);
    // At silhouettes a single depth field cannot reveal the hidden background.
    // Integrate over the projected displacement, not across the color image.
    // Keep the precise intersection on continuous surfaces.
    float mean = 0.0, nearest = 0.0, farthest = 1.0;
    for (int j=-5; j<=5; ++j) {
        float z = textureLod(tDepth,uv+ray*(.5+float(j)*.22),0.0).r;
        nearest = max(nearest,z);
        farthest = min(farthest,z);
        mean += z/11.0;
    }
    // Fine depth steps should not steer adjacent roots in different directions.
    // Filter only their camera displacement, never the colour or eye layers.
    float nearHit = mix(hit,mean,smoothstep(.04,.24,nearest-farthest));
    float rootDepth = textureLod(tDepth,uv+ray*focusDepth,4.5).r;
    vec2 result = uv+ray*mix(rootDepth,nearHit,flex);
    vec2 border = min(uv,1.0-uv);
    return saturate(mix(uv,result,smoothstep(0.0,.04,border)));
}

vec3 lens(vec2 uv, float depth) {
    float blur = abs(depth-focusDepth)*aperture;
    vec2 scale = vec2(invSize.x/invSize.y,1.0)*(.018*blur);
    vec3 sum = textureLod(tBase,uv,0.0).rgb;
    if (scale.y > invSize.y*.33) {
        vec3 disk = vec3(0.);
        for (int i=0; i<12; ++i) {
            float a = float(i)*2.39996323;
            vec2 vogel = sqrt((float(i)+.5)/12.)*vec2(cos(a),sin(a));
            disk += textureLod(tBase,uv+scale*vogel,0.0).rgb;
        }
        sum = mix(sum,disk/12.,smoothstep(.33,1.0,scale.y/invSize.y));
    }
    return sum;
}

float blinkCurve() {
    if (uBlinkOverride >= 0.) return uBlinkOverride;
    // Two crisp natural blinks per loop (fast 45ms close, 140ms hold, 55ms open) with zero muddy half-fade.
    float seconds = (fract(2.0*uTNorm)-.5)*max(.5*durationSec,.4);
    return smoothstep(-.115,-.07,seconds)*(1.0-smoothstep(.07,.125,seconds));
}

vec3 expression(vec3 color, highp sampler2D tex, vec2 uv, vec4 bounds,
                  float amount, float depthError, bool eyelid) {
    vec2 q = (uv-bounds.xy)/bounds.zw;
    vec2 edge = min(q,1.0-q);
    float fade = smoothstep(0.0,.08,min(edge.x,edge.y))*(1.0-smoothstep(.25,.65,depthError));
    // Crisp narrow eyelid curtain sweep or clean binary-eased switch with zero ghosting.
    float curtain = eyelid ? smoothstep(q.y-.025,q.y+.025,mix(-.04,1.04,amount)) : smoothstep(.18,.82,amount);
    vec4 overlay = textureLod(tex,q,0.0);
    return mix(color,overlay.rgb,fade*overlay.a*curtain);
}

vec4 eyeLayer(highp sampler2D tex, vec2 q) {
    if (any(lessThan(q,vec2(0.))) || any(greaterThan(q,vec2(1.)))) return vec4(0.);
    return textureLod(tex,q,0.);
}

vec3 eyeKit(vec3 color, vec2 uv, float depth, float blink) {
    vec2 q = (uv-uEyeKitBounds.xy)/uEyeKitBounds.zw;
    if (any(lessThan(q,vec2(0.))) || any(greaterThan(q,vec2(1.)))) return color;
    vec4 sclera = eyeLayer(tSclera,q);
    // Translate the full iris without scaling it. The eyelid moves over it.
    vec4 iris = eyeLayer(tIris,q-uGaze*uEyeKitParams.xy);
    vec4 lower = eyeLayer(tLowerLash,q+vec2(0.,blink*.03));
    vec4 upper = eyeLayer(tUpperLash,q-vec2(0.,blink*.18));
    float openMask = mix(1.,eyeLayer(tSclera,q-vec2(0.,blink*.22)).a,smoothstep(0.,.2,blink));
    vec3 eye = mix(color,sclera.rgb,sclera.a*openMask);
    eye = mix(eye,iris.rgb,sclera.a*iris.a*openMask);
    eye = mix(eye,lower.rgb,lower.a);
    eye = mix(eye,upper.rgb,upper.a);
    float depthFade = 1.-smoothstep(.25,.65,abs(depth-uEyeKitParams.z));
    return mix(color,eye,depthFade*(1.-smoothstep(.63,.85,blink)));
}

vec3 lighting(vec2 uv, float m, float phase) {
    float pulse = .88+.12*sin(phase*2.0+.6);
    float halo = 0.0, rays = 0.0;
    vec2 aspect = vec2(invSize.x/invSize.y,1.0);
    for (int i=0; i<12; ++i) {
        float f = (float(i)+.5)/12.0;
        float a = float(i)*2.39996323;
        vec2 offset = aspect*vec2(cos(a),sin(a))*sqrt(f)*.026;
        halo += textureLod(tMask,uv+offset,0.0).a;
        vec2 q = mix(uv,godRaysOrigin,.65*f);
        rays += textureLod(tMask,q,0.0).a*exp(-3.0*f);
    }
    float bloom = glowIntensity*(m*.17+halo*.012);
    float shine = raysIntensity*rays*.082*exp(-2.0*length((uv-godRaysOrigin)/aspect));
    return vec3(1.0,.71,.43)*pulse*(bloom+shine);
}

vec3 aces(vec3 x) {
    return saturate(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14));
}

void main() {
    float phase = TAU*uTNorm;
    vec2 center = vUv-.5;
    vec2 drift = vec2(.7*sin(phase)+.3*sin(2.0*phase+.9),
                          .54*cos(phase+.4)+.22*sin(2.0*phase));
    vec2 pUv = .5+center/max(1.001,1.045+cameraBreatheAmp*sin(phase))+cameraSwayAmp*drift;
    float flex = strandFlex(vUv.y);
    if (any(notEqual(uPointer*depthStrength,vec2(0.)))) pUv = parallax(pUv,flex);
    float depth = textureLod(tDepth,pUv,0.0).r;
    vec4 m = textureLod(tMask,pUv,0.0);

    if (uDebugView > 0.0) {
        float value = depth;
        if (uDebugView < 5.0) value = m[int(uDebugView)-1];
        vec3 cold = vec3(.04,.11,.38), hot = vec3(1.0,.19,.03);
        vec3 heat = mix(cold,vec3(.01,.86,.88),saturate(2.0*value));
        heat = mix(heat,hot,saturate(2.0*value-1.0));
        outColor = vec4(mix(textureLod(tBase,pUv,0.0).rgb,heat,.68),1.0);
        return;
    }

    vec2 windDir = vec2(cos(windAngle),sin(windAngle));
    float windT = windCycles*phase;
    float along = dot(pUv,windDir)*TAU*windFrequency;
    float wave = .7*sin(along-windT)+.3*sin(2.0*along-2.0*windT+pUv.y*7.0);
    vec2 uv = pUv + flex*m.r*windAmplitude*wave*vec2(-windDir.y,windDir.x);

    float rippleT = rippleCycles*phase;
    vec2 waves = sin(vec2(dot(pUv,vec2(24.0,13.0))+rippleT,
                              dot(pUv,vec2(-17.0,21.0))-rippleT));
    float rim = 1.0-smoothstep(.015,.11,fwidth(depth)+.5*fwidth(m.g));
    uv += m.g*rippleAmplitude*mix(.18,1.0,rim)*vec2(waves.x+.24*waves.y,waves.y-.2*waves.x);
    float breath = .5-.5*cos(phase*breathCycles);
    uv += m.b*breathAmplitude*breath*(breathAnchor-uv+vec2(0.0,.31));

    // Filter only the driving field. A hard-painted boundary must not pull
    // neighbouring texels apart. All colour and expression reads stay full-res.
    vec2 field = textureLod(tMask,pUv,4.5).rg;
    // Keep faint green spill from making an attached strand follow a pendant.
    float glass = mix(smoothstep(.14,.42,field.g),smoothstep(.015,.32,field.g),flex);
    float hair = field.r*(1.0-glass);
    vec2 curl = mix(uSpringImpulse,uPendant,.32*smoothstep(.22,.76,pUv.y));
    curl.y += .17*curl.x*(2.0*pUv.x-1.0);
    vec2 swing = uPendant;
    swing.y -= 5.0*swing.x*swing.x;
    vec2 inertia = .65*hair*curl*flex + .62*glass*swing;
    inertia += .06*(depth-focusDepth)*uSpringImpulse*flex;
    vec2 margin = min(vUv,1.0-vUv);
    // Taper only the outward component near a side. A radial fade would
    // squash a glass rim moving parallel to the top/bottom of the frame.
    vec2 room = max(margin-.008,vec2(0.0));
    vec2 border = room*inversesqrt(room*room+2.56*inertia*inertia+vec2(.000016));
    border *= smoothstep(.008,.04,min(margin.x,margin.y));
    uv -= vFree*border*inertia*inversesqrt(1.0+550.0*dot(inertia,inertia));
    vec3 color = lens(uv,depth);
    float close = blinkCurve();
    if (uEyeKitParams.w > 0.0) {
        float blink = haveBlink > 0.0 ? close : 0.0;
        if (blink > 0.) {
            // Fill the area vacated by the upper lash before revealing the closed expression.
            vec2 q = (uv-uEyeKitBounds.xy)/uEyeKitBounds.zw;
            float cover = max(eyeLayer(tUpperLash,q).a,eyeLayer(tSclera,q).a);
            vec3 skin = expression(color,tBlink,uv,blinkBounds,1.,abs(depth-blinkDepth),false);
            color = mix(color,skin,mix(cover*smoothstep(0.,.16,blink),1.,smoothstep(.62,.85,blink)));
        }
        if (blink < .85) color = eyeKit(color,uv,depth,blink);
    } else if (haveBlink > 0.0 && close > 0.0) {
        color = expression(color,tBlink,uv,blinkBounds,close,abs(depth-blinkDepth),true);
    }
    // Sync gentle closed smile cleanly with the brief blink moment; zero rubbery lip distortion during open state.
    if (haveMouth > 0.0 && close > 0.0)
        color = expression(color,tMouth,uv,mouthBounds,close,abs(depth-mouthDepth),false);

    float radius = length(center);
    vec2 dispersion = center*aberration*smoothstep(.35,.71,radius);
    // Differential color shift keeps the underlying defocus and expression intact.
    vec3 original = textureLod(tBase,uv,0.0).rgb;
    color.r += .58*(textureLod(tBase,uv+dispersion,0.0).r-original.r);
    color.b += .58*(textureLod(tBase,uv-dispersion,0.0).b-original.b);
    color = saturate(color);
    float sparkle = m.g*.045*smoothstep(.4,.9,max(color.r,color.g))*
                    pow(saturate(.5+.25*(waves.x+waves.y)),6.0);
    vec3 linearColor = color*color + sparkle + lighting(uv,m.a,phase);
    color = sqrt(mix(saturate(linearColor*exposure),aces(linearColor*exposure),.38));
    color *= 1.0-vignette*smoothstep(.23,.78,radius);
    float noise = fract(52.982*fract(dot(vec2(gl_FragCoord.x,1./invSize.y-gl_FragCoord.y),vec2(.06711056,.00583715)))+uTNorm);
    outColor = vec4(saturate(color+(noise-.5)*grain),1.0);
}`,
  particleVertex: frame + `float hash(uint seed) {
    seed ^= seed >> 16u;
    seed *= 0x7feb352du;
    seed ^= seed >> 15u;
    seed *= 0x846ca68bu;
    seed ^= seed >> 16u;
    return float(seed & 0xffffffu)/16777216.;
}

out vec2 vLocal, vOpacityBlur;
void main() {
    uint seed = 13u*uint(gl_InstanceID)+19u;
    float z = ((gl_InstanceID & 1) == 0 ? .15 : .65)+.30*hash(seed);
    vec2 basePos = vec2(hash(seed+1u),hash(seed+2u));
    vec2 speed = particleSpeed*vec2(hash(seed+3u)*1.4-.7,-.58-hash(seed+4u));
    float a = TAU*(hash(seed+5u)+uTNorm);
    vec2 flutter = particleSpeed*.032*vec2(sin(a),.56*cos(a*2.0));
    vec2 pos = fract(basePos+roundEven(speed)*uTNorm+flutter-uPointer*z*depthStrength*2.3);
    float blur = saturate(abs(z-focusDepth)*aperture*6.0);
    float size = (.003+.009*hash(seed+6u))*(.55+z)*(1.0+blur);
    vec2 local = vec2(gl_VertexID & 1,gl_VertexID >> 1)*2.0-1.0;
    vec2 offset = local*size*vec2(invSize.x/invSize.y,1.0);
    gl_Position = vec4((pos+offset)*vec2(2.0,-2.0)+vec2(-1.0,1.0),0.0,1.0);
    vec2 edge = min(pos,1.0-pos);
    float visibility = smoothstep(0.0,.045,min(edge.x,edge.y));
    // Keep floating dust particles softly clear of the central facial features so no bright dots smudge the nose/eyes.
    float faceClear = smoothstep(.17,.34,length((pos-vec2(.50,.37))*vec2(1.15,.95)));
    vOpacityBlur = vec2(visibility*faceClear*(.30+.12*cos(a*2.0))*(.5+z)/(1.0+blur),blur);
    vLocal = mat2(cos(a),sin(a),-sin(a),cos(a))*local;
}`,
  particleFragment: frame + `in vec2 vLocal, vOpacityBlur;
out vec4 outColor;
void main() {
    vec2 v = vLocal;
    float blur = vOpacityBlur.y;
    float d = length(v);
    float shape = exp(-d*d*(7.0-4.0*blur));
    if (particlePreset == 2.0) {
        vec2 heart = vec2(v.x,v.y+.42*sqrt(abs(v.x))-.19);
        shape = 1.0-smoothstep(.46-.23*blur,.59+.16*blur,length(heart));
    } else if (particlePreset == 3.0) {
        vec2 petal = vec2((v.x+.23*v.y*v.y)*2.4,v.y);
        shape = (1.0-smoothstep(.55-.3*blur,.77,length(petal)))*(.72+.28*v.y);
    } else if (particlePreset == 4.0) {
        vec2 star = abs(v);
        shape = exp(-min(star.x,star.y)*(30.0-18.0*blur)-3.0*d)+.55*shape;
    }
    shape *= 1.0-smoothstep(.82,1.0,d);
    outColor = vec4(particleColor,shape*vOpacityBlur.x);
}`,
};
