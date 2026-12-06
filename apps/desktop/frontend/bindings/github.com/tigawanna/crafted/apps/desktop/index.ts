// Stub for browser `vp dev`. `wails3 generate bindings` overwrites this.

export const GreetService = {
  Greet(name: string) {
    return Promise.resolve(`Hello ${name}!`);
  },
};
