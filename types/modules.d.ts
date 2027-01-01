// Modules that esbuild makes while it bundles the pages, see scripts/build.ts.
declare module 'virtual:kit' {
  import type { KitData } from './kit.ts'
  const kit: KitData
  export default kit
}
declare module '*.glb' {
  const base64: string
  export default base64
}
