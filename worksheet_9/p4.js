"use strict";

var canvasColor = vec4(0.3921, 0.5843, 0.9294, 1.0);
var uniformBuffer = undefined;
var camera;
var cameraSpeed;
var cameraAngle = 0;
var kd;
var ks;
var shininess;
var Le;
var La;
var teapotY = -1;
var motionEnabled = false;
var motionTime = 0;
var lightAnimationEnabled = true;
var lightAngle = 0;
var lightCamera;
var lightDepthTexture;
var lightDepthAttachment;
var lightDepthPipeline;
var teapotDepthUniformBuffer;
var groundDepthUniformBuffer;
var teapotDepthBindGroup;
var groundDepthBindGroup;
var groundDepthPositionBuffer;
var shadowUniformBuffer;
var shadowBindGroup;
var shadowRadius;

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
  const shaderResponse = await fetch("p4.wgsl");
  if (!shaderResponse.ok) {
    throw new Error(`Failed to load p4.wgsl: ${shaderResponse.status}`);
  }
  const shadowShaderResponse = await fetch("shadow-pcf.wgsl");
  if (!shadowShaderResponse.ok) {
    throw new Error(`Failed to load shadow-pcf.wgsl: ${shadowShaderResponse.status}`);
  }
  const shadowCode = await shadowShaderResponse.text();
  const wgslcode = await shaderResponse.text() + "\n" + shadowCode;
  const wgsl = device.createShaderModule({
    code: wgslcode
  });
  const groundShaderResponse = await fetch("ground-shadow.wgsl");
  if (!groundShaderResponse.ok) {
    throw new Error(`Failed to load ground-shadow.wgsl: ${groundShaderResponse.status}`);
  }
  const groundShader = device.createShaderModule({
    code: await groundShaderResponse.text() + "\n" + shadowCode
  });
  const depthShaderResponse = await fetch("light-depth.wgsl");
  if (!depthShaderResponse.ok) {
    throw new Error(`Failed to load light-depth.wgsl: ${depthShaderResponse.status}`);
  }
  const depthShader = device.createShaderModule({
    code: await depthShaderResponse.text()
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

  const shadowBindGroupLayout = device.createBindGroupLayout({
    entries: [
      {
        binding: 0,
        visibility: GPUShaderStage.FRAGMENT,
        buffer: { type: "uniform" },
      },
      {
        binding: 1,
        visibility: GPUShaderStage.FRAGMENT,
        texture: { sampleType: "unfilterable-float" },
      },
    ],
  });
  const teapotBindGroupLayout = device.createBindGroupLayout({
    entries: [{
      binding: 0,
      visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
      buffer: { type: "uniform" },
    }],
  });
  const pipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({
      bindGroupLayouts: [teapotBindGroupLayout, shadowBindGroupLayout]
    }),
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
  const groundBindGroupLayout = device.createBindGroupLayout({
    entries: [
      {
        binding: 0,
        visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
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
  const groundPipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({
      bindGroupLayouts: [groundBindGroupLayout, shadowBindGroupLayout]
    }),
    vertex: {
      module: groundShader,
      entryPoint: "main_vs",
      buffers: [
        {
          arrayStride: sizeof["vec4"],
          attributes: [{ format: "float32x3", offset: 0, shaderLocation: 0 }],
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
      module: groundShader,
      entryPoint: "main_fs",
      targets: [{ format: canvasFormat }],
    },
    primitive: {
      topology: "triangle-list",
      cullMode: "none",
      frontFace: "ccw",
    },
    depthStencil: {
      format: "depth24plus",
      depthWriteEnabled: true,
      depthCompare: "less",
    },
  });
  lightDepthPipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: {
      module: depthShader,
      entryPoint: "main_vs",
      buffers: [positionBufferLayout],
    },
    fragment: {
      module: depthShader,
      entryPoint: "main_fs",
      targets: [{ format: "rgba32float" }],
    },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: {
      format: "depth24plus",
      depthWriteEnabled: true,
      depthCompare: "less",
    },
  });
  lightDepthTexture = device.createTexture({
    size: [512, 512, 1],
    format: "rgba32float",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });
  lightDepthAttachment = device.createTexture({
    size: [512, 512, 1],
    format: "depth24plus",
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  shadowUniformBuffer = device.createBuffer({
    size: sizeof["mat4"] + sizeof["vec4"],
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  shadowBindGroup = device.createBindGroup({
    layout: shadowBindGroupLayout,
    entries: [
      { binding: 0, resource: { buffer: shadowUniformBuffer } },
      { binding: 1, resource: lightDepthTexture.createView() },
    ],
  });
  teapotDepthUniformBuffer = device.createBuffer({
    size: sizeof["mat4"] * 2,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  groundDepthUniformBuffer = device.createBuffer({
    size: sizeof["mat4"] * 2,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  teapotDepthBindGroup = device.createBindGroup({
    layout: lightDepthPipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: teapotDepthUniformBuffer } }],
  });
  groundDepthBindGroup = device.createBindGroup({
    layout: lightDepthPipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: groundDepthUniformBuffer } }],
  });

  cameraSpeed = new Slider(0, 120, 30, 1, false, "Camera speed (degrees/s)");
  const cameraEye = new timeDependentSource(() =>
    vec3(3 * Math.sin(cameraAngle), 1, -3 - 3 * Math.cos(cameraAngle))
  );
  const cameraDirection = new timeDependentSource(() =>
    subtract(vec3(0, teapotY, -3), vec3(cameraEye.Get()))
  );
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
  const lightEye = new timeDependentSource(() =>
    vec3(2 * Math.cos(lightAngle), 2, -2 + 2 * Math.sin(lightAngle))
  );
  const lightDirection = new timeDependentSource(() =>
    subtract(vec3(0, -1, -3), vec3(lightEye.Get()))
  );
  lightCamera = new Camera(
    lightEye,
    lightDirection,
    vec3(0, 1, 0),
    new Projector(true, 110, 1, 1, 10)
  );
  lightCamera.MVP_MATRIX = camera.MVP_MATRIX;
  kd = new Slider(0, 1, 0.8, 0.01, true, "kd");
  ks = new Slider(0, 1, 0.7, 0.01, true, "ks");
  shininess = new Slider(1, 128, 32, 1, false, "s");
  Le = new Slider(0, 2, 1, 0.01, true, "Le");
  La = new Slider(0, 1, 0.3, 0.01, true, "La");
  shadowRadius = new DropDown(
    [0, 1, 2, 3, 4], 1, "Shadow antialiasing",
    "Larger kernels soften shadows but cost more."
  );
  Array.from(shadowRadius.input.options).forEach((option, radius) => {
    option.textContent = radius === 0 ? "Off" : `${2 * radius + 1}x${2 * radius + 1}`;
  });
  document.getElementById("motionToggle").addEventListener("click", event => {
    motionEnabled = !motionEnabled;
    event.currentTarget.textContent = motionEnabled ? "Stop motion" : "Start motion";
  });
  document.getElementById("lightToggle").addEventListener("click", event => {
    lightAnimationEnabled = !lightAnimationEnabled;
    event.currentTarget.textContent = lightAnimationEnabled
      ? "Stop light animation"
      : "Start light animation";
    event.currentTarget.setAttribute("aria-pressed", String(lightAnimationEnabled));
  });

  const groundUniformBuffer = createUniformBuffer(device);
  const groundSampler = new TextureSampler(
    device,
    "clamp-to-edge",
    "clamp-to-edge",
    "linear",
    "linear",
    "linear",
    1
  );
  const groundTextureView = new TextureView(device, new Texture(device, "xamp23.png"));
  const groundTextureBindGroup = new TextureBindGroup(
    device,
    groundPipeline,
    groundUniformBuffer,
    groundSampler,
    groundTextureView
  );
  const ground = new Quad(
    device,
    groundPipeline,
    [
      vec4(-2, -1, -1, 1),
      vec4(2, -1, -1, 1),
      vec4(2, -1, -5, 1),
      vec4(-2, -1, -5, 1),
    ],
    [vec3(1, 1, 1)],
    undefined,
    groundTextureBindGroup,
    [vec2(0, 0), vec2(1, 0), vec2(1, 1), vec2(0, 1)]
  );
  const groundDepthPositions = [];
  ground.draw(groundDepthPositions, [], []);
  const flatGroundDepthPositions = flatten(groundDepthPositions);
  groundDepthPositionBuffer = device.createBuffer({
    size: flatGroundDepthPositions.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(groundDepthPositionBuffer, 0, flatGroundDepthPositions);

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
      groundPipeline,
      ground,
      groundUniformBuffer,
      bindGroup,
      positionBuffer,
      colorBuffer,
      normalBuffer,
      positions_org.length,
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
  groundPipeline,
  ground,
  groundUniformBuffer,
  bindGroup,
  positionBuffer,
  colorBuffer,
  normalBuffer,
  vertexCount,
  timestamp
) {
  const seconds = timestamp / 1000;
  const deltaSeconds = oldTime === 0 ? 0 : seconds - oldTime;
  cameraAngle = (cameraAngle + radians(deltaSeconds * cameraSpeed.Get())) %
    (2 * Math.PI);
  if (lightAnimationEnabled) {
    lightAngle = (lightAngle + radians(deltaSeconds * 30)) % (2 * Math.PI);
  }
  if (motionEnabled) {
    motionTime = (motionTime + deltaSeconds) % 6;
  }
  teapotY = -0.25 - 0.75 * Math.cos((2 * Math.PI * motionTime) / 6);
  const modelMatrix = mult(
    translate(0, teapotY, -3),
    scalem(0.25, 0.25, 0.25)
  );
  let frameRate = 1 / (seconds - oldTime);
  if (frameRate < 5) {
    frameRate = Math.floor(frameRate * 10) / 10;
  } else {
    frameRate = Math.floor(frameRate);
  }
  document.getElementById("frameRate").textContent = frameRate;
  oldTime = seconds;

  const cameraViewProjection = camera.Get();
  device.queue.writeBuffer(uniformBuffer, 0, cameraViewProjection);
  device.queue.writeBuffer(uniformBuffer, sizeof["mat4"], flatten(modelMatrix));
  device.queue.writeBuffer(groundUniformBuffer, 0, cameraViewProjection);
  const cameraEye = vec3(camera.eyePos.Get());
  const lightViewProjection = lightCamera.Get();
  device.queue.writeBuffer(shadowUniformBuffer, 0, lightViewProjection);
  device.queue.writeBuffer(
    shadowUniformBuffer, sizeof["mat4"], new Uint32Array([Number(shadowRadius.Get())])
  );
  device.queue.writeBuffer(teapotDepthUniformBuffer, 0, lightViewProjection);
  device.queue.writeBuffer(
    teapotDepthUniformBuffer, sizeof["mat4"], flatten(modelMatrix)
  );
  device.queue.writeBuffer(groundDepthUniformBuffer, 0, lightViewProjection);
  device.queue.writeBuffer(
    groundDepthUniformBuffer, sizeof["mat4"], flatten(mat4())
  );

  const lightPosition = new Float32Array(vec4(
    2 * Math.cos(lightAngle),
    2,
    -2 + 2 * Math.sin(lightAngle),
    1
  ));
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
  device.queue.writeBuffer(groundUniformBuffer, sizeof["mat4"], lightPosition);
  device.queue.writeBuffer(groundUniformBuffer, sizeof["mat4"] + 16, lightEmission);
  device.queue.writeBuffer(groundUniformBuffer, sizeof["mat4"] + 32, lightAmbient);
  device.queue.writeBuffer(uniformBuffer, lightOffset, lightPosition);
  device.queue.writeBuffer(uniformBuffer, lightOffset + 16, lightEmission);
  device.queue.writeBuffer(uniformBuffer, lightOffset + 32, lightAmbient);
  device.queue.writeBuffer(uniformBuffer, lightOffset + 48, diffuseColor);
  device.queue.writeBuffer(uniformBuffer, lightOffset + 64, specularColor);
  device.queue.writeBuffer(uniformBuffer, lightOffset + 80, material);
  device.queue.writeBuffer(uniformBuffer, lightOffset + 96, eyePosition);

  const encoder = device.createCommandEncoder();
  const lightPass = encoder.beginRenderPass({
    colorAttachments: [{
      view: lightDepthTexture.createView(),
      loadOp: "clear",
      storeOp: "store",
      clearValue: [1, 1, 1, 1],
    }],
    depthStencilAttachment: {
      view: lightDepthAttachment.createView(),
      depthClearValue: 1,
      depthLoadOp: "clear",
      depthStoreOp: "store",
    },
  });
  lightPass.setPipeline(lightDepthPipeline);
  lightPass.setBindGroup(0, groundDepthBindGroup);
  lightPass.setVertexBuffer(0, groundDepthPositionBuffer);
  lightPass.draw(6);
  lightPass.setBindGroup(0, teapotDepthBindGroup);
  lightPass.setVertexBuffer(0, positionBuffer);
  lightPass.draw(vertexCount);
  lightPass.end();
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

  pass.setBindGroup(1, shadowBindGroup);
  ground.drawTo(pass, groundPipeline);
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
      groundPipeline,
      ground,
      groundUniformBuffer,
      bindGroup,
      positionBuffer,
      colorBuffer,
      normalBuffer,
      vertexCount,
    )
  );
}
