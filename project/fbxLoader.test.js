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
  if (unrigged.bones.length || unrigged.skins.length || unrigged.bindPoses.length) {
    throw new Error("Unrigged files must return empty deformation data")
  }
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
  assert(siblings.nodes.length === 2, "Must stop at the top-level null record")
  assert(siblings.nodes[1].name === 'Leaf', "Must not skip the sibling header")
  assert(siblings.nodes[1].properties[0].value === 1234,
    "Must read an unaligned integer without skipping bytes")
  assert(siblings.nodes[1].nullBytes === undefined ||
    siblings.nodes[1].nullBytes.length === 0,
    "Leaf nodes do not require a null record")

  const text = [...new TextEncoder().encode('caf\u00e9')]
  const properties = [
    83, ...uint32(text.length), ...text,
    82, ...uint32(3), 0, 128, 255,
    102, ...uint32(1), ...uint32(0), ...uint32(4), 0, 0, 192, 63
  ]
  const values = (await FBX.parse(file(node(27, 'Values', properties, 3))))
    .nodes[0].properties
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
    .nodes[0].properties[0].value
  assert(floats instanceof Float32Array && floats.length === 2 &&
    floats[0] === 1.5 && floats[1] === -2.25,
    "Compressed arrays must decode to the declared values")
  const empty = (await FBX.parse(arrayFile([120, 156, 3, 0, 0, 0, 0, 1], 0)))
    .nodes[0].properties[0].value
  assert(empty.length === 0, "Empty compressed arrays must decode")
  await rejects(arrayFile(compressed, 3), "Decoded FBX array length mismatch")
  await rejects(arrayFile([0, 0, 192, 63], 2, 0), "Decoded FBX array length mismatch")
  await rejects(arrayFile(compressed, 2, 2), "Unsupported encoding: 2")
  await rejects(arrayFile(compressed, 2, 1, 100), "FBX array contents exceed file length")
  await rejects(file(node(27, 'Array', [102, 1, 2], 1)).subarray(0, -13),
    "Incomplete FBX array header")
  const corrupt = [...compressed]
  corrupt[corrupt.length - 1] ^= 1
  await rejects(arrayFile(corrupt, 2), "")

  const nested = node(27 + 13 + 6, 'Child', [], 0)
  const parent = await FBX.parse(file(node(27, 'Parent', [], 0,
    [...nested, ...new Uint8Array(13)])))
  assert(parent.nodes[0].nodes[0].name === 'Child',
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
  const names = model.nodes.map(entry => entry.name)
  assert(names[0] === 'FBXHeaderExtension' && names.includes('Objects') &&
    names.includes('Connections'), "Must parse the supplied model's top-level nodes")
  assert(model.nodes.every((entry, index) =>
    entry.start === (index === 0 ? 27 : model.nodes[index - 1].endOffset)),
    "All model node boundaries must be contiguous")
  return { passed: true, modelNodes: names, finalOffset: model.reader.offset }
}
