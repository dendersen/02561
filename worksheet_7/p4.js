"use strict";

var canvasColor = vec4(0, 0, 0, 1);
var sphere;
var camera;
var background;
var uniformBuffer;
var backgroundUniformBuffer;
var normalMapSampler;
var normalMapView;
var depthTexture;
var oldTime = 0;

async function main() {
  if (!navigator.gpu) {
    throw new Error("WebGPU is not supported in this browser.");
  }
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) {
    throw new Error("No WebGPU adapter is available.");
  }
  const device = await adapter.requestDevice();
  const canvas = document.getElementById("triple-canvas");
  const context = canvas.getContext("webgpu");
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
      module: shader,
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

  const colors = [vec3(1, 1, 1)];
  const cubeMapTextures = [
    'textures/cm_left.png', // POSITIVE_X
    'textures/cm_right.png', // NEGATIVE_X
    'textures/cm_top.png', // POSITIVE_Y
    'textures/cm_bottom.png', // NEGATIVE_Y
    'textures/cm_back.png', // POSITIVE_Z
    'textures/cm_front.png' // NEGATIVE_Z
  ];
  const cubeMapSampler = new TextureSampler(
    device, "clamp-to-edge", "clamp-to-edge", "linear", "linear", "linear", 1
  );
  const cubeMapTexture = new CubeMapTexture(device, cubeMapTextures);
  normalMapSampler = new TextureSampler(
    device, "repeat", "clamp-to-edge", "linear", "linear", "linear", 8
  );
  normalMapView = new TextureView(
    device, new Texture(device, "textures/normalmap.png")
  );
  uniformBuffer = createUniformBuffer(device);
  const cubeMapBindGroup = new TextureBindGroup(
    device,
    pipeline,
    uniformBuffer,
    cubeMapSampler,
    new TextureView(device, cubeMapTexture, "cube")
  );
  backgroundUniformBuffer = createUniformBuffer(device);
  const backgroundBindGroup = new TextureBindGroup(
    device,
    pipeline,
    backgroundUniformBuffer,
    cubeMapSampler,
    new TextureView(device, cubeMapTexture, "cube")
  );
  const subdivisionLevel = new NumberSource(
    0,
    false,
    "Subdivision level"
  );
  const sphereRadius = new Slider(
    0.1,
    2,
    1,
    0.05,
    true,
    "Sphere radius",
    "Adjust the size of the mirror ball."
  );
  const cameraEye = new timeDependentSource(seconds => {
    const angle = radians(seconds * 30);
    return vec3(3 * Math.sin(angle), 0, -3 * Math.cos(angle));
  }, false, true);
  const cameraDirection = new timeDependentSource(seconds => {
    const angle = radians(seconds * 30);
    return vec3(-3 * Math.sin(angle), 0, 3 * Math.cos(angle));
  }, false, true);
  camera = new Camera(
    cameraEye,
    cameraDirection,
    vec3(0, 1, 0),
    new Projector(true, 45, canvas.width / canvas.height, 0.1, 10)
  );
  sphere = new sphere3D(
    device,
    pipeline,
    vec3(0, 0, 0),
    sphereRadius,
    colors,
    undefined,
    undefined,
    subdivisionLevel,
    8,
    cubeMapBindGroup
  );
  background = new Background(
    device, pipeline, colors, undefined, backgroundBindGroup
  );

  requestAnimationFrame(timestamp =>
    render(device, context, pipeline, timestamp)
  );
}

function render(device, context, pipeline, timestamp) {
  const seconds = timestamp / 1000;
  const frameRate = oldTime === 0 ? 0 : 1 / (seconds - oldTime);
  document.getElementById("frameRate").textContent =
    frameRate < 5
      ? (Math.floor(frameRate * 10) / 10).toString()
      : Math.floor(frameRate).toString();
  oldTime = seconds;

  const eyePosition = vec3(camera.eyePos.Get());
  device.queue.writeBuffer(uniformBuffer, 0, camera.Get());
  device.queue.writeBuffer(
    uniformBuffer,
    sizeof["mat4"],
    flatten(mat4())
  );
  device.queue.writeBuffer(
    uniformBuffer,
    2 * sizeof["mat4"],
    new Float32Array(vec4(0, 0, -1, 0))
  );
  device.queue.writeBuffer(
    uniformBuffer,
    2 * sizeof["mat4"] + sizeof["vec4"],
    new Float32Array([1, 1, 1, 0])
  );
  device.queue.writeBuffer(
    uniformBuffer,
    2 * sizeof["mat4"] + 2 * sizeof["vec4"],
    new Float32Array([0.3, 0.3, 0.3, 0])
  );
  device.queue.writeBuffer(
    uniformBuffer,
    2 * sizeof["mat4"] + 3 * sizeof["vec4"],
    new Uint32Array([1])
  );
  device.queue.writeBuffer(
    uniformBuffer,
    2 * sizeof["mat4"] + 4 * sizeof["vec4"],
    new Float32Array([...eyePosition, 1])
  );

  const cameraViewRotation = lookAt(
    vec3(0, 0, 0),
    vec3(camera.viewDirection.Get()),
    vec3(camera.viewRotation.Get())
  );
  const textureMatrix = mult(
    inverse(cameraViewRotation),
    inverse(camera.projector.Generate())
  );
  device.queue.writeBuffer(backgroundUniformBuffer, 0, flatten(mat4()));
  device.queue.writeBuffer(
    backgroundUniformBuffer,
    sizeof["mat4"],
    flatten(textureMatrix)
  );
  device.queue.writeBuffer(
    backgroundUniformBuffer,
    2 * sizeof["mat4"],
    new Float32Array(vec4(0, 0, -1, 0))
  );
  device.queue.writeBuffer(
    backgroundUniformBuffer,
    2 * sizeof["mat4"] + sizeof["vec4"],
    new Float32Array([1, 1, 1, 0])
  );
  device.queue.writeBuffer(
    backgroundUniformBuffer,
    2 * sizeof["mat4"] + 2 * sizeof["vec4"],
    new Float32Array([0.3, 0.3, 0.3, 0])
  );
  device.queue.writeBuffer(
    backgroundUniformBuffer,
    2 * sizeof["mat4"] + 3 * sizeof["vec4"],
    new Uint32Array([0])
  );
  device.queue.writeBuffer(
    backgroundUniformBuffer,
    2 * sizeof["mat4"] + 4 * sizeof["vec4"],
    new Float32Array([...eyePosition, 1])
  );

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
      depthClearValue: 1,
      depthLoadOp: "clear",
      depthStoreOp: "store",
    },
  });

  pass.setBindGroup(1, device.createBindGroup({
    layout: pipeline.getBindGroupLayout(1),
    entries: [
      { binding: 0, resource: normalMapSampler.Get() },
      { binding: 1, resource: normalMapView.Get() },
    ],
  }));
  sphere.drawTo(pass, pipeline);
  background.drawTo(pass, pipeline);
  document.getElementById("faces").textContent = sphere.faces.length;
  pass.end();
  device.queue.submit([encoder.finish()]);

  requestAnimationFrame(nextTimestamp =>
    render(device, context, pipeline, nextTimestamp)
  );
}

window.onload = main;
