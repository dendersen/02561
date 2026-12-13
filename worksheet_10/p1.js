"use strict";

var canvasColor = vec4(0.3921, 0.5843, 0.9294, 1.0);
var canvas;
var camera;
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
  canvas = document.getElementById("canvas");
  if (!canvas) {
    throw new Error('Canvas element "canvas" was not found.');
  }
  const context = canvas.getContext("webgpu");
  if (!context) {
    throw new Error("Unable to create a WebGPU canvas context.");
  }
  const canvasFormat = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format: canvasFormat });

  const shaderResponse = await fetch("p1.wgsl");
  if (!shaderResponse.ok) {
    throw new Error(`Failed to load p1.wgsl: ${shaderResponse.status}`);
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

async function setupCamera(){
  const speed = new Slider(0, 100, 50, 0.01, true, "move sensitivity");
  const cameraEye = new MouseEvent(canvas.id, event => {
    let dir = event.memory.direction;
    if (event.held){
      dir = mult(rotateX(event.delta[1] * speed.Get() / 10), dir);
      dir = mult(rotateY(event.delta[0] * speed.Get() / 10), dir);
    }
    event.memory.direction = dir;
    return scale(3, dir);
  }, false, {direction: vec4(0, 0, 1, 0)});
  const cameraDirection = new vecSources([cameraEye],(res) => negate(res[0]));
  
  const scrollSpeed = new Slider(0, 10, 3, 0.01, true, "scroll sensitivity");
  camera = new Camera(
    cameraEye,
    cameraDirection,
    vec3(0, 1, 0),
    new Projector(true, new MouseEvent(canvas.id, event => {
      let p = event.memory.fov;
      p -= event.scrollUp * scrollSpeed.Get() / 100;
      p += event.scrollDown * scrollSpeed.Get() / 100;
      if (p > 179)
        p = 179;
      if (p < 1)
        p = 1;
      if (event.memory.fov != p) {
        console.log(event.memory.fov + " -> " + p);
      }
      event.memory.fov = p;
      return p;
    }, false, {fov: 45}), canvas.width / canvas.height, 0.1, 10)
  );
  camera.MVP_MATRIX = mat4(
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 0.5, 0.5,
    0, 0, 0, 1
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

  device.queue.writeBuffer(uniformBuffer, 0, camera.Get());
  const eyePosition = vec3(camera.eyePos.Get());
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
