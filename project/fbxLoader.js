// sources:
// https://code.blender.org/2013/08/fbx-binary-file-format-specification/#binary-file-structure
// https://github.com/ufbx/ufbx/blob/master/ufbx.c
// https://github.com/ufbx/ufbx/blob/master/ufbx.h


class FBX_header {
  constructor(reader) {
    this.name = reader.readString(21)
    this.padding = reader.readBytes(2)
    this.version = reader.readUint32()

    
    if (this.name !== 'Kaydara FBX Binary  \0') {
      throw new Error('Invalid FBX header, name mismatch, expected "Kaydara FBX Binary  ", got "' + this.name + '"')
    }
    if (this.padding[0] != 0x1A || this.padding[1] != 0x00) {
      throw new Error("Invalid FBX header, padding mismatch, expected [0x1A, 0x00], got " + this.padding[0].toString(16) + ", " + this.padding[1].toString(16))
    }
    
    console.log("FBX header validated successfully, version: " + this.version)
  }
}

class FBX_property {
  constructor(type) {
    this.type = type
  }
}

class FBX_propertyPrimitive extends FBX_property {
  constructor(type, value) {
    super(type)
    this.value = value
  }
}

class FBX_propertyArray extends FBX_propertyPrimitive {
  constructor(type, value) {
    switch (type) {
      case 'f':
        value = new Float32Array(value.buffer)
        break
      case 'd':
        value = new Float64Array(value.buffer)
        break
      case 'l':
        value = new BigInt64Array(value.buffer)
        break
      case 'i':
        value = new Int32Array(value.buffer)
        break
      case 'b':
        value = new Uint8Array(value.buffer)
        break
      default:
        throw new Error("Unsupported array type: " + type)
    }
    super(type, value)
  }
}

class FBX_propertyRawArray extends FBX_propertyPrimitive {
  constructor(type, reader) {
    const length = reader.readUint32()
    if (length > reader.bytes.length - reader.offset) {
      throw new Error("FBX raw property exceeds file length")
    }
    const raw = reader.readBytes(length)
    super(type, type === 'S' ? new TextDecoder().decode(raw) : raw)
    this.length = length
    this.raw = raw
  }
}

async function FBX_propertyGenerator(reader) {
  const type = reader.readChar()
  switch (type) {
    // primitive types
    case 'Y': // signed 16bit
      return new FBX_propertyPrimitive(type, reader.readInt16())
    case 'C': // boolean
      return new FBX_propertyPrimitive(type, reader.readBoolean())
    case 'I': // signed 32bit
      return new FBX_propertyPrimitive(type, reader.readInt32())
    case 'F': // float 32 bit
      return new FBX_propertyPrimitive(type, reader.readFloat32())
    case 'D': // float 64 bit
      return new FBX_propertyPrimitive(type, reader.readFloat64())
    case 'L': // signed 64bit
      return new FBX_propertyPrimitive(type, reader.readInt64())
    
    // array types
    case 'f': // float 32 bit array
      return new FBX_propertyArray(type, await reader.FBX_array(false, 4))
    case 'd': // float 64 bit array
      return new FBX_propertyArray(type, await reader.FBX_array(false, 8))
    case 'l': // signed 64 bit array
      return new FBX_propertyArray(type, await reader.FBX_array(false, 8))
    case 'i': // signed 32 bit array
      return new FBX_propertyArray(type, await reader.FBX_array(false, 4))
    case 'b': // boolean array
      return new FBX_propertyArray(type, await reader.FBX_array(false, 1))
    case 'S': // string
    case 'R': // raw binary data
      return new FBX_propertyRawArray(type, reader)
    default:
      throw new Error("Unsupported FBX property type: " + type + ", number: " + type.charCodeAt(0))
  }
}

class FBX_node {
  constructor(reader) {
    this.start = reader.offset
    this.endOffset = reader.readUint32()
    this.numProperties = reader.readUint32()
    this.propertyListLen = reader.readUint32()
    this.nameLen = reader.readUint8()
    if (this.endOffset < reader.offset + this.nameLen ||
        this.endOffset > reader.bytes.length) {
      throw new Error("Invalid FBX node end offset: " + this.endOffset)
    }
    this.name = reader.readString(this.nameLen)
  }

  static async read(reader) {
    const node = new FBX_node(reader)
    const propertyEnd = reader.offset + node.propertyListLen
    if (propertyEnd > node.endOffset) {
      throw new Error("FBX property list exceeds node end offset")
    }
    node.properties = []
    for (let i = 0; i < node.numProperties; i++) {
      node.properties.push(await FBX_propertyGenerator(reader))
    }
    if (reader.offset !== propertyEnd) {
      throw new Error("FBX property list length mismatch")
    }
    // Only nodes with a nested-node list have a trailing null record.
    node.nodes = []
    if (reader.offset < node.endOffset) {
      if (node.endOffset - reader.offset < 13) {
        throw new Error("Incomplete FBX node null record")
      }
      while (reader.offset < node.endOffset - 13) {
        node.nodes.push(await FBX_node.read(reader))
      }
      node.nullBytes = reader.readBytes(13)
      if (node.nullBytes.some(byte => byte !== 0)) {
        throw new Error("Expected 13 null bytes at the end of the node")
      }
    }
    return node
  }
}

class FBX{
  constructor(bytes) {
    this.bytes = bytes
    this.reader = new ByteReader(bytes)
    this.header = new FBX_header(this.reader)
    if (this.header.version >= 7500) {
      throw new Error("FBX versions 7500 and newer require 64-bit node headers")
    }
    if (this.reader.offset != 27) {
      throw new Error("Unexpected FBX header length: " + this.reader.offset)
    }
    this.nodes = []
  }

  static async parse(bytes) {
    const fbx = new FBX(bytes)
    while (true) {
      if (fbx.bytes.length - fbx.reader.offset < 13) {
        throw new Error("Missing FBX top-level null record")
      }
      if (fbx.bytes.subarray(fbx.reader.offset, fbx.reader.offset + 13)
          .every(byte => byte === 0)) {
        fbx.reader.readBytes(13)
        break
      }
      fbx.nodes.push(await FBX_node.read(fbx.reader))
    }
    return fbx
  }
}

async function loadFBX(filePath) {
  const response = await fetch(filePath)
  const bytes = await response.bytes()
  if (!response.ok) {
    console.error('Failed to load FBX file:', response.statusText)
    return
  }
  const fbx = await FBX.parse(bytes)
  console.log(fbx)
  return fbx
}
window.onload = function() { loadFBX('model.fbx'); }