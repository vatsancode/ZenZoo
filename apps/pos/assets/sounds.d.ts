/** A sound file is imported as the number the app knows it by. */
declare module "*.wav" {
  const file: number;
  export default file;
}
