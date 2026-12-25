declare module 'occt-import-js' {
  interface Mesh {
    attributes: { position: { array: number[] } };
    index: { array: number[] };
    brep_faces: { first: number; last: number }[];
  }
  interface Occt {
    ReadStepFile(content: Uint8Array, params: object | null): { success: boolean; meshes: Mesh[] };
  }
  export default function load(options?: { wasmBinary?: ArrayBuffer }): Promise<Occt>;
}
