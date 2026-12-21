// Keep decoded artwork available while moving between screens.
const images: Record<string, string[]> = {
  home: ["/assets/brand/workshop-hero.png", "/assets/brand/robocontrol-mascot.png",
    ...["projects", "spider", "car", "voice", "terminal", "smart", "controllers"].map(x => `/assets/brand/modes/${x}.png`)],
  hexapod: ["robot.png", "body-pad.png", "rig-chassis.png", "rig-upper.png", "rig-lower.png", "rig-servo.png", "thumb.png"].map(x => `/assets/hexapod/${x}`),
  car: ["/assets/car/controller-center.png", "/assets/brand/modes/car.png"],
  controllers: ["camera", "esp32", "keypad", "led", "mascot", "new-controller", "pi-camera", "rgb"].map(x => `/assets/brand/control-desk/${x}.png`),
  voice: ["/assets/brand/robocontrol-mascot.png"],
  terminal: ["/assets/brand/robocontrol-mascot.png"],
  smart: ["/assets/brand/robocontrol-mascot.png"],
  devices: ["/assets/brand/robocontrol-mascot.png"],
  projects: ["/assets/brand/modes/projects.png"],
};
const retained = new Map<string, HTMLImageElement>();
function warm(url: string) {
  if (retained.has(url)) return;
  const image = new Image();
  image.decoding = "async";
  retained.set(url, image);
  image.onerror = () => retained.delete(url);
  image.src = url;
  if (image.decode) void image.decode().catch(() => {});
}
export function warmScreenArtwork(screen: string) {
  for (const url of images[screen] ?? []) warm(url);
}
export function warmRemainingArtwork() {
  const queue = [...new Set(Object.values(images).flat())];
  let timer: ReturnType<typeof setTimeout>;
  const next = () => {
    const url = queue.shift();
    if (!url) return;
    warm(url);
    timer = setTimeout(next, 45);
  };
  timer = setTimeout(next, 600);
  return () => clearTimeout(timer);
}
