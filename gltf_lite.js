/* Bộ đọc glTF / GLB tối giản (không cần GLTFLoader của three).
   Hỗ trợ: .glb, .gltf + .bin ngoài, base64 nhúng, mesh, vật liệu PBR cơ bản,
   texture, vertex color, xương (skin) và animation (translation/rotation/scale).
   Chưa hỗ trợ: Draco, Meshopt, morph target, KHR_texture_transform. */
import * as THREE from 'https://artifactcdn.diabrowser.engineering/ajax/libs/three.js/three.module.js';

const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

const fromDataURI = (uri) => {
  const bin = atob(uri.slice(uri.indexOf(',') + 1));
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
};
const rd = (dv, o, ct) => {
  switch (ct) {
    case 5120: return dv.getInt8(o);
    case 5121: return dv.getUint8(o);
    case 5122: return dv.getInt16(o, true);
    case 5123: return dv.getUint16(o, true);
    case 5125: return dv.getUint32(o, true);
    default: return dv.getFloat32(o, true);
  }
};

export async function parseGLTF(data, resolve = async () => null) {
  let json, bin = null;
  const isBuf = data instanceof ArrayBuffer;
  if (isBuf && data.byteLength > 12 && new DataView(data).getUint32(0, true) === 0x46546C67) {
    const dv = new DataView(data);
    const total = Math.min(dv.getUint32(8, true), data.byteLength);
    let off = 12;
    while (off + 8 <= total) {
      const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true), start = off + 8;
      if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(new Uint8Array(data, start, len)));
      else if (type === 0x004E4942 && bin === null) bin = data.slice(start, start + len);
      off = start + len;
    }
  } else {
    json = JSON.parse(isBuf ? new TextDecoder().decode(data) : data);
  }
  if (!json || !json.nodes) throw new Error('File không có dữ liệu mô hình');
  const req = json.extensionsRequired || [];
  if (req.includes('KHR_draco_mesh_compression') || req.includes('EXT_meshopt_compression'))
    throw new Error('Model nén Draco/Meshopt, chưa hỗ trợ');

  const warnings = [];
  const buffers = await Promise.all((json.buffers || []).map(async (b) => {
    if (b.uri === undefined) return bin;
    if (b.uri.startsWith('data:')) return fromDataURI(b.uri);
    const r = await resolve(decodeURIComponent(b.uri));
    if (!r) throw new Error('Thiếu file ' + b.uri);
    return r;
  }));

  /* ---------- accessor ---------- */
  function readAccessor(i) {
    const a = json.accessors[i], T = CT[a.componentType], n = NC[a.type], count = a.count;
    let arr = new T(count * n);
    if (a.bufferView !== undefined) {
      const bv = json.bufferViews[a.bufferView], buf = buffers[bv.buffer];
      const off = (bv.byteOffset || 0) + (a.byteOffset || 0), el = T.BYTES_PER_ELEMENT, stride = bv.byteStride || 0;
      if (!stride || stride === el * n) {
        arr.set(new T(buf.slice(off, off + count * n * el)));
      } else {
        const dv = new DataView(buf);
        for (let k = 0; k < count; k++) for (let c = 0; c < n; c++) arr[k * n + c] = rd(dv, off + k * stride + c * el, a.componentType);
      }
    }
    if (a.sparse) warnings.push('Accessor sparse bị bỏ qua');
    return { array: arr, itemSize: n, normalized: !!a.normalized, count, ct: a.componentType };
  }
  function toFloat(acc) {
    if (acc.array instanceof Float32Array) return acc.array;
    const out = new Float32Array(acc.array.length);
    const div = !acc.normalized ? 1 : acc.ct === 5121 ? 255 : acc.ct === 5123 ? 65535 : acc.ct === 5120 ? 127 : acc.ct === 5122 ? 32767 : 1;
    for (let i = 0; i < out.length; i++) out[i] = Math.max(-1, acc.array[i] / div);
    return out;
  }

  /* ---------- texture ---------- */
  const texCache = new Map();
  function getTex(info, srgb) {
    if (!info) return null;
    const key = info.index + (srgb ? 's' : 'l');
    if (texCache.has(key)) return texCache.get(key);
    const p = (async () => {
      const t = json.textures[info.index], img = json.images[t.source];
      let buf, mime = img.mimeType;
      if (img.bufferView !== undefined) {
        const bv = json.bufferViews[img.bufferView], o = bv.byteOffset || 0;
        buf = buffers[bv.buffer].slice(o, o + bv.byteLength);
      } else if (img.uri.startsWith('data:')) {
        mime = img.uri.slice(5, img.uri.indexOf(';')); buf = fromDataURI(img.uri);
      } else {
        buf = await resolve(decodeURIComponent(img.uri));
        if (!buf) { warnings.push('Thiếu texture ' + img.uri); return null; }
        mime = /\.jpe?g$/i.test(img.uri) ? 'image/jpeg' : /\.webp$/i.test(img.uri) ? 'image/webp' : 'image/png';
      }
      try {
        const bmp = await createImageBitmap(new Blob([buf], { type: mime || 'image/png' }));
        const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
        cv.getContext('2d').drawImage(bmp, 0, 0); if (bmp.close) bmp.close();
        const tex = new THREE.CanvasTexture(cv);
        tex.flipY = false; tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; tex.anisotropy = 4;
        const sm = t.sampler !== undefined ? json.samplers[t.sampler] : {};
        const wrap = (w) => w === 33071 ? THREE.ClampToEdgeWrapping : w === 33648 ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
        tex.wrapS = wrap(sm.wrapS); tex.wrapT = wrap(sm.wrapT); tex.needsUpdate = true;
        return tex;
      } catch (e) { warnings.push('Không giải mã được texture'); return null; }
    })();
    texCache.set(key, p);
    return p;
  }

  /* ---------- material ---------- */
  const defaultMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: .8, metalness: 0 });
  const mats = await Promise.all((json.materials || []).map(async (m) => {
    const pbr = m.pbrMetallicRoughness || {};
    const mat = new THREE.MeshStandardMaterial({ roughness: pbr.roughnessFactor ?? 1, metalness: pbr.metallicFactor ?? 1 });
    mat.name = m.name || '';
    const bc = pbr.baseColorFactor || [1, 1, 1, 1];
    mat.color.setRGB(bc[0], bc[1], bc[2], THREE.LinearSRGBColorSpace); mat.opacity = bc[3];
    const [map, em, nm, mr] = await Promise.all([getTex(pbr.baseColorTexture, true), getTex(m.emissiveTexture, true), getTex(m.normalTexture, false), getTex(pbr.metallicRoughnessTexture, false)]);
    if (map) mat.map = map;
    if (m.emissiveFactor) mat.emissive.setRGB(m.emissiveFactor[0], m.emissiveFactor[1], m.emissiveFactor[2], THREE.LinearSRGBColorSpace);
    if (em) mat.emissiveMap = em;
    if (nm) { mat.normalMap = nm; const s = m.normalTexture.scale ?? 1; mat.normalScale.set(s, s); }
    if (mr) { mat.roughnessMap = mr; mat.metalnessMap = mr; }
    if (m.doubleSided) mat.side = THREE.DoubleSide;
    if (m.alphaMode === 'BLEND') mat.transparent = true;
    else if (m.alphaMode === 'MASK') mat.alphaTest = m.alphaCutoff ?? .5;
    return mat;
  }));
  const vcCache = new Map();
  const getMat = (idx, vc) => {
    const base = idx === undefined ? defaultMat : mats[idx];
    if (!vc) return base;
    const key = idx + '|vc';
    if (!vcCache.has(key)) { const c = base.clone(); c.vertexColors = true; vcCache.set(key, c); }
    return vcCache.get(key);
  };

  /* ---------- geometry ---------- */
  let tris = 0, verts = 0;
  function primGeo(p) {
    const g = new THREE.BufferGeometry(), A = p.attributes;
    const pos = readAccessor(A.POSITION);
    g.setAttribute('position', new THREE.BufferAttribute(toFloat(pos), 3));
    if (A.NORMAL) g.setAttribute('normal', new THREE.BufferAttribute(toFloat(readAccessor(A.NORMAL)), 3));
    if (A.TEXCOORD_0) g.setAttribute('uv', new THREE.BufferAttribute(toFloat(readAccessor(A.TEXCOORD_0)), 2));
    if (A.COLOR_0) { const c = readAccessor(A.COLOR_0); g.setAttribute('color', new THREE.BufferAttribute(toFloat(c), c.itemSize)); }
    if (A.JOINTS_0 && A.WEIGHTS_0) {
      const j = readAccessor(A.JOINTS_0);
      g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(j.array), 4));
      const w = toFloat(readAccessor(A.WEIGHTS_0)).slice();
      for (let i = 0; i < w.length; i += 4) {
        const s = w[i] + w[i + 1] + w[i + 2] + w[i + 3];
        if (s > 0) { w[i] /= s; w[i + 1] /= s; w[i + 2] /= s; w[i + 3] /= s; }
      }
      g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    }
    if (p.indices !== undefined) {
      const ix = readAccessor(p.indices);
      g.setIndex(new THREE.BufferAttribute(ix.array instanceof Uint8Array ? Uint16Array.from(ix.array) : ix.array, 1));
      tris += ix.count / 3;
    } else tris += pos.count / 3;
    verts += pos.count;
    if (!A.NORMAL) g.computeVertexNormals();
    return g;
  }

  /* ---------- nodes ---------- */
  const jointSet = new Set();
  (json.skins || []).forEach((s) => s.joints.forEach((j) => jointSet.add(j)));
  const tmpM = new THREE.Matrix4();
  const nodeObjs = json.nodes.map((n, i) => {
    const o = jointSet.has(i) ? new THREE.Bone() : new THREE.Object3D();
    o.name = n.name || ('node_' + i);
    if (n.matrix) { tmpM.fromArray(n.matrix); tmpM.decompose(o.position, o.quaternion, o.scale); }
    else {
      if (n.translation) o.position.fromArray(n.translation);
      if (n.rotation) o.quaternion.fromArray(n.rotation);
      if (n.scale) o.scale.fromArray(n.scale);
    }
    return o;
  });
  const childSet = new Set();
  json.nodes.forEach((n, i) => (n.children || []).forEach((c) => { nodeObjs[i].add(nodeObjs[c]); childSet.add(c); }));

  const skinnedList = [];
  json.nodes.forEach((n, i) => {
    if (n.mesh === undefined) return;
    const md = json.meshes[n.mesh];
    (md.primitives || []).forEach((p, pi) => {
      if (p.mode !== undefined && p.mode !== 4) { warnings.push('Primitive không phải tam giác bị bỏ qua'); return; }
      const geo = primGeo(p), mat = getMat(p.material, !!p.attributes.COLOR_0);
      let mesh;
      if (n.skin !== undefined && p.attributes.JOINTS_0) { mesh = new THREE.SkinnedMesh(geo, mat); skinnedList.push({ mesh, skin: n.skin }); mesh.frustumCulled = false; }
      else mesh = new THREE.Mesh(geo, mat);
      mesh.name = (md.name || 'mesh') + '_' + pi;
      mesh.castShadow = true; mesh.receiveShadow = true;
      nodeObjs[i].add(mesh);
    });
  });

  const sceneDef = (json.scenes || [])[json.scene ?? 0];
  const rootIdx = (sceneDef && sceneDef.nodes) || json.nodes.map((_, i) => i).filter((i) => !childSet.has(i));
  const root = new THREE.Group(); root.name = 'root';
  rootIdx.forEach((i) => root.add(nodeObjs[i]));
  root.updateMatrixWorld(true);

  const skelCache = new Map();
  skinnedList.forEach(({ mesh, skin }) => {
    if (!skelCache.has(skin)) {
      const sd = json.skins[skin], bones = sd.joints.map((j) => nodeObjs[j]);
      let inv;
      if (sd.inverseBindMatrices !== undefined) {
        const m = readAccessor(sd.inverseBindMatrices).array;
        inv = bones.map((_, k) => new THREE.Matrix4().fromArray(m, k * 16));
      } else inv = bones.map((b) => new THREE.Matrix4().copy(b.matrixWorld).invert());
      skelCache.set(skin, new THREE.Skeleton(bones, inv));
    }
    mesh.bind(skelCache.get(skin), mesh.matrixWorld);
  });

  /* ---------- animation ---------- */
  const clips = (json.animations || []).map((an, ai) => {
    const tracks = [];
    an.channels.forEach((ch) => {
      const s = an.samplers[ch.sampler], path = ch.target.path;
      if (ch.target.node === undefined || path === 'weights') return;
      const times = toFloat(readAccessor(s.input));
      let vals = toFloat(readAccessor(s.output));
      const comps = path === 'rotation' ? 4 : 3, interp = s.interpolation || 'LINEAR';
      if (interp === 'CUBICSPLINE') {
        const v2 = new Float32Array(times.length * comps);
        for (let k = 0; k < times.length; k++) for (let c = 0; c < comps; c++) v2[k * comps + c] = vals[(k * 3 + 1) * comps + c];
        vals = v2;
      }
      const target = nodeObjs[ch.target.node].uuid;
      const prop = path === 'translation' ? 'position' : path === 'rotation' ? 'quaternion' : 'scale';
      const Track = path === 'rotation' ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack;
      tracks.push(new Track(target + '.' + prop, times, vals, interp === 'STEP' ? THREE.InterpolateDiscrete : THREE.InterpolateLinear));
    });
    return new THREE.AnimationClip(an.name || ('Anim ' + (ai + 1)), -1, tracks);
  });

  return { scene: root, animations: clips, stats: { tris: Math.round(tris), verts, bones: jointSet.size, meshes: skinnedList.length }, warnings };
}

/* Chuẩn hoá kích thước: cao/rộng lớn nhất = size, chân chạm y=0, căn giữa x/z. */
export function fitToUnit(root, size = 2.4) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const holder = new THREE.Group();
  if (box.isEmpty()) { holder.add(root); return holder; }
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const k = size / (Math.max(s.x, s.y, s.z) || 1);
  root.position.set(-c.x, -box.min.y, -c.z);
  holder.add(root);
  holder.scale.setScalar(k);
  holder.userData.height = s.y * k;
  return holder;
}
