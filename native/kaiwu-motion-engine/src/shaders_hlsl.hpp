#pragma once
inline constexpr char kShadersHlsl[] = R"HLSL(
static const float TAU = 6.28318530718;
cbuffer Frame : register(b0) {
    float uTNorm, durationSec;
    float2 uPointer;
    float2 invSize;
    float pinCount, uDebugView;
    float depthStrength, cameraBreatheAmp, cameraSwayAmp, focusDepth;
    float aperture, windAmplitude, windFrequency, windAngle;
    float windCycles, rippleAmplitude, rippleCycles, breathAmplitude;
    float2 breathAnchor;
    float breathCycles, glowIntensity;
    float2 godRaysOrigin;
    float raysIntensity, particlePreset;
    float4 blinkBounds, mouthBounds;
    float blinkDepth, mouthDepth, haveBlink, haveMouth;
    float3 particleColor;
    float particleSpeed;
    float vignette, grain, aberration, exposure;
    float2 uSpringImpulse, uGaze;
    float4 uEyeKitBounds, uEyeKitParams; // range.xy, depth, enabled
    float blinkOverride, framePadding; // match std140 alignment of uPendant
    float2 uPendant;
    float4 uPinsPosRad[16];
    float4 uPinsMotion[16];
};
Texture2D<float4> tBase : register(t0);
Texture2D<float4> tDepth : register(t1);
Texture2D<float4> tMask : register(t2);
Texture2D<float4> tBlink : register(t3);
Texture2D<float4> tMouth : register(t4);
Texture2D<float4> tSclera : register(t5);
Texture2D<float4> tIris : register(t6);
Texture2D<float4> tUpperLash : register(t7);
Texture2D<float4> tLowerLash : register(t8);
SamplerState linearClamp : register(s0);

struct Vertex {
    float4 pos : SV_Position;
    float2 uv : TEXCOORD0;
    float vFree : TEXCOORD1;
};

// Attached strands follow the camera at the top. Ease to full compliance
// over several mesh rows, with zero slope and curvature at both ends.
float strandFlex(float y) {
    float t = saturate((y-.09)/.25);
    return t*t*t*(10.0+t*(6.0*t-15.0));
}

float clearance(float2 uv, float4 box) {
    float2 outside = abs(uv-box.xy-.5*box.zw)-.5*box.zw;
    // One mesh cell of margin keeps interpolation outside the expression.
    return smoothstep(.034,.165,max(outside.x,outside.y));
}

Vertex VS_SceneMain(uint id : SV_VertexID) {
    Vertex o;
    float2 uv = float2(id % 33, id / 33) / 32.0;
    float anchor = 1.0;
    float freeWeight = 1.0, spring = 0.0;
    if (uEyeKitParams.w + haveBlink + haveMouth > 0.0) {
        float4 face = uEyeKitParams.w > 0.0 ? uEyeKitBounds : haveBlink > 0.0 ? blinkBounds : mouthBounds;
        float2 lo = face.xy, hi = face.xy+face.zw;
        if (haveBlink > 0.0) { lo = min(lo,blinkBounds.xy); hi = max(hi,blinkBounds.xy+blinkBounds.zw); }
        if (haveMouth > 0.0) { lo = min(lo,mouthBounds.xy); hi = max(hi,mouthBounds.xy+mouthBounds.zw); }
        freeWeight = clearance(uv,float4(lo,hi-lo));
    }
    float2 motion = 0;
    [loop] for (int i = 0; i < (int)pinCount; ++i) {
        float4 pin = uPinsPosRad[i];
        float2 d = uv - pin.xy;
        float influence = exp(-dot(d,d)/(2.0*pin.z*pin.z));
        if (pin.w == 0.0) {
            anchor *= 1.0-influence;
            freeWeight *= smoothstep(.85,1.45,length(d)/pin.z);
        }
        else {
            float4 m = uPinsMotion[i];
            float softness = saturate(length(m.xy)/.012);
            motion += sin(TAU*m.w*uTNorm+m.z)*m.xy*influence;
            spring += softness*influence;
        }
    }
    // Keep the outermost vertices on the viewport even for pins near a corner.
    float2 edge = min(uv,1.0-uv);
    float flex = strandFlex(uv.y);
    float2 deformed = uv + motion*anchor*flex*smoothstep(0.0,.08,min(edge.x,edge.y));
    o.vFree = freeWeight;
    deformed += uSpringImpulse*(.22*saturate(spring)*o.vFree*flex*smoothstep(.033,.13,min(edge.x,edge.y)));
    o.pos = float4(deformed*float2(2,-2)+float2(-1,1),0,1);
    o.uv = uv;
    return o;
}

float2 parallax(float2 uv, float flex) {
    float2 ray = uPointer*depthStrength;
    // Bracket the nearest crossing, then halve its interval four times.
    float lo = 0, hi = .125;
    [loop] for (int k=1; k<=8; ++k) {
        float z = 1-k*.125;
        float gap = z-tDepth.SampleLevel(linearClamp,uv+ray*z,0).r;
        if (gap <= 0) {
            lo = z;
            hi = z+.125;
            break;
        }
    }
    [unroll] for (int i=0; i<4; ++i) {
        float mid = .5*(lo+hi);
        if (mid > tDepth.SampleLevel(linearClamp,uv+ray*mid,0).r) hi = mid;
        else lo = mid;
    }
    float hit = .5*(lo+hi);
    // At silhouettes a single depth field cannot reveal the hidden background.
    // Integrate over the projected displacement, not across the color image.
    // Keep the precise intersection on continuous surfaces.
    float mean = 0, nearest = 0, farthest = 1;
    [unroll] for (int j=-5; j<=5; ++j) {
        float z = tDepth.SampleLevel(linearClamp,uv+ray*(.5+j*.22),0).r;
        nearest = max(nearest,z);
        farthest = min(farthest,z);
        mean += z/11;
    }
    // Fine depth steps should not steer adjacent roots in different directions.
    // Filter only their camera displacement, never the colour or eye layers.
    float nearHit = lerp(hit,mean,smoothstep(.04,.24,nearest-farthest));
    float rootDepth = tDepth.SampleLevel(linearClamp,uv+ray*focusDepth,4.5).r;
    float2 result = uv+ray*lerp(rootDepth,nearHit,flex);
    float2 border = min(uv,1-uv);
    return saturate(lerp(uv,result,smoothstep(0,.04,border)));
}

float3 lens(float2 uv, float depth) {
    float blur = abs(depth-focusDepth)*aperture;
    float2 scale = float2(invSize.x/invSize.y,1)*(.018*blur);
    float3 sum = tBase.SampleLevel(linearClamp,uv,0).rgb;
    [branch] if (scale.y > invSize.y*.33) {
        float3 disk = 0;
        [unroll] for (int i=0; i<12; ++i) {
            float a = i*2.39996323;
            float2 vogel = sqrt((i+.5)/12.)*float2(cos(a),sin(a));
            disk += tBase.SampleLevel(linearClamp,uv+scale*vogel,0).rgb;
        }
        sum = lerp(sum,disk/12.,smoothstep(.33,1,scale.y/invSize.y));
    }
    return sum;
}

float blinkCurve() {
    // Two crisp natural blinks per loop (fast 45ms close, 140ms hold, 55ms open) with zero muddy half-fade.
    float seconds = (frac(2*uTNorm)-.5)*max(.5*durationSec,.4);
    return smoothstep(-.115,-.07,seconds)*(1-smoothstep(.07,.125,seconds));
}

float3 expression(float3 color, Texture2D<float4> tex, float2 uv, float4 bounds,
                  float amount, float depthError, bool eyelid) {
    float2 q = (uv-bounds.xy)/bounds.zw;
    float2 edge = min(q,1-q);
    float fade = smoothstep(0,.08,min(edge.x,edge.y))*(1-smoothstep(.25,.65,depthError));
    // Crisp narrow eyelid curtain sweep or clean binary-eased switch with zero ghosting.
    float curtain = eyelid ? smoothstep(q.y-.025,q.y+.025,lerp(-.04,1.04,amount)) : smoothstep(.18,.82,amount);
    float4 overlay = tex.SampleLevel(linearClamp,q,0);
    return lerp(color,overlay.rgb,fade*overlay.a*curtain);
}

float4 eyeLayer(Texture2D<float4> tex, float2 q) {
    return all(q>=0) && all(q<=1) ? tex.SampleLevel(linearClamp,q,0) : 0;
}

float3 eyeKit(float3 color, float2 uv, float depth, float blink) {
    float2 q = (uv-uEyeKitBounds.xy)/uEyeKitBounds.zw;
    if (any(q<0) || any(q>1)) return color;
    float4 sclera = eyeLayer(tSclera,q);
    float4 iris = eyeLayer(tIris,q-uGaze*uEyeKitParams.xy);
    float4 lower = eyeLayer(tLowerLash,q+float2(0,blink*.03));
    float4 upper = eyeLayer(tUpperLash,q-float2(0,blink*.18));
    // The closed expression supplies skin behind the descending lid. Only
    // the aperture moves; the iris always samples at its original aspect.
    float openMask = lerp(1,eyeLayer(tSclera,q-float2(0,blink*.22)).a,smoothstep(0,.2,blink));
    float3 eye = lerp(color,sclera.rgb,sclera.a*openMask);
    eye = lerp(eye,iris.rgb,sclera.a*iris.a*openMask);
    eye = lerp(eye,lower.rgb,lower.a);
    eye = lerp(eye,upper.rgb,upper.a);
    float depthFade = 1-smoothstep(.25,.65,abs(depth-uEyeKitParams.z));
    return lerp(color,eye,depthFade*(1-smoothstep(.63,.85,blink)));
}

float3 lighting(float2 uv, float m, float phase) {
    float pulse = .88+.12*sin(phase*2+.6);
    float halo = 0, rays = 0;
    float2 aspect = float2(invSize.x/invSize.y,1);
    [unroll] for (int i=0; i<12; ++i) {
        float f = (i+.5)/12;
        float a = i*2.39996323;
        float2 offset = aspect*float2(cos(a),sin(a))*sqrt(f)*.026;
        halo += tMask.SampleLevel(linearClamp,uv+offset,0).a;
        float2 q = lerp(uv,godRaysOrigin,.65*f);
        rays += tMask.SampleLevel(linearClamp,q,0).a*exp(-3*f);
    }
    float bloom = glowIntensity*(m*.17+halo*.012);
    float shine = raysIntensity*rays*.082*exp(-2*length((uv-godRaysOrigin)/aspect));
    return float3(1,.71,.43)*pulse*(bloom+shine);
}

float3 aces(float3 x) {
    return saturate(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14));
}

float4 PS_SceneMain(Vertex input) : SV_Target {
    float phase = TAU*uTNorm;
    float2 center = input.uv-.5;
    float2 drift = float2(.7*sin(phase)+.3*sin(2*phase+.9),
                          .54*cos(phase+.4)+.22*sin(2*phase));
    float2 pUv = .5+center/max(1.001,1.045+cameraBreatheAmp*sin(phase))+cameraSwayAmp*drift;
    float flex = strandFlex(input.uv.y);
    [branch] if (any(uPointer*depthStrength)) pUv = parallax(pUv,flex);
    float depth = tDepth.SampleLevel(linearClamp,pUv,0).r;
    float4 m = tMask.SampleLevel(linearClamp,pUv,0);

    [branch] if (uDebugView > 0) {
        float value = depth;
        if (uDebugView < 5) value = m[(int)uDebugView-1];
        float3 cold = float3(.04,.11,.38), hot = float3(1,.19,.03);
        float3 heat = lerp(cold,float3(.01,.86,.88),saturate(2*value));
        heat = lerp(heat,hot,saturate(2*value-1));
        return float4(lerp(tBase.SampleLevel(linearClamp,pUv,0).rgb,heat,.68),1);
    }

    float2 windDir = float2(cos(windAngle),sin(windAngle));
    float windT = windCycles*phase;
    float along = dot(pUv,windDir)*TAU*windFrequency;
    float wave = .7*sin(along-windT)+.3*sin(2*along-2*windT+pUv.y*7);
    float2 uv = pUv + flex*m.r*windAmplitude*wave*float2(-windDir.y,windDir.x);

    float rippleT = rippleCycles*phase;
    float2 waves = sin(float2(dot(pUv,float2(24,13))+rippleT,
                              dot(pUv,float2(-17,21))-rippleT));
    float rim = 1-smoothstep(.015,.11,fwidth(depth)+.5*fwidth(m.g));
    uv += m.g*rippleAmplitude*lerp(.18,1,rim)*float2(waves.x+.24*waves.y,waves.y-.2*waves.x);
    float breath = .5-.5*cos(phase*breathCycles);
    uv += m.b*breathAmplitude*breath*(breathAnchor-uv+float2(0,.31));

    // Filter only the driving field. A hard-painted boundary must not pull
    // neighbouring texels apart. All colour and expression reads stay full-res.
    float2 field = tMask.SampleLevel(linearClamp,pUv,4.5).rg;
    // Keep faint green spill from making an attached strand follow a pendant.
    float glass = lerp(smoothstep(.14,.42,field.g),smoothstep(.015,.32,field.g),flex);
    float hair = field.r*(1.0-glass);
    float2 curl = lerp(uSpringImpulse,uPendant,.32*smoothstep(.22,.76,pUv.y));
    curl.y += .17*curl.x*(2.0*pUv.x-1.0);
    float2 swing = uPendant;
    swing.y -= 5.0*swing.x*swing.x;
    float2 inertia = .65*hair*curl*flex + .62*glass*swing;
    inertia += .06*(depth-focusDepth)*uSpringImpulse*flex;
    float2 margin = min(input.uv,1.0-input.uv);
    // Taper only the outward component near a side. A radial fade would
    // squash a glass rim moving parallel to the top/bottom of the frame.
    float2 room = max(margin-.008,float2(0,0));
    float2 border = room*rsqrt(room*room+2.56*inertia*inertia+float2(.000016,.000016));
    border *= smoothstep(.008,.04,min(margin.x,margin.y));
    uv -= input.vFree*border*inertia*rsqrt(1.0+550.0*dot(inertia,inertia));
    float3 color = lens(uv,depth);
    float close = blinkOverride >= 0 ? blinkOverride : blinkCurve();
    float haveEyeKit = uEyeKitParams.w;
    if (haveEyeKit > 0) {
        float blink = haveBlink > 0 ? close : 0;
        if (blink > 0) {
            // Replace only the original upper lash and exposed eye behind
            // the moving lid. Keep the rest of the face stationary.
            float2 q = (uv-uEyeKitBounds.xy)/uEyeKitBounds.zw;
            float cover = max(eyeLayer(tUpperLash,q).a,eyeLayer(tSclera,q).a);
            float3 skin = expression(color,tBlink,uv,blinkBounds,1,abs(depth-blinkDepth),false);
            color = lerp(color,skin,lerp(cover*smoothstep(0,.16,blink),1,smoothstep(.62,.85,blink)));
        }
        if (blink < .85) color = eyeKit(color,uv,depth,blink);
    } else if (haveBlink > 0 && close > 0) {
        color = expression(color,tBlink,uv,blinkBounds,close,abs(depth-blinkDepth),true);
    }
    // Sync gentle closed smile cleanly with the brief blink moment; zero rubbery lip distortion during open state.
    if (haveMouth > 0 && close > 0)
        color = expression(color,tMouth,uv,mouthBounds,close,abs(depth-mouthDepth),false);

    float radius = length(center);
    float2 dispersion = center*aberration*smoothstep(.35,.71,radius);
    // Differential color shift keeps the underlying defocus and expression intact.
    float3 original = tBase.SampleLevel(linearClamp,uv,0).rgb;
    color.r += .58*(tBase.SampleLevel(linearClamp,uv+dispersion,0).r-original.r);
    color.b += .58*(tBase.SampleLevel(linearClamp,uv-dispersion,0).b-original.b);
    color = saturate(color);
    float sparkle = m.g*.045*smoothstep(.4,.9,max(color.r,color.g))*
                    pow(saturate(.5+.25*(waves.x+waves.y)),6);
    float3 linearColor = color*color + sparkle + lighting(uv,m.a,phase);
    color = sqrt(lerp(saturate(linearColor*exposure),aces(linearColor*exposure),.38));
    color *= 1-vignette*smoothstep(.23,.78,radius);
    float noise = frac(52.982*frac(dot(input.pos.xy,float2(.06711056,.00583715)))+uTNorm);
    return float4(saturate(color+(noise-.5)*grain),1);
}

float hash(uint seed) {
    seed ^= seed >> 16;
    seed *= 0x7feb352du;
    seed ^= seed >> 15;
    seed *= 0x846ca68bu;
    seed ^= seed >> 16;
    return (seed & 0xffffffu)/16777216.;
}

struct Particle {
    float4 pos : SV_Position;
    float2 local : TEXCOORD0;
    float2 opacityBlur : TEXCOORD1;
};

Particle VS_Particle(uint vertex : SV_VertexID, uint instance : SV_InstanceID) {
    Particle o;
    uint seed = 13*instance+19;
    float z = ((instance & 1) == 0 ? .15 : .65)+.30*hash(seed);
    float2 basePos = float2(hash(seed+1),hash(seed+2));
    float2 speed = particleSpeed*float2(hash(seed+3)*1.4-.7,-.58-hash(seed+4));
    float a = TAU*(hash(seed+5)+uTNorm);
    float2 flutter = particleSpeed*.032*float2(sin(a),.56*cos(a*2));
    float2 pos = frac(basePos+round(speed)*uTNorm+flutter-uPointer*z*depthStrength*2.3);
    float blur = saturate(abs(z-focusDepth)*aperture*6);
    float size = (.003+.009*hash(seed+6))*(.55+z)*(1+blur);
    float2 local = float2(vertex & 1,vertex >> 1)*2-1;
    float2 offset = local*size*float2(invSize.x/invSize.y,1);
    o.pos = float4((pos+offset)*float2(2,-2)+float2(-1,1),0,1);
    float2 edge = min(pos,1-pos);
    float visibility = smoothstep(0,.045,min(edge.x,edge.y));
    // Keep floating dust particles softly clear of the central facial features so no bright dots smudge the nose/eyes.
    float faceClear = smoothstep(.17,.34,length((pos-float2(.50,.37))*float2(1.15,.95)));
    o.opacityBlur = float2(visibility*faceClear*(.30+.12*cos(a*2))*(.5+z)/(1+blur),blur);
    o.local = mul(float2x2(cos(a),-sin(a),sin(a),cos(a)),local);
    return o;
}

float4 PS_Particle(Particle input) : SV_Target {
    float2 v = input.local;
    float blur = input.opacityBlur.y;
    float d = length(v);
    float shape = exp(-d*d*(7-4*blur));
    if (particlePreset == 2) {
        float2 heart = float2(v.x,v.y+.42*sqrt(abs(v.x))-.19);
        shape = 1-smoothstep(.46-.23*blur,.59+.16*blur,length(heart));
    } else if (particlePreset == 3) {
        float2 petal = float2((v.x+.23*v.y*v.y)*2.4,v.y);
        shape = (1-smoothstep(.55-.3*blur,.77,length(petal)))*(.72+.28*v.y);
    } else if (particlePreset == 4) {
        float2 star = abs(v);
        shape = exp(-min(star.x,star.y)*(30-18*blur)-3*d)+.55*shape;
    }
    shape *= 1-smoothstep(.82,1,d);
    return float4(particleColor,shape*input.opacityBlur.x);
}
)HLSL";
