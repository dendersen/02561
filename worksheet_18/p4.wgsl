@group(0) @binding(0) var<uniform> resolution: vec2f;

struct Uniforms {
  mvp: mat4x4f,
};

@group(0) @binding(1) var<uniform> camera: Uniforms;

struct Splat_3D {
  @location(0) inPos: vec3f, //world space position
  @location(1) padding_0: f32, // ignore
  @location(2) inColor: vec3f, // RGB color
  @location(3) opacity: f32, // alpha value
  @location(4) Sigma_0: vec4f,// sigma part 1: xx, xy, xz, yy
  @location(5) Sigma_1: vec2f,// sigma part 2: yz, zz
  @location(6) padding_1: vec2f, // ignore
}

struct Splat_2D {
  inPos: vec2f,
  halfSideLengths: vec2f,
  direction1: vec2f,
  direction2: vec2f,
  inColor: vec3f,
  opacity: f32,
  conic: vec3f,
  depth: f32,
}

fn splat_3D_to_2D(
  splat: Splat_3D,
) -> Splat_2D {
  let dc = camera.mvp * vec4f(splat.inPos, 1);
  let ndc = dc.xyz / dc.w;
  let screenPos = ((vec2f(1.0, -1.0) * ndc.xy) + vec2f(1.0, 1.0)) * 0.5 * resolution;
  var splat2D: Splat_2D;
  splat2D.inPos = screenPos;
  splat2D.inColor = splat.inColor;
  splat2D.opacity = splat.opacity;
  splat2D.depth = ndc.z;

  let covariance = mat3x3f(
    vec3f(splat.Sigma_0.x, splat.Sigma_0.y, splat.Sigma_0.z),
    vec3f(splat.Sigma_0.y, splat.Sigma_0.w, splat.Sigma_1.x),
    vec3f(splat.Sigma_0.z, splat.Sigma_1.x, splat.Sigma_1.y),
  );
  let rowX = vec3f(camera.mvp[0][0], camera.mvp[1][0], camera.mvp[2][0]);
  let rowY = vec3f(camera.mvp[0][1], camera.mvp[1][1], camera.mvp[2][1]);
  let rowZ = vec3f(camera.mvp[0][2], camera.mvp[1][2], camera.mvp[2][2]);
  let rowW = vec3f(camera.mvp[0][3], camera.mvp[1][3], camera.mvp[2][3]);

  let dx =  (rowX - ndc.x * rowW) * resolution.x / (2 * dc.w);
  let dy = -(rowY - ndc.y * rowW) * resolution.y / (2 * dc.w);
  let a = dot(dx, covariance * dx) + 0.0001;
  let b = dot(dx, covariance * dy);
  let c = dot(dy, covariance * dy) + 0.0001;
  var radiusPrep = (a - c) * (a - c) + 4 * b * b;
  if (radiusPrep <= 0.0) {
    radiusPrep = 0.0;
  }
  let radius = sqrt(radiusPrep);
  var lambda1 = (a + c + radius) * 0.5;
  if (lambda1 < 0.0) {
    lambda1 = 0.0;
  }
  var lambda2 = (a + c - radius) * 0.5;
  if (lambda2 < 0.0) {
    lambda2 = 0.0;
  }
  splat2D.halfSideLengths = 3 * vec2f(sqrt(lambda1), sqrt(lambda2));
  var angle: f32 = 0.0;
  if (a == c && b == 0){
    angle = 0.0;
  } else {
    angle = 0.5 * atan2(2 * b, a - c);
  }

  splat2D.direction1 = vec2f( cos(angle), sin(angle));
  splat2D.direction2 = vec2f(-sin(angle), cos(angle));

  let determinant = a * c - b * b;
  splat2D.conic = vec3f(c, -b, a) / determinant;
  
  return splat2D;
}

struct VSOut {
  @builtin(position) position: vec4f,
  @location(0) splatPosition: vec2f,
  @location(1) color: vec3f,
  @location(2) opacity: f32,
  @location(3) conic: vec3f,
  @location(4) @interpolate(flat) instanceIndex: u32,
};

@vertex fn main_vs(
  splat: Splat_2D,
  @builtin(vertex_index) vertexIndex: u32,
  @builtin(instance_index) instanceIndex: u32,
) -> VSOut {
  let offsets = array<vec2f, 4>(
    vec2f(-1.0, -1.0),
    vec2f( 1.0, -1.0),  
    vec2f(-1.0,  1.0),
    vec2f( 1.0,  1.0),
  );
  let corner = offsets[vertexIndex] * splat.halfSideLengths;
  let screenPosition = splat.inPos + corner.x * splat.direction1 + corner.y * splat.direction2;
  // Screen coordinates have their origin at the top left, unlike NDC.
  let ndc = screenPosition / resolution * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0);
  var vsOut: VSOut;
  vsOut.position = vec4f(ndc, splat.depth, 1.0);
  vsOut.splatPosition = splat.inPos;
  vsOut.color = splat.inColor;
  vsOut.opacity = splat.opacity;
  vsOut.conic = splat.conic;
  vsOut.instanceIndex = instanceIndex;
  return vsOut;
}

// Chris Wellons' bit scrambling function for 32-bit integers with low statistical bias
// See: https://nullprogram.com/blog/2018/07/31/
fn lowbias32(z: u32) -> u32 {
var x = z;
x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16;
return x;
}
// Four-input hash built from Wellons' lowbias32 scrambler
fn hash4(a: u32, b: u32, c: u32, d: u32) -> u32 {
var h = 0u;
h ^= lowbias32(a + 0x9e3779b9u); h ^= lowbias32(b + 0x243f6a88u);
h ^= lowbias32(c + 0xb7e15162u); h ^= lowbias32(d + 0xdeadbeefu);
return lowbias32(h);
}
// Convert to floating point number in [0,1]
fn rnd(t: u32) -> f32 { return f32(t)/f32(0xffffffff); }

@fragment fn main_fs(in: VSOut) -> @location(0) vec4f {
  let d = in.position.xy - in.splatPosition;
  let exponent = -0.5 * (
    in.conic.x * d.x * d.x +
    2.0 * in.conic.y * d.x * d.y +
    in.conic.z * d.y * d.y
  );
  let alpha = in.opacity * exp(exponent);
  let pixel = vec2u(in.position.xy);
  let random = rnd(hash4(u32(pixel.x), u32(pixel.y), in.instanceIndex, 0u));
  if (random >= alpha) {
    discard;
  }
  return vec4f(in.color, 1.0);
}