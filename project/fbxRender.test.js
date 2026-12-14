// Load after objects.js and render.js, then call these test functions.
function runFBXMeshTests() {
  const group = {
    vertices: new Float64Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]),
    polygonvertexindex: new Int32Array([0, 1, 2, -4])
  };
  const model = {
    name: "test",
    properties70: [
      ["Lcl Scaling", "", "", "", 2, 3, 4],
      ["Lcl Rotation", "", "", "", 0, 0, 90],
      ["Lcl Translation", "", "", "", 10, 20, 30]
    ]
  };
  const mesh = new FBX_3D_mesh(group, model, 0.01);
  const expected = [[0.1, 0.2, 0.3, 1], [0.1, 0.22, 0.3, 1]];
  if (mesh.vertex.length !== 4 || expected.some((point, i) =>
    point.some((value, j) => Math.abs(mesh.vertex[i][j] - value) > 1e-8))) {
    throw new Error("FBX vertices must preserve XYZ triples and apply model transforms.");
  }
  if (JSON.stringify(mesh.faces) !== JSON.stringify([[0, 1, 2], [2, 3, 0]])) {
    throw new Error("FBX quads must triangulate using decoded indices.");
  }
  let failed = false;
  try {
    new FBX_3D_mesh({ ...group, polygonvertexindex: new Int32Array([0, 1, 2]) }, model);
  } catch (error) {
    failed = error.message.includes("final vertex marker");
  }
  if (!failed) throw new Error("Unterminated FBX polygons must fail.");
  return { passed: true };
}

function runFBXMeshColorTests() {
  const rgba = new Float64Array([1, 0, 0, 1, 0, 1, 0, 0.5]);
  const group = {
    vertices: new Float64Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]),
    polygonvertexindex: new Int32Array([0, 1, -3, 0, 2, -4]),
    layerelementcolor: [{
      mapping: "ByPolygonVertex",
      reference: "IndexToDirect",
      colors: rgba,
      colorIndex: new Int32Array([0, 0, 0, 1, 1, 1])
    }]
  };
  const model = { name: "test", properties70: [] };
  const mesh = new FBX_3D_mesh(group, model);
  if (mesh.vertex.length !== 6 || JSON.stringify(mesh.vertex[0]) !== JSON.stringify(mesh.vertex[3]) ||
      JSON.stringify(mesh.colors[0]) !== "[1,0,0,1]" ||
      JSON.stringify(mesh.colors[3]) !== "[0,1,0,0.5]" ||
      JSON.stringify(mesh.faces) !== "[[0,1,2],[3,4,5]]") {
    throw new Error("Polygon-corner colors must split shared vertices and preserve RGBA.");
  }
  const direct = new FBX_3D_mesh({
    ...group,
    layerelementcolor: [{ mapping: "ByVertice", reference: "Direct", colors: new Float64Array([
      1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 1, 1, 1
    ]) }]
  }, model);
  if (JSON.stringify(direct.colors[1]) !== "[0,1,0,1]" ||
      JSON.stringify(direct.colors[4]) !== "[0,0,1,1]") {
    throw new Error("Direct control-point colors must follow vertex indices.");
  }
  const noColors = new FBX_3D_mesh({ ...group, layerelementcolor: [] }, model);
  if (JSON.stringify(noColors.colors[0]) !== "[0.8,0.8,0.8,1]") {
    throw new Error("Geometry without colors must use neutral gray.");
  }
  let failed = false;
  try {
    new FBX_3D_mesh({
      ...group,
      layerelementcolor: [{ ...group.layerelementcolor[0], colorIndex: new Int32Array([9]) }]
    }, model);
  } catch (error) {
    failed = error.message.includes("Invalid FBX color index");
  }
  if (!failed) throw new Error("Invalid FBX color indices must fail.");
  return { passed: true };
}

function runFBXMaterialColorTests() {
  const group = {
    vertices: new Float64Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]),
    polygonvertexindex: new Int32Array([0, 1, -3, 0, 2, -4]),
    layerelementmaterial: [{ mapping: "ByPolygon", reference: "IndexToDirect", materials: new Int32Array([1, 0]) }],
    layerelementcolor: [{ mapping: "AllSame", reference: "Direct", colors: new Float64Array([1, 1, 1, 1]) }]
  };
  const model = { name: "test", properties70: [], materials: [
    { name: "red", properties70: [["DiffuseColor", "", "", "", 1, 0, 0]] },
    { name: "green", properties70: [["DiffuseColor", "", "", "", 0, 1, 0], ["DiffuseFactor", "", "", "", 0.5]] }
  ] };
  const mesh = new FBX_3D_mesh(group, model);
  if (JSON.stringify(mesh.colors[0]) !== "[0,0.5,0,1]" ||
      JSON.stringify(mesh.colors[3]) !== "[1,0,0,1]" ||
      JSON.stringify(mesh.vertex[0]) !== JSON.stringify(mesh.vertex[3])) {
    throw new Error("Per-polygon materials must override vertex colors and split shared vertices.");
  }
  const allSame = new FBX_3D_mesh({
    ...group,
    layerelementmaterial: [{ mapping: "AllSame", reference: "IndexToDirect", materials: new Int32Array([0]) }]
  }, model);
  if (JSON.stringify(allSame.colors[3]) !== "[1,0,0,1]") {
    throw new Error("AllSame material mapping must apply to every polygon.");
  }
  let failed = false;
  try {
    new FBX_3D_mesh({ ...group, layerelementmaterial: [
      { mapping: "ByPolygon", reference: "IndexToDirect", materials: new Int32Array([9]) }
    ] }, model);
  } catch (error) {
    failed = error.message.includes("Invalid FBX material index");
  }
  if (!failed) throw new Error("Invalid FBX material assignments must fail.");
  return { passed: true };
}

function runFBXRenderUniformTest() {
  const cameraMvp = new Float32Array(16).fill(2);
  const buffer = {};
  const writes = [];
  const pass = { end() {} };
  const device = {
    createTexture: () => ({ width: 512, height: 512, createView: () => ({}) }),
    createCommandEncoder: () => ({ beginRenderPass: () => pass, finish: () => ({}) }),
    queue: { writeBuffer: (...args) => writes.push(args), submit() {} }
  };
  const context = { canvas: { width: 512, height: 512 }, getCurrentTexture: () => ({ createView: () => ({}) }) };
  const drawable = {
    getTextureBindGroup: () => ({ getBuffer: () => buffer }),
    drawTo() {
      if (writes.length !== 1) throw new Error("Camera matrix must be uploaded before drawing.");
    }
  };
  const previousRender = __RENDER__;
  const previousDepth = __depthTexture__;
  __RENDER__ = false;
  __depthTexture__ = undefined;
  try {
    __render(device, context, {}, 0, [drawable], { Get: () => cameraMvp });
  } finally {
    __RENDER__ = previousRender;
    __depthTexture__ = previousDepth;
  }
  if (writes[0][0] !== buffer || writes[0][1] !== 0 || writes[0][2] !== cameraMvp) {
    throw new Error("The drawable's uniform buffer must receive the camera matrix.");
  }
  return { passed: true };
}
