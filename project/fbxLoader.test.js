// AI made test scripts

function runFBXProperties70UnfoldTests() {
  function propertyNode(values) {
    return {
      properties: values.map(value => new FBX_propertyPrimitive("test", value)),
      nodes: {}
    }
  }
  const entries = [
    ["Lcl Scaling", "Lcl Scaling", "", "A", 100, 0, 100],
    ["Visible", "bool", "", "", false],
    ["Original", "Compound", "", ""]
  ]
  const parent = {
    nodes: { Properties70: [{ nodes: { P: entries.map(propertyNode) } }] }
  }
  const result = unfold("Properties70", parent)
  if (JSON.stringify(result) !== JSON.stringify(entries)) {
    throw new Error("Properties70 must preserve each property's metadata and values")
  }
  const empty = { nodes: { Properties70: [{ nodes: {} }] } }
  if (JSON.stringify(unfold("Properties70", empty)) !== "[]") {
    throw new Error("An empty Properties70 node must unfold to an empty list")
  }
  for (const value of [false, 0, ""]) {
    const result = unfold("Value", {
      nodes: { Value: [{ properties: [new FBX_propertyPrimitive("test", value)], nodes: {} }] }
    })
    if (result !== value) {
      throw new Error(`Unfolding must preserve valid falsy property values: ${String(value)}`)
    }
  }
  const results = new FBX_actionPerList().apply(
    "Falsy values",
    [false, 0, ""],
    [new FBX_unfoldAction()]
  )
  if (JSON.stringify(results) !== JSON.stringify([false, 0, ""])) {
    throw new Error("List unfolding must preserve valid falsy values")
  }
  return { passed: true }
}

function runFBXMissingObjectsTests() {
  const fbx = Object.create(FBX.prototype)
  fbx.nodes = {}
  for (const method of ["getDeformations", "getGeometry"]) {
    let message = ""
    try {
      fbx[method]()
    } catch (error) {
      message = error.message
    }
    if (!message.includes("'Objects' node")) {
      throw new Error(`${method} must report a missing Objects node explicitly`)
    }
  }
  return { passed: true }
}

function runFBXGeometryModelTests() {
  const props = values => values.map(value => new FBX_propertyPrimitive("test", value))
  const geometry = id => ({ properties: props([id, "geometry", "Mesh"]), nodes: {} })
  const model = (id, entries) => ({
    properties: props([id, `model-${id}`, "Mesh"]),
    nodes: entries === null ? {} : {
      Properties70: [{ nodes: { P: entries.map(entry => ({ properties: props(entry), nodes: {} })) } }]
    }
  })
  const connection = (kind, source, destination) => ({ properties: props([kind, source, destination]) })
  const scale = ["Lcl Scaling", "Lcl Scaling", "", "A", 100, 100, 100]
  const fbx = Object.create(FBX.prototype)
  fbx.nodes = {
    Objects: { nodes: { Geometry: [geometry(1n), geometry(2n)], Model: [model(3n, [scale]), model(4n, null)] } },
    Connections: { nodes: { C: [connection("OO", 1n, 3n), connection("OO", 1n, 4n), connection("OP", 2n, 3n), connection("OO", 3n, 2n)] } }
  }
  const groups = fbx.getGeometry()[0]
  if (groups[0].models.length !== 2 ||
      groups[0].models[0].id !== 3n ||
      JSON.stringify(groups[0].models[0].properties70[0]) !== JSON.stringify(scale) ||
      groups[0].models[1].properties70 !== null ||
      groups[1].models.length !== 0) {
    throw new Error("Geometry must expose only its connected models and their properties")
  }
  return { passed: true }
}

function runFBXColorLayerTests() {
  const node = value => ({ properties: [new FBX_propertyPrimitive("test", value)], nodes: {} })
  const rgba = new Float64Array([0.1, 0.2, 0.3, 1])
  const indices = new Int32Array([0])
  const layer = {
    properties: [new FBX_propertyPrimitive("test", 0)],
    nodes: {
      Name: [node("")],
      MappingInformationType: [node("ByPolygonVertex")],
      ReferenceInformationType: [node("IndexToDirect")],
      Colors: [node(rgba)],
      ColorIndex: [node(indices)]
    }
  }
  const result = unfold("LayerElementColor", { nodes: { LayerElementColor: [layer] } })
  if (result.length !== 1 || result[0].name !== "" ||
      result[0].mapping !== "ByPolygonVertex" || result[0].reference !== "IndexToDirect" ||
      result[0].colors !== rgba || result[0].colorIndex !== indices) {
    throw new Error("Color layers must preserve mapping, reference, RGBA and index data")
  }
  return { passed: true }
}

function runFBXMaterialTests() {
  const props = values => values.map(value => new FBX_propertyPrimitive("test", value))
  const node = value => ({ properties: props([value]), nodes: {} })
  const material = (id, color) => ({
    properties: props([id, `material-${id}`, ""]),
    nodes: { Properties70: [{ nodes: { P: [{ properties: props(["DiffuseColor", "Color", "", "", ...color]), nodes: {} }] } }] }
  })
  const geometry = {
    properties: props([1n, "geometry", "Mesh"]),
    nodes: { LayerElementMaterial: [{ nodes: {
      MappingInformationType: [node("ByPolygon")],
      ReferenceInformationType: [node("IndexToDirect")],
      Materials: [node(new Int32Array([1, 0]))]
    } }] }
  }
  const fbx = Object.create(FBX.prototype)
  fbx.nodes = {
    Objects: { nodes: {
      Geometry: [geometry],
      Model: [{ properties: props([2n, "model", "Mesh"]), nodes: {} }],
      Material: [material(3n, [1, 0, 0]), material(4n, [0, 1, 0])]
    } },
    Connections: { nodes: { C: [[1n, 2n], [4n, 2n], [3n, 2n]].map(pair => ({ properties: props(["OO", ...pair]) })) } }
  }
  const group = fbx.getGeometry()[0][0]
  if (group.models[0].materials.map(material => material.id).join(",") !== "4,3" ||
      group.models[0].materials[0].properties70[0][5] !== 1 ||
      group.layerelementmaterial[0].mapping !== "ByPolygon" ||
      group.layerelementmaterial[0].materials.join(",") !== "1,0") {
    throw new Error("Geometry must retain material slots and polygon assignments in connection order")
  }
  return { passed: true }
}

function runFBXTextureTests() {
  const props = values => values.map(value => new FBX_propertyPrimitive("test", value))
  const node = value => ({ properties: props([value]), nodes: {} })
  const uv = new Float64Array([0, 0, 1, 0.5])
  const uvLayer = name => ({ properties: props([0]), nodes: {
    Name: [node(name)],
    MappingInformationType: [node("ByPolygonVertex")],
    ReferenceInformationType: [node("IndexToDirect")],
    UV: [node(uv)],
    UVIndex: [node(new Int32Array([0, 1, 1]))]
  } })
  const texture = (id, file, uvSet) => ({
    properties: props([id, `${file}\0\x01Texture`, ""]),
    nodes: {
      RelativeFilename: [node(`textures\\${file}`)],
      FileName: [node(`C:\\art\\${file}`)],
      Properties70: [{ nodes: { P: [{ properties: props(["UVSet", "KString", "", "", uvSet]), nodes: {} }] } }]
    }
  })
  const content = new Uint8Array([1, 2, 3])
  const fbx = Object.create(FBX.prototype)
  fbx.nodes = {
    Objects: { nodes: {
      Geometry: [{ properties: props([1n, "geometry", "Mesh"]), nodes: { LayerElementUV: [uvLayer("UVTex"), uvLayer("bake")] } }],
      Model: [{ properties: props([2n, "model", "Mesh"]), nodes: {} }],
      Material: [{ properties: props([3n, "material", ""]), nodes: {} }],
      Texture: [texture(5n, "body.jpg", "bake"), texture(6n, "other.jpg", "UVTex"), texture(7n, "mask.jpg", "UVTex")],
      Video: [{ properties: props([8n, "video", "Clip"]), nodes: { Content: [node(content)] } }]
    } },
    Connections: { nodes: { C: [
      ["OO", 1n, 2n], ["OO", 3n, 2n],
      ["OP", 5n, 3n, "DiffuseColor"], ["OP", 6n, 3n, "DiffuseColor"], ["OP", 7n, 3n, "TransparencyFactor"],
      ["OO", 8n, 5n]
    ].map(values => ({ properties: props(values) })) } }
  }
  const group = fbx.getGeometry()[0][0]
  const layers = group.layerelementuv
  if (layers?.length !== 2 || layers[1].name !== "bake" || layers[0].mapping !== "ByPolygonVertex" ||
      layers[0].reference !== "IndexToDirect" || layers[0].uv !== uv || layers[0].uvIndex.join(",") !== "0,1,1") {
    throw new Error("UV layers must preserve name, mapping, reference, UV and index data")
  }
  const material = group.models[0].materials[0]
  if (material.diffuseTexture?.id !== 5n || material.diffuseTexture.uvSet !== "bake" ||
      material.diffuseTexture.relativeFilename !== "textures\\body.jpg" ||
      material.diffuseTexture.name !== "body.jpg" || material.diffuseTexture.content !== content ||
      material.transparencyTexture?.id !== 7n || material.transparencyTexture.content !== null) {
    throw new Error("Materials must use the first diffuse texture, its transparency mask and embedded video content")
  }
  return { passed: true }
}

function runFBXDeformationTests() {
  const props = values => values.map(value => new FBX_propertyPrimitive("test", value))
  const field = value => [{ properties: props([value]), nodes: {} }]
  const identity = new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  const node = (id, name, type, nodes = {}) => ({ properties: props([id, name, type]), nodes })
  const cluster = node(5n, "cluster", "Cluster", {
    Indexes: field(new Int32Array([0, 1])),
    Weights: field(new Float64Array([0.25, 0.75])),
    Transform: field(identity),
    TransformLink: field(identity)
  })
  const emptyCluster = node(7n, "empty", "Cluster", {
    Transform: field(identity), TransformLink: field(identity)
  })
  const fbx = Object.create(FBX.prototype)
  fbx.nodes = {
    Objects: { nodes: {
      Geometry: [node(1n, "mesh", "Mesh", { Vertices: field(new Float64Array([0, 0, 0, 1, 0, 0])) })],
      Model: [node(2n, "rig", "Null"), node(3n, "bone", "LimbNode")],
      Deformer: [node(4n, "skin", "Skin"), cluster, emptyCluster],
      Pose: [node(6n, "bind", "BindPose", {
        PoseNode: [{ properties: [], nodes: { Node: field(3n), Matrix: field(identity) } }]
      })]
    } },
    Connections: { nodes: { C: [[3n, 2n], [4n, 1n], [5n, 4n], [3n, 5n], [7n, 4n], [3n, 7n]]
      .map(pair => ({ properties: props(["OO", ...pair]) })) } }
  }
  const result = fbx.getDeformations()
  const bone = result.bones.find(bone => bone.id === 3n)
  const skin = result.skins[0]
  if (bone.parentId !== 2n || result.bones.length !== 2 ||
      skin.geometryIds[0] !== 1n || skin.clusters[0].boneId !== 3n ||
      skin.clusters[0].indices.join(",") !== "0,1" ||
      skin.clusters[0].weights.join(",") !== "0.25,0.75" ||
      skin.clusters[0].transformLink !== identity ||
      skin.clusters[1].indices.length !== 0 ||
      result.bindPoses[0].nodes[0].modelId !== 3n ||
      result.bindPoses[0].nodes[0].matrix !== identity) {
    throw new Error("Deformations must preserve hierarchy, weights, empty clusters and bind matrices")
  }
  if (fbx.getGeometry()[0][0].skins[0].id !== 4n) {
    throw new Error("Geometry must include its connected skin")
  }
  cluster.nodes.Weights = field(new Float64Array([1]))
  let failed = false
  try { fbx.getDeformations() } catch (error) {
    failed = error.message.includes("indices or weights")
  }
  if (!failed) throw new Error("Mismatched cluster indices and weights must fail")
  cluster.nodes.Weights = field(new Float64Array([0.25, 0.75]))
  cluster.nodes.Indexes = field(new Int32Array([0, 2]))
  failed = false
  try { fbx.getDeformations() } catch (error) {
    failed = error.message.includes("control-point indices")
  }
  if (!failed) throw new Error("Out-of-range skin control points must fail")
  const empty = Object.create(FBX.prototype)
  empty.nodes = { Objects: { nodes: {} } }
  const unrigged = empty.getDeformations()
  if (unrigged.bones.length || unrigged.skins.length || unrigged.bindPoses.length || unrigged.restPoses.length) {
    throw new Error("Unrigged files must return empty deformation data")
  }
  return { passed: true }
}

function createFBXModelFixture() {
  const props = values => values.map(value => new FBX_propertyPrimitive("test", value))
  const field = value => [{ properties: props([value]), nodes: {} }]
  const node = (id, name, type, nodes = {}) => ({ properties: props([id, name, type]), nodes })
  const properties = entries => ({ Properties70: [{ nodes: { P: entries.map(entry => ({
    properties: props([entry[0], "", "", "", ...entry.slice(1)]), nodes: {}
  })) } }] })
  const bytes = new Uint8Array([
    ...new TextEncoder().encode('Kaydara FBX Binary  \0'), 0x1a, 0, 0xe8, 0x1c, 0, 0
  ])
  const fbx = new FBX(bytes)
  const identity = new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  fbx.nodes = {
    Objects: { nodes: {
      Model: [
        node(1n, "root\0\x01Model", "Null", properties([["Lcl Translation", 10, 0, 0], ["InheritType", 1]])),
        node(2n, "mesh", "Mesh", properties([["Lcl Translation", 0, 20, 0], ["InheritType", 1]])),
        node(3n, "bone", "LimbNode", properties([["InheritType", 1]]))
      ],
      Geometry: [node(4n, "triangle", "Mesh", {
        Vertices: field(new Float64Array([0, 0, 0, 1, 0, 0, 0, 1, 0])),
        PolygonVertexIndex: field(new Int32Array([0, 1, -3])),
        LayerElementMaterial: [{ nodes: {
          MappingInformationType: field("AllSame"), ReferenceInformationType: field("IndexToDirect"),
          Materials: field(new Int32Array([0]))
        } }]
      })],
      Material: [node(5n, "material", "", properties([["DiffuseColor", 0.2, 0.4, 0.6]]))],
      Deformer: [node(6n, "skin", "Skin"), node(7n, "cluster", "Cluster", {
        Indexes: field(new Int32Array([0])), Weights: field(new Float64Array([1])),
        Transform: field(identity), TransformLink: field(identity)
      })],
      Pose: [node(8n, "bind", "BindPose", {
        PoseNode: [{ properties: [], nodes: { Node: field(3n), Matrix: field(identity) } }]
      })]
    } },
    Connections: { nodes: { C: [[2n, 1n], [3n, 1n], [4n, 2n], [5n, 2n], [6n, 4n], [7n, 6n], [3n, 7n]]
      .map(pair => ({ properties: props(["OO", ...pair]) })) } }
  }
  return fbx
}

function runFBXRestPoseTests() {
  const field = value => [{ properties: [new FBX_propertyPrimitive("test", value)], nodes: {} }]
  const fbx = createFBXModelFixture()
  const matrix = new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 20, 30, 1])
  const entry = (modelId, local) => ({
    properties: [],
    nodes: {
      Node: field(modelId), Matrix: field(matrix),
      ...(local === undefined ? {} : { Local: field(local) })
    }
  })
  const localEntry = entry(3n, true)
  const globalEntry = entry(2n, 0)
  const pose = {
    properties: [9n, "saved pose\0\x01Pose", "RestPose"].map(value => new FBX_propertyPrimitive("test", value)),
    nodes: { PoseNode: [localEntry, globalEntry, entry(1n)] }
  }
  fbx.nodes.Objects.nodes.Pose.push(pose)
  const data = fbx.getDeformations()
  if (data.bindPoses.length !== 1 || data.restPoses.length !== 1 ||
      data.restPoses[0].nodes[0].matrix !== matrix ||
      !data.restPoses[0].nodes[0].isLocal ||
      data.restPoses[0].nodes[1].isLocal || data.restPoses[0].nodes[2].isLocal) {
    throw new Error("Rest poses must remain separate from bind poses and preserve matrix space")
  }
  const models = fbx.getModels()
  const bone = models.find(model => model.id === 3n)
  const mesh = models.find(model => model.id === 2n)
  const root = models.find(model => model.id === 1n)
  const restPose = bone.restPoses[0]
  if (!(restPose instanceof FBX_restPose) || restPose.name !== "saved pose" ||
      mesh.restPoses[0] !== restPose || root.restPoses[0] !== restPose ||
      restPose.getMatrix(bone) !== matrix || restPose.isLocal(bone) !== true ||
      restPose.isLocal(mesh) !== false || restPose.isLocal(root) !== false ||
      Object.hasOwn(restPose, "nodes") || bone.bindPoses.length !== 1) {
    throw new Error("Model rest-pose helpers must expose matrices and local/global flags without parser nodes")
  }
  const fails = message => {
    let failed = false
    try { fbx.getDeformations() } catch (error) { failed = error.message.includes(message) }
    if (!failed) throw new Error("Expected rest-pose error: " + message)
  }
  localEntry.nodes.Local = field(2)
  fails("Local flag")
  localEntry.nodes.Local = field(1)
  if (!fbx.getDeformations().restPoses[0].nodes[0].isLocal) {
    throw new Error("Integer Local flags must be supported")
  }
  localEntry.nodes.Node = field(999n)
  fails("rest pose references missing model")
  localEntry.nodes.Node = field(3n)
  localEntry.nodes.Matrix = field(new Float64Array(15))
  fails("matrix Matrix")
  return { passed: true }
}

function createFBXAnimationFixture() {
  const fbx = createFBXModelFixture()
  const props = values => values.map(value => new FBX_propertyPrimitive("test", value))
  const field = value => [{ properties: props([value]), nodes: {} }]
  const node = (id, name, nodes = {}) => ({ properties: props([id, name, ""]), nodes })
  const properties = entries => ({ Properties70: [{ nodes: { P: entries.map(entry => ({
    properties: props([entry[0], "", "", "", entry[1]]), nodes: {}
  })) } }] })
  const ticks = 46186158000n
  Object.assign(fbx.nodes.Objects.nodes, {
    AnimationStack: [
      node(9n, "walk\0\x01AnimStack", properties([["LocalStart", -ticks], ["LocalStop", 2n * ticks]])),
      node(17n, "shared layer"), node(18n, "empty")
    ],
    AnimationLayer: [
      node(10n, "base\0\x01AnimLayer", properties([["Weight", 100], ["BlendMode", 0]])),
      node(11n, "overlay", properties([["Weight", 25], ["Mute", false], ["BlendMode", 1]]))
    ],
    AnimationCurveNode: [
      node(12n, "T\0\x01AnimCurveNode", properties([["d|X", 0], ["d|Y", 7], ["d|Z", 0]])),
      node(13n, "visibility")
    ],
    AnimationCurve: [
      node(14n, "x", {
        Default: field(0), KeyVer: field(4008),
        KeyTime: field(new BigInt64Array([-ticks, 0n, ticks])),
        KeyValueFloat: field(new Float32Array([1, 2, 3])),
        KeyAttrFlags: field(new Int32Array([4, 8])),
        KeyAttrDataFloat: field(new Float32Array([0, 0, 0, 0, 1, 2, 3, 4])),
        KeyAttrRefCount: field(new Int32Array([1, 2]))
      }),
      node(15n, "visibility", {
        KeyTime: field(new BigInt64Array([0n, ticks * 2n])),
        KeyValueFloat: field(new Float64Array([1, 0]))
      }),
      node(16n, "constant", { Default: field(7) })
    ]
  })
  fbx.nodes.Connections.nodes.C.push(...[
    ["OO", 10n, 9n], ["OO", 11n, 9n], ["OO", 10n, 17n],
    ["OO", 12n, 10n], ["OO", 13n, 11n],
    ["OP", 12n, 3n, "Lcl Translation"], ["OP", 13n, 2n, "Visibility"],
    ["OP", 13n, 5n, "DiffuseFactor"],
    ["OP", 14n, 12n, "d|X"], ["OP", 16n, 12n, "d|Y"], ["OP", 15n, 13n, "d|Visibility"]
  ].map(values => ({ properties: props(values) })))
  return fbx
}

function runFBXAnimationTests() {
  const fbx = createFBXAnimationFixture()
  const clips = fbx.getAnimations()
  const models = fbx.getModels()
  const bone = models.find(model => model.id === 3n)
  const mesh = models.find(model => model.id === 2n)
  const [clip, shared, empty] = clips
  const [base, overlay] = clip.layers
  const channel = base.getChannels(bone)[0]
  const curve = channel.curves.get("d|X")
  if (!(clip instanceof FBX_animation) || clips.length !== 3 ||
      fbx.getAnimations() !== clips || fbx.getModels() !== models ||
      clip.name !== "walk" || base.name !== "base" || channel.name !== "T" ||
      clip.startTime !== -1 || clip.stopTime !== 2 || clip.duration !== 3 ||
      shared.duration !== 2 || empty.duration !== null || empty.layers.length ||
      shared.layers[0] !== base || bone.animations[0] !== clip || bone.animations[1] !== shared ||
      mesh.animations.length !== 1 || mesh.animations[0] !== clip ||
      models.find(model => model.id === 1n).animations.length ||
      base.getChannels(mesh).length || channel.targets[0].model !== bone ||
      channel.targets[0].property !== "Lcl Translation" || channel.properties.get("d|Z") !== 0 ||
      overlay.properties.get("Weight") !== 25 || overlay.properties.get("Mute") !== false ||
      overlay.properties.get("BlendMode") !== 1 ||
      overlay.channels[0].targets[1].type !== "Material" || overlay.channels[0].targets[1].model !== null ||
      overlay.channels[0].targets[1].property !== "DiffuseFactor") {
    throw new Error("Animation helpers must preserve clips, shared layers, defaults, targets and model references")
  }
  if (!(curve instanceof FBX_animationCurve) || curve.times.join(",") !== "-1,0,1" ||
      curve.keyTimes[0] !== -46186158000n || curve.values.join(",") !== "1,2,3" ||
      curve.defaultValue !== 0 || curve.keyVersion !== 4008 ||
      curve.keyAttributeFlags.join(",") !== "4,8" || curve.keyAttributeRefCounts.join(",") !== "1,2" ||
      curve.keyAttributeData.length !== 8 ||
      curve.evaluate(0) !== 2 || channel.curves.get("d|Y").evaluate(0) !== 7 ||
      curve.keyTimes !== fbx.nodes.Objects.nodes.AnimationCurve[0].nodes.KeyTime[0].properties[0].value ||
      channel.curves.get("d|Y").defaultValue !== 7 || channel.curves.get("d|Y").times.length ||
      !(overlay.channels[0].curves.get("d|Visibility").values instanceof Float64Array) ||
      bone.transform.translation.join(",") !== "0,0,0") {
    throw new Error("Animation curves must retain exact ticks, seconds, values and packed attributes without applying them")
  }
  const visited = new Set()
  const inspect = value => {
    if (!value || typeof value !== "object" || visited.has(value) || ArrayBuffer.isView(value)) return
    visited.add(value)
    if (value instanceof FBX_node || value instanceof FBX_property || Object.hasOwn(value, "nodes")) {
      throw new Error("Animation helpers must not expose parser nodes")
    }
    if (value instanceof Map) for (const entry of value.values()) inspect(entry)
    else for (const entry of Object.values(value)) inspect(entry)
  }
  inspect(clips)
  const makeCurve = (flag, value = null) => {
    const sample = Object.create(FBX_animationCurve.prototype)
    Object.assign(sample, {
      id: 20n,
      times: new Float64Array([0, 1]),
      values: new Float32Array([1, 3]),
      keyAttributeFlags: new Int32Array([flag]),
      keyAttributeRefCounts: new Int32Array([2]),
      defaultValue: value
    })
    return sample
  }
  if (makeCurve(4).evaluate(0.5) !== 2 ||
      makeCurve(2).evaluate(0.5) !== 1 ||
      makeCurve(4).evaluate(-1) !== 1 ||
      makeCurve(4).evaluate(2) !== 3) {
    throw new Error("Animation curves must interpolate linearly, hold constant keys and clamp to endpoints")
  }
  let cubicFailed = false
  try { makeCurve(8).evaluate(0.5) } catch (error) {
    cubicFailed = error.message.includes("unsupported cubic interpolation")
  }
  if (!cubicFailed) throw new Error("Unsupported cubic interpolation must be reported")

  const playable = createFBXAnimationFixture()
  const playableClip = playable.getAnimations()[0]
  const playableBone = playable.getModels().find(model => model.id === 3n)
  playableClip.layers = [playableClip.layers[0]]
  playableClip.apply(0).apply(-1).apply(0)
  if (playableBone.transform.translation.join(",") !== "2,7,0") {
    throw new Error("Applying animation clips must update model properties without accumulating between samples")
  }
  const weighted = createFBXAnimationFixture()
  const weightedClip = weighted.getAnimations()[0]
  const weightedBone = weighted.getModels().find(model => model.id === 3n)
  weightedClip.layers = [weightedClip.layers[0]]
  weightedClip.layers[0].properties.set("Weight", 50)
  weightedClip.apply(0).apply(0)
  if (weightedBone.transform.translation.join(",") !== "2,7,0") {
    throw new Error("The base animation layer must supply absolute values regardless of its weight")
  }
  weightedClip.layers[0].properties.set("Mute", true)
  weightedClip.apply(0)
  if (weightedBone.transform.translation.join(",") !== "2,7,0") {
    throw new Error("Muted animation layers must not change model properties")
  }
  return { passed: true }
}

function runFBXAnimationBaseLayerTests() {
  const fbx = createFBXAnimationFixture()
  const clip = fbx.getAnimations()[0]
  const bone = fbx.getModels().find(model => model.id === 3n)
  bone.transform.setTranslation(10, 20, 30).setRotation(30, -40, 50).setScale(2, 3, 4)
  const base = clip.layers[0]
  clip.layers = [base]
  for (const [id, property, values] of [
    [98n, "Lcl Rotation", [5, 10, 15]], [99n, "Lcl Scaling", [1, 1, 1]]
  ]) {
    const channel = new FBX_animationChannel({
      properties: [new FBX_propertyPrimitive("test", id), new FBX_propertyPrimitive("test", property)],
      nodes: {}
    })
    channel.targets = [{ id: bone.id, model: bone, property, type: "Model" }]
    values.forEach((value, axis) => channel.properties.set(`d|${"XYZ"[axis]}`, value))
    base.channels.push(channel)
  }
  for (const weight of [0, 25, 100]) {
    base.properties.set("Weight", weight)
    clip.apply(0).apply(-1).apply(0)
    if (bone.transform.translation.join(",") !== "2,7,0" ||
        bone.transform.rotation.join(",") !== "5,10,15" ||
        bone.transform.scale.join(",") !== "1,1,1") {
      throw new Error("Base-layer keys must replace authored translation, rotation and scale without accumulating")
    }
  }
  return { passed: true }
}

function runFBXAnimationBlendModeTests() {
  const cases = [
    [0, [[0, 8, 0.2], [25, 9.5, 0.4], [100, 14, 1]]],
    [1, [[0, 6, 0.8], [25, 6, 0.8], [100, 6, 0.8]]],
    [2, [[0, 8, 0.2], [25, 7.5, 0.35], [100, 6, 0.8]]]
  ]
  for (const [mode, samples] of cases) {
    for (const [weight, x, visibility] of samples) {
      const fbx = createFBXAnimationFixture()
      const clip = fbx.getAnimations()[0]
      const bone = fbx.getModels().find(model => model.id === 3n)
      const mesh = fbx.getModels().find(model => model.id === 2n)
      bone.transform.setTranslation(10, 20, 30)
      mesh.properties.set("Visibility", 0.2)
      const [base, overlay] = clip.layers
      base.properties.set("Weight", 50)
      const translation = base.channels[0]
      translation.curves.clear()
      translation.properties.set("d|X", 8).set("d|Y", 4).set("d|Z", 2)
      const gesture = new FBX_animationChannel({
        properties: [new FBX_propertyPrimitive("test", 99n), new FBX_propertyPrimitive("test", "gesture")],
        nodes: {}
      })
      gesture.targets = [{ id: bone.id, model: bone, property: "Lcl Translation", type: "Model" }]
      gesture.properties.set("d|X", 6)
      overlay.channels.push(gesture)
      overlay.channels[0].curves.clear()
      overlay.channels[0].properties.set("d|Visibility", 0.8)
      overlay.properties.set("BlendMode", mode).set("Weight", weight)
      clip.apply(0).apply(0)
      if (bone.transform.translation.some((value, axis) => Math.abs(value - [x, 4, 2][axis]) > 1e-8) ||
          Math.abs(mesh.properties.get("Visibility") - visibility) > 1e-8) {
        throw new Error(`Blend mode ${mode} at weight ${weight} must blend vectors and scalars without accumulating samples`)
      }
      overlay.properties.set("Mute", true)
      clip.apply(0)
      if (bone.transform.translation.join(",") !== "8,4,2") {
        throw new Error("Muting an overlay must leave the evaluated lower layer unchanged")
      }
      overlay.properties.set("Mute", false).set("BlendMode", 3)
      let failed = false
      try { clip.apply(0) } catch (error) {
        failed = error.message.includes("Unsupported FBX animation layer")
      }
      if (!failed) throw new Error("Unknown animation blend modes must still be rejected")
    }
  }
  return { passed: true }
}

function runFBXAnimationValidationTests() {
  const setField = (node, key, value) => {
    node.nodes[key] = [{ properties: [new FBX_propertyPrimitive("test", value)], nodes: {} }]
  }
  const cases = [
    ["key times or values", fbx => setField(fbx.nodes.Objects.nodes.AnimationCurve[0], "KeyValueFloat", new Float32Array([1]))],
    ["key times or values", fbx => setField(fbx.nodes.Objects.nodes.AnimationCurve[0], "KeyTime", new BigInt64Array([0n, 2n, 1n]))],
    ["key attributes", fbx => setField(fbx.nodes.Objects.nodes.AnimationCurve[0], "KeyAttrRefCount", new Int32Array([1, 1]))],
    ["invalid channel connection", fbx => {
      fbx.nodes.Connections.nodes.C.find(node => node.properties[1].value === 14n).properties[2].value = 999n
    }],
    ["invalid layer or target connection", fbx => {
      fbx.nodes.Connections.nodes.C.find(node => node.properties[0].value === "OP" && node.properties[1].value === 12n)
        .properties[2].value = 999n
    }],
    ["missing stack", fbx => {
      fbx.nodes.Connections.nodes.C.find(node => node.properties[1].value === 10n).properties[2].value = 999n
    }],
    ["Duplicate FBX animation component", fbx => {
      fbx.nodes.Connections.nodes.C.push(fbx.nodes.Connections.nodes.C.find(node => node.properties[1].value === 14n))
    }],
    ["time span", fbx => {
      fbx.nodes.Objects.nodes.AnimationStack[0].nodes.Properties70[0].nodes.P[1].properties[4].value = -92372316000n
    }]
  ]
  for (const [message, mutate] of cases) {
    const fbx = createFBXAnimationFixture()
    mutate(fbx)
    let failed = false
    try { fbx.getAnimations() } catch (error) { failed = error.message.includes(message) }
    if (!failed) throw new Error("Expected animation error: " + message)
  }
  const fbx = createFBXAnimationFixture()
  setField(fbx.nodes.Objects.nodes.AnimationCurve[0], "Default", NaN)
  let failed = false
  try { fbx.getModels() } catch (error) { failed = error.message.includes("default or key version") }
  if (!failed) throw new Error("Invalid animations must not be cached as successful model loads")
  setField(fbx.nodes.Objects.nodes.AnimationCurve[0], "Default", 0)
  if (fbx.getModels().find(model => model.id === 3n).animations.length !== 2 || fbx.getAnimations().length !== 3) {
    throw new Error("Animation parsing must recover cleanly after a failed load")
  }
  return { passed: true }
}

function runFBXBoneTransformTests() {
  const fbx = createFBXModelFixture()
  const boneNode = fbx.nodes.Objects.nodes.Model.find(node => node.properties[0].value === 3n)
  for (const [name, values] of [["Lcl Translation", [1, 2, 3]], ["Lcl Rotation", [10, 20, 30]]]) {
    boneNode.nodes.Properties70[0].nodes.P.push({
      properties: [name, "", "", "", ...values].map(value => new FBX_propertyPrimitive("test", value)),
      nodes: {}
    })
  }
  const initial = fbx.getBoneTransforms()
  if (initial.length !== 1 || initial[0].id !== 3n || initial[0].name !== "bone" ||
      initial[0].translation.join(",") !== "1,2,3" || initial[0].rotation.join(",") !== "10,20,30") {
    throw new Error("Bone transforms must expose authored local translations and rotations, excluding non-bone models")
  }
  const bone = fbx.getModels().find(model => model.id === 3n)
  initial[0].translation[0] = 999
  initial[0].rotation[0] = 999
  if (bone.transform.translation[0] !== 1 || bone.transform.rotation[0] !== 10) {
    throw new Error("Bone transform snapshots must not expose mutable model state")
  }
  bone.transform.setTranslation(-4, 5, 6).setRotation(40, 50, 60)
  const current = fbx.getBoneTransforms()
  if (current[0].translation.join(",") !== "-4,5,6" || current[0].rotation.join(",") !== "40,50,60" ||
      initial[0].translation[1] !== 2 || initial[0].rotation[1] !== 20) {
    throw new Error("Bone transforms must reflect current helper edits without changing previous snapshots")
  }
  const unrigged = createFBXModelFixture()
  unrigged.nodes.Objects.nodes.Model = []
  unrigged.nodes.Objects.nodes.Geometry = []
  unrigged.nodes.Objects.nodes.Deformer = []
  unrigged.nodes.Objects.nodes.Pose = []
  unrigged.nodes.Connections.nodes.C = []
  if (unrigged.getBoneTransforms().length) throw new Error("Files without bones must return no bone transforms")
  return { passed: true }
}

function runFBXTransformSetMatrixTests() {
  const close = (first, second) => first.every((row, i) => row.every((value, j) =>
    Math.abs(value - second[i][j]) < 1e-9))
  const cases = [
    [[12, -40, 75], [1, 2, 3], {}],
    [[30, 90, -20], [-2, 1, 0.5], {}],
    [[-60, 25, 170], [1, 1, 1], {
      PreRotation: [10, 20, 30], PostRotation: [-15, 5, 40],
      RotationPivot: [1, 2, 3], ScalingPivot: [-1, 0, 2], RotationOffset: [0.5, 0, -1]
    }]
  ]
  for (let order = 0; order < 6; order++) {
    for (const [rotation, scale, extra] of cases) {
      const create = () => {
        const entries = Object.entries({ ...extra }).map(([name, values]) => [name, "", "", "", ...values])
        const properties = new FBX_properties([["RotationOrder", "enum", "", "", order], ...entries])
        return new FBX_transform(properties)
      }
      const source = create().setTranslation(4, -5, 6).setRotation(rotation).setScale(scale)
      const target = source.getMatrix()
      const solved = create().setMatrix(target)
      if (!close(solved.getMatrix(), target)) {
        throw new Error(`setMatrix must reproduce rotation order ${order} with ${JSON.stringify(rotation)}`)
      }
    }
  }
  let failed = false
  try { new FBX_transform(new FBX_properties()).setMatrix(scalem(1, 0, 1)) } catch { failed = true }
  if (!failed) throw new Error("setMatrix must reject zero scale")
  return { passed: true }
}

function runFBXModelTests() {
  const fbx = createFBXModelFixture()
  const models = fbx.getModels()
  const root = models.find(model => model.name === "root")
  const mesh = root.find("mesh")
  const bone = root.find(3n)
  if (!(root instanceof FBX_model) || mesh.parent !== root ||
      root.children.length !== 2 || !bone.isBone ||
      fbx.getModels() !== models || mesh.skins[0].clusters[0].bone !== bone ||
      mesh.skins[0].getInfluences(0)[0].weight !== 1 ||
      bone.bindPoses[0].getMatrix(bone).length !== 16 ||
      root.animations.length || fbx.getAnimations().length) {
    throw new Error("Model helpers must resolve hierarchy, shared instances, skins and bind poses")
  }
  const visited = new Set()
  const inspect = value => {
    if (!value || typeof value !== "object" || visited.has(value) || ArrayBuffer.isView(value)) return
    visited.add(value)
    if (value instanceof FBX_node || value instanceof FBX_property || Object.hasOwn(value, "nodes")) {
      throw new Error("No parser nodes or properties may escape through model helpers")
    }
    if (value instanceof Map) for (const entry of value.values()) inspect(entry)
    else for (const entry of Object.values(value)) inspect(entry)
    if (value instanceof FBX_model) { inspect(value.parent); inspect(value.children) }
  }
  inspect(models)
  const point = mult(mesh.getWorldMatrix(), vec4(0, 0, 0, 1))
  if (point[0] !== 10 || point[1] !== 20) throw new Error("Model world transforms must include parents")
  const translation = mesh.transform.translation
  translation[0] = 100
  if (mesh.transform.translation[0] !== 0) throw new Error("Transform reads must not expose mutable state")
  mesh.transform.setTranslation(1, 2, 3).setRotation(0, 0, 90).setScale(2, 2, 2)
  const moved = mult(mesh.getWorldMatrix(), vec4(1, 0, 0, 1))
  if (Math.abs(moved[0] - 11) > 1e-8 || Math.abs(moved[1] - 4) > 1e-8) {
    throw new Error("Model edits must apply scale, rotation and translation")
  }
  root.setVisible(false)
  if (mesh.isVisible()) throw new Error("Visibility must inherit from parents")
  let failed = false
  try { root.setParent(mesh) } catch (error) { failed = error.message.includes("cycles") }
  if (!failed) throw new Error("Cyclic model parenting must fail")
  failed = false
  try { mesh.transform.setScale(NaN, 1, 1) } catch (error) { failed = error.message.includes("finite") }
  if (!failed) throw new Error("Invalid model transforms must fail")
  return { passed: true }
}

// Load this script on project/index.html, then call runFBXLoaderTests().
async function runFBXLoaderTests() {
  function assert(condition, message) {
    if (!condition) throw new Error(message)
  }

  function uint32(value) {
    const bytes = new Uint8Array(4)
    new DataView(bytes.buffer).setUint32(0, value, true)
    return [...bytes]
  }

  function node(start, name, properties, count, nested = []) {
    const nameBytes = [...new TextEncoder().encode(name)]
    const length = 13 + nameBytes.length + properties.length + nested.length
    return [
      ...uint32(start + length), ...uint32(count),
      ...uint32(properties.length), nameBytes.length, ...nameBytes,
      ...properties, ...nested
    ]
  }

  function file(nodes, footer = []) {
    return new Uint8Array([
      ...new TextEncoder().encode('Kaydara FBX Binary  \0'),
      0x1a, 0, ...uint32(7400), ...nodes, ...new Uint8Array(13), ...footer
    ])
  }

  async function rejects(bytes, message) {
    let error
    try {
      await FBX.parse(bytes)
    } catch (caught) {
      error = caught
    }
    assert(error instanceof Error && error.message.includes(message),
      "Expected parser error: " + message)
  }

  const first = node(27, 'First', [], 0, new Uint8Array(13))
  const second = node(27 + first.length, 'Leaf', [73, ...uint32(1234)], 1)
  const siblings = await FBX.parse(file([...first, ...second], [1, 2, 3]))
  const siblingNodes = Object.values(siblings.nodes)
  assert(siblingNodes.length === 2, "Must stop at the top-level null record")
  assert(siblingNodes[1].name === 'Leaf', "Must not skip the sibling header")
  assert(siblingNodes[1].properties[0].value === 1234,
    "Must read an unaligned integer without skipping bytes")
  assert(siblingNodes[1].nullBytes === undefined ||
    siblingNodes[1].nullBytes.length === 0,
    "Leaf nodes do not require a null record")

  const text = [...new TextEncoder().encode('caf\u00e9')]
  const properties = [
    83, ...uint32(text.length), ...text,
    82, ...uint32(3), 0, 128, 255,
    102, ...uint32(1), ...uint32(0), ...uint32(4), 0, 0, 192, 63
  ]
  const values = (await FBX.parse(file(node(27, 'Values', properties, 3))))
    .nodes.Values.properties
  assert(values[0].value === 'caf\u00e9', "S properties must decode UTF-8")
  assert(values[1].value instanceof Uint8Array &&
    values[1].value.join(',') === '0,128,255', "R properties must preserve bytes")
  assert(values[2].value instanceof Float32Array && values[2].value[0] === 1.5,
    "Float arrays must not fall through to Float64Array")

  // zlib-compressed little-endian float32 values: [1.5, -2.25].
  const compressed = [120, 156, 99, 96, 56, 96, 207, 192, 32, 112, 0, 0, 6, 163, 1, 208]
  function arrayFile(payload, count, encoding = 1, length = payload.length) {
    return file(node(27, 'Array', [
      102, ...uint32(count), ...uint32(encoding), ...uint32(length), ...payload
    ], 1))
  }
  const floats = (await FBX.parse(arrayFile(compressed, 2)))
    .nodes.Array.properties[0].value
  assert(floats instanceof Float32Array && floats.length === 2 &&
    floats[0] === 1.5 && floats[1] === -2.25,
    "Compressed arrays must decode to the declared values")
  const empty = (await FBX.parse(arrayFile([120, 156, 3, 0, 0, 0, 0, 1], 0)))
    .nodes.Array.properties[0].value
  assert(empty.length === 0, "Empty compressed arrays must decode")
  await rejects(arrayFile(compressed, 3), "Decoded FBX array length mismatch")
  await rejects(arrayFile([0, 0, 192, 63], 2, 0), "Decoded FBX array length mismatch")
  await rejects(arrayFile(compressed, 2, 2), "Unsupported encoding: 2")
  await rejects(arrayFile(compressed, 2, 1, 100), "FBX array contents exceed file length")
  await rejects(file(node(27, 'Array', [102, 1, 2], 1)).subarray(0, -13),
    "Incomplete FBX array header")
  await rejects(arrayFile([255, 255, 255], 2), "")

  const nested = node(27 + 13 + 6, 'Child', [], 0)
  const parent = await FBX.parse(file(node(27, 'Parent', [], 0,
    [...nested, ...new Uint8Array(13)])))
  assert(parent.nodes.Parent.nodes.Child[0].name === 'Child',
    "Nested nodes must be parsed")

  await rejects(file(node(27, 'Bad', [], 0, [1])), "Incomplete FBX node null record")
  await rejects(file(node(27, 'Bad', [], 0, new Uint8Array(13).fill(1))),
    "Expected 13 null bytes")
  await rejects(file(second).subarray(0, 27), "Missing FBX top-level null record")
  const mismatch = file(node(27, 'Bad', [], 0))
  new DataView(mismatch.buffer).setUint32(35, 1, true)
  await rejects(mismatch, "FBX property list exceeds node end offset")
  const newer = file([])
  new DataView(newer.buffer).setUint32(23, 7500, true)
  await rejects(newer, "64-bit node headers")

  const response = await fetch('model.fbx')
  assert(response.ok, "Could not fetch model.fbx")
  const model = await FBX.parse(new Uint8Array(await response.arrayBuffer()))
  const modelNodes = Object.values(model.nodes)
  const names = modelNodes.map(entry => entry.name)
  assert(names[0] === 'FBXHeaderExtension' && names.includes('Objects') &&
    names.includes('Connections'), "Must parse the supplied model's top-level nodes")
  assert(modelNodes.every((entry, index) =>
    entry.start === (index === 0 ? 27 : modelNodes[index - 1].endOffset)),
    "All model node boundaries must be contiguous")
  return { passed: true, modelNodes: names, finalOffset: model.reader.offset }
}
