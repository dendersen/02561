// sources:
// https://code.blender.org/2013/08/fbx-binary-file-format-specification/#binary-file-structure
// https://github.com/ufbx/ufbx/blob/master/ufbx.c
// https://github.com/ufbx/ufbx/blob/master/ufbx.h

/**
 * @typedef {Float32Array | Float64Array | BigInt64Array | Int32Array | Uint8Array} FBXTypedArray
 * @typedef {string | number | boolean | bigint | FBXTypedArray} FBXPropertyValue
 * @typedef {FBXPropertyValue | FBXPropertyValue[]} FBXPropertyData
 * @typedef {[name: string, type: string, label: string, flags: string, ...values: FBXPropertyValue[]]} FBXPropertyEntry
 * @typedef {{type: string, label: string, flags: string, values: FBXPropertyValue[]}} FBXPropertyDefinition
 * @typedef {{name: string, type: string, label: string, flags: string, value: FBXPropertyData}} FBXPropertyDescription
 * @typedef {number[][]} FBXMatrix
 * @typedef {FBX_node & {properties: FBX_propertyPrimitive[], nodes: Record<string, FBXParsedNode[]>, nullBytes?: Uint8Array}} FBXParsedNode
 * @typedef {{index?: number, name?: string, mapping: string, reference: string, colors: Float64Array, colorIndex?: Int32Array}} FBXColorLayer
 * @typedef {{mapping: string, reference: string, materials: Int32Array}} FBXMaterialLayer
 * @typedef {{index?: number, name?: string, mapping: string, reference: string, uv: Float64Array, uvIndex?: Int32Array}} FBXUVLayer
 * @typedef {{id: bigint, name: string, relativeFilename: string, fileName: string, uvSet: string | null, content: Uint8Array | null}} FBXTextureData
 * @typedef {{id: bigint, name: string, properties70: FBXPropertyEntry[] | null, diffuseTexture?: FBXTextureData | null, transparencyTexture?: FBXTextureData | null}} FBXMaterialData
 * @typedef {{id: bigint, name: string, type: string, properties70: FBXPropertyEntry[] | null, materials: FBXMaterialData[]}} FBXModelData
 * @typedef {{id: bigint, name: string, type: string, parentId: bigint | null, properties70: FBXPropertyEntry[]}} FBXBoneData
 * @typedef {{id: bigint, name: string, translation: number[], rotation: number[]}} FBXBoneTransform
 * @typedef {Object} FBXClusterData
 * @property {bigint} id
 * @property {string} name
 * @property {bigint} boneId
 * @property {Int32Array} indices
 * @property {Float64Array} weights
 * @property {Float64Array} transform
 * @property {Float64Array} transformLink
 * @property {Float64Array | null} transformAssociateModel
 * @property {FBXPropertyValue | null} mode
 */
/**
 * @typedef {{id: bigint, name: string, geometryIds: bigint[], clusters: FBXClusterData[]}} FBXSkinData
 * @typedef {{id: bigint, name: string, nodes: {modelId: bigint, matrix: Float64Array}[]}} FBXBindPoseData
 * @typedef {{id: bigint, name: string, nodes: {modelId: bigint, matrix: Float64Array, isLocal: boolean}[]}} FBXRestPoseData
 * @typedef {{bones: FBXBoneData[], skins: FBXSkinData[], bindPoses: FBXBindPoseData[], restPoses: FBXRestPoseData[]}} FBXDeformations
 * @typedef {Omit<FBXClusterData, "boneId"> & {bone: FBX_model}} FBXSkinCluster
 * @typedef {{bone: FBX_model, weight: number}} FBXInfluence
 * @typedef {{id: bigint, name: string, type: string, property: string, model: FBX_model | null}} FBXAnimationTarget
 * @typedef {Object} FBXGeometryData
 * @property {Float64Array} [vertices]
 * @property {Int32Array} [polygonvertexindex]
 * @property {FBXColorLayer[]} [layerelementcolor]
 * @property {FBXMaterialLayer[]} [layerelementmaterial]
 * @property {FBXUVLayer[]} [layerelementuv]
 * @property {FBXPropertyEntry[]} [properties70]
 * @property {FBXModelData[]} models
 * @property {FBXSkinData[]} [skins]
 */
/**
 * @template {FBXPropertyValue} T
 * @typedef {FBX_propertyPrimitive & {value: T}} FBXValueProperty
 */
/**
 * @template T
 * @typedef {T extends number ? number : T extends string ? string : T extends boolean ? boolean : T} FBXPropertyResult
 */
/**
 * @typedef {Omit<FBXParsedNode, "properties"> & {properties: [FBXValueProperty<bigint>, FBXValueProperty<string>, FBXValueProperty<string>, ...FBX_propertyPrimitive[]]}} FBXObjectNode
 * @typedef {Omit<FBXParsedNode, "nodes"> & {nodes: Record<string, FBXObjectNode[]>}} FBXObjectsNode
 * @typedef {Omit<FBXParsedNode, "properties"> & {properties: [FBXValueProperty<string>, FBXValueProperty<bigint>, FBXValueProperty<bigint>, ...FBX_propertyPrimitive[]]}} FBXConnectionNode
 * @typedef {Omit<FBXParsedNode, "nodes"> & {nodes: {C?: FBXConnectionNode[]}}} FBXConnectionsNode
 */

class FBX_header {
  /**
   * @param {ByteReader} reader 
   */
  constructor(reader) {
    this.name = reader.readString(21)
    this.padding = reader.readBytes(2)
    this.version = reader.readUint32()

    if (this.name !== 'Kaydara FBX Binary  \0') {
      throw new Error(`Invalid FBX header, name mismatch, expected "Kaydara FBX Binary  ", got "${this.name}"`)
    }
    if (this.padding[0] !== 0x1A || this.padding[1] !== 0x00) {
      throw new Error("Invalid FBX header, padding mismatch, expected [0x1A, 0x00], got " + this.padding[0].toString(16) + ", " + this.padding[1].toString(16))
    }
  }
}

class FBX_property {
  /**
   * @param {string} type
   */
  constructor(type) {
    this.type = type
  }
}

class FBX_propertyPrimitive extends FBX_property {
  /**
   * @param {string} type
   * @param {FBXPropertyValue} value
   */
  constructor(type, value) {
    super(type)
    this.value = value
  }
}

class FBX_propertyArray extends FBX_propertyPrimitive {
  /**
   * @param {string} type
   * @param {FBXTypedArray} value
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
   * @param {string} type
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
 * @returns {Promise<FBX_propertyPrimitive>}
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

  /**
   * @param {ByteReader} reader
   * @returns {Promise<FBXParsedNode>}
   */
  static async read(reader) {
    const node = /** @type {FBXParsedNode} */ (new FBX_node(reader))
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
  /** @type {FBX_model[] | undefined} */
  #models;
  /** @type {FBX_animation[] | undefined} */
  #animations;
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
    if (this.reader.offset !== 27) {
      throw new Error("Unexpected FBX header length: " + this.reader.offset)
    }
    /** @type {Record<string, FBXParsedNode> & {Objects?: FBXObjectsNode, Connections?: FBXConnectionsNode}} */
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
  /**
   * @returns {FBXObjectsNode | undefined}
   */
  getObjects() {
    return this.nodes["Objects"];
  }
  /**
   * Extract skinning data without applying it. IDs stay BigInt.
   * Cluster indices address original Geometry control points, before corner splitting.
   * Matrices retain FBX's flat column-major layout, coordinate system and units.
   * Rest-pose entries preserve their Local flag; absent flags mean global space.
   * @returns {FBXDeformations}
   */
  getDeformations() {
    const objectsNode = this.getObjects();
    if (!objectsNode) throw new Error("FBX file does not contain an 'Objects' node.");
    const objects = objectsNode.nodes;
    const models = new Map((objects.Model || []).map(node => [node.properties[0].value, node]));
    const geometries = new Map((objects.Geometry || []).map(node => [node.properties[0].value, node]));
    const deformers = new Map((objects.Deformer || []).map(node => [node.properties[0].value, node]));
    /** @type {Map<bigint, bigint[]>} */
    const children = new Map();
    /** @type {Map<bigint, bigint[]>} */
    const parents = new Map();
    for (const connection of this.nodes.Connections?.nodes.C || []) {
      const [kind, source, destination] = /** @type {[string, bigint, bigint]} */ (connection.properties.map(property => property.value));
      if (kind !== "OO") continue;
      if (!children.has(destination)) children.set(destination, []);
      if (!parents.has(source)) parents.set(source, []);
      children.get(destination).push(source);
      parents.get(source).push(destination);
    }
    /**
     * @template {FBXPropertyValue} T
     * @param {FBXParsedNode | FBXObjectNode} node
     * @param {string} key
     * @returns {T | undefined}
     */
    const read = (node, key) => {
      const entries = node.nodes[key];
      if (!entries) return undefined;
      if (entries.length !== 1 || entries[0].properties.length !== 1) {
        throw new Error(`Invalid FBX deformation field ${key}.`);
      }
      return /** @type {T} */ (entries[0].properties[0].value);
    };
    /**
     * @param {FBXParsedNode | FBXObjectNode} node
     * @param {string} key
     * @param {boolean} [required=true]
     * @returns {Float64Array | null}
     */
    const matrix = (node, key, required = true) => {
      const value = read(node, key);
      if (value === undefined && !required) return null;
      if (!(value instanceof Float64Array) || value.length !== 16 || !value.every(Number.isFinite)) {
        throw new Error(`Invalid FBX deformation matrix ${key}.`);
      }
      return value;
    };
    /** @type {Set<bigint>} */
    const boneIds = new Set();
    /** @param {bigint} id @returns {void} */
    const addBone = id => {
      while (models.has(id) && !boneIds.has(id)) {
        boneIds.add(id);
        id = (parents.get(id) || []).find(parent => models.has(parent));
      }
    };
    for (const [id, model] of models) {
      if (model.properties[2].value === "LimbNode") addBone(id);
    }
    /** @type {FBXSkinData[]} */
    const skins = [];
    for (const [id, skin] of deformers) {
      if (skin.properties[2].value !== "Skin") continue;
      const geometryIds = (parents.get(id) || []).filter(parent => geometries.has(parent));
      if (geometryIds.length === 0) throw new Error(`FBX skin ${id} has no geometry.`);
      /** @type {FBXClusterData[]} */
      const clusters = [];
      for (const clusterId of children.get(id) || []) {
        const cluster = deformers.get(clusterId);
        if (!cluster || cluster.properties[2].value !== "Cluster") continue;
        const links = (children.get(clusterId) || []).filter(child => models.has(child));
        if (links.length !== 1) throw new Error(`FBX cluster ${clusterId} must link to one bone.`);
        const indices = /** @type {Int32Array | undefined} */ (read(cluster, "Indexes"));
        const weights = /** @type {Float64Array | undefined} */ (read(cluster, "Weights"));
        if ((indices === undefined) !== (weights === undefined) ||
            (indices !== undefined && (!(indices instanceof Int32Array) ||
              !(weights instanceof Float64Array) || indices.length !== weights.length ||
              !weights.every(weight => Number.isFinite(weight) && weight >= 0)))) {
          throw new Error(`Invalid FBX cluster ${clusterId} indices or weights.`);
        }
        for (const geometryId of geometryIds) {
          const vertices = /** @type {Float64Array | undefined} */ (read(geometries.get(geometryId), "Vertices"));
          if (!vertices || indices?.some(index => index < 0 || index >= vertices.length / 3)) {
            throw new Error(`FBX cluster ${clusterId} has invalid geometry control-point indices.`);
          }
        }
        addBone(links[0]);
        clusters.push({
          id: clusterId,
          name: cluster.properties[1].value,
          boneId: links[0],
          indices: indices ?? new Int32Array(),
          weights: weights ?? new Float64Array(),
          transform: matrix(cluster, "Transform"),
          transformLink: matrix(cluster, "TransformLink"),
          transformAssociateModel: matrix(cluster, "TransformAssociateModel", false),
          mode: read(cluster, "Mode") ?? null
        });
      }
      skins.push({ id, name: skin.properties[1].value, geometryIds, clusters });
    }
    /** @type {FBXBoneData[]} */
    const bones = Array.from(boneIds, id => {
      const model = models.get(id);
      const parentIds = (parents.get(id) || []).filter(parent => models.has(parent));
      if (parentIds.length > 1) throw new Error(`FBX bone ${id} has multiple parents.`);
      return {
        id, name: model.properties[1].value, type: model.properties[2].value,
        parentId: parentIds[0] ?? null,
        properties70: model.nodes.Properties70 ? unfold("Properties70", model) : []
      };
    });
    /**
     * @param {FBXParsedNode} node
     * @param {"bind" | "rest"} type
     * @returns {{modelId: bigint, matrix: Float64Array}}
     */
    const readPoseEntry = (node, type) => {
      const modelId = /** @type {bigint} */ (read(node, "Node"));
      if (!models.has(modelId)) throw new Error(`FBX ${type} pose references missing model ${modelId}.`);
      return { modelId, matrix: matrix(node, "Matrix") };
    };
    const bindPoses = (objects.Pose || []).filter(pose => pose.properties[2].value === "BindPose")
      .map(pose => ({
        id: pose.properties[0].value,
        name: pose.properties[1].value,
        nodes: (pose.nodes.PoseNode || []).map(node => readPoseEntry(node, "bind"))
      }));
    const restPoses = (objects.Pose || []).filter(pose => pose.properties[2].value === "RestPose")
      .map(pose => ({
        id: pose.properties[0].value,
        name: pose.properties[1].value,
        nodes: (pose.nodes.PoseNode || []).map(node => {
          const entry = readPoseEntry(node, "rest");
          const local = read(node, "Local");
          if (local !== undefined && local !== true && local !== false && local !== 0 && local !== 1) {
            throw new Error(`Invalid FBX rest pose Local flag for model ${entry.modelId}.`);
          }
          return { ...entry, isLocal: local === true || local === 1 };
        })
      }));
    return { bones, skins, bindPoses, restPoses };
  }
  // Each geometry includes its connected models and their unfolded Properties70.
  /** @returns {FBXGeometryData[][]} */
  getGeometry() {
    const objectsNode = this.getObjects();
    if (!objectsNode) throw new Error("FBX file does not contain an 'Objects' node.");
    const objects = objectsNode.nodes;
    const models = new Map((objects.Model || []).map(model =>
      [model.properties[0].value, model]
    ));
    const materials = new Map((objects.Material || []).map(material =>
      [material.properties[0].value, material]
    ));
    const connections = (this.nodes.Connections?.nodes.C || []).map(connection =>
      /** @type {[string, bigint, bigint, string?]} */ (connection.properties.map(property => property.value)));
    const textures = readTextures(objects, connections);
    /** @type {Map<bigint, FBXTextureData>} */
    const diffuseTextures = new Map();
    /** @type {Map<bigint, FBXTextureData>} */
    const transparencyTextures = new Map();
    for (const [kind, source, destination, property] of connections) {
      if (kind !== "OP" || !textures.has(source)) continue;
      // Layered textures are not blended; the first connected one is used.
      const slot = property === "DiffuseColor" ? diffuseTextures
        : property === "TransparencyFactor" ? transparencyTextures : null;
      if (slot && !slot.has(destination)) slot.set(destination, textures.get(source));
    }
    /** @type {Map<bigint, FBXMaterialData[]>} */
    const modelMaterials = new Map();
    for (const [kind, source, destination] of connections) {
      if (kind !== "OO" || !materials.has(source) || !models.has(destination)) continue;
      if (!modelMaterials.has(destination)) modelMaterials.set(destination, []);
      const material = materials.get(source);
      modelMaterials.get(destination).push({
        id: source,
        name: material.properties[1].value,
        properties70: material.nodes.Properties70 ? unfold("Properties70", material) : null,
        diffuseTexture: diffuseTextures.get(source) || null,
        transparencyTexture: transparencyTextures.get(source) || null
      });
    }
    const geometryIds = new Set((objects.Geometry || []).map(geometry => geometry.properties[0].value));
    const { skins } = this.getDeformations();
    /** @type {Map<bigint, FBXModelData[]>} */
    const geometryModels = new Map();
    for (const connection of this.nodes.Connections?.nodes.C || []) {
      const [kind, source, destination] = /** @type {[string, bigint, bigint]} */ (connection.properties.map(property => property.value));
      if (kind !== "OO" || !geometryIds.has(source) || !models.has(destination)) {
        continue;
      }
      if (!geometryModels.has(source)) {
        geometryModels.set(source, []);
      }
      const model = models.get(destination);
      geometryModels.get(source).push({
        id: destination,
        name: model.properties[1].value,
        type: model.properties[2].value,
        properties70: model.nodes.Properties70 ? unfold("Properties70", model) : null,
        materials: modelMaterials.get(destination) || []
      });
    }
    if (!Object.hasOwn(objects, "Geometry")) return [];
    const groups = geometryData(objects.Geometry, geometryModels);
    for (let i = 0; i < groups.length; i++) {
      const id = objects.Geometry[i].properties[0].value;
      groups[i].skins = skins.filter(skin => skin.geometryIds.includes(id));
    }
    return [groups];
  }
  /**
   * Snapshot current local bone transforms, including edits through model helpers.
   * Translation uses original FBX units; Euler rotation uses degrees.
   * Returned arrays are copies. This does not evaluate animation clips.
   * @returns {FBXBoneTransform[]}
   */
  getBoneTransforms() {
    return this.getModels().filter(model => model.isBone).map(bone => ({
      id: bone.id,
      name: bone.name,
      translation: bone.transform.translation,
      rotation: bone.transform.rotation
    }));
  }
  /**
   * Extract clips without applying them. Layers retain their blend/mute/weight
   * properties; channels retain FBX property/component names and original units.
   * Curve times are seconds, with original BigInt keyTimes preserved.
   * Clips are also shared through each targeted model's animations array.
   * @returns {FBX_animation[]}
   * @example
   * const clips = fbx.getAnimations();
   * const channel = clips[0].layers[0].channels[0];
   * const xCurve = channel.curves.get("d|X");
   */
  getAnimations() {
    if (!this.#animations) this.getModels();
    return this.#animations;
  }
  /**
   * @param {Map<bigint, FBX_model>} models
   * @returns {FBX_animation[]}
   */
  #readAnimations(models) {
    const objects = this.getObjects().nodes;
    const curves = new Map((objects.AnimationCurve || []).map(node =>
      [node.properties[0].value, new FBX_animationCurve(node)]));
    const channels = new Map((objects.AnimationCurveNode || []).map(node =>
      [node.properties[0].value, new FBX_animationChannel(node)]));
    const layers = new Map((objects.AnimationLayer || []).map(node =>
      [node.properties[0].value, new FBX_animationLayer(node)]));
    const stacks = new Map((objects.AnimationStack || []).map(node => [node.properties[0].value, node]));
    /** @type {Map<bigint, FBX_animationLayer[]>} */
    const stackLayers = new Map();
    /** @type {Map<bigint, Omit<FBXAnimationTarget, "property">>} */
    const targets = new Map();
    for (const [type, nodes] of Object.entries(objects)) {
      for (const node of nodes) {
        const [id, name] = node.properties.map(property => property.value);
        if (typeof id === "bigint" && typeof name === "string") {
          targets.set(id, { id, name: name.split("\0")[0], type, model: models.get(id) ?? null });
        }
      }
    }
    for (const connection of this.nodes.Connections?.nodes.C || []) {
      const [kind, source, destination, property] = connection.properties.map(entry => entry.value);
      if (typeof source !== "bigint" || typeof destination !== "bigint") {
        throw new Error("Invalid FBX animation connection IDs.");
      }
      if (curves.has(source)) {
        const channel = channels.get(destination);
        if (kind !== "OP" || !channel || typeof property !== "string" || !property) {
          throw new Error(`FBX animation curve ${source} has an invalid channel connection.`);
        }
        if (channel.curves.has(property)) {
          throw new Error(`Duplicate FBX animation component ${property} on channel ${destination}.`);
        }
        channel.curves.set(property, curves.get(source));
      } else if (channels.has(source)) {
        const channel = channels.get(source);
        if (kind === "OO" && layers.has(destination)) {
          layers.get(destination).channels.push(channel);
        } else if (kind === "OP" && targets.has(destination) && typeof property === "string" && property) {
          channel.targets.push({ ...targets.get(destination), property });
        } else {
          throw new Error(`FBX animation channel ${source} has an invalid layer or target connection.`);
        }
      } else if (layers.has(source)) {
        if (kind !== "OO" || !stacks.has(destination)) {
          throw new Error(`FBX animation layer ${source} references a missing stack.`);
        }
        if (!stackLayers.has(destination)) stackLayers.set(destination, []);
        stackLayers.get(destination).push(layers.get(source));
      }
    }
    return Array.from(stacks, ([id, node]) => {
      const animation = new FBX_animation(node, stackLayers.get(id) || []);
      const animatedModels = new Set(animation.layers.flatMap(layer =>
        layer.channels.flatMap(channel => channel.targets.flatMap(target => target.model ? [target.model] : []))));
      for (const model of animatedModels) model.animations.push(animation);
      return animation;
    });
  }
  /** @returns {FBX_model[]} */
  getModels(){
    if (this.#models) return this.#models;
    const objectsNode = this.getObjects();
    if (!objectsNode) throw new Error("FBX file does not contain an 'Objects' node.");
    const objects = objectsNode.nodes;
    const settings = this.nodes.GlobalSettings;
    const globalProperties = new FBX_properties(settings?.nodes.Properties70
      ? unfold("Properties70", settings) : []);
    const unitScale = globalProperties.get("UnitScaleFactor", 1) / 100;
    if (!Number.isFinite(unitScale) || unitScale <= 0) throw new Error("Invalid FBX UnitScaleFactor.");
    const models = new Map((objects.Model || []).map(node => {
      const [id, name, type] = /** @type {[bigint, string, string]} */ (node.properties.map(property => property.value));
      return [id, new FBX_model(id, name, type, node.nodes.Properties70
        ? unfold("Properties70", node) : [], unitScale)];
    }));
    for (const connection of this.nodes.Connections?.nodes.C || []) {
      const [kind, source, destination] = /** @type {[string, bigint, bigint]} */ (connection.properties.map(property => property.value));
      if (kind === "OO" && models.has(source) && models.has(destination)) {
        const model = models.get(source);
        if (model.parent) throw new Error(`FBX model ${source} has multiple parents.`);
        model.setParent(models.get(destination));
      }
    }
    const materials = new Map();
    const geometries = this.getGeometry()[0] || [];
    for (let i = 0; i < geometries.length; i++) {
      const group = geometries[i];
      const node = objects.Geometry[i];
      const geometry = new FBX_geometry(node.properties[0].value, node.properties[1].value, group);
      for (const entry of group.models) {
        const model = models.get(entry.id);
        model.geometries.push(geometry);
        // Material slots belong to a model instance, not to the shared geometry.
        if (model.materials.length === 0) {
          for (const entryMaterial of entry.materials) {
            if (!materials.has(entryMaterial.id)) {
              materials.set(entryMaterial.id, new FBX_material(entryMaterial));
            }
            model.materials.push(materials.get(entryMaterial.id));
          }
        }
      }
      geometry.skins = group.skins.map(skin => new FBX_skin(skin, models));
    }
    const { bindPoses, restPoses } = this.getDeformations();
    for (const pose of bindPoses) {
      const bindPose = new FBX_bindPose(pose);
      for (const entry of pose.nodes) models.get(entry.modelId).bindPoses.push(bindPose);
    }
    for (const pose of restPoses) {
      const restPose = new FBX_restPose(pose);
      for (const entry of pose.nodes) models.get(entry.modelId).restPoses.push(restPose);
    }
    const animations = this.#readAnimations(models);
    this.#models = Array.from(models.values());
    this.#animations = animations;
    return this.#models;
  }
}

class FBX_unfoldAction {
  /**
   * @param {string} name name in case of error
   * @param {unknown} target target to apply the action on
   * @param {FBX_unfoldAction[]} actions list of actions to consider
   * @returns {unknown}
   */
  apply(name, target, actions){
    if (actions.length == 0)
      return target;
    const result = actions[0].apply(name, target, actions.slice(1));
    return result === null || result === undefined ? null : result;
  }
}
class FBX_unfoldNode extends FBX_unfoldAction {
  /**
   * @param {string | string[]} nodeNames node name to look for in the target
   * @param {boolean} [only=true] whether to only fail on other nodes
   * @param {boolean} [exactCount=true] whether to enforce exact count of nodes for each name
   * @param {number} [count=1] expected count of nodes for each name
   * @param {string[]} [singles=[]] override for names of single nodes
   * @param {boolean} [allowEmpty=false] whether an empty node list is valid
   */
  constructor(nodeNames, only = true, exactCount = true, count = 1, singles = [], allowEmpty = false) {
    super();
    if (!Array.isArray(nodeNames)) {
      nodeNames = [nodeNames];
    }
    this.nodeNames = nodeNames;
    this.only = only;
    this.exactCount = exactCount;
    this.count = count;
    this.singles = singles;
    this.allowEmpty = allowEmpty;
  }
  /**
   * @param {string} name
   * @param {FBXParsedNode | FBXObjectNode} target
   * @param {FBX_unfoldAction[]} actions
   * @returns {unknown}
   */
  apply(name, target, actions) {
    let keys = Object.keys(target.nodes);
    if (this.allowEmpty && keys.length == 0) {
      return [];
    }
    if (this.only && keys.length != this.nodeNames.length){
      console.warn(`[${name}] Expected exactly ${this.nodeNames.length} nodes, found:`, keys.length);
      return null;
    }
    let nodeSets = {};
    for (let nodeName of this.nodeNames) {
      if (target.nodes[nodeName]) {
        nodeSets[nodeName] = target.nodes[nodeName]
      } else {
        console.warn(`[${name}] Node not found:`, nodeName);
        return null;
      }
    }
    for (let nodeName of this.nodeNames) {
      if (this.exactCount && nodeSets[nodeName].length != this.count) {
        console.warn(`[${name}] Expected exactly ${this.count} node(s) but found:`, nodeSets[nodeName].length, "of", nodeName);
        return null;
      }
    }
    let out = {}
    for (let nodeName of this.nodeNames) {
      let tempAll = []
      for (let node of nodeSets[nodeName]) {
        const temp = actions[0].apply(name, node, actions.slice(1));
        if (temp === null || temp === undefined) {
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
   * @param {boolean} [exactCount=true]
   * @param {number} [count=1]
   * @param {typeof FBX_property} [propertyType=FBX_property]
   */
  constructor(exactCount = true, count = 1, propertyType = FBX_property) {
    super();
    this.exactCount = exactCount; 
    this.count = count;
    this.propertyType = propertyType;
  }
  /**
   * @param {string} name
   * @param {FBXParsedNode} target
   * @param {FBX_unfoldAction[]} actions
   * @returns {unknown}
   */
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
      if (out[i] === null || out[i] === undefined) {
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
  /**
   * @param {boolean} [mustSingle=false]
   * @param {boolean} [unpackSingle=false]
   * @param {boolean} [unpackSingleReturn=true]
   */
  constructor(mustSingle = false, unpackSingle = false, unpackSingleReturn = true) {
    super();
    this.mustSingle = mustSingle;
    this.unpackSingle = unpackSingle;
    this.unpackSingleReturn = unpackSingleReturn;
  }
  /**
   * @param {string} name
   * @param {unknown} target
   * @param {FBX_unfoldAction[]} actions
   * @returns {unknown}
   */
  apply(name, target, actions) {
    if (!Array.isArray(target)) {
      target = [target];
    }
    let results = [];
    for (let item of /** @type {unknown[]} */ (target)) {
      let result = actions[0].apply(name, item, actions.slice(1));
      if (result === null || result === undefined) {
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
  /**
   * @param {string} name
   * @param {FBXParsedNode} target
   * @param {FBX_unfoldAction[]} actions
   * @returns {unknown}
   */
  apply(name, target, actions) {
    const sourceName = target.name;
    let out = null;
    for (const map of this.nameMap) {
      let [sourceKey, targetKey] = map;
      if (sourceName === sourceKey) {
        const temp = unfold(targetKey, target, `${name} -> ${sourceName}`);
        if (temp === null || temp === undefined) {
          console.warn(`[${name} -> ${sourceName}] Unfolder returned null for target key: ${targetKey}`);
          return null;
        }
        out = temp;
      }
    }
    if (out === null) {
      console.warn(`[${name} -> ${sourceName}] No matching name map found for target:`, target);
      return null;
    }
    return actions[0].apply(`${name} -> ${sourceName}`, out, actions.slice(1));
  }
}

class FBX_unfoldColorLayer extends FBX_unfoldAction {
  /**
   * @param {string} name
   * @param {FBXParsedNode} target
   * @param {FBX_unfoldAction[]} actions
   * @returns {unknown}
   */
  apply(name, target, actions) {
    /**
     * @param {string} key
     * @param {boolean} [required=true]
     * @returns {FBXPropertyValue | undefined}
     */
    const read = (key, required = true) => {
      const nodes = target.nodes[key];
      if (!nodes && !required) return undefined;
      if (!nodes || nodes.length !== 1 || nodes[0].properties.length !== 1) {
        throw new Error(`[${name}] Invalid or missing ${key} in color layer.`);
      }
      return nodes[0].properties[0].value;
    };
    const result = {
      index: target.properties[0]?.value,
      name: read("Name", false),
      mapping: read("MappingInformationType"),
      reference: read("ReferenceInformationType"),
      colors: read("Colors"),
      colorIndex: read("ColorIndex", false)
    };
    return actions[0].apply(name, result, actions.slice(1));
  }
}

class FBX_unfoldUVLayer extends FBX_unfoldAction {
  /**
   * @param {string} name
   * @param {FBXParsedNode} target
   * @param {FBX_unfoldAction[]} actions
   * @returns {unknown}
   */
  apply(name, target, actions) {
    /**
     * @param {string} key
     * @param {boolean} [required=true]
     * @returns {FBXPropertyValue | undefined}
     */
    const read = (key, required = true) => {
      const nodes = target.nodes[key];
      if (!nodes && !required) return undefined;
      if (!nodes || nodes.length !== 1 || nodes[0].properties.length !== 1) {
        throw new Error(`[${name}] Invalid or missing ${key} in UV layer.`);
      }
      return nodes[0].properties[0].value;
    };
    const layerName = read("Name", false);
    const result = {
      index: target.properties[0]?.value,
      name: typeof layerName === "string" ? layerName.split("\0")[0] : undefined,
      mapping: read("MappingInformationType"),
      reference: read("ReferenceInformationType"),
      uv: read("UV"),
      uvIndex: read("UVIndex", false)
    };
    return actions[0].apply(name, result, actions.slice(1));
  }
}

class FBX_unfoldMaterialLayer extends FBX_unfoldAction {
  /**
   * @param {string} name
   * @param {FBXParsedNode} target
   * @param {FBX_unfoldAction[]} actions
   * @returns {unknown}
   */
  apply(name, target, actions) {
    /** @param {string} key @returns {FBXPropertyValue} */
    const read = key => {
      const nodes = target.nodes[key];
      if (!nodes || nodes.length !== 1 || nodes[0].properties.length !== 1) {
        throw new Error(`[${name}] Invalid or missing ${key} in material layer.`);
      }
      return nodes[0].properties[0].value;
    };
    const result = {
      mapping: read("MappingInformationType"),
      reference: read("ReferenceInformationType"),
      materials: read("Materials")
    };
    return actions[0].apply(name, result, actions.slice(1));
  }
}

class FBX_properties {
  /** @type {Map<string, FBXPropertyDefinition>} */
  #entries = new Map();
  revision = 0;
  /**
   * @param {FBXPropertyEntry[]} [entries=[]]
   */
  constructor(entries = []) {
    for (const [name, type, label, flags, ...values] of entries) {
      this.#entries.set(name, { type, label, flags, values: values.slice() });
    }
  }
  /** @returns {string[]} */
  get names() { return Array.from(this.#entries.keys()); }
  /** @param {string} name @returns {FBXPropertyDescription | null} */
  describe(name) {
    const entry = this.#entries.get(name);
    return entry ? { name, type: entry.type, label: entry.label, flags: entry.flags, value: this.get(name) } : null;
  }
  /**
   * @template {FBXPropertyData} [T=FBXPropertyData]
   * @param {string} name
   * @param {T} [defaultValue]
   * @returns {FBXPropertyResult<T> | undefined}
   */
  get(name, defaultValue = undefined) {
    const entry = this.#entries.get(name);
    if (!entry) return /** @type {FBXPropertyResult<T>} */ (Array.isArray(defaultValue) ? defaultValue.slice() : defaultValue);
    return /** @type {FBXPropertyResult<T>} */ (entry.values.length === 1 ? entry.values[0] : entry.values.slice());
  }
  /**
   * @param {string} name
   * @param {FBXPropertyData} value
   * @returns {this}
   */
  set(name, value) {
    const values = Array.isArray(value) ? value.slice() : [value];
    if (values.some(value => typeof value === "number" && !Number.isFinite(value))) {
      throw new Error(`Invalid FBX property ${name}.`);
    }
    const entry = this.#entries.get(name);
    this.#entries.set(name, { type: "", label: "", flags: "", ...entry, values });
    this.revision++;
    return this;
  }
}

class FBX_transform {
  /** @param {FBX_properties} properties */
  constructor(properties) {
    this.properties = properties;
  }
  /** @returns {number[]} */
  get translation() { return this.properties.get("Lcl Translation", [0, 0, 0]); }
  /** @returns {number[]} */
  get rotation() { return this.properties.get("Lcl Rotation", [0, 0, 0]); }
  /** @returns {number[]} */
  get scale() { return this.properties.get("Lcl Scaling", [1, 1, 1]); }
  /**
   * @param {number | number[]} x
   * @param {number} [y]
   * @param {number} [z]
   * @returns {this}
   */
  setTranslation(x, y, z) { return this.#set("Lcl Translation", x, y, z); }
  /**
   * @param {number | number[]} x
   * @param {number} [y]
   * @param {number} [z]
   * @returns {this}
   */
  setRotation(x, y, z) { return this.#set("Lcl Rotation", x, y, z); }
  /**
   * @param {number | number[]} x
   * @param {number} [y]
   * @param {number} [z]
   * @returns {this}
   */
  setScale(x, y, z) { return this.#set("Lcl Scaling", x, y, z); }
  /**
   * @param {string} name
   * @param {number | number[]} x
   * @param {number} [y]
   * @param {number} [z]
   * @returns {this}
   */
  #set(name, x, y, z) {
    const value = Array.isArray(x) ? x : [x, y, z];
    if (value.length !== 3 || !value.every(Number.isFinite)) {
      throw new Error(`${name} requires three finite numbers.`);
    }
    this.properties.set(name, value);
    return this;
  }
  /** @param {string} name @param {number[]} fallback @returns {number[]} */
  #vector(name, fallback) {
    const value = this.properties.get(name, fallback);
    if (!Array.isArray(value) || value.length !== 3 || !value.every(Number.isFinite)) {
      throw new Error(`Invalid FBX transform ${name}.`);
    }
    return value;
  }
  /** @param {number[]} values @param {string} [order="XYZ"] @returns {FBXMatrix} */
  #rotation(values, order = "XYZ") {
    let matrix = mat4();
    const axes = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
    for (const axis of order) matrix = mult(rotate(values["XYZ".indexOf(axis)], axes[axis]), matrix);
    return matrix;
  }
  /** @returns {string} */
  #order() {
    const order = ["XYZ", "XZY", "YZX", "YXZ", "ZXY", "ZYX"][this.properties.get("RotationOrder", 0)];
    if (!order) throw new Error("Unsupported FBX rotation order.");
    return order;
  }
  /** @returns {FBXMatrix} */
  getLocalRotationMatrix() {
    return this.#rotation(this.rotation, this.#order());
  }
  /** @param {FBXMatrix} rotation @returns {this} */
  setLocalRotationMatrix(rotation) {
    const [a, b, c] = Array.from(this.#order(), axis => "XYZ".indexOf(axis));
    // Lcl Rotation is R[c] * R[b] * R[a]; odd axis permutations flip the off-diagonal signs.
    const sign = (b - a + 3) % 3 === 1 ? 1 : -1;
    const sinB = Math.max(-1, Math.min(1, -sign * rotation[c][a]));
    const angles = [0, 0, 0];
    angles[b] = Math.asin(sinB);
    if (Math.abs(sinB) < 1 - 1e-12) {
      angles[a] = Math.atan2(sign * rotation[c][b], rotation[c][c]);
      angles[c] = Math.atan2(sign * rotation[b][a], rotation[a][a]);
    } else {
      angles[a] = Math.atan2(-sign * rotation[b][c], rotation[b][b]);
    }
    return this.setRotation(angles.map(angle => angle * 180 / Math.PI));
  }
  /** @returns {FBXMatrix} */
  getMatrix() {
    const vector = (name, fallback) => this.#vector(name, fallback);
    const rotation = (values, order) => this.#rotation(values, order);
    const order = this.#order();
    const rp = vector("RotationPivot", [0, 0, 0]);
    const sp = vector("ScalingPivot", [0, 0, 0]);
    // FBX pivots and pre/post rotations are not part of the Lcl Rotation vector.
    const parts = [
      translate(vector("Lcl Translation", [0, 0, 0])),
      translate(vector("RotationOffset", [0, 0, 0])), translate(rp),
      rotation(vector("PreRotation", [0, 0, 0])),
      rotation(vector("Lcl Rotation", [0, 0, 0]), order),
      inverse(rotation(vector("PostRotation", [0, 0, 0]))),
      translate(rp.map(value => -value)),
      translate(vector("ScalingOffset", [0, 0, 0])), translate(sp),
      scalem(vector("Lcl Scaling", [1, 1, 1])),
      translate(sp.map(value => -value))
    ];
    return parts.reduce((matrix, part) => mult(matrix, part), mat4());
  }
  /**
   * Solve Lcl Translation, Rotation and Scaling so getMatrix() returns `matrix`.
   * Pivots, offsets, pre/post rotations and rotation order are kept; shear is dropped.
   * @param {FBXMatrix} matrix
   * @returns {this}
   */
  setMatrix(matrix) {
    const columns = [0, 1, 2].map(j => [0, 1, 2].map(i => matrix[i][j]));
    const scale = columns.map(column => Math.hypot(...column));
    if (!scale.every(value => Number.isFinite(value) && value > 1e-12)) {
      throw new Error("FBX transform matrix requires a finite non-zero scale.");
    }
    const [c0, c1, c2] = columns;
    const determinant = c0[0] * (c1[1] * c2[2] - c1[2] * c2[1]) -
      c0[1] * (c1[0] * c2[2] - c1[2] * c2[0]) + c0[2] * (c1[0] * c2[1] - c1[1] * c2[0]);
    if (determinant < 0) scale[0] = -scale[0];
    const linear = mat4();
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) linear[i][j] = matrix[i][j] / scale[j];
    // getMatrix's linear part is PreRotation * Lcl Rotation * PostRotation^-1 * Lcl Scaling.
    const pre = this.#rotation(this.#vector("PreRotation", [0, 0, 0]));
    const post = this.#rotation(this.#vector("PostRotation", [0, 0, 0]));
    const rotation = mult(transpose(pre), mult(linear, post));
    this.setLocalRotationMatrix(rotation).setScale(scale);
    // Lcl Translation is the outermost factor, so it shifts the matrix column directly.
    const current = this.getMatrix();
    const translation = this.#vector("Lcl Translation", [0, 0, 0]);
    return this.setTranslation([0, 1, 2].map(i => translation[i] + matrix[i][3] - current[i][3]));
  }
}

class FBX_material {
  /** @param {FBXMaterialData} data */
  constructor(data) {
    this.id = data.id;
    this.name = data.name.split("\0")[0];
    this.properties = new FBX_properties(data.properties70 || []);
    /** Image used in place of the diffuse color, or null. */
    this.diffuseTexture = data.diffuseTexture || null;
    /** Grayscale mask where white is transparent, or null. */
    this.transparencyTexture = data.transparencyTexture || null;
  }
  /** @returns {number[]} */
  getDiffuseColor() {
    const rgb = this.properties.get("DiffuseColor", [0.8, 0.8, 0.8]);
    const factor = this.properties.get("DiffuseFactor", 1);
    if (!Array.isArray(rgb) || rgb.length !== 3 || !rgb.every(Number.isFinite) || !Number.isFinite(factor)) {
      throw new Error(`Invalid diffuse color for FBX material ${this.name}.`);
    }
    return [...rgb.map(value => value * factor), 1];
  }
  /** @param {number} r @param {number} g @param {number} b @returns {this} */
  setDiffuseColor(r, g, b) {
    if (![r, g, b].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) {
      throw new Error("Diffuse color requires three values between zero and one.");
    }
    this.properties.set("DiffuseColor", [r, g, b]);
    return this;
  }
}

class FBX_geometry {
  /**
   * @param {bigint} id
   * @param {string} name
   * @param {FBXGeometryData} data
   */
  constructor(id, name, data) {
    this.id = id;
    this.name = name.split("\0")[0];
    this.vertices = data.vertices || new Float64Array();
    this.polygonIndices = data.polygonvertexindex || new Int32Array();
    this.colorLayers = data.layerelementcolor || [];
    this.materialLayers = data.layerelementmaterial || [];
    this.uvLayers = data.layerelementuv || [];
    this.properties = new FBX_properties(data.properties70 || []);
    /** @type {FBX_skin[]} */
    this.skins = [];
  }
}

class FBX_skin {
  /**
   * @param {FBXSkinData} data
   * @param {Map<bigint, FBX_model>} models
   */
  constructor(data, models) {
    this.id = data.id;
    this.name = data.name.split("\0")[0];
    /** @type {FBXSkinCluster[]} */
    this.clusters = data.clusters.map(cluster => ({
      id: cluster.id,
      name: cluster.name.split("\0")[0],
      bone: models.get(cluster.boneId),
      indices: cluster.indices, weights: cluster.weights,
      transform: cluster.transform, transformLink: cluster.transformLink,
      transformAssociateModel: cluster.transformAssociateModel, mode: cluster.mode
    }));
  }
  /** @param {number} controlPointIndex @returns {FBXInfluence[]} */
  getInfluences(controlPointIndex) {
    if (!Number.isInteger(controlPointIndex) || controlPointIndex < 0) {
      throw new Error("Control-point index must be a non-negative integer.");
    }
    const influences = [];
    for (const cluster of this.clusters) {
      for (let i = 0; i < cluster.indices.length; i++) {
        if (cluster.indices[i] === controlPointIndex) {
          influences.push({ bone: cluster.bone, weight: cluster.weights[i] });
        }
      }
    }
    return influences;
  }
}

class FBX_bindPose {
  /** @param {FBXBindPoseData} data */
  constructor(data) {
    this.id = data.id;
    this.name = data.name.split("\0")[0];
    this.matrices = new Map(data.nodes.map(entry => [entry.modelId, entry.matrix]));
  }
  /** @param {FBX_model} model @returns {Float64Array | null} */
  getMatrix(model) { return this.matrices.get(model.id) ?? null; }
}

class FBX_restPose {
  /** @param {FBXRestPoseData} data */
  constructor(data) {
    this.id = data.id;
    this.name = data.name.split("\0")[0];
    this.matrices = new Map(data.nodes.map(entry => [entry.modelId, entry.matrix]));
    this.localMatrices = new Map(data.nodes.map(entry => [entry.modelId, entry.isLocal]));
  }
  /** @param {FBX_model} model @returns {Float64Array | null} */
  getMatrix(model) { return this.matrices.get(model.id) ?? null; }
  /** @param {FBX_model} model @returns {boolean | null} */
  isLocal(model) { return this.localMatrices.get(model.id) ?? null; }
}

/**
 * @param {FBXObjectNode} node
 * @param {string} key
 * @returns {FBXPropertyValue | undefined}
 */
function FBX_readAnimationField(node, key) {
  const entries = node.nodes[key];
  if (!entries) return undefined;
  if (entries.length !== 1 || entries[0].properties.length !== 1) {
    throw new Error(`Invalid FBX animation field ${key} on ${node.properties[0].value}.`);
  }
  return entries[0].properties[0].value;
}

/** @param {bigint} ticks @returns {number} */
function FBX_timeToSeconds(ticks) {
  return Number(ticks) / 46186158000;
}

class FBX_animationCurve {
  /** @param {FBXObjectNode} node */
  constructor(node) {
    this.id = node.properties[0].value;
    this.name = node.properties[1].value.split("\0")[0];
    const times = FBX_readAnimationField(node, "KeyTime");
    const values = FBX_readAnimationField(node, "KeyValueFloat");
    if ((times === undefined) !== (values === undefined) ||
        (times !== undefined && (!(times instanceof BigInt64Array) ||
          !(values instanceof Float32Array || values instanceof Float64Array) ||
          times.length !== values.length || !values.every(Number.isFinite) ||
          times.some((time, index) => index > 0 && time < times[index - 1])))) {
      throw new Error(`Invalid FBX animation curve ${this.id} key times or values.`);
    }
    this.keyTimes = times instanceof BigInt64Array ? times : new BigInt64Array();
    this.times = Float64Array.from(this.keyTimes, FBX_timeToSeconds);
    this.values = values instanceof Float32Array || values instanceof Float64Array ? values : new Float32Array();
    const defaultValue = FBX_readAnimationField(node, "Default");
    const keyVersion = FBX_readAnimationField(node, "KeyVer");
    if ((defaultValue !== undefined && (typeof defaultValue !== "number" || !Number.isFinite(defaultValue))) ||
        (keyVersion !== undefined && (typeof keyVersion !== "number" || !Number.isInteger(keyVersion)))) {
      throw new Error(`Invalid FBX animation curve ${this.id} default or key version.`);
    }
    this.defaultValue = defaultValue ?? null;
    this.keyVersion = keyVersion ?? null;
    const flags = FBX_readAnimationField(node, "KeyAttrFlags");
    const data = FBX_readAnimationField(node, "KeyAttrDataFloat");
    const counts = FBX_readAnimationField(node, "KeyAttrRefCount");
    if ((flags !== undefined && !(flags instanceof Int32Array)) ||
        (data !== undefined && !(data instanceof Float32Array || data instanceof Float64Array)) ||
        (counts !== undefined && (!(counts instanceof Int32Array) || !(flags instanceof Int32Array) ||
          counts.length !== flags.length || counts.some(count => count <= 0) ||
          counts.reduce((sum, count) => sum + count, 0) !== this.keyTimes.length))) {
      throw new Error(`Invalid FBX animation curve ${this.id} key attributes.`);
    }
    // Attribute records are run-length encoded by KeyAttrRefCount; keep them lossless.
    this.keyAttributeFlags = flags instanceof Int32Array ? flags : new Int32Array();
    this.keyAttributeData = data instanceof Float32Array || data instanceof Float64Array ? data : new Float32Array();
    this.keyAttributeRefCounts = counts instanceof Int32Array ? counts : new Int32Array();
  }
  /**
   * Evaluate a key curve at an absolute time in seconds.
   * @param {number} time
   * @returns {number | null}
   */
  evaluate(time) {
    if (!Number.isFinite(time)) throw new Error("FBX animation curve time must be finite.");
    if (this.values.length === 0) return this.defaultValue;
    if (time <= this.times[0]) return this.values[0];
    const last = this.values.length - 1;
    if (time >= this.times[last]) return this.values[last];
    let low = 0, high = this.times.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (this.times[middle] <= time) low = middle + 1;
      else high = middle;
    }
    const left = low - 1;
    const right = left + 1;
    if (time === this.times[left]) return this.values[left];
    let flag = 4;
    if (this.keyAttributeFlags.length) {
      if (this.keyAttributeRefCounts.length === this.keyAttributeFlags.length) {
        let keyCount = 0;
        const record = this.keyAttributeRefCounts.findIndex(count => {
          keyCount += count;
          return left < keyCount;
        });
        flag = this.keyAttributeFlags[record < 0 ? this.keyAttributeFlags.length - 1 : record];
      } else {
        flag = this.keyAttributeFlags[Math.min(left, this.keyAttributeFlags.length - 1)];
      }
    }
    switch (flag & 0x0e) {
      case 2:
        return this.values[left];
      case 4: {
        const amount = (time - this.times[left]) / (this.times[right] - this.times[left]);
        return this.values[left] + (this.values[right] - this.values[left]) * amount;
      }
      case 8:
        throw new Error(`FBX animation curve ${this.id} uses unsupported cubic interpolation.`);
      default:
        throw new Error(`FBX animation curve ${this.id} uses unsupported interpolation flags ${flag}.`);
    }
  }
}

class FBX_animationChannel {
  /** @param {FBXObjectNode} node */
  constructor(node) {
    this.id = node.properties[0].value;
    this.name = node.properties[1].value.split("\0")[0];
    this.properties = new FBX_properties(node.nodes.Properties70 ? unfold("Properties70", node) : []);
    /** @type {FBXAnimationTarget[]} */
    this.targets = [];
    /** @type {Map<string, FBX_animationCurve>} */
    this.curves = new Map();
  }
}

class FBX_animationLayer {
  /** @param {FBXObjectNode} node */
  constructor(node) {
    this.id = node.properties[0].value;
    this.name = node.properties[1].value.split("\0")[0];
    this.properties = new FBX_properties(node.nodes.Properties70 ? unfold("Properties70", node) : []);
    /** @type {FBX_animationChannel[]} */
    this.channels = [];
  }
  /** @param {FBX_model} model @returns {FBX_animationChannel[]} */
  getChannels(model) {
    return this.channels.filter(channel => channel.targets.some(target => target.model === model));
  }
}

class FBX_animation {
  /** @type {Map<FBX_model, Map<string, FBXPropertyData>>} */
  #baseValues = new Map();
  /**
   * Use the declared local time span, falling back to the key range when absent.
   * @param {FBXObjectNode} node
   * @param {FBX_animationLayer[]} layers
   */
  constructor(node, layers) {
    this.id = node.properties[0].value;
    this.name = node.properties[1].value.split("\0")[0];
    this.properties = new FBX_properties(node.nodes.Properties70 ? unfold("Properties70", node) : []);
    this.layers = layers;
    /** @type {bigint | null} */
    let start = null;
    /** @type {bigint | null} */
    let stop = null;
    for (const layer of layers) {
      for (const channel of layer.channels) {
        for (const curve of channel.curves.values()) {
          if (!curve.keyTimes.length) continue;
          const first = curve.keyTimes[0], last = curve.keyTimes[curve.keyTimes.length - 1];
          if (start === null || first < start) start = first;
          if (stop === null || last > stop) stop = last;
        }
      }
    }
    this.startTicks = this.#readTime("LocalStart") ?? start;
    this.stopTicks = this.#readTime("LocalStop") ?? stop;
    if (this.startTicks !== null && this.stopTicks !== null && this.stopTicks < this.startTicks) {
      throw new Error(`Invalid FBX animation ${this.id} time span.`);
    }
  }
  /** @param {string} name @returns {bigint | null} */
  #readTime(name) {
    const value = this.properties.get(name);
    if (value === undefined) return null;
    if (typeof value === "bigint") return value;
    if (typeof value === "number" && Number.isSafeInteger(value)) return BigInt(value);
    throw new Error(`Invalid FBX animation ${this.id} ${name}.`);
  }
  /** @returns {number | null} */
  get startTime() { return this.startTicks === null ? null : FBX_timeToSeconds(this.startTicks); }
  /** @returns {number | null} */
  get stopTime() { return this.stopTicks === null ? null : FBX_timeToSeconds(this.stopTicks); }
  /** @returns {number | null} */
  get duration() {
    return this.startTicks === null || this.stopTicks === null
      ? null : FBX_timeToSeconds(this.stopTicks - this.startTicks);
  }
  /**
   * Apply this clip at an absolute time in seconds, blending numeric components
   * in layer order. The base layer supplies absolute values, ignoring its weight.
   * Above it, Additive adds weighted values, Override replaces values, and
   * Override-passthrough interpolates from lower layers. Non-model targets are skipped.
   * @param {number} time
   * @returns {this}
   */
  apply(time) {
    if (!Number.isFinite(time)) throw new Error("FBX animation time must be finite.");
    /** @type {Map<FBX_model, Map<string, FBXPropertyData>>} */
    const values = new Map();
    const baseValue = (model, property) => {
      if (!this.#baseValues.has(model)) this.#baseValues.set(model, new Map());
      const modelValues = this.#baseValues.get(model);
      if (!modelValues.has(property)) {
        const fallback = property === "Lcl Scaling" ? [1, 1, 1]
          : property === "Lcl Translation" || property === "Lcl Rotation" ? [0, 0, 0]
            : property === "Visibility" ? 1 : 0;
        const original = model.properties.get(property, fallback);
        modelValues.set(property, Array.isArray(original) ? original.slice() : original);
      }
      return modelValues.get(property);
    };
    for (const [layerIndex, layer] of this.layers.entries()) {
      const muted = layer.properties.get("Mute", false);
      if (muted === true || muted === 1) continue;
      if (muted !== false && muted !== 0) {
        throw new Error(`Invalid FBX animation layer ${layer.id} mute flag.`);
      }
      const weight = layer.properties.get("Weight", 100);
      if (typeof weight !== "number" || !Number.isFinite(weight) || weight < 0 || weight > 100) {
        throw new Error(`Invalid FBX animation layer ${layer.id} weight.`);
      }
      const blendMode = layer.properties.get("BlendMode", 0);
      if (blendMode !== 0 && blendMode !== 1 && blendMode !== 2) {
        throw new Error(`Unsupported FBX animation layer ${layer.id} blend mode ${blendMode}.`);
      }
      const blend = (previous, value) => {
        if (layerIndex === 0) return value;
        if (blendMode === 0) return previous + value * weight / 100;
        if (blendMode === 1) return value;
        return previous + (value - previous) * weight / 100;
      };
      for (const channel of layer.channels) {
        const componentNames = new Set([...channel.properties.names, ...channel.curves.keys()]);
        for (const target of channel.targets) {
          if (!target.model) continue;
          if (!values.has(target.model)) values.set(target.model, new Map());
          const modelValues = values.get(target.model);
          let current = modelValues.has(target.property)
            ? modelValues.get(target.property) : baseValue(target.model, target.property);
          let next = Array.isArray(current) ? current.slice() : current;
          let changed = false;
          for (const component of componentNames) {
            if (!component.startsWith("d|")) continue;
            const name = component.slice(2);
            const curve = channel.curves.get(component);
            const sample = curve?.evaluate(time);
            const componentDefault = channel.properties.get(component);
            const value = sample ?? componentDefault;
            if (typeof value !== "number" || !Number.isFinite(value)) continue;
            const axis = "XYZ".indexOf(name);
            if (axis >= 0) {
              const defaults = target.property === "Lcl Scaling" ? [1, 1, 1] : [0, 0, 0];
              if (!Array.isArray(next)) next = defaults;
              next = next.slice();
              const previous = typeof next[axis] === "number" ? next[axis] : defaults[axis];
              next[axis] = blend(previous, value);
            } else {
              const previous = typeof next === "number" ? next : 0;
              next = blend(previous, value);
            }
            changed = true;
          }
          if (changed) modelValues.set(target.property, next);
        }
      }
    }
    for (const [model, properties] of values) {
      for (const [property, value] of properties) model.properties.set(property, value);
    }
    return this;
  }
}

class FBX_model {
  /** @type {FBX_model | null} */
  #parent = null;
  /** @type {FBX_model[]} */
  #children = [];
  /**
   * @param {bigint} id
   * @param {string} name
   * @param {string} type
   * @param {FBXPropertyEntry[]} [properties=[]]
   * @param {number} [unitScale=0.01]
   */
  constructor(id, name, type, properties = [], unitScale = 0.01) {
    this.id = id;
    this.name = name.split("\0")[0];
    this.type = type;
    this.unitScale = unitScale;
    this.properties = new FBX_properties(properties);
    this.transform = new FBX_transform(this.properties);
    /** @type {FBX_geometry[]} */
    this.geometries = [];
    /** @type {FBX_material[]} */
    this.materials = [];
    /** @type {FBX_bindPose[]} */
    this.bindPoses = [];
    /** @type {FBX_restPose[]} */
    this.restPoses = [];
    /** @type {FBX_animation[]} */
    this.animations = [];
    this.isBone = type === "LimbNode";
  }
  /** @returns {FBX_model | null} */
  get parent() { return this.#parent; }
  /** @returns {FBX_model[]} */
  get children() { return this.#children.slice(); }
  /** @returns {FBX_skin[]} */
  get skins() { return Array.from(new Set(this.geometries.flatMap(geometry => geometry.skins))); }
  /** @returns {boolean} */
  get visible() { return this.properties.get("Visibility", 1) > 0; }
  /** @param {boolean} visible @returns {this} */
  setVisible(visible) {
    if (typeof visible !== "boolean") throw new Error("Visibility must be a boolean.");
    this.properties.set("Visibility", visible ? 1 : 0);
    return this;
  }
  /** @returns {boolean} */
  isVisible() { return this.visible && (!this.parent || this.parent.isVisible()); }
  /** @param {FBX_model | null} parent @returns {this} */
  setParent(parent) {
    if (parent !== null && !(parent instanceof FBX_model)) throw new Error("Parent must be an FBX_model or null.");
    for (let ancestor = parent; ancestor; ancestor = ancestor.parent) {
      if (ancestor === this) throw new Error("FBX model hierarchy cannot contain cycles.");
    }
    if (this.#parent) this.#parent.#children.splice(this.#parent.#children.indexOf(this), 1);
    this.#parent = parent;
    if (parent) parent.#children.push(this);
    return this;
  }
  /** @param {string | bigint} nameOrId @returns {FBX_model | null} */
  find(nameOrId) {
    if (this.id === nameOrId || this.name === nameOrId) return this;
    for (const child of this.#children) {
      const result = child.find(nameOrId);
      if (result) return result;
    }
    return null;
  }
  // RSrs inheritance is supported; RrSs is equivalent only for uniform parent scale.
  /**
   * @param {Map<FBX_model, FBXMatrix>} [localMatrices] Local pose overrides.
   * @param {Map<FBX_model, FBXMatrix>} [cache] World matrices for this pose evaluation.
   * @returns {FBXMatrix}
   */
  getWorldMatrix(localMatrices, cache) {
    if (cache?.has(this)) return cache.get(this);
    const local = localMatrices?.get(this) ?? this.transform.getMatrix();
    if (!this.parent) {
      cache?.set(this, local);
      return local;
    }
    const parentMatrix = this.parent.getWorldMatrix(localMatrices, cache);
    const inherit = this.properties.get("InheritType", 0);
    const scale = [0, 1, 2].map(column => Math.hypot(...parentMatrix.slice(0, 3).map(row => row[column])));
    const uniform = Math.abs(scale[0] - scale[1]) < 1e-8 && Math.abs(scale[1] - scale[2]) < 1e-8;
    if (inherit !== 1 && !(inherit === 0 && uniform)) {
      throw new Error(`Unsupported FBX transform inheritance ${inherit} for ${this.name}.`);
    }
    const world = /** @type {FBXMatrix} */ (mult(parentMatrix, local));
    cache?.set(this, world);
    return world;
  }
}

// types that are not currently parsed:
const broken = ["Layer","LayerElementNormal"]
/**
 * The action chain determines the output schema; dynamic intermediates stay unknown.
 * @template [T=unknown]
 * @param {string} key
 * @param {FBXParsedNode | FBXObjectNode} data
 * @param {string} [name]
 * @returns {T | null}
 */
function unfold(key, data, name = undefined) {
  /** @param {string} name @returns {FBX_unfoldAction[]} */
  let def = (name) => [new FBX_unfoldNode(name, false), new FBX_unfoldProperty()];
  const unfoldMethods = {
    "Properties70": [new FBX_unfoldNode("Properties70", false), new FBX_unfoldNode("P", true, false, 1, [], true), new FBX_unfoldProperty(false)],
    "LayerElementColor": [new FBX_unfoldNode("LayerElementColor", false, false), new FBX_unfoldColorLayer()],
    "LayerElementMaterial": [new FBX_unfoldNode("LayerElementMaterial", false, false), new FBX_unfoldMaterialLayer()],
    "LayerElementUV": [new FBX_unfoldNode("LayerElementUV", false, false), new FBX_unfoldUVLayer()],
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
  if (Object.hasOwn(unfoldMethods, key)) {
    unfolder = unfoldMethods[key];
  }
  if (broken.includes(key)){
    return null;
  }
  
  unfolder.push(new FBX_unfoldAction())
  let handler = new FBX_unfoldAction()
  return /** @type {T | null} */ (handler.apply(name, data, unfolder))
}

/**
 * @param {FBXObjectNode[]} geometryNodes
 * @param {Map<bigint, FBXModelData[]>} geometryModels
 * @returns {FBXGeometryData[]}
 */
function geometryData(geometryNodes, geometryModels) {
  let groups = []
  let missing = []
  for (let geometryNode of geometryNodes) {
    let group = /** @type {FBXGeometryData} */ ({})
    for (let key in geometryNode.nodes) {
      let result = unfold(key, geometryNode);
      if (result !== null) {
        group[key.toLowerCase()] = result;
      }
      else {
        missing.push([key, geometryNode])
      }
    }
    group.models = geometryModels.get(geometryNode.properties[0].value) || [];
    groups.push(group)
  }
  if (missing.length > 0) {
    console.warn("Missing geometry node keys:", missing);
  }
  return groups;
}

/**
 * Texture objects keyed by id. Embedded image bytes come from a connected Video's Content.
 * @param {Record<string, FBXObjectNode[]>} objects
 * @param {[string, bigint, bigint, string?][]} connections
 * @returns {Map<bigint, FBXTextureData>}
 */
function readTextures(objects, connections) {
  /** @param {FBXParsedNode} node @param {string} key */
  const value = (node, key) => node.nodes[key]?.[0]?.properties[0]?.value;
  /** @param {unknown} data */
  const text = data => typeof data === "string" ? data.split("\0")[0] : "";
  const videos = new Map((objects.Video || []).map(video => [video.properties[0].value, video]));
  /** @type {Map<bigint, FBXTextureData>} */
  const textures = new Map();
  for (const node of objects.Texture || []) {
    const id = node.properties[0].value;
    const uvSet = node.nodes.Properties70
      ? unfold("Properties70", node)?.find(entry => entry[0] === "UVSet")?.[4]
      : undefined;
    textures.set(id, {
      id,
      name: text(node.properties[1].value),
      relativeFilename: text(value(node, "RelativeFilename")),
      fileName: text(value(node, "FileName")),
      uvSet: typeof uvSet === "string" && uvSet ? uvSet : null,
      content: null
    });
  }
  for (const [kind, source, destination] of connections) {
    if (kind !== "OO" || !videos.has(source) || !textures.has(destination)) continue;
    const video = videos.get(source);
    const texture = textures.get(destination);
    const content = value(video, "Content");
    if (content instanceof Uint8Array && content.length > 0) texture.content = content;
    texture.relativeFilename ||= text(value(video, "RelativeFilename"));
    texture.fileName ||= text(value(video, "Filename"));
  }
  return textures;
}

/**
 * @param {string} filePath
 * @returns {Promise<FBX | undefined>}
 */
async function loadFBX(filePath) {
  const response = await fetch(filePath);
  if (!response.ok) {
    console.error('Failed to load FBX file:', response.statusText)
    return
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  const fbx = await FBX.parse(bytes)
  return fbx
}

