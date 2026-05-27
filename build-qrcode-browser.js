const fs = require('fs');
const path = require('path');

const root = __dirname;
const entry = path.join(root, 'node_modules/qrcode/lib/browser.js');
const modules = new Map();
const dependencyMap = {};

function toId(file) {
  return path.relative(root, file).split(path.sep).join('/');
}

function resolveFile(request, parentFile) {
  if (request === 'dijkstrajs') {
    return path.join(root, 'node_modules/dijkstrajs/dijkstra.js');
  }

  if (!request.startsWith('.')) {
    throw new Error(`Unsupported require "${request}" in ${toId(parentFile)}`);
  }

  const base = path.resolve(path.dirname(parentFile), request);
  const candidates = [
    base,
    `${base}.js`,
    path.join(base, 'index.js')
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }

  throw new Error(`Could not resolve "${request}" in ${toId(parentFile)}`);
}

function collect(file) {
  const normalized = path.normalize(file);
  const id = toId(normalized);

  if (modules.has(id)) return;

  const source = fs.readFileSync(normalized, 'utf8');
  modules.set(id, source);

  const deps = {};
  const requirePattern = /require\(['"]([^'"]+)['"]\)/g;
  let match;

  while ((match = requirePattern.exec(source))) {
    const request = match[1];
    const resolved = resolveFile(request, normalized);
    deps[request] = toId(resolved);
    collect(resolved);
  }

  dependencyMap[id] = deps;
}

collect(entry);

const output = `/* Generated from the locally installed qrcode package. */
(function (global) {
  var modules = {
${Array.from(modules.entries()).map(([id, source]) => {
  return `    ${JSON.stringify(id)}: function (require, module, exports) {\n${source}\n    }`;
}).join(',\n')}
  };

  var dependencyMap = ${JSON.stringify(dependencyMap, null, 2)};
  var cache = {};
  var aliases = {
    qrcode: ${JSON.stringify(toId(entry))}
  };

  function load(id) {
    id = aliases[id] || id;

    if (cache[id]) return cache[id].exports;
    if (!modules[id]) throw new Error('Module not found: ' + id);

    var module = { exports: {} };
    cache[id] = module;

    function localRequire(request) {
      var target = dependencyMap[id] && dependencyMap[id][request];
      if (!target) target = aliases[request] || request;
      return load(target);
    }

    modules[id](localRequire, module, module.exports);
    return module.exports;
  }

  global.QRCode = load(${JSON.stringify(toId(entry))});
})(typeof self !== 'undefined' ? self : this);
`;

fs.writeFileSync(path.join(root, 'qrcode.bundle.js'), output);
console.log(`Wrote qrcode.bundle.js with ${modules.size} modules.`);
