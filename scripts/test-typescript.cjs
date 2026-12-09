// Disk-free TypeScript loader for isolated tests. No env loading or DB is needed.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');

exports.createTypeScriptLoader = (mocks = {}, globals = {}) => {
  const cache = new Map();
  function load(filename) {
    filename = path.resolve(filename);
    if (Object.hasOwn(mocks, filename)) return mocks[filename];
    if (cache.has(filename)) return cache.get(filename);
    const nativeRequire = createRequire(filename);
    const ts = nativeRequire('typescript');
    const result = {};
    cache.set(filename, result);
    const source = fs.readFileSync(filename, 'utf8');
    vm.runInNewContext(ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText, {
      exports: result, console, URL, btoa, structuredClone, ...globals,
      require: name => {
        if (Object.hasOwn(mocks, name)) return mocks[name];
        if (!name.startsWith('.')) return nativeRequire(name);
        const base = path.resolve(path.dirname(filename), name);
        const candidate = [base + '.ts', base + '.tsx', path.join(base, 'index.ts')].find(fs.existsSync);
        return candidate ? load(candidate) : nativeRequire(name);
      },
    }, { filename });
    return result;
  }
  return load;
};
