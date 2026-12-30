// The types of what the Vite plugin makes. In a project with TypeScript, one line in a file of types:
//   /// <reference types="@abgin/css/vite-client" />

declare module "virtual:abgin.css";

declare module "virtual:abgin/behaviors" {
  /** The behaviors the files of this project need, for `autoMount()` of `@abgin/ui/auto-mount`. */
  const behaviors: readonly (readonly [name: never, load: () => Promise<never>])[];
  export default behaviors;
}
