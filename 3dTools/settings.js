function makeSource(value, otherWise = Constant){
  if (value instanceof Source) {
    return value;
  }
  return new otherWise(value);
}

class Source{
  Get() {
    console.log("base called from source");
    throw new Error("Get method must be implemented by subclass.");
  }
  hasUpdate() {
    console.log("base called from source");
    throw new Error("hasUpdate method must be implemented by subclass.");
  }
  Generate() {
    console.log("base called from source");
    throw new Error("Generate method must be implemented by subclass.");
  }
  Delete() {}
}

class Constant extends Source {
  constructor(value){
    super();
    this.value = value;
  }
  Get() {
    return this.value;
  }
  hasUpdate() {
    return false;
  }
  Generate() {
    return this.value;
  }
}

class DocItem {
  constructor(source, name = undefined, description = undefined){
    this.source = source;
    this.name = name;
    this.description = description;

    let optionsDiv = document.getElementById("settings");
    if (!optionsDiv) {
      optionsDiv = document.createElement("div");
      optionsDiv.id = "settings";
      document.body.appendChild(optionsDiv);
    }

    if (!(source instanceof HTMLElement)) {
      throw new Error("Source must be an instance of HTMLElement.");
    }
    
    if (typeof(name) !== 'undefined') {
      this.name = document.createElement("label");
      this.name.textContent = name;
      optionsDiv.appendChild(this.name);
    }
    
    optionsDiv.appendChild(this.source);
    
    if (typeof(description) !== 'undefined') {
      const desc = document.createElement("p");
      desc.textContent = description;
      optionsDiv.appendChild(desc);
    }
    
    optionsDiv.appendChild(document.createElement("br"));
  }
  delete() {
    if (typeof(this.name) !== 'undefined') {
      this.name.parentNode.removeChild(this.name);
    }
    if (typeof(this.description) !== 'undefined') {
      this.description.parentNode.removeChild(this.description);
    }
    if (typeof(this.source) !== 'undefined') {
      this.source.parentNode.removeChild(this.source);
    }
  }
}

class Slider extends Source {
  constructor(start, end, init, step, isFloat = false, name = undefined, description = undefined){
    super();
    this.isFloat = isFloat;
    this.input = document.createElement("input");
    this.input.type = "range";
    this.input.min = start;
    this.input.max = end;
    this.input.step = step;
    this.input.value = init;
    this.updated = false;
    this.onChange = () => {this.updated = true;};
    this.input.addEventListener("input", () => {
      this.onChange();
    });
    this.doc = new DocItem(this.input, name, description);
  }
  Get() {
    return this.Generate();
  }
  hasUpdate() {
    return this.updated;
  }
  Generate() {
    return this.isFloat ? parseFloat(this.input.value) : parseInt(this.input.value);
  }
  Delete() {
    this.doc.delete();
  }
}

class DropDown extends Source {
  /**
   * 
   * @param {string[]} options options to display in the dropdown
   * @param {string} init initial selected option
   * @param {string} [name] label for the dropdown
   * @param {string} [description] description for the dropdown
   * @param {Map<string, any>} [optionMap] mapping of displayed option values to value from Get()
   */
  constructor(options, init, name = undefined, description = undefined, optionMap = new Map([["true", true], ["false", false]])){
    super();
    this.options = options;
    this.input = document.createElement("select");
    this.options.forEach(option => {
      const opt = document.createElement("option");
      opt.value = option;
      let context = option;
      if (typeof(context) === 'boolean') {
        context = context ? "on" : "off";
      }
      opt.textContent = context;
      this.input.appendChild(opt);
    });
    this.input.value = init;
    this.updated = false;
    this.onChange = () => {this.updated = true;};
    this.input.addEventListener("change", () => {
      this.onChange();
    });
    this.doc = new DocItem(this.input, name, description);
  }
  Get() {
    return this.Generate();
  }
  hasUpdate() {
    return this.updated;
  }
  Generate() {
    let tempVal = this.input.value;
    if (this.optionMap && this.optionMap.has(tempVal)) {
      tempVal = this.optionMap.get(tempVal);
    }
    return tempVal;
  }
  Delete() {
    this.doc.delete();
  }
}

class NumberSource extends Source {
  constructor(value, isFloat = false, name = undefined, description = undefined, max = undefined, min = undefined){
    super();
    this.isFloat = isFloat;
    this.input = document.createElement("input");
    this.input.type = "number";
    this.input.value = value;
    this.max = max;
    this.min = min;
    this.mem = value;
    this.updated = false;
    this.onChange = () => {this.updated = true;};
    this.input.addEventListener("input", () => {
      this.onChange();
    });
    this.doc = new DocItem(this.input, name, description);
  }
  Get() {
    return this.Generate();
  }
  hasUpdate() {
    return this.updated;
  }
  Generate() {
    let temp = this.isFloat ? parseFloat(this.input.value) : parseInt(this.input.value);
    if (isNaN(temp)) {
      return this.mem;
    }
    if (this.max !== undefined && temp > this.max) {
      temp = this.max;
      this.input.value = this.max;
    }
    if (this.min !== undefined && temp < this.min) {
      temp = this.min;
      this.input.value = this.min;
    }
    this.mem = temp;
    return temp;
  }
  Delete() {
    this.doc.delete();
  }
}

class vecSources extends Source {
  constructor(sources,vecFunc = undefined){
    super();
    this.sources = sources
    if (!Array.isArray(this.sources)) {
      this.sources = [this.sources];
    }
    for (let i = 0; i < this.sources.length; i++) {
      this.sources[i] = makeSource(this.sources[i]);
    }
    this.vecFunc = vecFunc;
  }
  Get() {
    let gets = this.sources.map(source => source.Get());
    if (typeof(this.vecFunc) !== 'undefined') {
      return this.vecFunc(gets);
    }
    return gets
  }
  hasUpdate() {
    return this.sources.some(source => source.hasUpdate());
  }
  Generate() {
    let generates = this.sources.map(source => source.Generate());
    if (typeof(this.vecFunc) !== 'undefined') {
      return this.vecFunc(generates);
    }
    return generates
  }
  Delete() {
    this.sources.forEach(source => source.Delete());
  }
}

class Button extends Source {
  constructor(clickFunc, callFunc, buttonText, name = "Button", description = undefined, memory = {}){
    super();
    this.clickFunc = makeSource(clickFunc);
    this.callFunc = makeSource(callFunc);
    this.button = document.createElement("button");
    this.button.textContent = buttonText;
    this.doc = new DocItem(this.button, name, description);
    this.memory = memory;
    this.clicked = false;
    this.click = this.click.bind(this);
    this.button.addEventListener("click", this.click);
  }
  Get() {
    return this.Generate();
  }
  hasUpdate() {
    return (
      this.clicked ||
      this.callFunc.hasUpdate() ||
      this.memory !== undefined ||
      this.clickFunc.hasUpdate()
    );
  }
  Generate() {
    let out = this.callFunc.Get()(this.memory);
    this.clicked = false;
    return out;
  }
  click(event) {
    this.clicked = true;
    let out = this.clickFunc.Get()(event, this.memory);
    if (typeof(out) !== 'undefined') {
      this.button.textContent = out;
    }
  }
  Delete() {
    this.button.removeEventListener("click", this.click);
  }
}

class timeDependentSource extends Source {
  constructor(timeFunc, useDelta = false, inSeconds = false){
    super();
    this.timeFunc = timeFunc;
    this.useDelta = useDelta;
    this.inSeconds = inSeconds;
    this.lastCall = performance.now();
    this.mem = null
  }
  Get(){
    return this.Generate();
  }
  hasUpdate() {
    let out = this.calculate();
    if (Array.isArray(out)) {
      return out.some((val, i) => val != this.mem[i]);
    }
    return out != this.mem;
  }
  Generate() {
    this.mem = this.calculate();
    this.lastCall = performance.now();
    return this.mem;
  }
  calculate() {
    const now = performance.now();
    let delta = now;
    if (this.useDelta) {
      delta = (now - this.lastCall) / (this.inSeconds ? 1000 : 1);
    }else{
      delta = now / (this.inSeconds ? 1000 : 1);
    }
    let out = this.timeFunc(delta);
    return out;
  }
}

class Projector extends Source{
  constructor(isPerspective, fov_left, aspect_right, near_bottom, far_top, _near = undefined, _far = undefined){
    super();
    if (isPerspective){
      this.fov = makeSource(fov_left);
      this.aspect = makeSource(aspect_right);
      this.near = makeSource(near_bottom);
      this.far = makeSource(far_top);
    }else{
      this.left = makeSource(fov_left);
      this.right = makeSource(aspect_right);
      this.bottom = makeSource(near_bottom);
      this.top = makeSource(far_top);
      this.near = makeSource(_near);
      this.far = makeSource(_far);
    }
    if (isPerspective.isVariable){
      if (typeof(this.near) !== 'undefined' || typeof(this.far) !== 'undefined') {
        throw new Error("Perspective projection should not have near or far defined.");
      }
    }
    this.isPerspective = isPerspective;
  }
  Get() {
    return this.Generate();
  }
  hasUpdate() {
    let updated = false;
    if (this.isPerspective) {
      updated |= this.fov.hasUpdate();
      updated |= this.aspect.hasUpdate();
      updated |= this.near.hasUpdate();
      updated |= this.far.hasUpdate();
    }else{
      updated |= this.left.hasUpdate();
      updated |= this.right.hasUpdate();
      updated |= this.bottom.hasUpdate();
      updated |= this.top.hasUpdate();
      updated |= this.near.hasUpdate();
      updated |= this.far.hasUpdate();
    }
    return updated;
  }
  Generate(){
    if(this.isPerspective){
      return perspective(this.fov.Get(), this.aspect.Get(), this.near.Get(), this.far.Get());
    } else {
      return ortho(this.left.Get(), this.right.Get(), this.bottom.Get(), this.top.Get(), this.near.Get(), this.far.Get());
    }
  }
}

class Camera extends Source{
  MVP_MATRIX = mat4(
    1.0, 0.0, 0.0, 0.0,
    0.0, 1.0, 0.0, 0.0,
    0.0, 0.0, 1.0, 0.0,
    0.0, 0.0, 0.0, 1.0,
  )
  constructor(eyePos, viewDirection, viewRotation, projector, offset = vec3(0, 0, 0)){
    super();
    this.eyePos = makeSource(eyePos);
    this.viewDirection = makeSource(viewDirection);
    this.viewRotation = makeSource(viewRotation);
    this.projector = makeSource(projector);
    this.memory = undefined;
    this.offset = makeSource(offset);
  }
  Get() {
    if (typeof(this.memory) === 'undefined') {
      return this.Generate();
    }
    if(this.hasUpdate()) {
      return this.Generate();
    }
    return this.memory;
  }
  GetEye() {
    return add(vec3(this.eyePos.Get()), vec3(this.offset.Get()));
  }
  Generate() {
    const cameraEye = this.GetEye();
    const cameraView = lookAt(
      cameraEye,
      add(cameraEye, vec3(this.viewDirection.Get())),
      vec3(this.viewRotation.Get())
    );
    const cameraProjection = this.projector.Generate();
    const cameraMvp = mult(
      this.MVP_MATRIX,
      mult(cameraProjection, cameraView)
    );
    this.memory = flatten(cameraMvp);
    return this.memory;
  }
  hasUpdate() {
    return (
      this.eyePos.hasUpdate() ||
      this.viewDirection.hasUpdate() ||
      this.viewRotation.hasUpdate() ||
      this.projector.hasUpdate() ||
      this.offset.hasUpdate()
    );
  }
  update(device){
    if (this.hasUpdate()) {
      const cameraMvp = this.Generate();
      device.queue.writeBuffer(uniformBuffer, 0, cameraMvp);
    }
  }
  Delete(){
    this.eyePos.Delete()
    this.viewDirection.Delete()
    this.viewRotation.Delete()
    this.projector.Delete()
    this.offset.Delete()
  }
}

class Texture extends Source{
  constructor(device, textureFrom, isBitmap = false){
    super();
    this.device = device;
    this.textureFrom = makeSource(textureFrom);
    this.isBitmap = makeSource(isBitmap);
    this.memory = undefined;
    this.isloadingBitmap = false;
    this.bitmapUpdated = false;
    this.bitmap = undefined;
    this.bitmapPath = undefined;
  }
  Get() {
    if (typeof(this.memory) === 'undefined') {
      return this.Generate();
    }
    if (this.hasUpdate()) {
      return this.Generate();
    }
    return this.memory;
  }
  hasUpdate() {
    return (
      this.textureFrom.hasUpdate() ||
      this.isBitmap.hasUpdate() ||
      this.bitmapUpdated
    );
  }
  __bitmapFromPath(){
    const path = this.textureFrom.Get();
    if (this.bitmap && this.bitmapPath === path) {
      return;
    }
    if (this.bitmap && typeof this.bitmap.close === 'function') {
      this.bitmap.close();
    }
    this.bitmapPath = path;
    this.bitmap = document.createElement("canvas");
    this.bitmap.width = 1;
    this.bitmap.height = 1;
    const context = this.bitmap.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 1, 1);
    this.isloadingBitmap = true;
    fetch(path)
      .then(response => {
        if (!response.ok) {
          throw new Error(`Failed to load texture ${path}: ${response.status}`);
        }
        return response.blob();
      })
      .then(blob => { return createImageBitmap(blob) })
      .then(bitmap => {
        if (this.bitmapPath !== path) {
          bitmap.close();
          return;
        }
        this.bitmap = bitmap;
        this.bitmapUpdated = true;
      })
      .catch(error => console.error(error))
      .finally(() => {
        if (this.bitmapPath === path) {
          this.isloadingBitmap = false;
        }
      });
  }
  Generate(){
    let bitmap = this.textureFrom.Get();
    if (!this.isBitmap.Get()) {
      this.__bitmapFromPath();
      bitmap = this.bitmap;
    }
    
    const mipLevelCount = numMipLevels(bitmap.width, bitmap.height);
    const texture = this.device.createTexture({
      size: [bitmap.width, bitmap.height, 1],
      mipLevelCount: mipLevelCount,
      format: "rgba8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING |
      GPUTextureUsage.COPY_DST |
      GPUTextureUsage.RENDER_ATTACHMENT,
    });
    this.device.queue.copyExternalImageToTexture(
      { source: bitmap, flipY: true },
      { texture },
      [bitmap.width, bitmap.height, 1]
    );
    generateMipmap(this.device, texture);
    if (this.memory) {
      this.memory.destroy();
    }
    this.bitmapUpdated = false;
    this.memory = texture;
    return this.memory;
  }
  Delete(){
    this.bitmapPath = undefined;
    if (this.bitmap && typeof this.bitmap.close === 'function') {
      this.bitmap.close();
    }
    this.bitmap = undefined;
    if (this.memory) {
      this.memory.destroy();
    }
    this.textureFrom.Delete()
    this.isBitmap.Delete()
  }
}

class CubeMapTexture extends Source{
  constructor(device, textureFrom, isBitmap = false){
    super();
    this.device = device;
    this.textureFrom = makeSource(textureFrom);
    this.isBitmap = makeSource(isBitmap);
    this.memory = undefined;
    this.bitmapUpdated = false;
    this.bitmaps = [];
    this.bitmapPaths = [];
    this.bitmapLoading = [];
    this.bitmapLoaded = [];
    this.bitmapFailedPaths = [];
    this.bitmapOwned = [];
  }
  Get() {
    if (typeof(this.memory) === 'undefined' || this.hasUpdate()) {
      return this.Generate();
    }
    return this.memory;
  }
  hasUpdate() {
    return (
      this.textureFrom.hasUpdate() ||
      this.isBitmap.hasUpdate() ||
      this.bitmapUpdated
    );
  }
  __placeholderBitmap() {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 1, 1);
    return canvas;
  }
  __bitmapsFromPaths(paths) {
    paths.forEach((path, index) => {
      if (
        this.bitmapPaths[index] === path &&
        (this.bitmapLoaded[index] || this.bitmapLoading[index] ||
          this.bitmapFailedPaths[index] === path)
      ) {
        return;
      }
      if (this.bitmapOwned[index] && this.bitmaps[index] &&
          typeof this.bitmaps[index].close === "function") {
        this.bitmaps[index].close();
      }
      this.bitmapPaths[index] = path;
      this.bitmapLoaded[index] = false;
      this.bitmapFailedPaths[index] = undefined;
      this.bitmapLoading[index] = true;
      this.bitmaps[index] = this.__placeholderBitmap();
      this.bitmapOwned[index] = false;
      fetch(path)
        .then(response => {
          if (!response.ok) {
            throw new Error(`Failed to load cubemap face ${path}: ${response.status}`);
          }
          return response.blob();
        })
        .then(blob => createImageBitmap(blob))
        .then(bitmap => {
          if (this.bitmapPaths[index] !== path) {
            bitmap.close();
            return;
          }
          this.bitmaps[index] = bitmap;
          this.bitmapOwned[index] = true;
          this.bitmapLoaded[index] = true;
          this.bitmapUpdated = true;
        })
        .catch(error => {
          if (this.bitmapPaths[index] === path) {
            this.bitmapFailedPaths[index] = path;
            console.error(error);
          }
        })
        .finally(() => {
          if (this.bitmapPaths[index] === path) {
            this.bitmapLoading[index] = false;
          }
        });
    });
  }
  Generate() {
    const images = this.textureFrom.Get();
    if (!Array.isArray(images) || images.length !== 6) {
      throw new TypeError("A cubemap requires exactly six images ordered +X, -X, +Y, -Y, +Z, -Z.");
    }

    const isBitmap = this.isBitmap.Get();
    if (isBitmap) {
      this.bitmaps.forEach((bitmap, index) => {
        if (this.bitmapOwned[index] && bitmap && typeof bitmap.close === "function") {
          bitmap.close();
        }
      });
      this.bitmaps = images;
      this.bitmapLoaded = images.map(() => true);
      this.bitmapOwned = images.map(() => false);
    } else {
      if (images.some(path => typeof path !== "string")) {
        throw new TypeError("Cubemap image sources must be paths when isBitmap is false.");
      }
      this.__bitmapsFromPaths(images);
    }

    const allLoaded = this.bitmapLoaded.length === 6 &&
      this.bitmapLoaded.every(Boolean);
    let width = 1;
    let height = 1;
    if (allLoaded) {
      if (this.bitmaps.some(bitmap =>
        !bitmap || !Number.isFinite(bitmap.width) || !Number.isFinite(bitmap.height) ||
        bitmap.width < 1 || bitmap.height < 1
      )) {
        throw new TypeError("Each cubemap face must be a valid image.");
      }
      width = this.bitmaps[0].width;
      height = this.bitmaps[0].height;
      if (
        width !== height ||
        this.bitmaps.some(bitmap => bitmap.width !== width || bitmap.height !== height)
      ) {
        throw new RangeError("Cubemap images must all have the same square dimensions.");
      }
    }

    const texture = this.device.createTexture({
      size: [width, height, 6],
      mipLevelCount: numMipLevels(width, height),
      format: "rgba8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT,
    });
    this.bitmaps.forEach((bitmap, layer) => {
      this.device.queue.copyExternalImageToTexture(
        { source: bitmap, flipY: true },
        { texture, origin: { x: 0, y: 0, z: layer } },
        [width, height, 1]
      );
    });
    generateMipmap(this.device, texture);
    if (this.memory) {
      this.memory.destroy();
    }
    this.bitmapUpdated = false;
    this.memory = texture;
    return this.memory;
  }
  Delete() {
    this.bitmapPaths = [];
    this.bitmaps.forEach((bitmap, index) => {
      if (this.bitmapOwned[index] && bitmap && typeof bitmap.close === "function") {
        bitmap.close();
      }
    });
    this.bitmaps = [];
    this.bitmapOwned = [];
    if (this.memory) {
      this.memory.destroy();
      this.memory = undefined;
    }
    this.textureFrom.Delete();
    this.isBitmap.Delete();
  }
}

class TextureView extends Source{
  constructor(device, texture, dimension = "2d"){
    super();
    this.device = device;
    this.texture = makeSource(texture);
    this.dimension = dimension;
    this.memory = undefined;
    this.textureMemory = undefined;
  }
  Get() {
    if (typeof(this.memory) === 'undefined') {
      return this.Generate();
    }
    if (this.hasUpdate()) {
      return this.Generate();
    }
    return this.memory;
  }
  hasUpdate() {
    return (
      this.texture.hasUpdate() ||
      this.texture.memory !== this.textureMemory
    );
  }
  Generate() {
    const viewDescriptor = { dimension: this.dimension };
    if (this.dimension === "cube") {
      viewDescriptor.baseArrayLayer = 0;
      viewDescriptor.arrayLayerCount = 6;
    }
    this.textureMemory = this.texture.Get();
    this.memory = this.textureMemory.createView(viewDescriptor);
    return this.memory;
  }
  Delete() {
    this.texture.Delete();
  }
}

class TextureSampler extends Source{
  /**
   * 
   * @param {*} device 
   * @param {*} addressModeU wrapping modes: "clamp-to-edge" "repeat" "mirror-repeat"
   * @param {*} addressModeV wrapping modes: "clamp-to-edge" "repeat" "mirror-repeat"
   * @param {*} magFilter filtering modes: "nearest" "linear"
   * @param {*} minFilter filtering modes: "nearest" "linear"
   * @param {*} mipmapFilter filtering modes: "nearest" "linear"
   * @param {*} maxAnisotropy values from 1 to 16
   * @param {*} mipmapping boolean indicating whether mipmapping should be used
   */
  constructor(device, addressModeU, addressModeV, magFilter, minFilter, mipmapFilter, maxAnisotropy, mipmapping = true){
    super();
    this.device = device;
    this.addressModeU = makeSource(addressModeU);
    this.addressModeV = makeSource(addressModeV);
    this.magFilter = makeSource(magFilter);
    this.minFilter = makeSource(minFilter);
    this.mipmapFilter = makeSource(mipmapFilter);
    this.maxAnisotropy = makeSource(maxAnisotropy);
    this.mipmapping = makeSource(mipmapping);
    this.memory = undefined;
  }
  Get() {
    if (typeof(this.memory) === 'undefined') {
      return this.Generate();
    }
    if (this.hasUpdate()) {
      return this.Generate();
    }
    return this.memory;
  }
  hasUpdate() {
    return (
      this.addressModeU.hasUpdate() ||
      this.addressModeV.hasUpdate() ||
      this.magFilter.hasUpdate() ||
      this.minFilter.hasUpdate() ||
      this.mipmapFilter.hasUpdate() ||
      this.maxAnisotropy.hasUpdate() ||
      this.mipmapping.hasUpdate()
    );
  }
  Generate() {
    this.memory = this.device.createSampler({
      addressModeU: this.addressModeU.Get(),
      addressModeV: this.addressModeV.Get(),
      magFilter: this.magFilter.Get(),
      minFilter: this.minFilter.Get(),
      mipmapFilter: this.mipmapFilter.Get(),
      maxAnisotropy: this.maxAnisotropy.Get(),
      lodMaxClamp: this.mipmapping.Get() ? 32 : 0,
    });
    return this.memory;
  }
  Delete() {
    this.addressModeU.Delete()
    this.addressModeV.Delete()
    this.magFilter.Delete()
    this.minFilter.Delete()
    this.mipmapFilter.Delete()
    this.maxAnisotropy.Delete()
    this.mipmapping.Delete()
  }
}

class TextureBindGroup extends Source{
  constructor(device, pipeline, buffer, textureSampler, textureView){
    super();
    this.buffer = makeSource(buffer)
    this.textureSampler = makeSource(textureSampler)
    this.textureView = makeSource(textureView)
    this.pipeline = pipeline
    this.device = device
    this.memory = undefined
  }
  Get() {
    if (typeof(this.memory) === 'undefined'){
      return this.Generate()
    }
    if (this.hasUpdate()){
      return this.Generate()
    }else{
      return this.memory
    }
  }
  hasUpdate() {
    return (
      this.buffer.hasUpdate() ||
      this.textureSampler.hasUpdate() ||
      this.textureView.hasUpdate()
    )
  }
  getBuffer() {
    return this.buffer.Get();
  }
  Generate() {
    let textureBindGroupLayout = this.pipeline.getBindGroupLayout(0);
    this.memory = this.device.createBindGroup({
      layout: textureBindGroupLayout,
      entries: [
        {
          binding: 0,
          resource: { buffer: this.buffer.Get() },
        }, {
          binding: 1,
          resource: this.textureSampler.Get(),
        }, {
          binding: 2,
          resource: this.textureView.Get(),
        }
      ],
    });
    return this.memory;
  }
  Delete() {
    this.buffer.Delete()
    this.textureSampler.Delete()
    this.textureView.Delete()
  }
}

class MouseEvent extends Source{
  /**
   *
   * @param {doc id} targetName The ID of the target HTML element to attach mouse events to.
   * @param {procedure} processFunc The function to handle mouse data.
   * @param {boolean} cumulative Whether to automatically reset on each Get.
   * @param {*} memory Persistent state for processFunc to mutate; its return value is the source output.
   *
   * This class handles mouse events for the specified target element.
   * the function creates the desired output based on the mouse events.
   * The processFunc should accept an object containing the mouse event data.
   * {
   *   position: vec2,
   *   delta: vec2,
   *   clicked: boolean,
   *   released: boolean,
   *   held: boolean,
   *   scrollUp: number,
   *   scrollDown: number
   *   memory: empty object or provided
   * }
   */
  constructor(targetName, processFunc, cumulative = false, memory = {}){
    super();
    this.targetName = makeSource(targetName);
    this.processFunc = makeSource(processFunc);
    this.memory = undefined;
    this.oldName = this.targetName.Get();
    this.start(this.targetName.Get());
    this.position = vec2(0, 0);
    this.delta = vec2(0, 0);
    this.oldPosition = vec2(0, 0);
    addEventListener("mousedown", (event) => this.held = true);
    addEventListener("mouseup", (event) => this.held = false);
    this.held = false;
    this.clicked = false;
    this.released = false;
    this.hasChange = false;
    this.scrollUp = 0;
    this.scrollDown = 0;
    this.cumulative = cumulative;
    this.memory = memory
  }
  mouseButton(event) {
    this.hasChange = true;
    if (event.type === "mousedown") {
      this.clicked = true;
      this.held = true;
    } else if (event.type === "mouseup") {
      this.released = true;
      this.held = false;
    }
  }
  mousemove(event) {
    this.hasChange = true;
    this.oldPosition = this.position;
    this.position = vec2(event.clientX, event.clientY);
    this.delta = subtract(this.position, this.oldPosition);
  }
  mouseWheel(event) {
    this.hasChange = true;
    if (event.deltaY < 0) {
      this.scrollUp -= event.deltaY;
    } else if (event.deltaY > 0) {
      this.scrollDown += event.deltaY;
    }
  }
  hasUpdate() {
    return (
      this.targetName.hasUpdate() ||
      this.processFunc.hasUpdate() ||
      this.hasChange
    );
  }
  Get() {
    if (this.oldName != this.targetName.Get()) {
      this.remove(this.oldName);
      this.start(this.targetName.Get());
      this.oldName = this.targetName.Get();
    }
    let out = this.processFunc.Get()({
      position: this.position,
      delta: this.delta,
      clicked: this.clicked,
      released: this.released,
      held: this.held,
      scrollUp: this.scrollUp,
      scrollDown: this.scrollDown,
      memory: this.memory
    });
    if (!this.cumulative) {
      this.Clear();
    }
    return out;
  }
  remove(name) {
    let doc = document.getElementById(name);
    doc.removeEventListener("mousedown", (event) => this.mouseButton(event));
    doc.removeEventListener("mouseup", (event) => this.mouseButton(event));
    doc.removeEventListener("wheel", (event) => this.mouseWheel(event));
    doc.removeEventListener("mousemove", (event) => this.mousemove(event));
  }
  start(name) {
    let doc = document.getElementById(name);
    doc.addEventListener("mousemove", (event) => this.mousemove(event));
    doc.addEventListener("mousedown", (event) => this.mouseButton(event));
    doc.addEventListener("mouseup", (event) => this.mouseButton(event));
    doc.addEventListener("wheel", (event) => this.mouseWheel(event));
  }
  Clear() {
    this.hasChange = false;
    this.delta = vec2(0, 0);
    this.clicked = false;
    this.released = false;
    this.scrollUp = 0;
    this.scrollDown = 0;
  }
  Destroy() {
    this.Clear();
    this.remove(this.oldName)
  }
}

console.log("Settings.js loaded");
