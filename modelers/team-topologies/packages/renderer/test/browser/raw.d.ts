// Vite inlines `?raw` imports as the file's text.
declare module "*?raw" {
  const text: string;
  export default text;
}

// Vite serves `?url` imports as the file's URL.
declare module "*?url" {
  const url: string;
  export default url;
}
