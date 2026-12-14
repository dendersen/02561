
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

function quarternionFunc(event, canvas, speed){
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

function movementFunc(event, canvas, speed){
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
    const bounds = canvas.getBoundingClientRect();
    const screenMovement = vec3(
      2 * (event.position[0] - state.previous[0]) / bounds.height,
      -2 * (event.position[1] - state.previous[1]) / bounds.height,
      0
    );
    const worldMovement = state.orientation.apply(screenMovement);
    state.position = subtract(state.position, scale(speed.Get() / 50, worldMovement));
  }
  state.previous = vec2(event.position);
  return state.position;
}

function dollyFunc(event, canvas, speed){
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
    const bounds = canvas.getBoundingClientRect();
    const screenMovement = vec3(
      2 * (event.position[0] - state.previous[0]) / bounds.height,
      -2 * (event.position[1] - state.previous[1]) / bounds.height,
      0
    );
    state.distance += speed.Get() / 50 * screenMovement[1];
  }
  state.previous = vec2(event.position);
  let dist = state.distance;
  if (typeof(dist) === 'undefined')
    dist = 3;
  else if (dist instanceof Source)
    dist = dist.Get();
  return dist;
}

async function setupCamera(){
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
  camera = new Camera(
    cameraEye,
    cameraDirection,
    cameraUp,
    new Projector(true, new MouseEvent(
      canvas.id,
      event => {
        let p = event.memory.fov;
        p -= event.scrollUp * scrollSpeed.Get() / 100;
        p += event.scrollDown * scrollSpeed.Get() / 100;
        if (p > 179)
          p = 179;
        if (p < 1)
          p = 1;
        if (event.memory.fov != p) {
        }
        event.memory.fov = p;
        return p;
      },
      false,
      {fov: 45}
    ),
    canvas.width / canvas.height,
    0.1, 10),
    new MouseEvent(
      canvas.id,
      event => movementFunc(event, canvas, speed),
      false,
      {orientation,position: vec3(0, 0, 0), previous: null, ignore}
    )
  );
  return camera;
}

class BoneControll{
  constructor(name){
    this.name = name;
    this.slider_tx = new Slider(0, 2, 0.5, 1, true, `${name} X`);
    this.slider_ty = new Slider(0, 2, 0.5, 1, true, `${name} Y`);
    this.slider_tz = new Slider(0, 2, 0.5, 1, true, `${name} Z`);
    this.slider_rx = new Slider(0, 2, 0.5, 1, true, `${name} Rot X`);
    this.slider_ry = new Slider(0, 2, 0.5, 1, true, `${name} Rot Y`);
    this.slider_rz = new Slider(0, 2, 0.5, 1, true, `${name} Rot Z`);
  }
  /**
   * 
   * @param {FBXBoneTransform} bone 
   */
  setSliders(bone){
    this.slider_tx.value = bone.translation.x;
    this.slider_ty.value = bone.translation.y;
    this.slider_tz.value = bone.translation.z;
    this.slider_rx.value = bone.rotation.x;
    this.slider_ry.value = bone.rotation.y;
    this.slider_rz.value = bone.rotation.z;
  }
}

async function main() {
  const { device, context, pipeline } = await setup();
  const camera = await setupCamera();
  const fbx = await loadFBX("Wolf.fbx");
  const objects = [];
  objects.push(new FBX_3D(device, pipeline, fbx));
  StartRender(device, context, pipeline, objects, camera);
  const deformers = fbx.getDeformations();
  let poses = deformers.restPoses;
  if (!poses || poses.length === 0) {
    console.warn("No rest poses found in the FBX model.");
    poses = deformers.bindPoses;
  }
  new DocItem(document.createElement("br"))
  const poseNames = poses.map(pose => pose.name);
  const poseMap = new Map()
  for (const pose of poses) {
    poseMap.set(pose.name, pose);
  }
  let drop = new DropDown(poseNames,poseNames[0],"select pose");
  let scrolls = []
  let bones = fbx.getBoneTransforms();
  for (let i = 0; i < bones.length; i++) {
    let bone = bones[i];
    let boneController = new BoneControll(bone.name);
    boneController.setSliders(bone);
    scrolls.push(boneController);
  }
}

/**
 * 
 * @param {BoneControll[]} controllers 
 * @param {DropDown} dropDown 
 * @param {FBX} fbx 
 */
function boneUpdate(controllers, dropDown, fbx) {
  const bones = fbx.getBoneTransforms();
  if (dropDown.hasUpdate()){
    for (let i = 0; i < controllers.length; i++) {
      const controller = controllers[i];
      const bone = bones.find(b => b.name === controller.name);
      if (bone) {
        controller.setSliders(bone);
      }
    }
  }else{
    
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
