"use strict";

var canvasColor = vec4(0.3921, 0.5843, 0.9294, 1.0);
var camera;
var orbitRotation;
var obj;
var uniformBuffer;
var depthTexture;
var kd;
var ks;
var shininess;
var Le;
var La;
var oldTime = 0;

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

  const shaderResponse = await fetch("p4.wgsl");
  if (!shaderResponse.ok) {
    throw new Error(`Failed to load p4.wgsl: ${shaderResponse.status}`);
  }
  const shader = device.createShaderModule({ code: await shaderResponse.text() });
  const pipeline = device.createRenderPipeline({
    layout: "auto",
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

  uniformBuffer = device.createBuffer({
    size: sizeof["mat4"] + sizeof["vec4"] * 7,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
  });
  return { device, context, pipeline, uniformBuffer, bindGroup };
}

async function makeObj(device, pipeline, bindGroup) {
  console.log("Loading OBJ file...");
  const information = await readOBJFile("pyramid.obj");
  if (!information || information.indices.length === 0) {
    throw new Error("Failed to load geometry from pyramid.obj.");
  }
  const vertices = [];
  const colors = [];
  const faces = [];
  for (let i = 0; i < information.vertices.length; i += 4) {
    vertices.push(vec4(
      information.vertices[i],
      information.vertices[i + 1],
      information.vertices[i + 2],
      information.vertices[i + 3]
    ));
    colors.push(vec4(
      information.colors[i],
      information.colors[i + 1],
      information.colors[i + 2],
      information.colors[i + 3]
    ));
  }
  for (let i = 0; i < information.indices.length; i += 3) {
    faces.push([
      information.indices[i],
      information.indices[i + 1],
      information.indices[i + 2],
    ]);
  }
  obj = new any3D(
    device, pipeline, vertices, colors, faces, undefined, new Constant(bindGroup)
  );
  console.log("OBJ file loaded.");
  return obj;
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
  if (event.held || event.released) {
    state.incremental.setIdentity();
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
  orbitRotation = new MouseEvent(canvas.id, 
    event => quarternionFunc(event, canvas, speed),
    false, {orientation, incremental: new Quaternion(), previous: null, ignore, distance: dolly}
  );

  const cameraEye = new timeDependentSource(() => orientation.apply(vec3(0, 0, dolly.Get())));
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

async function main() {
  const { device, context, pipeline, uniformBuffer, bindGroup } = await setup();
  const obj = await makeObj(device, pipeline, bindGroup);

  document.getElementById("faces").textContent = obj.faces.length;
  camera = await setupCamera();
  kd = new Slider(0, 1, 0.8, 0.01, true, "kd");
  ks = new Slider(0, 1, 0.7, 0.01, true, "ks");
  shininess = new Slider(1, 128, 32, 1, false, "s");
  Le = new Slider(0, 2, 1, 0.01, true, "Le");
  La = new Slider(0, 1, 0.1, 0.01, true, "La");

  requestAnimationFrame(timestamp => render(device, context, pipeline, timestamp));
}

function render(device, context, pipeline, timestamp) {
  const seconds = timestamp / 1000;
  const frameRate = oldTime === 0 ? 0 : 1 / (seconds - oldTime);
  document.getElementById("frameRate").textContent = frameRate < 5
    ? (Math.floor(frameRate * 10) / 10).toString()
    : Math.floor(frameRate).toString();
  oldTime = seconds;

  orbitRotation.Get();
  device.queue.writeBuffer(uniformBuffer, 0, camera.Get());
  const eyePosition = camera.GetEye();
  device.queue.writeBuffer(
    uniformBuffer, sizeof["mat4"], new Float32Array([0, 0, -1, 0])
  );
  device.queue.writeBuffer(
    uniformBuffer, sizeof["mat4"] + 16, new Float32Array([Le.Get(), Le.Get(), Le.Get(), 0])
  );
  device.queue.writeBuffer(
    uniformBuffer, sizeof["mat4"] + 32, new Float32Array([La.Get(), La.Get(), La.Get(), 0])
  );
  device.queue.writeBuffer(
    uniformBuffer, sizeof["mat4"] + 48, new Float32Array([0.2, 0.55, 1, 0])
  );
  device.queue.writeBuffer(
    uniformBuffer, sizeof["mat4"] + 64, new Float32Array([1, 1, 1, 0])
  );
  device.queue.writeBuffer(
    uniformBuffer, sizeof["mat4"] + 80, new Float32Array([kd.Get(), ks.Get(), shininess.Get(), 0])
  );
  device.queue.writeBuffer(
    uniformBuffer, sizeof["mat4"] + 96, new Float32Array([...eyePosition, 0])
  );

  const encoder = device.createCommandEncoder();
  if (
    depthTexture === undefined ||
    depthTexture.width !== context.canvas.width ||
    depthTexture.height !== context.canvas.height
  ) {
    if (depthTexture) {
      depthTexture.destroy();
    }
    depthTexture = device.createTexture({
      size: [context.canvas.width, context.canvas.height, 1],
      format: "depth24plus",
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
  }
  const pass = encoder.beginRenderPass({
    colorAttachments: [{
      view: context.getCurrentTexture().createView(),
      loadOp: "clear",
      storeOp: "store",
      clearValue: canvasColor,
    }],
    depthStencilAttachment: {
      view: depthTexture.createView(),
      depthClearValue: 1,
      depthLoadOp: "clear",
      depthStoreOp: "store",
    },
  });
  obj.drawTo(pass, pipeline);
  pass.end();
  device.queue.submit([encoder.finish()]);

  requestAnimationFrame(nextTimestamp =>
    render(device, context, pipeline, nextTimestamp)
  );
}

window.onload = main;
