struct VSOut {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(perspective) worldPosition: vec3f,
};

struct Uniforms {
  mvp: mat4x4f,
  Mtex: mat4x4f,
  lightDirection: vec4f,
  lightEmission: vec4f,
  lightAmbient: vec4f,
  reflective: u32,
  eyePosition: vec4f,
};

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;

@group(0) @binding(1)
var textureSampler: sampler;

@group(0) @binding(2)
var diffuseTexture: texture_cube<f32>;

@group(1) @binding(0)
var normalMapSampler: sampler;

@group(1) @binding(1)
var normalMap: texture_2d<f32>;

@vertex
fn main_vs(@location(0) inPos: vec4f) -> VSOut {
  return VSOut(
    uniforms.mvp * inPos,
    (uniforms.Mtex * inPos).xyz
  );
}

@fragment
fn main_fs(
  @location(0) @interpolate(perspective) worldPosition: vec3f
) -> @location(0) vec4f {
  let direction = normalize(worldPosition);
  let pi = 3.141592653589793;
  let texcoord = vec2f(
    atan2(direction.z, direction.x) / (2.0 * pi) + 0.5,
    asin(clamp(direction.y, -1.0, 1.0)) / pi + 0.5
  );
  let dx = dpdx(texcoord);
  let dy = dpdy(texcoord);
  let wrappedDx = vec2f(dx.x - round(dx.x), dx.y);
  let wrappedDy = vec2f(dy.x - round(dy.x), dy.y);
  let mappedNormal = textureSampleGrad(
    normalMap, normalMapSampler, texcoord, wrappedDx, wrappedDy
  );
  let decodedNormal = normalize(2.0 * mappedNormal.rgb - vec3f(1.0));
  let surfaceNormal = normalize(rotate_to_normal(direction, decodedNormal));
  let v = select(
    -direction,
    normalize(uniforms.eyePosition.xyz - worldPosition),
    uniforms.reflective == 1u
  );
  let reflectionDirection = reflect(-v, surfaceNormal);
  let textureDirection = select(
    direction,
    reflectionDirection,
    uniforms.reflective == 1u
  );
  let kd = textureSample(diffuseTexture, textureSampler, textureDirection);
  let toLight = normalize(-uniforms.lightDirection.xyz);
  let diffuse = uniforms.lightEmission.xyz * max(dot(direction, toLight), 0.0);
  return vec4f(kd.rgb/* * (uniforms.lightAmbient.xyz + diffuse)*/, kd.a);
}

fn rotate_to_normal(n: vec3f, v: vec3f) -> vec3f
{
  let sgn_nz = sign(n.z + 1.0e-16);
  let a = -1.0/(1.0 + abs(n.z));
  let b = n.x*n.y*a;
  return  vec3f(1.0 + n.x*n.x*a, b, -sgn_nz*n.x)*v.x
        + vec3f(sgn_nz*b, sgn_nz*(1.0 + n.y*n.y*a), -n.y)*v.y
        + n*v.z;
}