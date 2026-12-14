// AI made test scripts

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
