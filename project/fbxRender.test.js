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
    const drop = new DropDown(["bind", "custom"], "bind");
    const customOption = drop.input.options[1];
    customOption.disabled = true;
    const sliders = [...controller.translation, ...controller.rotation];
    if (!equal(sliders.map(slider => slider.Get()), [-3.25, 4, 1, 120, -30, 45])) {
      throw new Error("Bone sliders must start at the actual local transform without clamping.");
    }
    const values = [-3.5, 4.125, 0.75, 75.5, -12, 52.25];
    sliders.forEach((slider, axis) => {
      slider.input.value = values[axis];
      slider.input.dispatchEvent(new Event("input"));
    });
    boneUpdate([controller], drop, fbx);
    const { translation, rotation } = fbx.getBoneTransforms()[0];
    if (!equal([...translation, ...rotation], values)) {
      throw new Error("Translation and rotation sliders must edit the live FBX bone.");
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
  let failed = false;
  try { setPose(fbx, "missing"); } catch { failed = true; }
  if (!failed) throw new Error("Unknown poses must be rejected.");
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
