
async function setup() {
  if (!navigator.gpu) {
    throw new Error("WebGPU is not supported in this browser.");
  }
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) {
    throw new Error("No WebGPU adapter is available.");
  }
  const device = await adapter.requestDevice();
  const canvas = document.getElementById("canvas");
  const context = canvas.getContext("webgpu");
  if (!context) {
    throw new Error("Unable to create a WebGPU canvas context.");
  }
  const canvasFormat = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format: canvasFormat });

  const shaderResponse = await fetch("main.wgsl");
  if (!shaderResponse.ok) {
    throw new Error(`Failed to load main.wgsl: ${shaderResponse.status}`);
  }
  const shader = device.createShaderModule({ code: await shaderResponse.text() });
  const bindGroupLayout = device.createBindGroupLayout({
    entries: [
      {
        binding: 0,
        visibility: GPUShaderStage.VERTEX,
        buffer: { type: "uniform" },
      },
      {
        binding: 1,
        visibility: GPUShaderStage.FRAGMENT,
        sampler: { type: "filtering" },
      },
      {
        binding: 2,
        visibility: GPUShaderStage.FRAGMENT,
        texture: { sampleType: "float" },
      },
    ],
  });
  const pipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({
      bindGroupLayouts: [bindGroupLayout],
    }),
    vertex: {
      module: shader,
      entryPoint: "main_vs",
      buffers: [
        {
          arrayStride: sizeof["vec4"],
          attributes: [{ format: "float32x4", offset: 0, shaderLocation: 0 }],
        },
        {
          arrayStride: sizeof["vec4"],
          attributes: [{ format: "float32x4", offset: 0, shaderLocation: 1 }],
        },
        {
          arrayStride: sizeof["vec2"],
          attributes: [{ format: "float32x2", offset: 0, shaderLocation: 2 }],
        },
      ],
    },
    fragment: {
      module: shader,
      entryPoint: "main_fs",
      targets: [{ format: canvasFormat }],
    },
    primitive: {
      topology: "triangle-list",
      cullMode: "back",
      frontFace: "ccw",
    },
    depthStencil: {
      format: "depth24plus",
      depthWriteEnabled: true,
      depthCompare: "less",
    },
  });

  return { device, context, pipeline };
}

function projectTrackball(position, canvas) {
  const bounds = canvas.getBoundingClientRect();
  const x = Math.max(-1, Math.min(1, 2 * (position[0] - bounds.left) / bounds.width - 1));
  const y = Math.max(-1, Math.min(1, 1 - 2 * (position[1] - bounds.top) / bounds.height));
  const distanceSquared = x * x + y * y;
  // Join the unit sphere to a hyperbolic sheet at distance 1 / sqrt(2).
  const z = distanceSquared <= 0.5
    ? Math.sqrt(1 - distanceSquared)
    : 0.5 / Math.sqrt(distanceSquared);
  return normalize(vec3(x, y, z));
}

function screenMovement(event, canvas) {
  const bounds = canvas.getBoundingClientRect();
  return vec3(
    2 * (event.position[0] - event.memory.previous[0]) / bounds.height,
    -2 * (event.position[1] - event.memory.previous[1]) / bounds.height,
    0
  );
}

function quarternionFunc(event, canvas, speed) {
  const state = event.memory;
  let dist = state.distance;
  if (typeof(dist) === 'undefined')
    dist = 3;
  else if (dist instanceof Source)
    dist = dist.Get();
  if ((typeof(state.ignore) !== 'undefined' && state.ignore.Get() != "rotate")){
    state.previous = null;
    state.incremental.setIdentity();
    return state.orientation.apply(vec3(0, 0, dist));
  }
  state.incremental.setIdentity();
  if (event.held || event.released) {
    const current = projectTrackball(event.position, canvas);
    if (state.previous !== null && !event.clicked) {
      const rotation = new Quaternion().make_rot_vec2vec(current, state.previous);
      const axis = rotation.get_imag();
      const axisLength = length(axis);
      if (axisLength > 0 && speed.Get() > 0) {
        const angle = 2 * Math.atan2(axisLength, rotation.get_real()) * speed.Get() / 50;
        state.incremental.make_rot_angle_axis(angle, axis);
      }
    }
    state.previous = event.held ? current : null;
  } else {
    state.previous = null;
  }
  state.orientation.multiply(state.incremental);
  state.orientation.multiplyScalar(1 / Math.sqrt(state.orientation.sqr_norm()));
  return state.orientation.apply(vec3(0, 0, dist));
}

function movementFunc(event, canvas, speed) {
  const state = event.memory;
  if ((typeof(state.ignore) !== 'undefined' && state.ignore.Get() != "move")){
    state.previous = null;
    return state.position;
  }
  if (!event.held) {
    state.previous = null;
    return state.position;
  }
  if (state.previous !== null && !event.clicked) {
    const worldMovement = state.orientation.apply(screenMovement(event, canvas));
    state.position = subtract(state.position, scale(speed.Get() / 50, worldMovement));
  }
  state.previous = vec2(event.position);
  return state.position;
}

function dollyFunc(event, canvas, speed) {
  const state = event.memory;
  if ((typeof(state.ignore) !== 'undefined' && state.ignore.Get() != "dolly")){
    state.previous = null;
    return state.distance;
  }
  if (!event.held) {
    state.previous = null;
    return state.distance;
  }
  if (state.previous !== null && !event.clicked) {
    const movement = screenMovement(event, canvas);
    state.distance += speed.Get() / 50 * movement[1];
  }
  state.previous = vec2(event.position);
  let dist = state.distance;
  if (typeof(dist) === 'undefined')
    dist = 3;
  else if (dist instanceof Source)
    dist = dist.Get();
  return dist;
}

async function setupCamera() {
  const ignore = new DropDown(
    ["move", "rotate", "dolly"],
    "rotate",
    "swap control scheme: ",undefined,
  );
  const canvas = document.getElementById("canvas");
  const orientation = new Quaternion().make_rot_angle_axis(Math.PI, vec3(0, 1, 0));
  const speed = new Slider(0, 100, 50, 0.01, true, "move sensitivity");
  const dolly = new MouseEvent(canvas.id,
    event => dollyFunc(event, canvas, speed),
    false, {orientation, previous: null, ignore, distance: 3}
  );
  const orbitRotation = new MouseEvent(canvas.id,
    event => quarternionFunc(event, canvas, speed),
    false, {orientation, incremental: new Quaternion(), previous: null, ignore, distance: dolly}
  );

  const cameraEye = orbitRotation;
  const cameraDirection = new vecSources([orientation],
    res => res[0].apply(vec3(0, 0, -1))
  );
  const cameraUp = new vecSources([orientation],
    res => res[0].apply(vec3(0, 1, 0))
  );
  
  const scrollSpeed = new Slider(0, 10, 3, 0.01, true, "scroll sensitivity");
  const fieldOfView = new MouseEvent(
    canvas.id,
    event => {
      let fov = event.memory.fov;
      fov -= event.scrollUp * scrollSpeed.Get() / 100;
      fov += event.scrollDown * scrollSpeed.Get() / 100;
      if (fov > 179) fov = 179;
      if (fov < 1) fov = 1;
      event.memory.fov = fov;
      return fov;
    },
    false,
    { fov: 45 }
  );
  const projector = new Projector(true, fieldOfView, canvas.width / canvas.height, 0.1, 10);
  const movement = new MouseEvent(
    canvas.id,
    event => movementFunc(event, canvas, speed),
    false,
    { orientation, position: vec3(0, 0, 0), previous: null, ignore }
  );
  camera = new Camera(cameraEye, cameraDirection, cameraUp, projector, movement);
  return camera;
}

/** @param {HTMLCanvasElement} canvas */
function setupResolution(canvas) {
  const width = canvas.width;
  const height = canvas.height;
  const slider = new Slider(25, 200, 100, 1, true, "resolution scale (%)");
  slider.input.setAttribute("aria-label", "resolution scale (%)");
  const output = document.createElement("output");
  output.textContent = "100%";
  slider.input.insertAdjacentElement("afterend", output);
  slider.input.addEventListener("input", () => {
    const scale = slider.Get() / 100;
    const scaledWidth = Math.max(1, Math.round(width * scale));
    const scaledHeight = Math.max(1, Math.round(height * scale));
    if (canvas.width !== scaledWidth) canvas.width = scaledWidth;
    if (canvas.height !== scaledHeight) canvas.height = scaledHeight;
    output.textContent = `${slider.Get()}%`;
  });
  return slider;
}

/**
 * Read enabled per-axis FBX transform limits, including model template defaults.
 * @param {FBX_model} bone
 * @param {FBX_properties} defaults
 */
function getBoneLimits(bone, defaults) {
  const get = name => bone.properties.get(name, defaults.get(name));
  const read = type => {
    const active = get(`${type}Active`);
    const minimum = get(`${type}Min`);
    const maximum = get(`${type}Max`);
    return Array.from("XYZ", (axis, index) => {
      const readBound = (enabled, values, name) => {
        if (!active || !enabled) return null;
        if (!Array.isArray(values) || values.length !== 3 || !values.every(Number.isFinite)) {
          throw new Error(`Invalid ${type}${name} limit on bone ${bone.name}.`);
        }
        return values[index];
      };
      const min = readBound(get(`${type}Min${axis}`), minimum, "Min");
      const max = readBound(get(`${type}Max${axis}`), maximum, "Max");
      if (min !== null && max !== null && min > max) {
        throw new Error(`Invalid ${type} limits on bone ${bone.name}, axis ${axis}.`);
      }
      return { min, max };
    });
  };
  return { translation: read("Translation"), rotation: read("Rotation") };
}

/** @param {FBX_model} model */
function modelDepth(model) {
  let depth = 0;
  for (let parent = model.parent; parent; parent = parent.parent) depth++;
  return depth;
}

/** @param {FBX} fbx */
function getModelBoneLimits(fbx) {
  const modelDefinition = fbx.nodes.Definitions?.nodes.ObjectType?.find(node =>
    node.properties[0]?.value === "Model");
  const template = modelDefinition?.nodes.PropertyTemplate?.find(node =>
    node.properties[0]?.value === "FbxNode");
  const defaults = new FBX_properties(template?.nodes.Properties70 ? unfold("Properties70", template) : []);
  return fbx.getModels().filter(model => model.isBone).map(bone => {
    const limits = getBoneLimits(bone, defaults);
    const hasLimits = [...limits.translation, ...limits.rotation].some(limit =>
      limit.min !== null || limit.max !== null);
    return { bone, limits, hasLimits };
  }).sort((a, b) => modelDepth(a.bone) - modelDepth(b.bone));
}

/** Edit a bone's absolute local translation (FBX units) and Euler rotation (degrees). */
class BoneControll{
  /** @param {FBX_model} bone @param {ReturnType<typeof getBoneLimits>} [limits] */
  constructor(bone, limits = getBoneLimits(bone, new FBX_properties())){
    this.bone = bone;
    this.limits = limits;
    this.spans = new Map();
    const sliders = label => Array.from("XYZ", axis => {
      const name = `${bone.name} ${label}${axis}`;
      const slider = new Slider(-1, 1, 0, "any", true, name);
      const span = document.createElement("input");
      span.type = "number";
      span.min = "0";
      span.step = "any";
      span.className = "bone-span";
      span.setAttribute("aria-label", `${name} half-span`);
      span.title = "Half-span around the slider range midpoint";
      const wrapper = document.createElement("span");
      wrapper.append(" +/- ", span);
      slider.input.insertAdjacentElement("afterend", wrapper);
      const state = { input: span, override: null, fallback: null, animation: null };
      this.spans.set(slider, state);
      span.addEventListener("input", () => span.setCustomValidity(""));
      span.addEventListener("change", () => {
        const halfSpan = span.valueAsNumber;
        const center = Number(slider.input.min) / 2 + Number(slider.input.max) / 2;
        const min = center - halfSpan;
        const max = center + halfSpan;
        if (!Number.isFinite(halfSpan) || halfSpan < 0 ||
            !Number.isFinite(min) || !Number.isFinite(max)) {
          span.setCustomValidity("Enter a non-negative finite span.");
          span.reportValidity();
          return;
        }
        span.setCustomValidity("");
        const previous = slider.Get();
        if (state.animation) state.animation = { min, max };
        else state.override = { min, max };
        slider.input.min = min;
        slider.input.max = max;
        slider.input.value = previous;
        if (slider.Get() !== previous) slider.input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      return slider;
    });
    this.translation = sliders("");
    this.rotation = sliders("Rot ");
    this.setSliders();
  }
  setSliders(){
    const sync = (sliders, values, limits, halfSpan) => sliders.forEach((slider, axis) => {
      const value = values[axis];
      const state = this.spans.get(slider);
      const limit = limits[axis];
      // Missing file bounds are fixed around the starting value; re-centring them on every
      // pose would leave the thumb in the middle, so pose changes would look like no movement.
      state.fallback ??= {
        min: limit.min ?? Math.min(value - halfSpan, limit.max ?? value - halfSpan),
        max: limit.max ?? Math.max(value + halfSpan, limit.min ?? value + halfSpan)
      };
      const { min, max } = state.animation ?? state.override ?? {
        min: limit.min ?? state.fallback.min, max: limit.max ?? state.fallback.max
      };
      slider.input.min = Math.min(value, min);
      slider.input.max = Math.max(value, max);
      slider.input.value = value;
      slider.updated = false;
      state.input.value = Number(slider.input.max) / 2 - Number(slider.input.min) / 2;
      state.input.setCustomValidity("");
    });
    const { translation, rotation } = this.bone.transform;
    // Without file limits: a bone may move about as far as its offset from the parent
    // (at least 1 unit), and turn a full revolution around its starting angle.
    this.translationSpan ??= Math.max(1, Math.hypot(...translation));
    sync(this.translation, translation, this.limits.translation, this.translationSpan);
    sync(this.rotation, rotation, this.limits.rotation, 180);
  }
  /** @param {{translation: ({min: number, max: number} | null)[], rotation: ({min: number, max: number} | null)[]} | null} ranges */
  setAnimationRanges(ranges) {
    for (const kind of ["translation", "rotation"]) {
      this[kind].forEach((slider, axis) => {
        this.spans.get(slider).animation = ranges?.[kind][axis] ?? null;
      });
    }
    this.setSliders();
  }
  /** @returns {boolean} whether the bone was changed */
  updateBone(){
    const transform = this.bone.transform;
    let edited = false;
    const apply = (sliders, values, set) => {
      let changed = false;
      sliders.forEach((slider, axis) => {
        if (!slider.hasUpdate()) return;
        const value = slider.Get();
        if (value !== values[axis]) {
          values[axis] = value;
          changed = true;
        }
        slider.updated = false;
      });
      if (changed) set(values);
      edited ||= changed;
    };
    apply(this.translation, transform.translation, values => transform.setTranslation(values));
    apply(this.rotation, transform.rotation, values => transform.setRotation(values));
    return edited;
  }
}

/** Models served next to index.html; the first one is shown at start. */
const MODEL_FILES = ["Wolf.fbx", "Wolf_fbx.fbx", "Wolf_UDK_2.fbx", "model.fbx"];
/** Model dropdown value that opens the file picker instead of selecting a model. */
const UPLOAD_MODEL = "upload";

async function main() {
  const { device, context, pipeline } = await setup();
  const camera = await setupCamera();
  setupResolution(context.canvas);
  const objects = [];
  let modelControls = null;
  StartRender(device, context, pipeline, objects, camera, timestamp => modelControls?.update(timestamp));
  const pauseButton = document.getElementById("animation-pause");

  const modelDrop = new DropDown([...MODEL_FILES, UPLOAD_MODEL], MODEL_FILES[0], "select model");
  const uploadOption = modelDrop.input.querySelector(`option[value="${UPLOAD_MODEL}"]`);
  uploadOption.textContent = "upload...";
  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = ".fbx";
  picker.hidden = true;
  document.body.appendChild(picker);
  // Everything added to #settings after this point belongs to the shown model.
  const settings = document.getElementById("settings");
  const modelControlsStart = settings.lastChild;
  /** @type {Map<string, File>} */
  const uploads = new Map();
  let uploadCount = 0;
  let shown = MODEL_FILES[0];
  let request = 0;

  /** @param {string} value @param {() => Promise<FBX | undefined>} load */
  const showModel = async (value, load) => {
    const id = ++request;
    try {
      const fbx = await load();
      if (!fbx) throw new Error("The file could not be fetched.");
      const deformers = fbx.getDeformations();
      const bones = getModelBoneLimits(fbx);
      const drawable = new FBX_3D(device, pipeline, fbx);
      // A newer selection finished first; drop this one.
      if (id !== request) return;
      modelControls?.dispose();
      while (settings.lastChild !== modelControlsStart) settings.lastChild.remove();
      for (const old of objects.splice(0, objects.length, drawable)) old.destroy();
      modelControls = createModelControls(fbx, deformers, bones, pauseButton);
      shown = value;
      modelDrop.input.value = value;
    } catch (error) {
      if (id !== request) return;
      console.error(error);
      const label = [...modelDrop.input.options].find(option => option.value === value)?.textContent ?? value;
      modelDrop.input.value = shown;
      alert(`Could not load model "${label}": ${error.message}`);
    }
  };

  modelDrop.input.addEventListener("change", () => {
    modelDrop.updated = false;
    const value = modelDrop.Get();
    if (value === UPLOAD_MODEL) {
      // "upload..." is an action, not a model; keep the shown model selected until a file loads.
      modelDrop.input.value = shown;
      picker.value = "";
      picker.click();
    } else if (uploads.has(value)) {
      showModel(value, async () => FBX.parse(new Uint8Array(await uploads.get(value).arrayBuffer())));
    } else {
      showModel(value, () => loadFBX(value));
    }
  });
  picker.addEventListener("change", async () => {
    const file = picker.files?.[0];
    if (!file) return;
    const value = `${UPLOAD_MODEL}:${++uploadCount}:${file.name}`;
    uploads.set(value, file);
    const option = document.createElement("option");
    option.value = value;
    option.textContent = `${file.name} (uploaded)`;
    modelDrop.input.insertBefore(option, uploadOption);
    await showModel(value, async () => FBX.parse(new Uint8Array(await file.arrayBuffer())));
    if (shown !== value) {
      option.remove();
      uploads.delete(value);
    }
  });
  await showModel(shown, () => loadFBX(shown));
}

/**
 * Ranges of keyed bone translation and rotation components, padded by five percent.
 * @param {FBX_animation} clip
 * @returns {Map<FBX_model, {translation: ({min: number, max: number} | null)[], rotation: ({min: number, max: number} | null)[]}>}
 */
function animationBoneRanges(clip) {
  const ranges = new Map();
  for (const layer of clip.layers) {
    if (layer.properties.get("Mute", false)) continue;
    for (const channel of layer.channels) {
      for (const target of channel.targets) {
        if (!target.model?.isBone) continue;
        const kind = target.property === "Lcl Translation" ? "translation"
          : target.property === "Lcl Rotation" ? "rotation" : null;
        if (!kind) continue;
        if (!ranges.has(target.model)) {
          ranges.set(target.model, { translation: [null, null, null], rotation: [null, null, null] });
        }
        const axes = ranges.get(target.model)[kind];
        for (let axis = 0; axis < 3; axis++) {
          const component = `d|${"XYZ"[axis]}`;
          const curve = channel.curves.get(component);
          const values = curve?.values.length ? curve.values
            : [curve?.defaultValue ?? channel.properties.get(component)];
          for (const value of values) {
            if (typeof value !== "number" || !Number.isFinite(value)) continue;
            const range = axes[axis];
            if (range) {
              range.min = Math.min(range.min, value);
              range.max = Math.max(range.max, value);
            } else axes[axis] = { min: value, max: value };
          }
        }
      }
    }
  }
  for (const range of ranges.values()) {
    for (const axis of [...range.translation, ...range.rotation]) {
      if (!axis) continue;
      const margin = Math.max((axis.max - axis.min) * 0.05, Math.abs(axis.min) * 0.05, Math.abs(axis.max) * 0.05, 0.01);
      axis.min -= margin;
      axis.max += margin;
    }
  }
  return ranges;
}

/**
 * Poses listed in the pose dropdown: rest poses, or bind poses when the file has none.
 * @param {FBXDeformations} deformers
 */
function modelPoses(deformers) {
  if (deformers.restPoses?.length) return deformers.restPoses;
  console.warn("No rest poses found in the FBX model.");
  return deformers.bindPoses ?? [];
}

/**
 * Add pose and animation dropdowns and bone sliders for one model to #settings.
 * @param {FBX} fbx
 * @param {FBXDeformations} deformers
 * @param {ReturnType<typeof getModelBoneLimits>} [bones]
 * @param {HTMLButtonElement | null} [pauseButton]
 */
function createModelControls(fbx, deformers, bones, pauseButton = null) {
  const poses = modelPoses(deformers);
  new DocItem(document.createElement("br"))
  const poseNames = poses.map(pose => pose.name);
  // The model starts in the transforms stored in the file, which can differ from every pose.
  savedPoses.set(fbx, { [ORIGINAL_POSE]: snapshotBones(fbx) });
  const poseDrop = new DropDown([ORIGINAL_POSE, ...poseNames, CUSTOM_POSE], ORIGINAL_POSE, "select pose");
  // Nothing has been customized yet; boneUpdate enables it after the first slider edit.
  poseDrop.input.querySelector(`option[value="${CUSTOM_POSE}"]`).disabled = true;
  const clips = fbx.getAnimations();
  const animationDrop = new DropDown(["None", ...clips.map((_, index) => String(index))], "None", "select animation");
  clips.forEach((clip, index) => { animationDrop.input.options[index + 1].textContent = clip.name; });
  animationDrop.input.disabled = clips.length === 0;
  bones ??= getModelBoneLimits(fbx);
  const controllers = bones.map(({ bone, limits }) => new BoneControll(bone, limits));
  const animation = createAnimationControls(clips, animationDrop, controllers, pauseButton);
  for (const controller of controllers) {
    const update = () => {
      animation.pauseIfPlaying();
      boneUpdate([controller], poseDrop, fbx);
    };
    for (const slider of [...controller.translation, ...controller.rotation]) {
      slider.input.addEventListener("input", update);
    }
  }
  poseDrop.input.addEventListener("change", () => {
    animation.clear();
    boneUpdate(controllers, poseDrop, fbx);
  });
  return { update: animation.update, dispose: animation.dispose };
}

/**
 * @param {FBX_animation[]} clips
 * @param {DropDown} animationDrop
 * @param {BoneControll[]} controllers
 * @param {HTMLButtonElement | null} pauseButton
 */
function createAnimationControls(clips, animationDrop, controllers, pauseButton) {
  let clip = null;
  let paused = false;
  let elapsed = 0;
  let lastTime = null;
  const revisions = new Map();
  const syncSliders = () => {
    for (const controller of controllers) {
      if (revisions.get(controller.bone) !== controller.bone.properties.revision) {
        controller.setSliders();
        revisions.set(controller.bone, controller.bone.properties.revision);
      }
    }
  };
  const pause = () => {
    paused = true;
    lastTime = null;
    if (pauseButton) pauseButton.textContent = "Resume";
  };
  const clearAnimation = () => {
    clip = null;
    elapsed = 0;
    lastTime = null;
    animationDrop.input.value = "None";
    animationDrop.updated = false;
    if (pauseButton) pauseButton.hidden = true;
    for (const controller of controllers) controller.setAnimationRanges(null);
  };
  const onPause = () => {
    if (!clip) return;
    if (paused) {
      paused = false;
      lastTime = null;
      pauseButton.textContent = "Pause";
    } else pause();
  };
  pauseButton?.addEventListener("click", onPause);
  const apply = time => {
    try {
      clip.apply(time);
      syncSliders();
    } catch (error) {
      console.error(error);
      const name = clip.name;
      clearAnimation();
      alert(`Could not play animation "${name}": ${error.message}`);
    }
  };
  animationDrop.input.addEventListener("change", () => {
    const value = animationDrop.input.value;
    clearAnimation();
    if (value === "None") return;
    clip = clips[Number(value)];
    animationDrop.input.value = value;
    paused = false;
    if (pauseButton) {
      pauseButton.hidden = false;
      pauseButton.textContent = "Pause";
    }
    const ranges = animationBoneRanges(clip);
    for (const controller of controllers) controller.setAnimationRanges(ranges.get(controller.bone) ?? null);
    apply(clip.startTime ?? 0);
  });
  return {
    clear: clearAnimation,
    pauseIfPlaying() {
      if (clip && !paused) pause();
    },
    update(timestamp) {
      if (clip && !paused) {
        if (lastTime !== null) elapsed += Math.max(0, timestamp - lastTime) / 1000;
        lastTime = timestamp;
        const duration = clip.duration;
        apply((clip.startTime ?? 0) + (duration > 0 ? elapsed % duration : 0));
      } else syncSliders();
    },
    dispose() {
      clearAnimation();
      pauseButton?.removeEventListener("click", onPause);
    }
  };
}

/**
 * 
 * @param {BoneControll[]} controllers 
 * @param {DropDown} dropDown 
 * @param {FBX} fbx 
 */
function boneUpdate(controllers, dropDown, fbx) {
  if (dropDown.hasUpdate()) {
    const pose = dropDown.Get();
    const saved = savedPoses.get(fbx)?.[pose];
    if (pose === ORIGINAL_POSE || pose === CUSTOM_POSE) {
      for (const [bone, { translation, rotation, scale }] of saved ?? []) {
        bone.transform.setTranslation(translation).setRotation(rotation).setScale(scale);
      }
    } else {
      setPose(fbx, pose);
    }
    for (const controller of controllers) controller.setSliders();
    dropDown.updated = false;
    return;
  }
  const edited = controllers.map(controller => controller.updateBone()).some(Boolean);
  if (!edited) return;
  // Remember every bone, so switching to a pose and back to "custom" restores this edit.
  const saved = savedPoses.get(fbx) ?? {};
  saved[CUSTOM_POSE] = snapshotBones(fbx);
  savedPoses.set(fbx, saved);
  const option = dropDown.input.querySelector(`option[value="${CUSTOM_POSE}"]`);
  if (option) option.disabled = false;
  dropDown.input.value = CUSTOM_POSE;
}

/** Dropdown value for the file's loaded transforms; real pose values always carry FBX's "\0\x01Pose" suffix. */
const ORIGINAL_POSE = "Original";
/** Dropdown value for slider-edited bones. */
const CUSTOM_POSE = "custom";
/** @typedef {Map<FBX_model, {translation: number[], rotation: number[], scale: number[]}>} BoneSnapshot */
/** @type {WeakMap<FBX, Record<string, BoneSnapshot>>} */
const savedPoses = new WeakMap();

/** @param {FBX} fbx @returns {BoneSnapshot} */
function snapshotBones(fbx) {
  return new Map(fbx.getModels().filter(model => model.isBone).map(bone => [bone, {
    translation: bone.transform.translation.slice(),
    rotation: bone.transform.rotation.slice(),
    scale: bone.transform.scale.slice()
  }]));
}

/**
 * Move every bone stored in the named pose to that pose. Bones the pose omits keep
 * their current local transforms. Rest poses win over equally named bind poses,
 * matching the dropdown built in main().
 * @param {FBX} fbx
 * @param {string} newPose Pose name, optionally with FBX's "\0\x01Pose" suffix.
 */
function setPose(fbx, newPose){
  const name = newPose.split("\0")[0];
  const bones = fbx.getModels().filter(model => model.isBone);
  const find = key => bones.flatMap(bone => bone[key]).find(pose => pose.name === name);
  const pose = find("restPoses") ?? find("bindPoses");
  if (!pose) throw new Error(`FBX pose ${name} does not exist.`);
  const matrix = flat => transpose(mat4(...flat));
  // Parents first, so global pose matrices are made local against the already-posed parent.
  for (const bone of bones.sort((first, second) => modelDepth(first) - modelDepth(second))) {
    const flat = pose.getMatrix(bone);
    if (!flat) continue;
    const isLocal = pose instanceof FBX_restPose && pose.isLocal(bone);
    const local = isLocal || !bone.parent ? matrix(flat)
      : mult(inverse(bone.parent.getWorldMatrix()), matrix(flat));
    const previous = bone.transform.rotation.slice();
    bone.transform.setMatrix(local);
    // Whole turns don't change the orientation; keep each angle near its previous value so
    // sliders don't jump across their range between equivalent angles.
    bone.transform.setRotation(bone.transform.rotation.map((angle, axis) =>
      angle + 360 * Math.round((previous[axis] - angle) / 360)));
  }
}

/**
 * @param {GPUDevice} device 
 * @param {GPUCanvasContext} context 
 * @param {GPURenderPipeline} pipeline 
 * @param {Camera} camera 
 * @returns {Array<DrawAble3D>}
 */
async function createObjects(device, context, pipeline, camera, ) {
  return ;
}

window.onload = function() { main(); }
