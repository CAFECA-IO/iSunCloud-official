import { GRID, LAND } from '@/lib/globe/geometry';

const VERTEX = `#version 300 es
  layout(location = 0) in vec3 position;
  uniform mat3 view;
  uniform float size;
  out float depth;
  void main() {
    vec3 p = view * position;
    depth = p.z;
    // Clip back-facing land points before rasterization. Grid segments can cross the limb.
    gl_Position = vec4(p.xy, size > 0. && p.z <= 0. ? 2. : 0., 1.);
    gl_PointSize = max(1.0, size * (1.0 - 0.32 * abs(position.y)));
  }`;

const FRAGMENT = `#version 300 es
  precision highp float;
  in float depth;
  uniform float size;
  out vec4 color;
  void main() {
    if (depth <= 0.) discard;
    if (size == 0.) {
      color = vec4(0.22, 0.56, 0.98, 0.09 + depth * 0.10);
    } else {
      float edge = 1. - smoothstep(0.29, 0.5, length(gl_PointCoord - 0.5));
      vec3 hue = mix(vec3(0.18, 0.59, 0.98), vec3(0.76, 0.94, 1.), depth);
      color = vec4(hue, edge * (0.4 + 0.54 * depth));
    }
  }`;

function webgl(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(kind);
    if (!shader) {
      gl.deleteProgram(program);
      return null;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  const buffer = gl.createBuffer();
  if (!buffer || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteBuffer(buffer);
    return null;
  }
  gl.useProgram(program);
  const view = gl.getUniformLocation(program, 'view');
  const size = gl.getUniformLocation(program, 'size');
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, LAND.byteLength + GRID.byteLength, gl.STATIC_DRAW);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, LAND);
  gl.bufferSubData(gl.ARRAY_BUFFER, LAND.byteLength, GRID);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return {
    animated: true,
    draw(matrix: Float32Array, width: number) {
      gl.viewport(0, 0, width, width);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniformMatrix3fv(view, false, matrix);
      gl.uniform1f(size, 0);
      gl.drawArrays(gl.LINES, LAND.length / 3, GRID.length / 3);
      gl.uniform1f(size, Math.max(1.55, width * 0.0046));
      gl.drawArrays(gl.POINTS, 0, LAND.length / 3);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.useProgram(null);
      gl.deleteProgram(program);
    },
  };
}

// CPU fallback only redraws on user input, data changes and resize.
function canvas2D(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  return {
    animated: false,
    draw(m: Float32Array, width: number) {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, width);
      ctx.fillStyle = 'rgba(150, 214, 255, 0.76)';
      const radius = width / 2;
      const size = Math.max(1, width * 0.003);
      for (let i = 0; i < LAND.length; i += 3) {
        const x = LAND[i], y = LAND[i + 1], z = LAND[i + 2];
        if (x * m[2] + y * m[5] + z * m[8] <= 0) continue;
        const u = (1 + x * m[0] + y * m[3] + z * m[6]) * radius;
        const v = (1 - x * m[1] - y * m[4] - z * m[7]) * radius;
        ctx.fillRect(u - size / 2, v - size / 2, size, size);
      }
    },
    dispose() {},
  };
}

export function createSurface(host: HTMLElement, onLoss: () => void, fallback = false) {
  let canvas = document.createElement('canvas');
  const gl = !fallback && canvas.getContext('webgl2', {
    alpha: true, antialias: false, depth: false, powerPreference: 'low-power',
  });
  const gpu = gl && webgl(gl);
  if (!gpu) canvas = document.createElement('canvas');
  const renderer = gpu || canvas2D(canvas);
  host.replaceChildren(canvas);
  canvas.addEventListener('webglcontextlost', onLoss);
  return {
    animated: renderer.animated,
    draw(matrix: Float32Array, diameter: number, interactive: boolean) {
      // The dimmed homepage is viewed through a text overlay and never zooms.
      const width = Math.min(interactive ? 1600 : 640, Math.round(diameter * Math.min(devicePixelRatio, 1.5)));
      if (canvas.width !== width || canvas.height !== width) {
        canvas.width = canvas.height = width;
      }
      renderer.draw(matrix, width);
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', onLoss);
      renderer.dispose();
      canvas.remove();
    },
  };
}
