// AI made test scripts
// Load on project/index.html after fbxLoader.test.js, then call these test functions.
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

function runFBXMeshUVTests() {
  const group = {
    vertices: new Float64Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]),
    polygonvertexindex: new Int32Array([0, 1, -3, 0, 2, -4]),
    layerelementmaterial: [{ mapping: "ByPolygon", reference: "IndexToDirect", materials: new Int32Array([0, 1]) }],
    layerelementuv: [
      { name: "UVTex", mapping: "ByControlPoint", reference: "Direct", uv: new Float64Array([0, 0, 1, 0, 0, 1, 1, 1]) },
      { name: "bake", mapping: "ByPolygonVertex", reference: "IndexToDirect",
        uv: new Float64Array([0.1, 0.2, 0.3, 0.4]), uvIndex: new Int32Array([0, 1, 0, 1, 1, -1]) }
    ]
  };
  const textured = { name: "textured", properties70: [], diffuseTexture: { id: 1n, uvSet: "bake" } };
  const plain = { name: "plain", properties70: [["DiffuseColor", "", "", "", 1, 0, 0]] };
  const model = { name: "test", properties70: [], materials: [textured, plain] };
  const mesh = new FBX_3D_mesh(group, model);
  if (JSON.stringify(mesh.texcoords) !== "[[0.1,0.2],[0.3,0.4],[0.1,0.2],[0,0],[0,1],[1,1]]") {
    throw new Error("Corners must use the texture's UV set, and fall back to the first layer.");
  }
  if (mesh.faceTextures.length !== 2 || mesh.faceTextures[0] !== textured || mesh.faceTextures[1] !== null) {
    throw new Error("Only faces of materials with a diffuse texture may be textured.");
  }
  const noUV = new FBX_3D_mesh({ ...group, layerelementuv: [] }, model);
  if (noUV.faceTextures[0] !== null || JSON.stringify(noUV.texcoords[0]) !== "[0,0]") {
    throw new Error("Textures need a UV layer to be applied.");
  }
  let failed = false;
  try {
    new FBX_3D_mesh({ ...group, layerelementuv: [{ ...group.layerelementuv[1], uvIndex: new Int32Array([9]) }] }, model);
  } catch (error) {
    failed = error.message.includes("Invalid FBX UV index");
  }
  if (!failed) throw new Error("Invalid FBX UV indices must fail.");
  return { passed: true };
}

async function runFBXOverlayTextureTests() {
  const png = async (width, colors) => {
    const canvas = new OffscreenCanvas(width, 1);
    const context = canvas.getContext("2d");
    colors.forEach((color, x) => { context.fillStyle = color; context.fillRect(x, 0, 1, 1); });
    return new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer());
  };
  const skin = { id: 10n, name: "skin", content: await png(2, ["#ff0000", "#0000ff"]) };
  const mask = { id: 11n, name: "mask", content: await png(1, ["#000000"]) };
  const material = (id, extra) => ({ id, name: `m${id}`, properties: { revision: 0 }, properties70: [], diffuseTexture: skin, ...extra });
  const model = (id, vertices, uv, mat) => ({
    id, name: `model${id}`, parent: null, properties: { revision: 0 }, properties70: [], materials: [mat],
    skins: [], isBone: false, unitScale: 1, isVisible: () => true,
    getWorldMatrix: () => mat4(),
    geometries: [{
      vertices: new Float64Array(vertices), polygonIndices: new Int32Array([0, 1, -3]), skins: [],
      materialLayers: [{ mapping: "AllSame", reference: "IndexToDirect", materials: new Int32Array([0]) }],
      uvLayers: [{ name: "UVTex", mapping: "ByControlPoint", reference: "Direct", uv: new Float64Array(uv) }]
    }]
  });
  // The body maps the red texel at x = 0 and the blue texel at x = 1; the fur card tiles past u = 1.
  const body = model(1n, [0, 0, 0, 1, 0, 0, 1, 1, 0], [0.25, 0.5, 0.75, 0.5, 0.75, 0.5], material(2n));
  const fur = model(3n, [1, 0, 0.1, 1.1, 0, 0.1, 1, 0.2, 0.1], [0, 0, 2, 0, 0, 1], material(4n, { transparencyTexture: mask }));
  const device = {
    createBuffer: descriptor => ({ size: descriptor.size, destroy() {} }),
    createTexture: () => ({ createView: () => ({}), destroy() {} }),
    createSampler: () => ({}), createBindGroup: () => ({}),
    createShaderModule: () => ({}), createRenderPipeline: () => ({ getBindGroupLayout: () => ({}) }),
    createCommandEncoder: () => ({ finish: () => ({}) }),
    queue: { writeTexture() {}, writeBuffer() {}, copyExternalImageToTexture() {}, submit() {} }
  };
  const pass = { setPipeline() {}, setBindGroup() {}, setVertexBuffer() {}, draw() {} };
  const previousTexture = DefaultTextureGroup;
  DefaultTextureGroup = undefined;
  const warn = console.warn;
  console.warn = () => {};
  try {
    const drawable = new FBX_3D(device, { getBindGroupLayout: () => ({}) }, { getModels: () => [body, fur] });
    const blue = color => color[0] < 0.1 && color[1] < 0.1 && color[2] > 0.9;
    for (let i = 0; i < 50 && !drawable.colors.slice(3).every(blue); i++) {
      await new Promise(resolve => setTimeout(resolve, 20));
      drawable.drawTo(pass, {});
    }
    if (!drawable.colors.slice(3).every(blue)) {
      throw new Error("Tiling masked cards must take the diffuse color of the nearest surface using that image.");
    }
    drawable.destroy();
  } finally {
    console.warn = warn;
    DefaultTextureGroup = previousTexture;
  }
  return { passed: true };
}

function runFBXModelRenderTests() {
  const fbx = createFBXModelFixture();
  const models = fbx.getModels();
  const root = models.find(model => model.name === "root");
  const mesh = root.find("mesh");
  const writes = [];
  const device = {
    createBuffer: descriptor => ({ size: descriptor.size, destroy() {} }),
    createTexture: () => ({ createView: () => ({}) }),
    createSampler: () => ({}), createBindGroup: () => ({}),
    queue: { writeTexture() {}, writeBuffer: (...args) => writes.push(args) }
  };
  const pipeline = { getBindGroupLayout: () => ({}) };
  const pass = {
    setPipeline() {}, setBindGroup() {}, setVertexBuffer() {},
    draw(count) { this.count = count; }
  };
  const previousTexture = DefaultTextureGroup;
  DefaultTextureGroup = undefined;
  try {
    const drawable = new FBX_3D(device, pipeline, fbx);
    if (drawable.models !== models) throw new Error("Renderer must use the shared model controls.");
    drawable.drawTo(pass, pipeline);
    const vertex = drawable.vertexes;
    drawable.drawTo(pass, pipeline);
    if (drawable.vertexes !== vertex || writes.length !== 3) {
      throw new Error("Unchanged models must not rebuild or upload geometry.");
    }
    root.transform.setTranslation(20, 0, 0);
    mesh.materials[0].setDiffuseColor(1, 0, 0);
    drawable.drawTo(pass, pipeline);
    if (Math.abs(drawable.vertexes[0][0] - 0.2) > 1e-8 ||
        JSON.stringify(drawable.colors[0]) !== "[1,0,0,1]" ||
        writes.length !== 6) {
      throw new Error("Transform and material edits must reach vertex/color buffers.");
    }
    root.setVisible(false);
    drawable.drawTo(pass, pipeline);
    if (pass.count !== 0 || drawable.faces.length !== 0) {
      throw new Error("Hidden model hierarchies must not be drawn.");
    }
    root.setVisible(true);
    mesh.setParent(null);
    drawable.drawTo(pass, pipeline);
    if (pass.count !== 3 || Math.abs(drawable.vertexes[0][0]) > 1e-8) {
      throw new Error("Visibility and reparenting edits must update rendering.");
    }
    const rest = drawable.vertexes;
    const bone = root.find("bone");
    const skin = mesh.skins[0];
    skin.clusters.push({ ...skin.clusters[0], bone: root, weights: new Float64Array([3]) });
    bone.transform.setTranslation(4, 0, 0).setRotation(0, 0, 90);
    drawable.drawTo(pass, pipeline);
    // Point 0 rotates around the bone's parent at (20, 0), with one quarter influence.
    if (Math.abs(drawable.vertexes[0][0] - 0.01) > 1e-8 ||
        Math.abs(drawable.vertexes[0][1] - 0.1) > 1e-8 ||
        !equal(drawable.vertexes[1], rest[1]) || !equal(drawable.vertexes[2], rest[2])) {
      throw new Error("Bone edits must blend weighted control points without moving unweighted ones.");
    }
  } finally {
    DefaultTextureGroup = previousTexture;
  }
  return { passed: true };
}

function runFBXBoneSliderTests() {
  const fbx = createFBXModelFixture();
  const bone = fbx.getModels().find(model => model.isBone);
  bone.transform.setTranslation(-3.25, 4, 1).setRotation(120, -30, 45);
  const settings = document.getElementById("settings");
  const last = settings?.lastChild;
  try {
    const controller = new BoneControll(bone);
    if (controller.element.querySelector("h3").textContent !== bone.name ||
        !equal(Array.from(controller.element.querySelectorAll(".bone-sliders label"), label => label.textContent),
          ["T x", "T y", "T z", "R x", "R y", "R z"])) {
      throw new Error("Each bone slot must have a name header and compact translation/rotation labels.");
    }
    const drop = new DropDown(["bind", "custom"], "bind");
    const customOption = drop.input.options[1];
    customOption.disabled = true;
    const sliders = [...controller.translation, ...controller.rotationSliders];
    if (!equal(sliders.map(slider => slider.Get()), [-3.25, 4, 1, 120, -30, 45])) {
      throw new Error("Bone sliders must start at the actual local transform without clamping.");
    }
    const cubeBefore = controller.rotation.toDataURL();
    const values = [-3.5, 4.125, 0.75, 100, -20, 35];
    sliders.forEach((slider, axis) => {
      slider.input.value = values[axis];
      slider.input.dispatchEvent(new Event("input"));
    });
    boneUpdate([controller], drop, fbx);
    const { translation, rotation } = fbx.getBoneTransforms()[0];
    if (!equal([...translation, ...rotation], values) || controller.rotation.toDataURL() === cubeBefore) {
      throw new Error("Bone sliders must edit the live transform and redraw the trackball.");
    }
    const revision = bone.properties.revision;
    boneUpdate([controller], drop, fbx);
    if (bone.properties.revision !== revision) throw new Error("Idle sliders must not dirty geometry.");
    if (drop.input.value !== "custom" || customOption.disabled) {
      throw new Error("Editing a slider must select and enable the custom pose.");
    }
    const choose = value => {
      drop.input.value = value;
      drop.input.dispatchEvent(new Event("change"));
      boneUpdate([controller], drop, fbx);
    };
    choose("bind");
    const x = controller.translation[0].input;
    if (!equal([Number(x.min), Number(x.max), Number(x.value)], [-10, 2, -10])) {
      throw new Error("Selecting a pose must move the slider within a stable range, not re-centre it.");
    }
    if (equal(controller.translation.map(slider => slider.Get()), values.slice(0, 3))) {
      throw new Error("Selecting a pose must replace the custom transform.");
    }
    choose("custom");
    const restored = fbx.getBoneTransforms()[0];
    if (!equal([...restored.translation, ...restored.rotation], values) ||
        !equal(sliders.map(slider => slider.Get()), values)) {
      throw new Error("Selecting custom must restore the last slider-edited pose.");
    }
  } finally {
    if (settings) {
      while (settings.lastChild !== last) settings.lastChild.remove();
    } else {
      document.getElementById("settings")?.remove();
    }
  }
  return { passed: true };
}

function runFBXBoneTrackballTests() {
  const fbx = createFBXModelFixture();
  const bone = fbx.getModels().find(model => model.isBone);
  const settings = document.getElementById("settings");
  const last = settings?.lastChild;
  try {
    for (let order = 0; order < 6; order++) {
      bone.properties.set("RotationOrder", order);
      bone.transform.setRotation(30, -40, 50);
      const matrix = bone.transform.getLocalRotationMatrix();
      bone.transform.setLocalRotationMatrix(matrix);
      const result = bone.transform.getLocalRotationMatrix();
      if (matrix.some((row, i) => row.some((value, j) => Math.abs(value - result[i][j]) > 1e-6))) {
        throw new Error(`Local rotation matrix must round-trip in rotation order ${order}.`);
      }
    }
    bone.properties.set("RotationOrder", 0);
    bone.transform.setRotation(0, 0, 0);
    const controller = new BoneControll(bone);
    const drop = new DropDown(["Original", "custom"], "Original");
    drop.input.options[1].disabled = true;
    savedPoses.set(fbx, { Original: snapshotBones(fbx) });
    controller.rotation.addEventListener("input", () => boneUpdate([controller], drop, fbx));
    controller.rotation.setPointerCapture = () => {};
    const rect = controller.rotation.getBoundingClientRect();
    const pointer = (type, x, y) => controller.rotation.dispatchEvent(new PointerEvent(type, {
      pointerId: 1, button: 0, clientX: rect.left + x, clientY: rect.top + y
    }));
    pointer("pointerdown", 64, 64);
    pointer("pointermove", 95, 64);
    pointer("pointerup", 95, 64);
    const edited = bone.transform.rotation.slice();
    if (controller.rotationSliders.some((slider, axis) => Math.abs(slider.Get() - edited[axis]) > 1e-8)) {
      throw new Error("Trackball edits must immediately update rotation sliders.");
    }
    if (Math.abs(edited[1]) < 1 || drop.input.value !== "custom" || drop.input.options[1].disabled) {
      throw new Error("Dragging the cube must rotate the bone and save a custom pose.");
    }
    drop.input.value = "Original";
    drop.input.dispatchEvent(new Event("change"));
    boneUpdate([controller], drop, fbx);
    if (!equal(bone.transform.rotation, [0, 0, 0])) throw new Error("Original pose must restore rotation.");
    drop.input.value = "custom";
    drop.input.dispatchEvent(new Event("change"));
    boneUpdate([controller], drop, fbx);
    if (!equal(bone.transform.rotation, edited)) throw new Error("Custom pose must restore trackball rotation.");
    const revision = bone.properties.revision;
    pointer("pointerdown", 64, 64);
    pointer("pointerup", 64, 64);
    if (bone.properties.revision !== revision) throw new Error("A click without movement must not edit the bone.");
    bone.transform.setRotation(120, 110, 30);
    controller.setSliders();
    const before = bone.transform.rotation.slice();
    pointer("pointerdown", 64, 64);
    pointer("pointermove", 65, 64);
    pointer("pointerup", 65, 64);
    if (bone.transform.rotation.some((value, axis) => Math.abs(value - before[axis]) > 15)) {
      throw new Error("A small drag must not jump to a distant equivalent Euler representation.");
    }
    bone.transform.setRotation(0, 0, 0);
    controller.limits.rotation[1] = { min: -5, max: 5 };
    pointer("pointerdown", 64, 64);
    pointer("pointermove", 120, 64);
    pointer("pointerup", 120, 64);
    if (Math.abs(bone.transform.rotation[1]) > 5.00001 || Math.abs(bone.transform.rotation[1]) < 4.9) {
      throw new Error("Trackball rotation must respect enabled FBX rotation limits.");
    }
    const context = controller.rotation.getContext("2d");
    const fillText = context.fillText;
    const labels = new Set();
    context.fillText = text => labels.add(text);
    for (const [angle, axis] of [[0, [0, 1, 0]], [180, [0, 1, 0]], [90, [0, 1, 0]],
      [-90, [0, 1, 0]], [90, [1, 0, 0]], [-90, [1, 0, 0]]]) {
      drawRotationCube(controller.rotation, rotate(angle, axis));
    }
    context.fillText = fillText;
    if (!["Front", "Back", "Left", "Right", "Top", "Bottom"].every(label => labels.has(label))) {
      throw new Error("The cube must display all six labeled faces.");
    }
  } finally {
    if (settings) {
      while (settings.lastChild !== last) settings.lastChild.remove();
    } else {
      document.getElementById("settings")?.remove();
    }
  }
  return { passed: true };
}

function runFBXBoneLimitTests() {
  const entries = [
    ["RotationActive", 1], ["RotationMin", -30, -40, -50], ["RotationMax", 30, 40, 50],
    ["RotationMinX", 1], ["RotationMaxX", 1], ["TranslationActive", 1],
    ["TranslationMin", -2, -3, -4], ["TranslationMinY", 1]
  ];
  const props = values => values.map(value => new FBX_propertyPrimitive("test", value));
  const template = { properties: props(["FbxNode"]), nodes: {
    Properties70: [{ nodes: { P: entries.map(([name, ...values]) => ({
      properties: props([name, "", "", "", ...values]), nodes: {}
    })) } }]
  } };
  const defaults = new FBX_properties(unfold("Properties70", template));
  const unlimited = new FBX_model(1n, "unlimited", "LimbNode", [
    ["RotationActive", "", "", "", 0], ["TranslationActive", "", "", "", 0]
  ]);
  const limited = new FBX_model(2n, "limited", "LimbNode", [
    ["RotationMax", "", "", "", 45, 40, 50]
  ]);
  limited.transform.setTranslation(0, 0, 7).setRotation(90, 0, 0);
  const settings = document.getElementById("settings");
  const last = settings?.lastChild;
  try {
    const controller = new BoneControll(limited, getBoneLimits(limited, defaults));
    const range = slider => [Number(slider.input.min), Number(slider.input.max), slider.Get()];
    if (!equal(range(controller.translation[1]), [-3, 7, 0]) ||
        !equal(range(controller.translation[2]), [0, 14, 7]) ||
        !equal(range(controller.rotationSliders[0]), [-30, 90, 90])) {
      throw new Error("Slider limits must use active FBX bounds, defaults, and preserve out-of-range poses.");
    }
    limited.transform.setTranslation(0, -10, 7);
    controller.setSliders();
    if (!equal(range(controller.translation[1]), [-10, 7, -10])) {
      throw new Error("A one-sided limit must keep its starting fallback and stay reachable outside it.");
    }
    const fbx = {
      nodes: { Definitions: { nodes: { ObjectType: [{
        properties: props(["Model"]), nodes: { PropertyTemplate: [template] }
      }] } } },
      getModels: () => [unlimited, limited], getAnimations: () => []
    };
    const start = document.getElementById("settings").lastChild;
    createModelControls(fbx, { restPoses: [], bindPoses: [] });
    const headers = [];
    for (let item = start.nextSibling; item; item = item.nextSibling) {
      headers.push(...Array.from(item.querySelectorAll(".bone-controls h3"), header => header.textContent));
    }
    if (!document.getElementById("settings").querySelector("select:last-of-type").disabled) {
      throw new Error("The animation selector must be disabled when the model has no clips.");
    }
    if (!equal(headers, ["unlimited", "limited"])) {
      throw new Error("Bones with equal descendant counts must retain their original order regardless of limits.");
    }
    const unbounded = new BoneControll(unlimited, getBoneLimits(unlimited, defaults));
    if (!equal(range(unbounded.translation[0]), [-1, 1, 0])) {
      throw new Error("Inactive limits must allow movement of at least one unit.");
    }
    limited.properties.set("RotationMin", [50, -40, -50]);
    let failed = false;
    try { getBoneLimits(limited, defaults); } catch (error) { failed = error.message.includes("limits"); }
    if (!failed) throw new Error("Contradictory active bounds must be rejected.");
  } finally {
    if (settings) {
      while (settings.lastChild !== last) settings.lastChild.remove();
    } else {
      document.getElementById("settings")?.remove();
    }
  }
  return { passed: true };
}

function runFBXBoneHierarchyTests() {
  const root = new FBX_model(1n, "root", "LimbNode");
  const otherRoot = new FBX_model(2n, "other root", "LimbNode");
  const child = new FBX_model(3n, "child", "LimbNode").setParent(root);
  const otherChild = new FBX_model(4n, "other child", "LimbNode").setParent(otherRoot);
  const intermediate = new FBX_model(5n, "intermediate", "Null").setParent(child);
  const grandchild = new FBX_model(6n, "grandchild", "LimbNode", [
    ["RotationActive", "", "", "", 1], ["RotationMinX", "", "", "", 1],
    ["RotationMin", "", "", "", -10, 0, 0]
  ]).setParent(intermediate);
  const fbx = {
    nodes: {},
    getModels: () => [grandchild, otherChild, otherRoot, child, root, intermediate],
    getAnimations: () => []
  };
  const settings = document.getElementById("settings");
  const last = settings?.lastChild;
  try {
    createModelControls(fbx, { restPoses: [], bindPoses: [] });
    const headers = [];
    for (let item = last ? last.nextSibling : document.getElementById("settings").firstChild;
      item; item = item.nextSibling) {
      headers.push(...Array.from(item.querySelectorAll(".bone-controls h3"), header => header.textContent));
    }
    if (!equal(headers, ["root", "other root", "child", "grandchild", "other child"])) {
      throw new Error("Bone controls must sort by all descendant bones, traversing non-bone nodes, with stable ties.");
    }
  } finally {
    if (settings) {
      while (settings.lastChild !== last) settings.lastChild.remove();
    } else {
      document.getElementById("settings")?.remove();
    }
  }
  return { passed: true };
}

function runFBXBoneSpanTests() {
  const fbx = createFBXModelFixture();
  const bone = fbx.getModels().find(model => model.isBone);
  const settings = document.getElementById("settings");
  const last = settings?.lastChild;
  try {
    createModelControls(fbx, fbx.getDeformations());
    const panel = document.getElementById("settings");
    const span = panel.querySelector('input[aria-label="bone X half-span"]');
    const slider = span.parentElement.previousElementSibling;
    const drop = Array.from(panel.querySelectorAll("select")).at(-2);
    const bounds = () => [Number(slider.min), Number(slider.max), Number(slider.value)];
    const changeSpan = value => {
      span.value = value;
      span.dispatchEvent(new Event("input", { bubbles: true }));
      span.dispatchEvent(new Event("change", { bubbles: true }));
    };
    // The fixture loads the bone at x=0 but its bind pose puts it at x=-10.
    if (drop.value !== "Original" || bone.transform.translation[0] !== 0) {
      throw new Error("The model must start in its loaded transforms, shown as the Original pose.");
    }
    if (span.valueAsNumber !== 1 || !equal(bounds(), [-1, 1, 0])) {
      throw new Error("The half-span must show the initial slider range.");
    }
    changeSpan("2");
    if (!equal(bounds(), [-2, 2, 0]) || drop.value !== "Original") {
      throw new Error("Changing the span without moving the bone must only resize the slider.");
    }
    slider.value = "1.5";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
    changeSpan("0.5");
    if (!equal(bounds(), [-0.5, 0.5, 0.5]) || bone.transform.translation[0] !== 0.5 ||
        drop.value !== "custom") {
      throw new Error("Narrowing the span must clamp the bone and select the custom pose.");
    }
    drop.value = "bind";
    drop.dispatchEvent(new Event("change"));
    if (!equal(bounds(), [-10, 0.5, -10]) || span.valueAsNumber !== 5.25) {
      throw new Error("An out-of-range pose must remain visible and update the displayed span.");
    }
    drop.value = "Original";
    drop.dispatchEvent(new Event("change"));
    if (bone.transform.translation[0] !== 0 || slider.value !== "0") {
      throw new Error("Selecting Original must restore the loaded transforms, not the last edit.");
    }
    drop.value = "custom";
    drop.dispatchEvent(new Event("change"));
    if (!equal(bounds(), [-0.5, 0.5, 0.5]) || span.valueAsNumber !== 0.5) {
      throw new Error("The edited span must persist when switching poses.");
    }
    changeSpan("-1");
    if (span.validity.valid || !equal(bounds(), [-0.5, 0.5, 0.5])) {
      throw new Error("Invalid spans must be reported without changing the slider.");
    }
    changeSpan("0");
    if (!equal(bounds(), [0, 0, 0]) || bone.transform.translation[0] !== 0) {
      throw new Error("A zero span must clamp the bone to the range midpoint.");
    }
  } finally {
    if (settings) {
      while (settings.lastChild !== last) settings.lastChild.remove();
    } else {
      document.getElementById("settings")?.remove();
    }
  }
  return { passed: true };
}

function runFBXBoneDisplayModeTests() {
  const root = new FBX_model(100n, "root", "Null");
  const parent = new FBX_model(101n, "parent", "LimbNode").setParent(root);
  const child = new FBX_model(102n, "child", "LimbNode").setParent(parent);
  root.transform.setTranslation(10, 0, 0).setRotation(0, 0, 90);
  parent.transform.setTranslation(1, 0, 0);
  child.transform.setTranslation(2, 0, 0);
  const clip = {
    name: "parent motion", layers: [], startTime: 0, duration: 2,
    apply(time) { root.transform.setRotation(0, 0, 60 + time * 30); }
  };
  const fbx = { nodes: {}, getModels: () => [root, parent, child], getAnimations: () => [clip] };
  const settings = document.getElementById("settings");
  const last = settings?.lastChild;
  let controls;
  try {
    controls = createModelControls(fbx, { restPoses: [], bindPoses: [] });
    const panel = document.getElementById("settings");
    const mode = panel.querySelector('select[aria-label="bone display"]');
    const slider = name => panel.querySelector(`input[aria-label="${name}"]`);
    const value = name => Number(slider(name).value);
    const near = (a, b) => Math.abs(a - b) < 1e-6;
    const choose = next => { mode.value = next; mode.dispatchEvent(new Event("change")); };
    const edit = (name, next) => {
      slider(name).value = String(next);
      slider(name).dispatchEvent(new Event("input"));
    };
    if (mode.value !== "individual" || value("child X") !== 2 || value("child Rot Z") !== 0) {
      throw new Error("Individual display must show local bone transforms.");
    }
    const cube = panel.querySelector('.bone-controls[aria-label="child"] canvas');
    const localImage = cube.toDataURL();
    const revision = child.properties.revision;
    choose("hierarchal");
    if (!near(value("child X"), 10) || !near(value("child Y"), 3) ||
        !near(value("child Rot Z"), 90) || child.properties.revision !== revision ||
        cube.toDataURL() === localImage) {
      throw new Error("Hierarchal display must include bone and non-bone ancestors without changing the model.");
    }
    edit("parent Rot Z", 135);
    if (!near(parent.transform.rotation[2], 45) || !near(value("child Rot Z"), 135) ||
        !near(value("child X"), 10 - Math.sqrt(2))) {
      throw new Error("Editing a world-space parent must convert to local and immediately refresh child cards.");
    }
    const desiredX = value("child X") + 0.5;
    edit("child X", desiredX);
    if (!near(child.getWorldMatrix()[0][3], desiredX) || !near(parent.transform.rotation[2], 45)) {
      throw new Error("World-space translation edits must change only the selected bone's local transform.");
    }
    edit("child Rot Z", 150);
    if (!near(child.transform.rotation[2], 15) || !near(child.getWorldMatrix()[0][3], desiredX)) {
      throw new Error("World-space rotation sliders must preserve the world-space position.");
    }
    root.transform.setRotation(0, 0, 60);
    controls.update(0);
    if (!near(value("child Rot Z"), 120)) {
      throw new Error("External ancestor edits must refresh hierarchical displays even when the child revision is unchanged.");
    }
    const animation = Array.from(panel.querySelectorAll("select")).at(-1);
    animation.value = "0";
    animation.dispatchEvent(new Event("change"));
    controls.update(1000);
    controls.update(1500);
    if (!near(value("child Rot Z"), 135)) {
      throw new Error("Animation of an ancestor must update the child's world-space sliders.");
    }
    const beforeDrag = child.transform.rotation.slice();
    cube.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    controls.update(2500);
    if (equal(child.transform.rotation, beforeDrag) || !near(root.transform.rotation[2], 75)) {
      throw new Error("World-space trackball edits must change the local bone and pause ancestor animation.");
    }
    choose("individual");
    if (!near(value("child X"), child.transform.translation[0]) ||
        !near(value("child Rot Z"), child.transform.rotation[2])) {
      throw new Error("Switching back must restore local displays without changing the edited pose.");
    }
    root.transform.setRotation(0, 0, 30).setScale(2, 3, 4);
    parent.properties.set("InheritType", 1);
    child.properties.set("InheritType", 1);
    parent.transform.setRotation(0, 0, 40);
    child.transform.setRotation(0, 0, 50).setScale(-1, 2, 3);
    choose("hierarchal");
    const position = child.getWorldMatrix().map(row => row[3]);
    if (!near(value("child Rot Z"), 120) || !near(value("child X"), position[0])) {
      throw new Error("Hierarchical orientation must compose parent rotations even with inherited non-uniform scale.");
    }
    edit("child Rot Z", 130);
    if (!near(child.transform.rotation[2], 60) || !equal(child.transform.scale, [-1, 2, 3]) ||
        !near(child.getWorldMatrix()[0][3], position[0])) {
      throw new Error("World-space edits must preserve signed scale and position under non-uniformly scaled ancestors.");
    }
    child.properties.set("PreRotation", [10, 20, 30]).set("PostRotation", [-5, 15, 0])
      .set("RotationPivot", [1, 2, 3]).set("RotationOrder", 3);
    controls.update(3000);
    const before = child.getWorldMatrix();
    edit("child X", before[0][3] + 0.25);
    const after = child.getWorldMatrix();
    if (!near(after[0][3], before[0][3] + 0.25) ||
        before.slice(0, 3).some((row, i) => row.slice(0, 3).some((value, j) => !near(value, after[i][j])))) {
      throw new Error("World translation edits must preserve pivoted rotations, pre/post rotations and rotation order.");
    }
  } finally {
    controls?.dispose();
    if (settings) {
      while (settings.lastChild !== last) settings.lastChild.remove();
    } else document.getElementById("settings")?.remove();
  }
  return { passed: true };
}

function runFBXAnimationControlTests() {
  const fbx = createFBXAnimationFixture();
  const clip = fbx.getAnimations()[0];
  clip.layers[1].properties.set("Mute", true);
  clip.layers[0].channels[0].curves.get("d|X").keyAttributeFlags.fill(4);
  const bone = fbx.getModels().find(model => model.isBone);
  const settings = document.getElementById("settings");
  const last = settings?.lastChild;
  const button = document.createElement("button");
  button.hidden = true;
  document.body.appendChild(button);
  let controls;
  try {
    controls = createModelControls(fbx, fbx.getDeformations(), undefined, button);
    const selects = [...document.getElementById("settings").querySelectorAll("select")];
    const pose = selects.at(-2);
    const animation = selects.at(-1);
    const span = document.querySelector('input[aria-label="bone X half-span"]');
    const slider = span.parentElement.previousElementSibling;
    if (animation.options.length !== 4 || animation.options[1].textContent !== "walk" ||
        animation.value !== "None" || !button.hidden) {
      throw new Error("Animations must be listed after poses, initially inactive.");
    }
    animation.value = "0";
    animation.dispatchEvent(new Event("change"));
    if (button.hidden || button.textContent !== "Pause" || Number(slider.value) !== 1 ||
        Math.abs(Number(slider.min) - 0.85) > 1e-8 ||
        Math.abs(Number(slider.max) - 3.15) > 1e-8) {
      throw new Error("Selecting a clip must start it and size sliders slightly beyond its key values.");
    }
    controls.update(1000);
    controls.update(1500);
    if (bone.transform.translation[0] !== 1.5 || Number(slider.value) !== 1.5) {
      throw new Error("Playback must advance and update sliders from the model.");
    }
    controls.update(4000);
    if (bone.transform.translation[0] !== 1 || Number(slider.value) !== 1) {
      throw new Error("Playback must loop to the start at the clip duration.");
    }
    controls.update(4500);
    button.click();
    controls.update(6000);
    if (button.textContent !== "Resume" || bone.transform.translation[0] !== 1.5) {
      throw new Error("Pause must stop playback without changing the displayed pose.");
    }
    bone.transform.setTranslation(9, 7, 0);
    controls.update(7000);
    if (Number(slider.value) !== 9 || Number(slider.max) !== 9) {
      throw new Error("Sliders must follow external model edits while paused, even outside the clip range.");
    }
    button.click();
    controls.update(8000);
    controls.update(8500);
    if (button.textContent !== "Pause" || bone.transform.translation[0] !== 2 ||
        Number(slider.value) !== 2) {
      throw new Error("Resume must continue at the paused playback position.");
    }
    slider.value = "2.5";
    slider.dispatchEvent(new Event("input"));
    controls.update(9000);
    if (button.textContent !== "Resume" || bone.transform.translation[0] !== 2.5 || pose.value !== "custom") {
      throw new Error("Editing a bone during playback must pause and preserve the custom pose.");
    }
    pose.value = "Original";
    pose.dispatchEvent(new Event("change"));
    if (!button.hidden || animation.value !== "None" || bone.transform.translation[0] !== 0 ||
        Number(slider.value) !== 0 || Number(slider.min) !== -1 || Number(slider.max) !== 1) {
      throw new Error("Choosing a pose must stop playback and restore normal slider ranges.");
    }
    animation.value = "0";
    animation.dispatchEvent(new Event("change"));
    const cube = document.querySelector(".bone-rotation");
    const rotation = bone.transform.rotation.slice();
    cube.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    controls.update(10000);
    if (button.textContent !== "Resume" || pose.value !== "custom" ||
        equal(bone.transform.rotation, rotation)) {
      throw new Error("Keyboard rotation during playback must pause and save the custom pose.");
    }
    button.click();
    const rotationSlider = document.querySelector('input[aria-label="bone Rot X"]');
    rotationSlider.value = "15";
    rotationSlider.dispatchEvent(new Event("input"));
    controls.update(11000);
    if (button.textContent !== "Resume" || pose.value !== "custom" || bone.transform.rotation[0] !== 15) {
      throw new Error("Rotation slider edits during playback must pause and save the custom pose.");
    }
    controls.dispose();
    if (!button.hidden || animation.value !== "None") {
      throw new Error("Disposing model controls must stop playback and hide the pause button.");
    }
  } finally {
    controls?.dispose();
    button.remove();
    if (settings) {
      while (settings.lastChild !== last) settings.lastChild.remove();
    } else {
      document.getElementById("settings")?.remove();
    }
  }
  return { passed: true };
}

function runFBXSetPoseTests() {
  const field = value => [{ properties: [new FBX_propertyPrimitive("test", value)], nodes: {} }];
  const fbx = createFBXModelFixture();
  const local = transpose(mult(translate(1, 2, 3), rotate(30, [0, 0, 1]))).flat();
  fbx.nodes.Objects.nodes.Pose.push({
    properties: [9n, "rest\0\x01Pose", "RestPose"].map(value => new FBX_propertyPrimitive("test", value)),
    nodes: { PoseNode: [{ properties: [], nodes: {
      Node: field(3n), Matrix: field(new Float64Array(local)), Local: field(1)
    } }] }
  });
  const bone = fbx.getModels().find(model => model.isBone);
  bone.transform.setTranslation(5, 5, 5).setRotation(10, 20, 30);
  const near = (actual, expected) => actual.flat().every((value, i) =>
    Math.abs(value - expected.flat()[i]) < 1e-9);
  setPose(fbx, "bind\0\x01Pose");
  if (!near([...bone.transform.translation, ...bone.transform.rotation], [-10, 0, 0, 0, 0, 0]) ||
      !near(bone.getWorldMatrix(), mat4())) {
    throw new Error("Global bind-pose matrices must be made local to the bone's parent.");
  }
  setPose(fbx, "rest");
  if (!near([...bone.transform.translation, ...bone.transform.rotation], [1, 2, 3, 0, 0, 30])) {
    throw new Error("Local rest-pose matrices must become the bone's local transform.");
  }
  bone.transform.setRotation(0, 0, 370);
  setPose(fbx, "rest");
  if (!near(bone.transform.rotation, [0, 0, 390])) {
    throw new Error("Posed angles must stay within a half turn of the previous angle.");
  }
  let failed = false;
  try { setPose(fbx, "missing"); } catch { failed = true; }
  if (!failed) throw new Error("Unknown poses must be rejected.");
  return { passed: true };
}

function runFBXResolutionTests() {
  const canvas = document.getElementById("canvas");
  const settings = document.getElementById("settings");
  const last = settings?.lastChild;
  const originalWidth = canvas.width;
  const originalHeight = canvas.height;
  const originalStyle = canvas.getAttribute("style");
  const workspace = canvas.closest("#workspace");
  const originalWorkspaceStyle = workspace?.getAttribute("style");
  const previousRender = __RENDER__;
  const previousDepth = __depthTexture__;
  const textures = [];
  const device = {
    createTexture({ size }) {
      const texture = { width: size[0], height: size[1], destroyed: false,
        createView: () => ({}), destroy() { this.destroyed = true; } };
      textures.push(texture);
      return texture;
    },
    createCommandEncoder: () => ({
      beginRenderPass: () => ({ end() {} }), finish: () => ({})
    }),
    queue: { submit() {} }
  };
  const context = { canvas, getCurrentTexture: () => ({ createView: () => ({}) }) };
  try {
    canvas.width = canvas.height = 512;
    const display = canvas.getBoundingClientRect();
    const slider = setupResolution(canvas, 2048);
    if (slider.Get() !== 100 || slider.input.nextElementSibling.textContent !== "100%") {
      throw new Error("Resolution must start at 100% and display its scale.");
    }
    __RENDER__ = false;
    __depthTexture__ = undefined;
    const render = () => __render(device, context, {}, 0, [], { Get: () => [] });
    render();
    for (const [percent, expected] of [[25, 128], [150, 768], [200, 1024], [100, 512]]) {
      slider.input.value = String(percent);
      slider.input.dispatchEvent(new Event("input"));
      const currentDisplay = canvas.getBoundingClientRect();
      if (canvas.width !== expected || canvas.height !== expected ||
          currentDisplay.width !== display.width || currentDisplay.height !== display.height ||
          slider.input.nextElementSibling.textContent !== `${percent}%`) {
        throw new Error("Resolution scaling must resize the drawing buffer without resizing the displayed canvas.");
      }
      render();
      const texture = textures[textures.length - 1];
      if (texture.width !== expected || texture.height !== expected ||
          !textures[textures.length - 2].destroyed) {
        throw new Error("Rendering after a resolution change must replace the depth texture.");
      }
    }
    render();
    if (textures.length !== 5) throw new Error("Unchanged resolutions must reuse the depth texture.");
    const size = document.querySelector('input[aria-label="canvas size (px)"]');
    slider.input.value = "150";
    slider.input.dispatchEvent(new Event("input"));
    size.value = "800";
    size.dispatchEvent(new Event("change"));
    if (canvas.width !== 1200 || canvas.height !== 1200 ||
        canvas.getBoundingClientRect().width !== 800 || canvas.getBoundingClientRect().height !== 800 ||
        slider.Get() !== 150) {
      throw new Error("Canvas pixel size must set display dimensions while preserving the resolution multiplier.");
    }
    render();
    if (textures.at(-1).width !== 1200 || !textures.at(-2).destroyed) {
      throw new Error("Changing canvas size must resize the depth texture.");
    }
    slider.input.value = "25";
    slider.input.dispatchEvent(new Event("input"));
    if (canvas.width !== 200 || canvas.getBoundingClientRect().width !== 800) {
      throw new Error("Resolution scale must multiply the newly selected canvas size.");
    }
    for (const value of ["", "0", "-1", "1.5", "10000"]) {
      size.value = value;
      size.dispatchEvent(new Event("change"));
      if (size.validationMessage === "" || canvas.width !== 200 || canvas.getBoundingClientRect().width !== 800) {
        throw new Error("Invalid canvas sizes must be reported without changing display or buffer dimensions.");
      }
    }
    size.value = "640";
    size.dispatchEvent(new Event("change"));
    if (size.validationMessage !== "" || canvas.width !== 160 || canvas.getBoundingClientRect().width !== 640) {
      throw new Error("A valid canvas size must recover from validation errors and retain the current scale.");
    }
  } finally {
    canvas.width = originalWidth;
    canvas.height = originalHeight;
    if (originalStyle === null) canvas.removeAttribute("style");
    else canvas.setAttribute("style", originalStyle);
    if (workspace) {
      if (originalWorkspaceStyle === null) workspace.removeAttribute("style");
      else workspace.setAttribute("style", originalWorkspaceStyle);
    }
    __RENDER__ = previousRender;
    __depthTexture__ = previousDepth;
    if (settings) {
      while (settings.lastChild !== last) settings.lastChild.remove();
    } else {
      document.getElementById("settings")?.remove();
    }
  }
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
  let updated = false;
  const previousRender = __RENDER__;
  const previousDepth = __depthTexture__;
  __RENDER__ = false;
  __depthTexture__ = undefined;
  try {
    __render(device, context, {}, 17, [drawable], { Get: () => {
      if (!updated) throw new Error("Animation updates must run before rendering.");
      return cameraMvp;
    } }, timestamp => { updated = timestamp === 17; });
  } finally {
    __RENDER__ = previousRender;
    __depthTexture__ = previousDepth;
  }
  if (writes[0][0] !== buffer || writes[0][1] !== 0 || writes[0][2] !== cameraMvp) {
    throw new Error("The drawable's uniform buffer must receive the camera matrix.");
  }
  return { passed: true };
}
