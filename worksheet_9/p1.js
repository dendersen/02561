"use strict";

var canvasColor = vec4(0.3921, 0.5843, 0.9294, 1.0);
var uniformBuffer = undefined;
var camera;
var kd;
var ks;
var shininess;
var Le;
var La;

async function main() {
  console.log("Loading teapot model...");
  const teapotModel = teapot(8);
  const positions_org = teapotModel.TriangleVertices.map(vertex => vec4(vertex));
  const colors_org = teapotModel.VertexColors.map(color => vec4(color));
  const normals_org = teapotModel.Normals.map(normal => vec4(normal));

  const gpu = navigator.gpu;
  const adapter = await gpu.requestAdapter();
  if (!adapter) {
    throw new Error("No WebGPU adapter is available.");
  }
  const device = await adapter.requestDevice();
  const canvas = document.getElementById("triple-canvas");
  const context = canvas.getContext("webgpu");
  if (!context) {
    throw new Error("Unable to create a WebGPU canvas context.");
  }
  const canvasFormat = navigator.gpu.getPreferredCanvasFormat();
  context.configure({
    device: device,
    format: canvasFormat,
  });
  const shaderResponse = await fetch("p1.wgsl");
  if (!shaderResponse.ok) {
    throw new Error(`Failed to load p1.wgsl: ${shaderResponse.status}`);
  }
  const wgslcode = await shaderResponse.text();
  const wgsl = device.createShaderModule({
    code: wgslcode
  });

  const positionBufferLayout = {
    arrayStride: sizeof["vec4"],
    attributes: [{
      format: "float32x4",
      offset: 0,
      shaderLocation: 0,
    }],
  };
  const colorBufferLayout = {
    arrayStride: sizeof["vec4"],
    attributes: [{
      format: "float32x4",
      offset: 0,
      shaderLocation: 1,
    }],
  };
  const normalBufferLayout = {
    arrayStride: sizeof["vec4"],
    attributes: [{
      format: "float32x4",
      offset: 0,
      shaderLocation: 2,
    }],
  };

  const pipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: {
      module: wgsl,
      entryPoint: "main_vs",
      buffers: [positionBufferLayout, colorBufferLayout, normalBufferLayout],
    },
    fragment: {
      module: wgsl,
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

  const modelMatrix = mult(
    translate(0, -1, -3),
    scalem(0.25, 0.25, 0.25)
  );
  const cameraEye = new timeDependentSource(seconds => {
    const angle = radians(seconds * 30);
    return vec3(
      3 * Math.sin(angle),
      -1,
      -3 - 3 * Math.cos(angle)
    );
  }, false, true);
  const cameraDirection = new timeDependentSource(seconds => {
    const angle = radians(seconds * 30);
    return vec3(
      -3 * Math.sin(angle),
      0,
      3 * Math.cos(angle)
    );
  }, false, true);
  camera = new Camera(
    cameraEye,
    cameraDirection,
    vec3(0, 1, 0),
    new Projector(true, 45, canvas.width / canvas.height, 0.1, 10)
  );
  camera.MVP_MATRIX = mat4(
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 0.5, 0.5,
    0, 0, 0, 1
  );
  kd = new Slider(0, 1, 0.8, 0.01, true, "kd");
  ks = new Slider(0, 1, 0.7, 0.01, true, "ks");
  shininess = new Slider(1, 128, 32, 1, false, "s");
  Le = new Slider(0, 2, 1, 0.01, true, "Le");
  La = new Slider(0, 1, 0.1, 0.01, true, "La");

  uniformBuffer = device.createBuffer({
    size: sizeof["mat4"] * 2 + sizeof["vec4"] * 7,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [{
      binding: 0,
      resource: { buffer: uniformBuffer }
    }],
  });

  const flatPos = flatten(positions_org);
  const flatCol = flatten(colors_org);
  const flatNorm = flatten(normals_org);
  const positionBuffer = device.createBuffer({
    size: flatPos.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  const colorBuffer = device.createBuffer({
    size: flatCol.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  const normalBuffer = device.createBuffer({
    size: flatNorm.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(positionBuffer, 0, flatPos);
  device.queue.writeBuffer(colorBuffer, 0, flatCol);
  device.queue.writeBuffer(normalBuffer, 0, flatNorm);
  document.getElementById("faces").textContent = positions_org.length / 3;

  requestAnimationFrame(
    render.bind(
      null,
      device,
      context,
      pipeline,
      bindGroup,
      positionBuffer,
      colorBuffer,
      normalBuffer,
      positions_org.length,
      modelMatrix,
    )
  );
}

window.onload = main;

var depthTexture = undefined;
var oldTime = 0;

async function render(
  device,
  context,
  pipeline,
  bindGroup,
  positionBuffer,
  colorBuffer,
  normalBuffer,
  vertexCount,
  modelMatrix,
  timestamp
) {
  const seconds = timestamp / 1000;
  let frameRate = 1 / (seconds - oldTime);
  if (frameRate < 5) {
    frameRate = Math.floor(frameRate * 10) / 10;
  } else {
    frameRate = Math.floor(frameRate);
  }
  document.getElementById("frameRate").textContent = frameRate;
  oldTime = seconds;

  const cameraMatrix = transpose(mat4(...camera.Get()));
  const cameraMvp = mult(cameraMatrix, modelMatrix);
  device.queue.writeBuffer(uniformBuffer, 0, flatten(cameraMvp));
  device.queue.writeBuffer(uniformBuffer, sizeof["mat4"], flatten(modelMatrix));
  const cameraEye = vec3(camera.eyePos.Get());

  const lightDirection = new Float32Array(vec4(0.0, 0.0, -1.0, 0.0));
  const lightEmission = new Float32Array([
    Le.Get(), Le.Get(), Le.Get(), 0.0,
  ]);
  const lightAmbient = new Float32Array([
    La.Get(), La.Get(), La.Get(), 0.0,
  ]);
  const material = new Float32Array([
    kd.Get(),
    ks.Get(),
    shininess.Get(),
    0.0,
  ]);
  const diffuseColor = new Float32Array([0.2, 0.55, 1.0, 0.0]);
  const specularColor = new Float32Array([1.0, 1.0, 1.0, 0.0]);
  const eyePosition = new Float32Array([
    cameraEye[0], cameraEye[1], cameraEye[2], 0.0,
  ]);
  const lightOffset = sizeof["mat4"] * 2;
  device.queue.writeBuffer(uniformBuffer, lightOffset, lightDirection);
  device.queue.writeBuffer(uniformBuffer, lightOffset + 16, lightEmission);
  device.queue.writeBuffer(uniformBuffer, lightOffset + 32, lightAmbient);
  device.queue.writeBuffer(uniformBuffer, lightOffset + 48, diffuseColor);
  device.queue.writeBuffer(uniformBuffer, lightOffset + 64, specularColor);
  device.queue.writeBuffer(uniformBuffer, lightOffset + 80, material);
  device.queue.writeBuffer(uniformBuffer, lightOffset + 96, eyePosition);

  const encoder = device.createCommandEncoder();
  if (
    depthTexture === undefined ||
    depthTexture.width !== context.canvas.width ||
    depthTexture.height !== context.canvas.height
  ) {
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
      depthClearValue: 1.0,
      depthLoadOp: "clear",
      depthStoreOp: "store",
    },
  });

  pass.setPipeline(pipeline);
  pass.setBindGroup(0, bindGroup);
  pass.setVertexBuffer(0, positionBuffer);
  pass.setVertexBuffer(1, colorBuffer);
  pass.setVertexBuffer(2, normalBuffer);
  pass.draw(vertexCount);
  pass.end();
  device.queue.submit([encoder.finish()]);

  requestAnimationFrame(
    render.bind(
      null,
      device,
      context,
      pipeline,
      bindGroup,
      positionBuffer,
      colorBuffer,
      normalBuffer,
      vertexCount,
      modelMatrix,
    )
  );
}
