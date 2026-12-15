var DefaultTextureGroup = undefined;

function createUniformBuffer(device){
  let uniformBuffer = device.createBuffer({
    size: sizeof['mat4'] * 2 + sizeof['vec4'] * 5,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  return uniformBuffer;
}

function getDefaultTextureGroup(device, pipeline){
  if (typeof(DefaultTextureGroup) == 'undefined') {
    sampler = new TextureSampler(device, "repeat", "repeat", "linear", "linear", "linear", 1);
    const texture = device.createTexture({
      size: [1, 1, 1],
      format: "rgba8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    device.queue.writeTexture(
      { texture: texture },
      new Uint8Array([255, 255, 255, 255]),
      { bytesPerRow: 4 },
      [1, 1, 1]
    );
    const textureView = texture.createView();
    DefaultTextureGroup = new TextureBindGroup(device, pipeline, createUniformBuffer(device), sampler, textureView);
  }
  return DefaultTextureGroup;
}

function defineColors(colors, desiredCount){
  let template=[
    vec3(1.0,0.0,0.0),
    vec3(0.0,1.0,0.0),
    vec3(0.0,0.0,1.0),
    vec3(1.0,1.0,0.0),
    vec3(0.0,1.0,1.0),
    vec3(1.0,0.0,1.0),
    vec3(1.0,1.0,1.0),
    vec3(0.0,0.0,0.0),
  ]
  if (typeof(colors) == 'undefined') {
    colors = [];
  }
  if (Array.isArray(colors) && colors.length > 0 && !Array.isArray(colors[0])) {
    let color = colors;
    colors = [];
    for(let i = 0; i < desiredCount; i++) {
      colors.push(vec4(...color, 1.0));
    }
    return colors;
  }
  if (Array.isArray(colors) && Array.isArray(colors[0])) {
    template = colors;
    colors = [];
  }
  if (Array.isArray(colors) && colors.length == 0) {
    while(colors.length < desiredCount) {
      colors.push(vec4(...template[colors.length % template.length], 1.0));
    }
    return colors;
  }
  throw new Error("Unable to define colors with the given input.");
}

function add_vector(position_array, point, color_array, color)
{
  point = vec4(point, 1.0);
  position_array.push(point);
  color_array.push(color);
}

function drawTriangle3D(position_array, color_array, p1, p2, p3, color){
  let colors = defineColors(color, 3);
  add_vector(position_array, p1, color_array, colors[0]);
  add_vector(position_array, p2, color_array, colors[1]);
  add_vector(position_array, p3, color_array, colors[2]);
}

function pointDistance(p1,p2){
  return Math.sqrt(
    Math.pow(p1[0] - p2[0], 2) +
    Math.pow(p1[1] - p2[1], 2) +
    Math.pow(p1[2] - p2[2], 2)
  );
}

class DrawAble3D{
  constructor(device, pipeline){
    this.device = device;
    this.pipeline = pipeline;
  }
  draw(positions, colors, texcoords){
    throw new Error("draw method must be implemented by subclass");
  }
  drawTo(pass, pipeline){
    if (
      !this.positionBuffer || !this.colorBuffer || !this.texcoordBuffer ||
      this.geometryHasChanged()
    ) {
      const positions = [];
      const colors = [];
      const texcoords = [];
      this.draw(positions, colors, texcoords);
      const flatPositions = flatten(positions);
      const flatColors = flatten(colors);
      const flatTexcoords = flatten(texcoords);
      for (const [name, data] of [
        ["positionBuffer", flatPositions],
        ["colorBuffer", flatColors],
        ["texcoordBuffer", flatTexcoords],
      ]) {
        if (!this[name] || this[name].size !== data.byteLength) {
          if (this[name]) {
            this[name].destroy();
          }
          this[name] = this.device.createBuffer({
            size: data.byteLength,
            usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
          });
        }
        this.device.queue.writeBuffer(this[name], 0, data);
      }
      this.drawVertexCount = positions.length;
      if (this.cacheGeometry) {
        this.cacheGeometry();
      }
    }
    pass.setPipeline(pipeline);
    pass.setVertexBuffer(0, this.positionBuffer);
    pass.setVertexBuffer(1, this.colorBuffer);
    pass.setVertexBuffer(2, this.texcoordBuffer);
    for (const { bindGroup, first, count } of this.getDrawGroups()) {
      pass.setBindGroup(0, bindGroup.Get());
      pass.draw(count, 1, first);
    }
  }
  /** Vertex ranges that share a bind group; subclasses split this to bind several textures. */
  getDrawGroups(){
    return [{ bindGroup: this.getTextureBindGroup(), first: 0, count: this.drawVertexCount }];
  }
    geometryHasChanged(){
    if (!this.geometryCache) {
      return true;
    }
    for (const name of ["vertexes", "colors", "faces", "texcoords"]) {
      const data = this[name];
      const cached = this.geometryCache[name];
      if (data.length !== cached.lengths.length) {
        return true;
      }
      let offset = 0;
      for (let i = 0; i < data.length; i++) {
        const row = data[i];
        if (row.length !== cached.lengths[i]) {
          return true;
        }
        for (let j = 0; j < row.length; j++) {
          if (row[j] !== cached.values[offset++]) {
            return true;
          }
        }
      }
    }
    return false;
  }
  getTextureBindGroup(){
    if (this.textureBindGroup) {
      return this.textureBindGroup;
    }
    return getDefaultTextureGroup(this.device, this.pipeline);
  }
}

class any3D extends DrawAble3D{
  constructor(device, pipeline, vertexes, colors, faces, texturePath = undefined, textureBindGroup = undefined, texcoords = []){
    super(device, pipeline);
    this.device = device;
    this.vertexes = vertexes;
    this.texturePath = texturePath;
    this.texcoords = texcoords.length > 0
      ? texcoords
      : vertexes.map(vertex => vec2((vertex[0] + 4.0) / 8.0, (-vertex[2] - 1.0) / 20.0));
    this.textureBindGroup = textureBindGroup;
    this.colors = defineColors(colors, vertexes.length);
    this.faces = faces;
    if (this.texturePath && !this.textureBindGroup) {
      let buffer = createUniformBuffer(device);
      let sampler = new TextureSampler(device, "repeat", "repeat", "linear", "linear", "linear", 1);
      let view = new TextureView(device, new Texture(device, this.texturePath, false))
      this.textureBindGroup = new TextureBindGroup(device, pipeline, buffer, sampler, view);
    } else if (!this.textureBindGroup) {
      this.textureBindGroup = getDefaultTextureGroup(device, pipeline);
    }
  }
  draw(position_array, color_array, texcoord_array){
    for (let i = 0; i < this.faces.length; i++) {
      let f = this.faces[i];
      let i1 = f[0];
      let i2 = f[1];
      let i3 = f[2];
      let c1 = this.colors[i1];
      let c2 = this.colors[i2];
      let c3 = this.colors[i3];
      drawTriangle3D(position_array, color_array, this.vertexes[i1], this.vertexes[i2], this.vertexes[i3], [c1, c2, c3]);
      texcoord_array.push(this.texcoords[i1], this.texcoords[i2], this.texcoords[i3]);
    }
  }
  cleanupVertexes(){
    let uniqueVertexes = [];
    let colors = []
    console.log("vertex count before cleanup: " + this.vertexes.length);
    for (let i = 0; i < this.vertexes.length; i++) {
      if (!uniqueVertexes.some(v => pointDistance(v, this.vertexes[i]) < 1e-6)) {
        uniqueVertexes.push(this.vertexes[i]);
        colors.push(this.colors[i]);
        for (let j = 0; j < this.faces.length; j++) {
          for (let k = 0; k < 3; k++) {
            if (this.faces[j][k] === i) {
              this.faces[j][k] = uniqueVertexes.length - 1;
            }
          }
        }
      }
    }
    console.log("vertex count after cleanup: " + uniqueVertexes.length);
    this.vertexes = uniqueVertexes;
    this.colors = colors;
    this.positionBuffer = null;
    this.colorBuffer = null;
    this.texcoordBuffer = null;
  }
  cacheGeometry(){
    this.geometryCache = {};
    for (const name of ["vertexes", "colors", "faces", "texcoords"]) {
      const data = this[name];
      const lengths = new Uint32Array(data.length);
      let count = 0;
      for (let i = 0; i < data.length; i++) {
        lengths[i] = data[i].length;
        count += lengths[i];
      }
      const values = new Float64Array(count);
      let offset = 0;
      for (let i = 0; i < data.length; i++) {
        for (let j = 0; j < data[i].length; j++) {
          values[offset++] = data[i][j];
        }
      }
      this.geometryCache[name] = { lengths, values };
    }
  }
}

class sphere3D extends any3D {
  constructor(device, pipeline, center, radius, colors, texturePath = undefined, texcoords = [], initialSubdivides = 0, maxAnisotropy = 1, textureBindGroup = undefined) {
    const radiusSource = makeSource(radius);
    const radiusValue = radiusSource.Get();
    const subdivisionSource = makeSource(initialSubdivides);
    const subdivisionLevel = subdivisionSource.Get();
    const geometry = sphere3D.createGeometry(
      center,
      radiusValue,
      colors,
      subdivisionLevel,
      texcoords
    );
    super(
      device,
      pipeline,
      geometry.vertices,
      geometry.colors,
      geometry.faces,
      texturePath,
      textureBindGroup,
      geometry.texcoords
    );
    if (texturePath) {
      this.textureBindGroup.textureSampler = new TextureSampler(
        device, "repeat", "clamp-to-edge", "linear", "linear", "linear", maxAnisotropy
      );
    }
    this.center = center;
    this.radius = radiusValue;
    this.radiusSource = radiusSource;
    this.baseColors = geometry.baseColors;
    this.baseTexcoords = texcoords;
    this.subdivisionSource = subdivisionSource;
    this.divisions = subdivisionLevel;
  }
  static createGeometry(center, radius, colors, subdivisions, texcoords) {
    if (typeof radius !== "number" || !isFinite(radius) || radius <= 0) {
      throw new RangeError("Sphere radius must be a positive finite number.");
    }
    if (
      typeof subdivisions !== "number" ||
      !isFinite(subdivisions) ||
      Math.floor(subdivisions) !== subdivisions ||
      subdivisions < 0
    ) {
      throw new RangeError("Subdivision level must be a non-negative integer.");
    }

    const baseColors = defineColors(colors, 4).map(color =>
      vec3(color[0], color[1], color[2])
    );
    const projectToSphere = point => {
      const direction = subtract(point, center);
      const length = Math.sqrt(dot(direction, direction));
      return length === 0
        ? add(center, vec3(radius, 0, 0))
        : add(center, scale(radius / length, direction));
    };
    const midpoint = (a, b) => vec3(
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2
    );
    const midpointColor = (a, b) => vec3(
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2
    );
    const midpointTexcoord = (a, b) => vec2(
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2
    );
    const initialVertices = [
      vec3(0, 0, 1),
      vec3(0, 2 * Math.sqrt(2) / 3, -1 / 3),
      vec3(-Math.sqrt(6) / 3, -Math.sqrt(2) / 3, -1 / 3),
      vec3(Math.sqrt(6) / 3, -Math.sqrt(2) / 3, -1 / 3),
    ].map(projectToSphere);
    const initialTexcoords = texcoords.length === 4
      ? texcoords
      : initialVertices.map(vertex =>
        vec2((vertex[0] + 4) / 8, (-vertex[2] - 1) / 20)
      );
      let triangles = [
      [[0, 1, 2], [0, 1, 2]],
      [[0, 2, 3], [0, 2, 3]],
      [[0, 3, 1], [0, 3, 1]],
      [[1, 3, 2], [1, 3, 2]],
    ].map(([indices, colorIndices]) => ({
      vertices: indices.map(index => initialVertices[index]),
      colors: colorIndices.map(index => baseColors[index]),
      texcoords: indices.map(index => initialTexcoords[index]),
    }));
    
    for (let level = 0; level < subdivisions; level++) {
      const nextTriangles = [];
      for (const triangle of triangles) {
        const [a, b, c] = triangle.vertices;
        const [colorA, colorB, colorC] = triangle.colors;
        const [uvA, uvB, uvC] = triangle.texcoords;
        const ab = projectToSphere(midpoint(a, b));
        const bc = projectToSphere(midpoint(b, c));
        const ca = projectToSphere(midpoint(c, a));
        const colorAB = midpointColor(colorA, colorB);
        const colorBC = midpointColor(colorB, colorC);
        const colorCA = midpointColor(colorC, colorA);
        const uvAB = midpointTexcoord(uvA, uvB);
        const uvBC = midpointTexcoord(uvB, uvC);
        const uvCA = midpointTexcoord(uvC, uvA);
        nextTriangles.push(
          { vertices: [a, ab, ca], colors: [colorA, colorAB, colorCA], texcoords: [uvA, uvAB, uvCA] },
          { vertices: [ab, b, bc], colors: [colorAB, colorB, colorBC], texcoords: [uvAB, uvB, uvBC] },
          { vertices: [ca, bc, c], colors: [colorCA, colorBC, colorC], texcoords: [uvCA, uvBC, uvC] },
          { vertices: [ab, bc, ca], colors: [colorAB, colorBC, colorCA], texcoords: [uvAB, uvBC, uvCA] }
        );
      }
      triangles = nextTriangles;
    }

    const vertices = [];
    const vertexColors = [];
    const vertexTexcoords = [];
    const faces = [];
    for (const triangle of triangles) {
      const firstVertex = vertices.length;
      vertices.push(...triangle.vertices);
      vertexColors.push(...triangle.colors);
      vertexTexcoords.push(...triangle.texcoords);
      faces.push([firstVertex, firstVertex + 1, firstVertex + 2]);
    }
    return {
      vertices,
      colors: vertexColors,
      faces,
      texcoords: vertexTexcoords,
      baseColors,
    };
  }
  subdivide(target) {
    if (
      typeof target !== "number" ||
      !isFinite(target) ||
      Math.floor(target) !== target ||
      target < 0
    ) {
      throw new RangeError("Subdivision level must be a non-negative integer.");
    }
    if (this.divisions === target) {
      return;
    }
    const geometry = sphere3D.createGeometry(
      this.center,
      this.radius,
      this.baseColors,
      target,
      this.baseTexcoords
    );
    this.vertexes = geometry.vertices;
    this.colors = defineColors(geometry.colors, geometry.vertices.length);
    this.faces = geometry.faces;
    this.texcoords = geometry.texcoords;
    this.divisions = target;
  }
  drawTo(pass, pipeline){
    this.draw();
    super.drawTo(pass, pipeline);
  }
  draw(position_array = undefined, color_array = undefined, texcoord_array = undefined) {
    let updated = false;
    const radius = this.radiusSource.Get();
    if (typeof radius !== "number" || !isFinite(radius) || radius <= 0) {
      throw new RangeError("Sphere radius must be a positive finite number.");
    }
    if (radius !== this.radius) {
      const ratio = radius / this.radius;
      this.vertexes = this.vertexes.map(vertex =>
        add(this.center, scale(ratio, subtract(vertex, this.center)))
      );
      this.radius = radius;
      updated = true;
    }
    if (this.subdivisionSource.hasUpdate()) {
      const target = this.subdivisionSource.Get();
      if (target !== this.divisions) {
        this.subdivide(target);
        updated = true;
      }
    }
    if (
      typeof(position_array) !== "undefined" ||
      typeof(color_array) !== "undefined" ||
      typeof(texcoord_array) !== "undefined"
    ) {
      if (
        typeof(position_array) === "undefined" ||
        typeof(color_array) === "undefined" ||
        typeof(texcoord_array) === "undefined"
      ) {
        throw new Error("Sphere drawing requires position, color, and texture-coordinate arrays.");
      }
      super.draw(position_array, color_array, texcoord_array);
    }
    return updated;
  }
}

class obj3D extends any3D{
  constructor(information, isPathToObj = false) {
    super();
    if (isPathToObj) {
      readOBJFile(information).then((objFile) => {
        information = objFile;
      });
    }
    let vertices = information["vertices"];
    this.vertexes = [];
    for (let i = 0; i < vertices.length;) {
      this.vertexes.push(vec4(vertices[i++],vertices[i++],vertices[i++],vertices[i++]));
    }
    let faces = information["indices"];
    this.faces = [];
    for (let i = 0; i < faces.length;) {
      this.faces.push([faces[i++],faces[i++],faces[i++]]);
    }
    let colors = information["colors"];
    this.colors = [];
    for (let i = 0; i < colors.length;) {
      this.colors.push(vec4(colors[i++],colors[i++],colors[i++],colors[i++]));
    }
  }
}

class Triangle extends any3D {
  constructor(device, pipeline, vertices, colors = undefined, texturePath = undefined, textureBindGroup = undefined, texcoords = []) {
    super(device, pipeline,vertices, colors, [[0, 1, 2]], texturePath, textureBindGroup, texcoords);
    if (vertices.length !== 3) {
      throw new Error("Triangle must have exactly 3 vertices.");
    }
  }
}

class Quad extends any3D {
  constructor(device, pipeline, vertices, colors = undefined, texturePath = undefined, textureBindGroup = undefined, texcoords = []) {
    super(device, pipeline, vertices, colors, [[0, 1, 2], [2, 3, 0]], texturePath, textureBindGroup, texcoords);
    if (vertices.length !== 4) {
      throw new Error("Quad must have exactly 4 vertices.");
    }
  }
}

class Background extends Quad {
  constructor(device, pipeline, colors = [vec3(1,1,1)], texturePath = undefined, textureBindGroup = undefined) {
    const vertices = [
      vec4(1, -1, 0.999, 1),
      vec4(-1, -1, 0.999, 1),
      vec4(-1, 1, 0.999, 1),
      vec4(1, 1, 0.999, 1),
    ];
    super(device, pipeline, vertices, colors, texturePath, textureBindGroup, []);
  }
}

function triangulate(polygons) {
  const triangulated = [];
  for (let i = 0; i < polygons.length; i++) {
    const face = polygons[i];
    if (face.length === 3) {
      triangulated.push(face);
    } else if (face.length === 4) {
      triangulated.push([face[0], face[1], face[2]]);
      triangulated.push([face[2], face[3], face[0]]);
    } else {
      let all = face[0];
      let prev = face[1]
      for (let j = 2; j < face.length; j++) {
        triangulated.push([all, prev, face[j]]);
        prev = face[j];
      }
    }
  }
  return triangulated;
}

class FBX_3D_mesh{
  constructor(vertexGroup, model, unitScale = 1, clusters = []) {
    this.vertexes = vertexGroup["vertices"];
    this.polygons = vertexGroup.polygonIndices || vertexGroup["polygonvertexindex"];
    const layers = this.#readLayers(vertexGroup, model);
    this.properties = vertexGroup.properties || vertexGroup["properties70"];
    this.modelProps = model.properties70;
    const transform = this.#createTransform(model);
    const vertices = this.#createVertices(transform, unitScale, clusters);
    const mesh = this.#createFaces(vertices, model, layers);
    this.vertex = mesh.vertex;
    this.colors = mesh.colors;
    this.faces = mesh.faces;
    this.texcoords = mesh.texcoords;
    this.faceTextures = mesh.faceTextures;
  }
  #readLayers(vertexGroup, model) {
    const colorLayers = vertexGroup.colorLayers || vertexGroup["layerelementcolor"] || [];
    if (colorLayers.length > 1) {
      console.warn("FBX geometry has multiple color layers; using the first.", colorLayers);
    }
    const colorLayer = colorLayers[0];
    const materialLayers = vertexGroup.materialLayers || vertexGroup["layerelementmaterial"] || [];
    if (materialLayers.length > 1) {
      console.warn("FBX geometry has multiple material layers; using the first.", materialLayers);
    }
    const materialLayer = materialLayers[0];
    const materials = model.materials || [];
    const useMaterial = !!materialLayer || materials.length > 0;
    if (useMaterial && !materialLayer && materials.length !== 1) {
      throw new Error(`FBX model ${model.name} has multiple materials but no material mapping.`);
    }
    if (!useMaterial && !colorLayer) {
      console.warn(`FBX model ${model.name} has no material or vertex colors; using neutral gray.`);
    }
    if (colorLayer && colorLayer.colors.length % 4 !== 0) {
      throw new Error("FBX colors must be grouped in RGBA values.");
    }
    const uvLayers = vertexGroup.uvLayers || vertexGroup["layerelementuv"] || [];
    for (const uvLayer of uvLayers) {
      if (uvLayer.uv.length % 2 !== 0) throw new Error("FBX UVs must be grouped in pairs.");
    }
    return { colorLayer, materialLayer, materials, useMaterial, uvLayers };
  }
  #createTransform(model) {
    const transformValue = (name, defaultValue) => {
      const property = this.modelProps?.find(entry => entry[0] === name);
      if (!property) return defaultValue;
      const value = property.slice(4);
      if (value.length !== 3 || !value.every(Number.isFinite)) {
        throw new Error(`Invalid FBX ${name} for model ${model.name}`);
      }
      return value;
    };
    this.modelScale = model instanceof FBX_model ? model.transform.scale : transformValue("Lcl Scaling", vec3(1, 1, 1));
    this.modelTranslation = model instanceof FBX_model ? model.transform.translation : transformValue("Lcl Translation", vec3(0, 0, 0));
    this.modelRotation = model instanceof FBX_model ? model.transform.rotation : transformValue("Lcl Rotation", vec3(0, 0, 0));
    const [rx, ry, rz] = this.modelRotation;
    return model instanceof FBX_model ? model.getWorldMatrix() : mult(
      translate(this.modelTranslation),
      mult(rotate(rz, vec3(0, 0, 1)),
        mult(rotate(ry, vec3(0, 1, 0)),
          mult(rotate(rx, vec3(1, 0, 0)), scalem(this.modelScale))))
    );
  }
  #createVertices(transform, unitScale, clusters) {
    if (this.vertexes.length % 3 !== 0) {
      throw new Error("FBX vertex coordinates must be grouped in triples.");
    }
    const points = [];
    for (let i = 0; i < this.vertexes.length; i += 3) {
      points.push(vec4(this.vertexes[i], this.vertexes[i + 1], this.vertexes[i + 2], 1));
    }
    // Skin control points before polygon corners split them for materials or colors.
    const weighted = [];
    for (const { indices, weights, matrix } of clusters) {
      for (let i = 0; i < indices.length; i++) {
        const index = indices[i], weight = weights[i];
        if (weight === 0) continue;
        const point = mult(matrix, points[index]);
        const sum = weighted[index] ??= [0, 0, 0, 0];
        for (let axis = 0; axis < 3; axis++) sum[axis] += weight * point[axis];
        sum[3] += weight;
      }
    }
    return points.map((point, index) => {
      const sum = weighted[index];
      const [x, y, z] = sum ?? mult(transform, point);
      const scale = sum ? unitScale / sum[3] : unitScale;
      return vec4(x * scale, y * scale, z * scale, 1);
    });
  }
  #readMaterialColor(material) {
    if (material instanceof FBX_material) {
      return material.getDiffuseColor();
    }
    const diffuse = material.properties70?.find(entry => entry[0] === "DiffuseColor");
    const factor = material.properties70?.find(entry => entry[0] === "DiffuseFactor");
    if (!diffuse) {
      console.warn(`FBX material ${material.name} has no diffuse color; using neutral gray.`);
    }
    const rgb = diffuse ? diffuse.slice(4) : [0.8, 0.8, 0.8];
    const intensity = factor ? factor[4] : 1;
    if (rgb.length !== 3 || !rgb.every(Number.isFinite) || !Number.isFinite(intensity)) {
      throw new Error(`Invalid diffuse color for FBX material ${material.name}.`);
    }
    return vec4(...rgb.map(channel => channel * intensity), 1);
  }
  #getMaterialIndex(polygonIndex, model, materialLayer, materials) {
    let materialIndex = 0;
    if (materialLayer) {
      if (!["IndexToDirect", "Index", "Direct"].includes(materialLayer.reference)) {
        throw new Error(`Unsupported FBX material reference: ${materialLayer.reference}`);
      }
      let mappedIndex;
      switch (materialLayer.mapping) {
        case "AllSame": mappedIndex = 0; break;
        case "ByPolygon": mappedIndex = polygonIndex; break;
        default: throw new Error(`Unsupported FBX material mapping: ${materialLayer.mapping}`);
      }
      materialIndex = materialLayer.materials[mappedIndex];
    }
    if (!Number.isInteger(materialIndex) || materialIndex < 0 || materialIndex >= materials.length) {
      throw new Error(`Invalid FBX material index ${materialIndex} for model ${model.name}.`);
    }
    return materialIndex;
  }
  #getMaterialColor(materialIndex, materials, materialColors) {
    if (!materialColors[materialIndex]) {
      materialColors[materialIndex] = this.#readMaterialColor(materials[materialIndex]);
    }
    return materialColors[materialIndex];
  }
  #getVertexColor(colorLayer, index, cornerIndex, polygonIndex) {
    let mappedIndex;
    switch (colorLayer.mapping) {
      case "ByPolygonVertex": mappedIndex = cornerIndex; break;
      case "ByVertice":
      case "ByVertex":
      case "ByControlPoint": mappedIndex = index; break;
      case "ByPolygon": mappedIndex = polygonIndex; break;
      case "AllSame": mappedIndex = 0; break;
      default: throw new Error(`Unsupported FBX color mapping: ${colorLayer.mapping}`);
    }
    let colorIndex;
    switch (colorLayer.reference) {
      case "Direct": colorIndex = mappedIndex; break;
      case "Index":
      case "IndexToDirect": colorIndex = colorLayer.colorIndex?.[mappedIndex]; break;
      default: throw new Error(`Unsupported FBX color reference: ${colorLayer.reference}`);
    }
    if (!Number.isInteger(colorIndex) || colorIndex < 0 || colorIndex * 4 + 3 >= colorLayer.colors.length) {
      throw new Error(`Invalid FBX color index ${colorIndex}.`);
    }
    const color = Array.from(colorLayer.colors.slice(colorIndex * 4, colorIndex * 4 + 4));
    if (!color.every(Number.isFinite)) throw new Error(`Invalid FBX color at index ${colorIndex}.`);
    return color;
  }
  #getUV(uvLayer, index, cornerIndex, polygonIndex) {
    let mappedIndex;
    switch (uvLayer.mapping) {
      case "ByPolygonVertex": mappedIndex = cornerIndex; break;
      case "ByVertice":
      case "ByVertex":
      case "ByControlPoint": mappedIndex = index; break;
      case "ByPolygon": mappedIndex = polygonIndex; break;
      case "AllSame": mappedIndex = 0; break;
      default: throw new Error(`Unsupported FBX UV mapping: ${uvLayer.mapping}`);
    }
    let uvIndex;
    switch (uvLayer.reference) {
      case "Direct": uvIndex = mappedIndex; break;
      case "Index":
      case "IndexToDirect": uvIndex = uvLayer.uvIndex?.[mappedIndex]; break;
      default: throw new Error(`Unsupported FBX UV reference: ${uvLayer.reference}`);
    }
    // Unmapped corners (index -1) get the texture origin.
    if (uvIndex === -1) return vec2(0, 0);
    if (!Number.isInteger(uvIndex) || uvIndex < 0 || uvIndex * 2 + 1 >= uvLayer.uv.length) {
      throw new Error(`Invalid FBX UV index ${uvIndex}.`);
    }
    // Textures are uploaded with flipY, so FBX's bottom-left UV origin matches directly.
    return vec2(uvLayer.uv[uvIndex * 2], uvLayer.uv[uvIndex * 2 + 1]);
  }
  #createFaces(vertex, model, { colorLayer, materialLayer, materials, useMaterial, uvLayers }) {
    const faces = [];
    const faceTextures = [];
    const coloredVertices = [];
    const colors = [];
    const texcoords = [];
    const materialColors = [];
    const split = useMaterial || !!colorLayer || uvLayers.length > 0;
    let polygonIndex = 0;
    for (let i = 0; i < this.polygons.length;) {
      const polygon = [];
      const materialIndex = useMaterial
        ? this.#getMaterialIndex(polygonIndex, model, materialLayer, materials)
        : -1;
      const materialColor = useMaterial
        ? this.#getMaterialColor(materialIndex, materials, materialColors)
        : undefined;
      const material = useMaterial ? materials[materialIndex] : null;
      const texture = material?.diffuseTexture || null;
      // The texture names its UV set; otherwise the first UV layer is used.
      const uvLayer = texture?.uvSet
        ? uvLayers.find(layer => layer.name === texture.uvSet) || uvLayers[0]
        : uvLayers[0];
      const texturedMaterial = texture && uvLayer ? material : null;
      let incomplete = true
      while (incomplete){
        if (i >= this.polygons.length) {
          throw new Error("FBX polygon is missing its final vertex marker.");
        }
        const cornerIndex = i;
        let index = this.polygons[i++];
        if (index < 0) {
          index = ~index;
          incomplete = false;
        }
        if (index >= vertex.length) {
          throw new Error(`FBX polygon vertex index ${index} is out of range.`);
        }
        if (split) {
          const color = materialColor || (colorLayer
            ? this.#getVertexColor(colorLayer, index, cornerIndex, polygonIndex)
            : vec4(0.8, 0.8, 0.8, 1));
          polygon.push(coloredVertices.length);
          coloredVertices.push(vertex[index]);
          colors.push(color);
          texcoords.push(uvLayer ? this.#getUV(uvLayer, index, cornerIndex, polygonIndex) : vec2(0, 0));
        } else {
          polygon.push(index);
        }
      }
      const triangles = triangulate([polygon]);
      faces.push(...triangles);
      for (let t = 0; t < triangles.length; t++) faceTextures.push(texturedMaterial);
      polygonIndex++;
    }
    return {
      vertex: split ? coloredVertices : vertex,
      colors: split ? colors : vertex.map(() => vec4(0.8, 0.8, 0.8, 1)),
      texcoords: split ? texcoords : vertex.map(() => vec2(0, 0)),
      faces,
      faceTextures
    };
  }
  getMesh(faceOffset = 0) {
    let faces = []
    for (let i = 0; i < this.faces.length; i++) {
      faces.push(vec3(this.faces[i][0] + faceOffset, this.faces[i][1] + faceOffset, this.faces[i][2] + faceOffset));
    }
    return {
      vertex: this.vertex,
      faces: faces,
      colors: this.colors,
      texcoords: this.texcoords,
      faceTextures: this.faceTextures
    };
  }
  
}

class FBX_3D extends any3D {
  #modelVersion;
  #bindLocals = new Map();
  /** @type {Map<string, {bindGroup: TextureBindGroup | null}>} */
  #textures = new Map();
  #textureRevision = 0;
  /** @type {Map<string, ImageData | null>} */
  #pixels = new Map();
  /** Per overlay geometry: local vertex index -> UV of the nearest underlying surface vertex. */
  #overlayUVs = new Map();
  #drawGroups = [];
  #sampler;
  /**
   * @param {GPUDevice} device 
   * @param {GPURenderPipeline} pipeline 
   * @param {FBX} fbx 
   * @param {string} [textureBase] URL that texture file names are resolved against.
   */
  constructor(device, pipeline, fbx, textureBase = document.baseURI) {
    super(device, pipeline, [], [], []);
    this.textureBase = textureBase;
    this.models = fbx.getModels();
    const matrix = flat => transpose(mat4(...flat));
    const links = new Map();
    for (const model of this.models) {
      for (const skin of model.skins) {
        for (const cluster of skin.clusters) links.set(cluster.bone, cluster.transformLink);
      }
    }
    for (const bone of this.models.filter(model => model.isBone)) {
      const pose = bone.bindPoses.find(p => !bone.parent || p.getMatrix(bone.parent));
      const bind = links.get(bone) ?? pose?.getMatrix(bone);
      const parentBind = bone.parent && (pose?.getMatrix(bone.parent) ?? links.get(bone.parent));
      if (bind && (!bone.parent || parentBind)) {
        const world = matrix(bind);
        this.#bindLocals.set(bone, parentBind ? mult(inverse(matrix(parentBind)), world) : world);
      } else {
        // Without a complete bind frame, pose the mesh relative to the loaded skeleton.
        this.#bindLocals.set(bone, bone.transform.getMatrix());
      }
    }
    this.updateModels();
  }
  updateModels() {
    const version = this.models.map(model => [
      model.id, model.parent?.id, model.properties.revision,
      ...model.materials.map(material => `${material.id}:${material.properties.revision}`)
    ].join(":")).join("|") + `#${this.#textureRevision}`;
    if (version === this.#modelVersion) return;
    const vertex = [];
    const faces = [];
    const colors = [];
    const texcoords = [];
    const faceTextures = [];
    const meshRanges = [];
    const bindWorld = new Map(), posedWorld = new Map(), boneMotion = new Map();
    for (const model of this.models) {
      if (!model.isVisible()) continue;
      for (const geometry of model.geometries) {
        if (geometry.polygonIndices.length === 0) continue;
        const clusters = [];
        for (const skin of geometry.skins) {
          for (const { bone, indices, weights } of skin.clusters) {
            if (!indices.length) continue;
            if (!boneMotion.has(bone)) {
              const fromBind = inverse(bone.getWorldMatrix(this.#bindLocals, bindWorld));
              boneMotion.set(bone, mult(bone.getWorldMatrix(undefined, posedWorld), fromBind));
            }
            const matrix = mult(boneMotion.get(bone), model.getWorldMatrix(this.#bindLocals, bindWorld));
            clusters.push({ indices, weights, matrix });
          }
        }
        const mesh = new FBX_3D_mesh(geometry, model, model.unitScale, clusters).getMesh(vertex.length);
        meshRanges.push({ geometry, first: vertex.length, faceFirst: faces.length, faceCount: mesh.faces.length });
        vertex.push(...mesh.vertex);
        faces.push(...mesh.faces);
        colors.push(...mesh.colors);
        texcoords.push(...mesh.texcoords);
        faceTextures.push(...mesh.faceTextures);
      }
    }
    const overlays = this.#findOverlayMaterials(faces, faceTextures, texcoords);
    // Contiguous faces per loaded texture, so each range is one draw call with its bind group.
    const byGroup = new Map([[null, []]]);
    for (let i = 0; i < faces.length; i++) {
      const material = faceTextures[i];
      const overlay = material && overlays.has(material);
      const bindGroup = material
        ? this.#getTexture(overlay ? null : material.diffuseTexture, material.transparencyTexture || null).bindGroup
        : null;
      if (bindGroup && !overlay) {
        // The texture replaces the material's diffuse color.
        for (const index of faces[i]) colors[index] = vec4(1, 1, 1, 1);
      }
      if (!byGroup.has(bindGroup)) byGroup.set(bindGroup, []);
      byGroup.get(bindGroup).push(faces[i]);
    }
    this.#colorOverlays(overlays, meshRanges, vertex, faces, faceTextures, texcoords, colors);
    this.vertexes = vertex;
    this.faces = [];
    this.colors = colors;
    this.texcoords = texcoords;
    this.#drawGroups = [];
    for (const [bindGroup, groupFaces] of byGroup) {
      this.#drawGroups.push({ bindGroup: bindGroup || this.getTextureBindGroup(), first: this.faces.length * 3, count: groupFaces.length * 3 });
      this.faces.push(...groupFaces);
    }
    this.#modelVersion = version;
  }
  getDrawGroups() {
    return this.#drawGroups;
  }
  /** Frees GPU buffers and loaded textures once this model is no longer drawn. */
  destroy() {
    for (const name of ["positionBuffer", "colorBuffer", "texcoordBuffer"]) this[name]?.destroy();
    for (const entry of this.#textures.values()) {
      entry.texture?.memory?.destroy();
      entry.texture?.textureFrom.Get()?.close?.();
    }
    this.#textures.clear();
    this.#pixels.clear();
    this.#overlayUVs.clear();
  }
  /** Image URLs to try: the stored relative path, then the file name in ./textures. */
  #textureUrls(texture) {
    const urls = [];
    for (const path of [texture.relativeFilename, texture.fileName]) {
      if (!path) continue;
      const normalized = path.replace(/\\/g, "/");
      // Absolute paths point at the author's machine; only their file name is useful.
      if (!/^([a-z]:)?\//i.test(normalized)) urls.push(normalized);
      const fileName = normalized.split("/").pop();
      if (/\.[a-z0-9]+$/i.test(fileName)) urls.push(`textures/${fileName}`);
    }
    return [...new Set(urls)].map(url => new URL(url, this.textureBase).href);
  }
  #getTexture(diffuse, mask) {
    const key = `${diffuse ? this.#sourceKey(diffuse) : "white"}${mask ? `#mask:${this.#sourceKey(mask)}` : ""}`;
    let entry = this.#textures.get(key);
    if (entry) return entry;
    entry = { bindGroup: null };
    this.#textures.set(key, entry);
    this.#loadMaterialImage(diffuse, mask).then(image => {
      if (this.#textures.get(key) !== entry) {
        image.close?.();
        return;
      }
      this.#sampler ??= new TextureSampler(this.device, "repeat", "repeat", "linear", "linear", "linear", 1);
      entry.texture = new Texture(this.device, image, true);
      const view = new TextureView(this.device, entry.texture);
      entry.bindGroup = new TextureBindGroup(this.device, this.pipeline, this.getTextureBindGroup().getBuffer(), this.#sampler, view);
      this.#textureRevision++;
    }).catch(error => {
      console.warn(`FBX texture ${(diffuse || mask).name} unavailable; using the material color.`, error);
    });
    return entry;
  }
  #sourceKey(texture) {
    return texture.content ? `embedded:${texture.id}` : this.#textureUrls(texture).join("|");
  }
  /**
   * Masked materials whose UVs tile outside [0,1] (e.g. fur cards) use the mask's own layout,
   * so their diffuse atlas cannot be sampled with those UVs.
   */
  #findOverlayMaterials(faces, faceTextures, texcoords) {
    const overlays = new Set();
    const outside = value => value < -0.01 || value > 1.01;
    for (let i = 0; i < faces.length; i++) {
      const material = faceTextures[i];
      if (!material?.transparencyTexture || overlays.has(material)) continue;
      if (faces[i].some(index => outside(texcoords[index][0]) || outside(texcoords[index][1]))) overlays.add(material);
    }
    return overlays;
  }
  /**
   * Colors each overlay vertex from its diffuse image at the UV of the nearest surface
   * that uses the same image normally, so the cards match the skin they grow from.
   */
  #colorOverlays(overlays, meshRanges, vertex, faces, faceTextures, texcoords, colors) {
    if (!overlays.size) return;
    const anchors = new Map();
    for (let i = 0; i < faces.length; i++) {
      const material = faceTextures[i];
      if (!material || overlays.has(material)) continue;
      const key = this.#sourceKey(material.diffuseTexture);
      if (!anchors.has(key)) anchors.set(key, new Set());
      for (const index of faces[i]) anchors.get(key).add(index);
    }
    for (const { geometry, first, faceFirst, faceCount } of meshRanges) {
      for (let f = faceFirst; f < faceFirst + faceCount; f++) {
        const material = faceTextures[f];
        if (!overlays.has(material)) continue;
        const key = this.#sourceKey(material.diffuseTexture);
        const pixels = this.#getPixels(material.diffuseTexture, key);
        const surface = anchors.get(key);
        if (!pixels || !surface) continue;
        const cacheKey = `${geometry.id}:${key}`;
        let nearest = this.#overlayUVs.get(cacheKey);
        if (!nearest) this.#overlayUVs.set(cacheKey, nearest = new Map());
        for (const index of faces[f]) {
          const local = index - first;
          if (!nearest.has(local)) nearest.set(local, this.#nearestUV(vertex[index], surface, vertex, texcoords));
          colors[index] = this.#samplePixels(pixels, nearest.get(local));
        }
      }
    }
  }
  #nearestUV(point, surface, vertex, texcoords) {
    let best = Infinity, uv = vec2(0, 0);
    for (const index of surface) {
      const p = vertex[index];
      const d = (p[0] - point[0]) ** 2 + (p[1] - point[1]) ** 2 + (p[2] - point[2]) ** 2;
      if (d < best) {
        best = d;
        uv = texcoords[index];
      }
    }
    return uv;
  }
  #samplePixels({ width, height, data }, uv) {
    const wrap = (value, size) => ((Math.floor(value * size) % size) + size) % size;
    // Images are uploaded flipped, so v = 0 is the bottom row.
    const offset = (wrap(1 - uv[1], height) * width + wrap(uv[0], width)) * 4;
    return vec4(data[offset] / 255, data[offset + 1] / 255, data[offset + 2] / 255, 1);
  }
  /** CPU copy of a diffuse image; null until it has loaded. */
  #getPixels(texture, key) {
    if (this.#pixels.has(key)) return this.#pixels.get(key);
    this.#pixels.set(key, null);
    this.#loadImage(texture).then(image => {
      const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
      context.drawImage(image, 0, 0);
      image.close();
      this.#pixels.set(key, context.getImageData(0, 0, context.canvas.width, context.canvas.height));
      this.#textureRevision++;
    }).catch(() => {});
    return null;
  }
  /** Diffuse image (white when absent), with alpha from the transparency mask when that loads (white = transparent). */
  async #loadMaterialImage(diffuse, mask) {
    const color = diffuse ? await this.#loadImage(diffuse) : null;
    if (!mask) return color;
    let maskImage;
    try {
      maskImage = await this.#loadImage(mask);
    } catch (error) {
      if (!color) throw error;
      console.warn(`FBX transparency texture ${mask.name} unavailable; drawing opaque.`, error);
      return color;
    }
    const { width, height } = color || maskImage;
    const read = image => {
      const context = new OffscreenCanvas(width, height).getContext("2d");
      context.drawImage(image, 0, 0, width, height);
      image.close();
      return context.getImageData(0, 0, width, height);
    };
    const alpha = read(maskImage).data;
    const pixels = color ? read(color) : new ImageData(width, height);
    if (!color) pixels.data.fill(255);
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data[i + 3] = 255 - Math.round(0.299 * alpha[i] + 0.587 * alpha[i + 1] + 0.114 * alpha[i + 2]);
    }
    // ImageData keeps straight alpha, so hidden texels keep their color for filtering.
    return pixels;
  }
  async #loadImage(texture) {
    if (texture.content) return createImageBitmap(new Blob([texture.content]));
    const urls = this.#textureUrls(texture);
    for (const url of urls) {
      const response = await fetch(url).catch(() => null);
      if (response?.ok) return createImageBitmap(await response.blob());
    }
    throw new Error(`No image found at ${urls.join(", ") || "(no file name)"}.`);
  }
  drawTo(pass, pipeline) {
    this.updateModels();
    super.drawTo(pass, pipeline);
  }
}

console.log("Objects.js loaded");
