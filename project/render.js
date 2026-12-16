"use strict";

var __RENDER__ = false;
var __depthTexture__;
var canvasColor = vec4(0.3921, 0.5843, 0.9294, 1.0);

function StartRender(device, context, pipeline, objects, camera, update) {
  console.log("requesting render start");
  __RENDER__ = true;
  requestAnimationFrame(ts => __render(device, context, pipeline, ts, objects, camera, update));
}
function StopRender() {
  console.log("requesting render stop");
  __RENDER__ = false;
}

function getDepthTexture(device, canvas) {
  if (__depthTexture__ === undefined ||
      __depthTexture__.width !== canvas.width || __depthTexture__.height !== canvas.height) {
    if (__depthTexture__) __depthTexture__.destroy();
    __depthTexture__ = device.createTexture({
      size: [canvas.width, canvas.height, 1],
      format: "depth24plus",
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
  }
  return __depthTexture__;
}

/**
 * Render a frame using the given GPU device, context, and pipeline.
 * @param {GPUDevice} device 
 * @param {GPUCanvasContext} context 
 * @param {GPURenderPipeline} pipeline 
 * @param {number} timestamp 
 * @param {any3D[]} objects
 * @param {Camera} camera
 * @param {(timestamp: number) => void} [update]
 */
function __render(device, context, pipeline, timestamp, objects, camera, update) {
  update?.(timestamp);
  const encoder = device.createCommandEncoder();
  const depthTexture = getDepthTexture(device, context.canvas);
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
  const cameraMvp = camera.Get();
  for (const drawable of objects) {
    device.queue.writeBuffer(drawable.getTextureBindGroup().getBuffer(), 0, cameraMvp);
    drawable.drawTo(pass, pipeline);
  }
  pass.end();
  device.queue.submit([encoder.finish()]);
  if (__RENDER__) {
    requestAnimationFrame(ts => __render(device, context, pipeline, ts, objects, camera, update));
  } else {
    console.log("Render finished.");
  }
}