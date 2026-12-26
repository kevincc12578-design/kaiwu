async ({master, poses, parts}) => {
  const xml = s => new DOMParser().parseFromString(s, "image/svg+xml").documentElement;
  const base = xml(master), sheet = xml(poses);
  const scale = 4, w = 360 * scale, h = 400 * scale;
  const canvas = (width, height) => {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    return c.getContext("2d", {willReadFrequently:true});
  };
  const render = async (groups, factor) => {
    const svg = base.cloneNode(false);
    svg.setAttribute("width", 360 * factor);
    svg.setAttribute("height", 400 * factor);
    for (const g of groups) svg.append(g.cloneNode(true));
    const img = new Image();
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    await img.decode();
    const ctx = canvas(img.width, img.height);
    ctx.drawImage(img, 0, 0);
    return ctx;
  };
  // Continue the original contours under the chin, vest, bangs and collar.
  // All paths stay in their group's local coordinates, including mirrored sleeves.
  const patches = {
    neck: ["M148 219H212", "M148 219V201Q180 191 212 201V219"],
    arm: ["M230 400Q209 316 252 304", "M203 400Q190 333 220 311Q233 303 252 304"],
    lock: ["L6 101Z", "L6 101L-6 87L-9 112Z"],
    torso: ["L136 288H224", "L136 288L155 278H205L224 288"]
  };
  function extend(group, id, fullIris=false) {
    const copy = group.cloneNode(true);
    const patch = patches[id.replace(/[LR]$/, "")];
    if (patch) {
      const p = copy.querySelector("path"), d = p.getAttribute("d");
      if (!d.includes(patch[0])) throw Error(id + " changed outline");
      p.setAttribute("d", d.replace(...patch));
    }
    if (fullIris && id.startsWith("iris")) copy.querySelector("g").removeAttribute("clip-path");
    return copy;
  }
  const read = ctx => ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data;
  function bytes(data) {
    let s = "";
    for (let i=0;i<data.length;i+=16384) s += String.fromCharCode(...data.subarray(i,i+16384));
    return btoa(s);
  }
  const layers = [], reveal = canvas(1080,400);
  for (const [i,{id}] of parts.entries()) {
    const group = base.children[i];
    if (group.id !== "base-"+id) throw Error(id);
    const ctx = await render([extend(group,id,true)],scale);
    const rgba = read(ctx);
    let l=w,t=h,r=0,b=0;
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) if (rgba[(y*w+x)*4+3]) {
      l=Math.min(x,l); t=Math.min(y,t); r=Math.max(x+1,r); b=Math.max(y+1,b);
    }
    if (r<=l || b<=t) throw Error("empty "+id);
    if ((r-l)*(b-t)%2) r++; // even raw channel lengths for independent decoders
    layers.push({id,box:[l,t,r,b],data:bytes(ctx.getImageData(l,t,r-l,b-t).data)});
    ["face earL earR neck", "backHair lockL lockR", "armL armR torso neck"].forEach((list,j)=>{
      if (list.split(" ").includes(id)) reveal.drawImage(ctx.canvas,j*360,0,360,400);
    });
  }
  const merged = await render(parts.map(({id},i)=>extend(base.children[i],id)),scale);
  const board = canvas(1080,1600), checks = [];
  for (let row=0;row<4;row++) for (let col=0;col<3;col++) {
    const key = "p"+row+col;
    const groups = parts.map(({id})=>sheet.querySelector("#"+key+"-"+id));
    const hidden = groups.filter(g=>!g.childElementCount).map(g=>g.id.slice(4));
    const ref = read(await render(groups,2));
    const view = await render(groups.map((g,i)=>extend(g,parts[i].id)),2);
    const actual = read(view);
    let changed=0, holes=0;
    let minX=720, minY=800, maxX=0, maxY=0;
    for (let i=0;i<ref.length;i+=4) {
      if (ref[i+3]===255 && actual[i+3]<255) holes++;
      if ([0,1,2,3].some(k=>Math.abs(ref[i+k]-actual[i+k])>16)) {
        changed++;
        const x=i/4%720, y=Math.floor(i/2880);
        minX=Math.min(minX,x);
        minY=Math.min(minY,y);
        maxX=Math.max(maxX,x);
        maxY=Math.max(maxY,y);
      }
    }
    checks.push({key,hidden,changed,holes,minX,minY,maxX,maxY});
    board.drawImage(view.canvas,col*360,row*400,360,400);
  }
  return {layers,merged:bytes(read(merged)),checks,
          board:board.canvas.toDataURL().split(",")[1], reveal:reveal.canvas.toDataURL().split(",")[1]};
}
