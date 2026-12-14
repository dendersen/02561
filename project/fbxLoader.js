// sources:
// https://code.blender.org/2013/08/fbx-binary-file-format-specification/#binary-file-structure
// https://github.com/ufbx/ufbx/blob/master/ufbx.c
// https://github.com/ufbx/ufbx/blob/master/ufbx.h


class FBX_header {
  /**
   * @param {ByteReader} reader 
   */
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
  /**
   * @param {char} type 
   */
  constructor(type) {
    this.type = type
  }
}

class FBX_propertyPrimitive extends FBX_property {
  /**
   * @param {char} type 
   * @param {*} value 
   */
  constructor(type, value) {
    super(type)
    this.value = value
  }
}

class FBX_propertyArray extends FBX_propertyPrimitive {
  /**
   * @param {char} type 
   * @param {*} value 
   */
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
  /**
   * @param {char} type 
   * @param {ByteReader} reader 
   */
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

/**
 * @param {ByteReader} reader 
 * @returns {FBX_property}
 */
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
  /**
   * @param {ByteReader} reader 
   */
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
    node.nodes = {}
    if (reader.offset < node.endOffset) {
      if (node.endOffset - reader.offset < 13) {
        throw new Error("Incomplete FBX node null record")
      }
      while (reader.offset < node.endOffset - 13) {
        const childNode = await FBX_node.read(reader)
        if (!(childNode.name in node.nodes)) {
          node.nodes[childNode.name] = [childNode]
        } else {
          node.nodes[childNode.name].push(childNode)
        }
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
  /**
   * @param {Uint8Array} bytes 
   */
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
    this.nodes = {}
  }
  /**
   * @param {Uint8Array} bytes 
   * @returns {Promise<FBX>}
   */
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
      
      const node = await FBX_node.read(fbx.reader)
      if (!(node.name in fbx.nodes)) {
        fbx.nodes[node.name] = node
      } else {
        throw new Error("Duplicate top-level FBX node: " + node.name)
      }
    }
    return fbx
  }
  getObjects() {
    return this.nodes["Objects"];
  }
  getVertexes() {
    let out = []
    for (let node in this.getObjects().nodes) {
      switch (node) {
        case "Geometry":
          out.push(geometryData(this.getObjects().nodes[node]));
          break;
        default:
          // console.warn(`Unhandled node type: ${node}`);
          break
      }
    }
    return out
  }
}

class FBX_unfoldAction {
  /**
   * @param {string} name name in case of error
   * @param {*} target target to apply the action on
   * @param {FBX_unfoldAction[]} actions list of actions to consider
   */
  apply(name, target, actions){
    if (actions.length == 0)
      return target;
    let temp = actions[0].apply(name, target, actions.slice(1))
    if (temp)
      return temp;
    return null;
  }
}
class FBX_unfoldNode extends FBX_unfoldAction {
  /**
   * @param {string[]} nodeNames node name to look for in the target
   * @param {boolean} only whether to only fail on other nodes
   * @param {boolean} exactCount whether to enforce exact count of nodes for each name
   * @param {number} count expected count of nodes for each name
   * @param {string[]} singles override for names of single nodes
   */
  constructor(nodeNames, only = true, exactCount = true, count = 1, singles = []) {
    super();
    if (!Array.isArray(nodeNames)) {
      nodeNames = [nodeNames];
    }
    this.nodeNames = nodeNames;
    this.only = only;
    this.exactCount = exactCount;
    this.count = count;
    this.singles = singles;
  }
  apply(name, target, actions) {
    let keys = Object.keys(target.nodes);
    if (this.only && keys.length != this.nodeNames.length){
      console.warn(`[${name}] Expected exactly ${this.nodeNames.length} nodes, found:`, keys.length);
      return null;
    }
    let nodeSets = {};
    for (let nodeName of this.nodeNames) {
      if (target.nodes[nodeName]) {
        nodeSets[nodeName] = target.nodes[nodeName]
      }else{
        console.warn(`[${name}] Node not found:`, nodeName);
        return null;
      }
    }
    for (let nodeName of this.nodeNames) {
      if (this.exactCount && nodeSets[nodeName].length != this.count) {
        console.warn(`[${name}] Expected exactly ${this.count} node(s) but found:`, nodeSets[nodeName].length, "of", nodeName);
        return null;
      }else{
        nodeSets[nodeName] = nodeSets[nodeName]
      }
    }
    let out = {}
    for (let nodeName of this.nodeNames) {
      let tempAll = []
      for (let node of nodeSets[nodeName]) {
        let temp = actions[0].apply(name, node, actions.slice(1))
        if (!temp) {
          console.warn(`[${name}] Failed to unfold node:`, nodeName, node);
          return null;
        }
        tempAll.push(temp)
      }

      if (this.singles.includes(nodeName)) {
        if (tempAll.length != 1) {
          console.warn(`[${name}] Expected exactly one node for single node:`, nodeName);
          return null;
        }
        out[nodeName] = tempAll[0];
      } else if (this.exactCount && this.count == 1) {
        out[nodeName] = tempAll[0];
      } else {
        out[nodeName] = tempAll;
      }
    }
    if (this.nodeNames.length == 1) {
      out = out[this.nodeNames[0]];
      return out; // Return the single node directly if only one node name is expected
    }
    return out;
  }
}
class FBX_unfoldProperty extends FBX_unfoldAction{
  /**
   * @param {boolean} exactCount 
   * @param {number} count 
   * @param {Class<FBX_property>} propertyType 
   */
  constructor(exactCount = true, count = 1, propertyType = FBX_property) {
    super();
    this.exactCount = exactCount;
    this.count = count;
    this.propertyType = propertyType;
  }
  apply(name, target, actions) {
    let properties = target.properties;
    if (this.exactCount && properties.length != this.count) {
      console.warn(`[${name}] Expected exactly ${this.count} properties but found:`, properties.length);
      return null;
    }
    let out = [];
    for (let prop of properties) {
      if (!(prop instanceof this.propertyType)) {
        console.warn(`[${name}] Property is not of type ${this.propertyType.name}:`, prop);
        return null;
      }
      out.push(prop.value);
    }
    for (let i = 0; i < out.length; i++) {
      out[i] = actions[0].apply(name, out[i], actions.slice(1));
      if (!out[i]) {
        console.warn(`[${name}] Failed to unfold property at index ${i}:`, out[i]);
        return null;
      }
    }
    if (this.exactCount && this.count == 1) {
      return out[0];
    }
    return out;
  }
}
class FBX_actionPerList extends FBX_unfoldAction{
  constructor(mustSingle = false, unpackSingle = false, unpackSingleReturn = true) {
    super();
    this.mustSingle = mustSingle;
    this.unpackSingle = unpackSingle;
    this.unpackSingleReturn = unpackSingleReturn;
  }
  apply(name, target, actions) {
    if (!Array.isArray(target)) {
      target = [target];
    }
    let results = [];
    for (let item of target) {
      let result = actions[0].apply(name, item, actions.slice(1));
      if (!result) {
        console.warn(`[${name}] Action failed for item:`, item);
        return null;
      }
      if (Array.isArray(result) && this.unpackSingleReturn && result.length == 1) {
        result = result[0];
      }
      results.push(result);
    }
    if (this.mustSingle && results.length != 1) {
      console.warn(`[${name}] Expected exactly one result but found:`, results.length);
      return null;
    }
    if (this.unpackSingle && results.length == 1) {
      return results[0];
    }
    return results;
  }
}
class FBX_unfoldSplit extends FBX_unfoldAction{
  /**
   * @param {string[][]} nameMap 
   */
  constructor(nameMap) {
    super();
    this.nameMap = nameMap;
    for (let map of this.nameMap) {
      if (!Array.isArray(map) || map.length != 2) {
        console.warn(`Invalid name map:`, map);
        return;
      }
    }
  }
  apply(name, target, actions) {
    let sourceName = ""
    let out = null;
    try {
      sourceName = target.name;
    } catch (e) {
      console.error(`Error processing target nodes for ${name}:`, e);
    }
    for (let map of this.nameMap) {
      let [sourceKey, targetKey] = map;
      if (sourceName == sourceKey) {
        let temp = unfold(targetKey, target, `${name} -> ${sourceName}`);
        if (!temp){
          console.warn(`[${name} -> ${sourceName}] Unfolder returned null for target key: ${targetKey}`);
          return null;
        }
        out = temp;
      }
    }
    if (!out) {
      console.warn(`[${name} -> ${sourceName}] No matching name map found for target:`, target);
      return null;
    }
    return actions[0].apply(`${name} -> ${sourceName}`, out, actions.slice(1));
  }
}

broken = ["LayerElementUV", "Properties70","LayerElementNormal","LayerElementMaterial"]
function unfold(key, data, name = undefined) {
  let def = (name) => [new FBX_unfoldNode(name, false), new FBX_unfoldProperty()];
  const unfoldMethods = {
    "Layer": [new FBX_unfoldNode("Layer", false), new FBX_unfoldNode(["LayerElement","Version"], true, false, 1, ["Version"]), new FBX_unfoldSplit([["Version","LayerVersion"],["LayerElement", "LayerElement"]])],
    "LayerElement": [new FBX_unfoldNode(["Type","TypedIndex"], false), new FBX_unfoldSplit([["Type","LayerElementType"],["TypedIndex", "LayerElementTypedIndex"]])],
    "LayerVersion": [new FBX_unfoldProperty()],
    "LayerElementType": [],
    "LayerElementTypedIndex": [],
  }
  if (name === undefined) {
    name = key;
  }
  let unfolder = def(name);
  if (Object.keys(unfoldMethods).includes(key)) {
    unfolder = unfoldMethods[key];
  }
  if (broken.includes(key)){
    return null;
  }
  
  unfolder.push(new FBX_unfoldAction())
  let handler = new FBX_unfoldAction()
  return handler.apply(name, data, unfolder)
}


/**
 * @param {FBX_node} objectNode 
 */
function geometryData(geometryNodes) {
  let groups = []
  let missing = []
  for (let geometryNode of geometryNodes) {
    let group = {}
    for (let key in geometryNode.nodes) {
      let result = unfold(key, geometryNode);
      if (result !== null) {
        group[key.toLowerCase()] = result;
      }
      else {
        missing.push([key, geometryNode])
      }
    }
    groups.push(group)
  }
  if (missing.length > 0) {
    console.warn("Missing geometry node keys:", missing);
  }
  console.log("Groups:", groups)
  return groups;
}

async function loadFBX(filePath) {
  const response = await fetch(filePath)
  const bytes = await response.bytes()
  if (!response.ok) {
    console.error('Failed to load FBX file:', response.statusText)
    return
  }
  const fbx = await FBX.parse(bytes)
  return fbx
}

