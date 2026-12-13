"use strict";
window.onload = function() { main(); }

const reads = {};
function incrimentalRead(length, id){
  if (length == 0){
    reads[id] = 0;
  }
  let temp = reads[id] || 0;
  if (reads[id] !== undefined)
    reads[id] += length;
  else
    reads[id] = length;
  return temp;
}

async function main()
{
  const gpu = navigator.gpu;
  const adapter = await gpu.requestAdapter();
  const device = await adapter.requestDevice();
  const canvas = document.getElementById('my-canvas');
  const context = canvas.getContext('webgpu');
  const canvasFormat = navigator.gpu.getPreferredCanvasFormat();
  context.configure({
    device: device,
    format: canvasFormat,
  });
  // Insert render pass commands here
  const wgslfile = "p4.wgsl";
  const wgslcode = await fetch(wgslfile).then(r => r.text());
  const wgsl = device.createShaderModule({
    code: wgslcode
  });

  //buffer data types
  // Binary records follow the worksheet layout, not the PLY header's property order.
  let ID_3D = "splatOffIn3D";
  const splatBufferLayout3D = {
    arrayStride: sizeof['mat4'],
    stepMode: 'instance',
    attributes: [
      { format: 'float32x3', offset:  incrimentalRead(sizeof['vec3'],    ID_3D), shaderLocation: 0 },
      { format: 'float32', offset:  incrimentalRead(Float32Array.BYTES_PER_ELEMENT,    ID_3D), shaderLocation: 1 },
      { format: 'float32x3', offset:  incrimentalRead(sizeof['vec3'],    ID_3D), shaderLocation: 2 },
      { format: 'float32', offset:  incrimentalRead(Float32Array.BYTES_PER_ELEMENT,    ID_3D), shaderLocation: 3 },
      { format: 'float32x4', offset:  incrimentalRead(sizeof['vec4'],    ID_3D), shaderLocation: 4 },
      { format: 'float32x2',   offset:  incrimentalRead(sizeof['vec2'], ID_3D), shaderLocation: 5 },
      { format: 'float32x2', offset:  incrimentalRead(sizeof['vec2'],    ID_3D), shaderLocation: 6 },
    ],
  };
  let ID_2D = "splatOffIn2D";
  const splatBufferLayout2D = {
    arrayStride: sizeof['mat4'],
    stepMode: 'instance',
    attributes: [
      { format: 'float32x2', offset:  incrimentalRead(sizeof['vec2'],    ID_2D), shaderLocation: 0 },
      { format: 'float32x2', offset:  incrimentalRead(sizeof['vec2'],    ID_2D), shaderLocation: 1 },
      { format: 'float32x2', offset:  incrimentalRead(sizeof['vec2'],    ID_2D), shaderLocation: 2 },
      { format: 'float32x2', offset:  incrimentalRead(sizeof['vec2'],    ID_2D), shaderLocation: 3 },
      { format: 'float32x3', offset:  incrimentalRead(sizeof['vec3'],    ID_2D), shaderLocation: 4 },
      { format: 'float32',   offset:  incrimentalRead(Float32Array.BYTES_PER_ELEMENT, ID_2D), shaderLocation: 5 },
      { format: 'float32x3', offset:  incrimentalRead(sizeof['vec3'],    ID_2D), shaderLocation: 6 },
      { format: 'float32',   offset:  incrimentalRead(Float32Array.BYTES_PER_ELEMENT, ID_2D), shaderLocation: 7 }
    ],
  };

  const [splats] = await readPlyFile("lego-simplified.ply");
  if (!splats || splats.stride !== splatBufferLayout3D.arrayStride ||
      splats.count === 0 || splats.data.byteLength !== splats.count * splats.stride) {
    throw new Error("Expected non-empty 64-byte splat records in lego-simplified.ply");
  }
  numSplats = splats.count;
  console.log("Number of splats:", numSplats);
  const rotationSpeed = new NumberSource(0, true, "degrees per second");
  const cameraEye = new timeDependentSource(seconds => {
    const angle = radians(seconds * rotationSpeed.Get());
    const out = vec3(3 * Math.sin(angle), 0, -3 * Math.cos(angle));
    return out;
  }, false, true);
  const cameraDirection = new timeDependentSource(seconds => {
    const angle = radians(seconds * rotationSpeed.Get());
    return vec3(-3 * Math.sin(angle), 0, 3 * Math.cos(angle));
  }, false, true);
  camera = new Camera(
    cameraEye,
    cameraDirection,
    vec3(0, 1, 0),
    new Projector(true, 45, canvas.width / canvas.height, 0.1, 10)
  );
  splatBuffer = device.createBuffer({
    size: splats.data.byteLength,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  outputSplatsBuffer = device.createBuffer({
    size: splats.data.byteLength,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  cameraBuffer = device.createBuffer({
    size: sizeof['mat4'],
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  resolutionBuffer = device.createBuffer({
    size: sizeof['vec2'],
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(splatBuffer, 0, splats.data);
  device.queue.writeBuffer(cameraBuffer, 0, camera.Get());
  device.queue.writeBuffer(resolutionBuffer, 0, new Float32Array([canvas.width, canvas.height]));
  
  const pipelineCompute = device.createComputePipeline({
    layout: 'auto',
    compute: {
      module: wgsl,
      entryPoint: 'convert_splats',
    },
  });
  
  bindGroupCompute = device.createBindGroup({
    layout: pipelineCompute.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: cameraBuffer } },
      { binding: 1, resource: { buffer: resolutionBuffer } },
      { binding: 2, resource: { buffer: splatBuffer } },
      { binding: 3, resource: { buffer: outputSplatsBuffer } },
    ],
  });
  const pipelineRender = device.createRenderPipeline({
    layout: 'auto',
    vertex: {
      module: wgsl,
      entryPoint: 'main_vs',
      buffers: [splatBufferLayout2D]
    },
    fragment: {
      module: wgsl,
      entryPoint: 'main_fs',
      targets: [{ format: canvasFormat }],
    },
    depthStencil: {
      format: 'depth24plus',
      depthWriteEnabled: true,
      depthCompare: 'less',
    },
    primitive: { topology: 'triangle-strip', },
  });
  
  bindGroupRender = device.createBindGroup({
    layout: pipelineRender.getBindGroupLayout(0),
    entries: [
      { binding: 1, resource: { buffer: resolutionBuffer } },
    ],
  });
  depthTexture = device.createTexture({
    size: [canvas.width, canvas.height],
    format: 'depth24plus',
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  // Create a render pass in a command buffer and submit it
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginRenderPass({
    colorAttachments: [{
      view: context.getCurrentTexture().createView(),
      loadOp: 'clear',
      storeOp: 'store',
      clearValue: { r: 0.3921, g: 0.5843, b: 0.9294, a: 1.0 },
    }],
    depthStencilAttachment: {
      view: depthTexture.createView(),
      depthLoadOp: 'clear',
      depthStoreOp: 'store',
      depthClearValue: 1.0,
    },
  });
  
  pass.setPipeline(pipelineRender);
  pass.setBindGroup(0, bindGroupRender);
  pass.end();
  device.queue.submit([encoder.finish()]);
  
  compute(device, pipelineCompute);
  drawCount = new NumberSource(100, false, "splats to draw", "total splat count: " + numSplats, numSplats, 1);

  requestAnimationFrame(nextTimestamp =>
    render(device, context, pipelineCompute, pipelineRender, nextTimestamp)
  );
}

var cameraBuffer;
var splatBuffer;
var resolutionBuffer;
var outputSplatsBuffer;
var numSplats;
var drawCount;

var canvasColor = vec4( 0.3921, 0.5843, 0.9294, 1.0 );
var camera;
var bindGroupCompute;
var bindGroupRender;
var depthTexture;
var oldTime = 0;

function compute(device, pipelineCompute) {
  const encoder = device.createCommandEncoder();
  const computePass = encoder.beginComputePass();
  computePass.setPipeline(pipelineCompute);
  computePass.setBindGroup(0, bindGroupCompute);
  computePass.dispatchWorkgroups(Math.ceil(numSplats / 64));
  computePass.end();
  device.queue.submit([encoder.finish()]);
}

function framerate(timestamp) {
  const seconds = timestamp / 1000;
  const frameRate = oldTime === 0 ? 0 : 1 / (seconds - oldTime);
  document.getElementById("frameRate").textContent =
    frameRate < 5
      ? (Math.floor(frameRate * 10) / 10).toString()
      : Math.floor(frameRate).toString();
  oldTime = seconds;
}

function render(device, context, pipelineCompute, pipelineRender, timestamp) {
  framerate(timestamp);
  device.queue.writeBuffer(cameraBuffer, 0, camera.Get());
  compute(device, pipelineCompute);
  const encoder = device.createCommandEncoder();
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
  pass.setPipeline(pipelineRender);
  pass.setBindGroup(0, bindGroupRender);
  pass.setVertexBuffer(0, outputSplatsBuffer);
  pass.draw(4, Math.min(drawCount.Get(), numSplats));
  pass.end();
  device.queue.submit([encoder.finish()]);
  
  requestAnimationFrame(nextTimestamp =>
    render(device, context, pipelineCompute, pipelineRender, nextTimestamp)
  );
}