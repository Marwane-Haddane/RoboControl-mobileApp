import { warmRemainingArtwork, warmScreenArtwork } from "./screenArtwork";
import thirdPartyNotices from "./third-party-notices.txt?raw";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
} from "react";
import {
  ArrowCounterClockwise,
  ArrowUUpLeft,
  ArrowUUpRight,
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  CubeTransparent,
  GameController,
  GearSix,
  Play,
  Square,
  WifiHigh,
  X,
  PlugsConnected,
  Check,
  Bluetooth,
  Microphone,
  TerminalWindow,
  House,
  CarSimple,
  Triangle,
  Circle,
  ArrowLeft,
  PaperPlaneTilt,
  Plus,
  Minus,
  PencilSimple,
  Copy,
  DownloadSimple,
  UploadSimple,
  SpeakerHigh,
  Lightbulb,
  TrashSimple,
  AndroidLogo,
  Stack,
  Info,
} from "@phosphor-icons/react";
import {
  KeyboardInput,
  KeyboardTextarea,
  MobileScroll,
  useKeyboard,
  useMobileDevice,
} from "./mobile";
import { RobotEngine } from "./robot/engine";
import { RobotRig } from "./RobotRig";
import { AndroidTransport, DemoTransport, type DeviceResult } from "./robot/transport";
import { previewVoiceCommand, speechLanguages, offlineSpeechModels, isSpeechProvider, type OfflineSpeechModel, type SpeechLocale, type SpeechProvider, type VoiceModelStatus } from "./voice";
import {
  createProject, defaultCarBindings, defaultSmartBindings, exportProject, importProject,
  lineEndings, lineEndingLabels, loadProjects, projectsKey, projectTemplates,
  maxSmartButtons, parseSmartBindings,
  type Binding, type LineEnding, type Project, type ProjectTemplate,
} from "./projects";
import {
  Order,
  crawl,
  moveBody,
  rotateBody,
  bodyAxesFromPad,
  padFromBodyAxes,
} from "./robot/protocol";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/latin-800.css";
import "@fontsource/inter/latin-900.css";
import "./prototype.css";
import {
  controllerTemplates, controllerStorageKey, createController, defaultKeys, loadControllers,
  exportController, importController, controllerRequest, deviceEndpoint, localHttpUrl,
  wifiMessage, rgbMessage, rgbPresets, telemetryFields,
  type ControllerProfile, type TemplateId, type KeyBinding,
} from "./controllers";
const engine = new RobotEngine(
  window.HexapodNative ? new AndroidTransport() : new DemoTransport(),
);
const ASSETS = "/assets/hexapod/";
function Spider({ size }: { size?: number; weight?: string }) {
  return <img className="spider-mark" src="/assets/brand/modes/spider.png" alt="" aria-hidden="true" draggable={false} style={size ? { width: size, height: size } : undefined} />;
}
function ModeArtwork({ name, className = "" }: { name: string; className?: string }) {
  return <img className={`mode-artwork ${className}`} src={`/assets/brand/modes/${name === "hexapod" ? "spider" : name}.png`} alt="" aria-hidden="true" draggable={false} />;
}

declare global { interface Window { __robocontolBack?: () => boolean } }
type Tab = "drive" | "body" | "settings";
type Mode = "home" | "projects" | "project" | "hexapod" | "car" | "voice" | "terminal" | "smart" | "devices" | "controllers" | "privacy";
type BtDevice = { name: string; address: string };
type SerialEntry = { time: string; direction: "TX" | "RX" | "Link"; text: string };
const modeTitles: Record<Mode, string> = {
  home: "RoboContol", projects: "Projects", project: "Project", hexapod: "Hexapod",
  car: "Car remote", voice: "Voice Lab", terminal: "Terminal", smart: "Smart buttons", devices: "Devices",
  controllers: "Controllers", privacy: "Privacy policy",
};
export default function Prototype() {
  const keyboard = useKeyboard();
  const { setDeviceId } = useMobileDevice();
  useEffect(() => {
    setDeviceId("pixel-10");
  }, []);
  return <RobotApp onNavigate={() => keyboard.hide()} />;
}
export function RobotApp({
  native = false,
  onNavigate = () => {},
}: {
  native?: boolean;
  onNavigate?: () => void;
}) {
  const state = useSyncExternalStore(engine.subscribe, engine.snapshot);
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;
  const [mode, setMode] = useState<Mode>("home");
  const direction = useRef<"forward" | "back">("forward");
  const nativeBack = useRef<() => boolean>(() => false);
  useEffect(() => {
    warmScreenArtwork("home");
    return warmRemainingArtwork();
  }, []);
  useLayoutEffect(() => {
    if (native) document.querySelector(".app-scroll")?.scrollTo(0, 0);
  }, [mode, native]);
  useEffect(() => {
    if (!native) return;
    window.__robocontolBack = () => nativeBack.current();
    return () => { delete window.__robocontolBack; };
  }, [native]);
  const deviceReturn = useRef<Mode | undefined>(undefined);
  const [tab, setTab] = useState<Tab>("drive");
  const [btDevices, setBtDevices] = useState<BtDevice[]>([]);
  const [btDevice, setBtDevice] = useState(() => localStorage.getItem("robocontrol-bt-address") || "");
  const [btName, setBtName] = useState("");
  const [btConnected, setBtConnected] = useState(false);
  const [btBusy, setBtBusy] = useState(false);
  const [legacyCar, setCarBindings] = useState<Binding[]>(() => readBindings("robocontrol-car-bindings", defaultCarBindings));
  const [legacySmart, setSmartBindings] = useState<Binding[]>(() => readBindings("robocontrol-smart-bindings", defaultSmartBindings, true));
  const [projects, setProjects] = useState(() => loadProjects(localStorage));
  const [activeProjectId, setActiveProjectId] = useState<string>();
  const [projectForm, setProjectForm] = useState<"create" | "import" | "share">();
  const [projectTemplate, setProjectTemplate] = useState<ProjectTemplate>("led");
  const [projectDraft, setProjectDraft] = useState("");
  const project = projects.find((item) => item.id === activeProjectId);
  const carBindings = project?.carBindings ?? legacyCar;
  const smartBindings = project?.smartBindings ?? legacySmart;
  const stopCommand = project?.stopCommand ?? "0";
  const selectedDevice = project?.deviceAddress ?? btDevice;
  const [terminalEnding, setTerminalEnding] = useState<LineEnding>("lf");
  const serialEnding = project?.lineEnding ?? terminalEnding;
  const [configuring, setConfiguring] = useState(false);
  const [voiceModelsOpen, setVoiceModelsOpen] = useState(false);
  const [controllerInner, setControllerInner] = useState(false);
  const [resumeController, setResumeController] = useState(false);
  const controllerBack=useRef<(() => void) | undefined>(undefined);
  const onControllerBackChange=useCallback((handler?: () => void) => {
    controllerBack.current=handler; setControllerInner(!!handler);
  },[]);
  const [terminalText, setTerminalText] = useState("");
  const [terminalLog, setTerminalLog] = useState<SerialEntry[]>([]);
  const deviceRequestId = useRef(100);
  const voiceReplies = useRef(new Map<number, (result: DeviceResult) => void>());
  const serialSession = useRef<number | undefined>(undefined);
  const pendingWrites = useRef(new Map<number, string>());
  const releaseCarControl = useRef<(() => void) | null>(null);
  const appendSerial = (direction: SerialEntry["direction"], text: string) => {
    const time = new Date().toLocaleTimeString([], { hour12: false });
    setTerminalLog((old) => [...old.slice(-199), { time, direction, text }]);
  };
  useEffect(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    onNavigateRef.current();
  }, [mode]);
  const [host, setHost] = useState(
    () => localStorage.getItem("hexapod-host") || "192.168.4.1",
  );
  const [port, setPort] = useState(
    () => localStorage.getItem("hexapod-port") || "65535",
  );
  const [bodyMode, setBodyMode] = useState<"move" | "rotate">("move");
  const [axes, setAxes] = useState([0, 0, 0]);


  const [notice, setNotice] = useState("");
  useEffect(() => {
    try { localStorage.setItem(projectsKey, JSON.stringify(projects)); }
    catch { setNotice("Project storage is unavailable. Copy the project JSON before closing the app."); }
  }, [projects]);
  const [stopToken, setStopToken] = useState(0);
  const ready = state.status === "connected";
  const demo = !engine.transport.native;
  useEffect(() => {
    if (demo) void engine.connect("192.168.4.1", 65535);
    const timer = setInterval(() => engine.pollVoltage(), 1800);
    const stop = () => { engine.stop(); releaseCarControl.current?.(); };
    const hidden = () => {
      if (document.hidden) {
        stop();
        if (!demo) engine.disconnect();
      }
    };
    const lifecycle = () => {
      stop();
      engine.disconnect();
    };
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("hexapod-background", lifecycle);
    return () => {
      clearInterval(timer);
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("hexapod-background", lifecycle);
      engine.disconnect();
    };
  }, []);
  useEffect(() => {
    window.__deviceResult = (id, result) => {
      const voiceReply = voiceReplies.current.get(id);
      if (voiceReply) {
        voiceReply(result);
      } else if (id === -1) {
        setBtDevices(result.devices ?? []);
        if (result.ok) setNotice(`Found ${result.devices?.length ?? 0} paired device(s)`);
        else setNotice(result.error ?? "Could not read paired devices");
        setBtBusy(false);
      } else if (id === serialSession.current) {
        setBtConnected(!!result.ok);
        if (result.ok) {
          setBtName(result.name ?? "Bluetooth serial");
          appendSerial("Link", `Connected to ${result.name ?? "Bluetooth serial"}`);
        } else serialSession.current = undefined;
        setBtBusy(false);
        setNotice(result.ok ? "Bluetooth serial connected" : result.error ?? "Bluetooth connection failed");
      } else if (id === -5 && result.session === serialSession.current && result.text) {
        appendSerial("RX", result.text);
      } else if (id === -6 && result.session === serialSession.current) {
        serialSession.current = undefined;
        pendingWrites.current.clear();
        releaseCarControl.current = null;
        setBtConnected(false);
        setBtBusy(false);
        const message = result.error ?? "Bluetooth connection lost";
        appendSerial("Link", message);
        setNotice(message);
      } else if (pendingWrites.current.has(id)) {
        const text = pendingWrites.current.get(id)!;
        pendingWrites.current.delete(id);
        if (result.ok) appendSerial("TX", text);
        else {
          const message = result.error ?? "Could not send command";
          appendSerial("Link", message);
          setNotice(message);
        }
      } else if (id === -7) {
        setNotice(result.ok ? "Project JSON copied" : "Select and copy the JSON below.");
      }
    };
    return () => { window.__deviceResult = undefined; };
  }, []);
  const navigate = (next: Tab) => {
    engine.stop();
    (document.activeElement as HTMLElement | null)?.blur();
    onNavigate();
    setTab(next);
    requestAnimationFrame(() => document.querySelector(".app-scroll")?.scrollTo(0, 0));
    setNotice("");
  };
  const openMode = (next: Mode, movement: "forward" | "back" = "forward") => {
    direction.current = movement;
    warmScreenArtwork(next);
    if (next === "controllers") setResumeController(mode === "devices");
    setVoiceModelsOpen(false);
    if (next === "devices") deviceReturn.current = mode === "voice" || mode === "controllers" ? mode : undefined;
    engine.stop();
    releaseCarControl.current?.();
    (document.activeElement as HTMLElement | null)?.blur();
    if (window.HexapodNative) {
      requestDevice("orientation", { orientation: next === "car" ? "landscape" : "portrait" });
    }
    if (next === "hexapod") {
      setMode(next);
      setTab("drive");
    } else if (next === "home") {
      setMode("home");
      setConfiguring(false);
    } else {
      setMode(next);
      setConfiguring(false);
    }
    onNavigate();
    requestAnimationFrame(() => document.querySelector(".app-scroll")?.scrollTo(0, 0));
    setNotice("");
  };
  const requestDevice = (action: string, args: Record<string, unknown> = {}) => {
    const id = typeof args.id === "number" ? args.id : ++deviceRequestId.current;
    window.HexapodNative?.request(JSON.stringify({ id, action, ...args }));
  };
  const requestAndroid = useCallback((action: string, args: Record<string, unknown>): VoiceRequest => {
    const id = ++deviceRequestId.current;
    const result = new Promise<DeviceResult>((resolve) => {
      const timeout = action === "voiceListen" ? 180_000 : action === "voiceSpeak" ? 25_000 : 10_000;
      const timer = setTimeout(() => {
        voiceReplies.current.delete(id);
        if (action === "voiceListen") window.HexapodNative?.request(JSON.stringify({ id, action: "voiceCancel", session: id }));
        resolve({ ok: false, error: "The Android service did not respond. Try again." });
      }, timeout);
      voiceReplies.current.set(id, (response) => {
        clearTimeout(timer);
        voiceReplies.current.delete(id);
        resolve(response);
      });
      try {
        if (!window.HexapodNative) throw new Error();
        window.HexapodNative.request(JSON.stringify({ ...args, id, action }));
      } catch {
        voiceReplies.current.get(id)?.({ ok: false, error: "Android service is unavailable in this preview." });
      }
    });
    const cancel = () => {
      voiceReplies.current.get(id)?.({ ok: false });
      window.HexapodNative?.request(JSON.stringify({ id, action: "voiceCancel", session: id }));
    };
    return { id, result, cancel };
  }, []);
  const updateProject = (changes: Partial<Omit<Project, "id">>) => {
    setProjects((old) => old.map((item) => item.id === activeProjectId ? { ...item, ...changes } : item));
  };
  const selectBluetoothDevice = (address: string) => {
    if (project) updateProject({ deviceAddress: address });
    else {
      setBtDevice(address);
      if (address !== "DEMO") localStorage.setItem("robocontrol-bt-address", address);
    }
    setBtName(btDevices.find((device) => device.address === address)?.name ?? "");
  };
  const refreshBluetooth = () => {
    if (!window.HexapodNative) {
      setBtDevices([{ name: "Demo Bluetooth device", address: "DEMO" }]);
      if (!btConnected) selectBluetoothDevice("DEMO");
      setNotice("Preview uses a simulated Bluetooth device");
      return;
    }
    setBtBusy(true);
    requestDevice("bluetoothDevices", { id: -1 });
  };
  const connectBluetooth = () => {
    if (!selectedDevice) { setNotice("Pair a device, then select it here."); return; }
    if (!native) {
      if (selectedDevice !== "DEMO") { setNotice("Select the demo device to try the preview."); return; }
      setBtConnected(true);
      setBtName("Demo Bluetooth device");
      appendSerial("Link", "Demo serial connection ready");
      setNotice("Demo serial connection ready");
      return;
    }
    setBtBusy(true);
    const id = ++deviceRequestId.current;
    serialSession.current = id;
    requestDevice("connectBluetooth", { id, address: selectedDevice });
  };
  const disconnectBluetooth = () => {
    serialSession.current = undefined;
    pendingWrites.current.clear();
    releaseCarControl.current = null;
    setBtConnected(false);
    setBtBusy(false);
    setBtName("");
    requestDevice("disconnectBluetooth", { id: -3 });
  };
  const goToProject = (item: Project) => {
    disconnectBluetooth();
    setActiveProjectId(item.id);
    setTerminalLog([]);
    setTerminalText("");
    setProjectForm(undefined);
    openMode("project");
  };
  const back = () => {
    if (configuring) { setConfiguring(false); return; }
    if (mode === "projects" && projectForm) { changeProjectForm(); return; }
    if (mode === "controllers" && controllerBack.current) { controllerBack.current(); return; }
    if (mode === "voice" && voiceModelsOpen) { setVoiceModelsOpen(false); onNavigate(); requestAnimationFrame(() => document.querySelector(".app-scroll")?.scrollTo(0,0)); return; }
    if (mode === "devices" && deviceReturn.current) {
      const destination = deviceReturn.current;
      deviceReturn.current = undefined;
      openMode(destination, "back");
    } else if (mode === "project") {
      disconnectBluetooth();
      setActiveProjectId(undefined);
      setTerminalLog([]);
      setTerminalText("");
      setProjectForm(undefined);
      openMode("projects", "back");
    } else openMode(project ? "project" : "home", "back");
  };
  nativeBack.current = () => {
    if (mode === "home" && !configuring) return false;
    back();
    return true;
  };
  const changeProjectForm = (form?: typeof projectForm) => {
    (document.activeElement as HTMLElement | null)?.blur();
    onNavigate();
    setProjectDraft("");
    setProjectForm(form);
  };
  const sendText = (text: string, standaloneEnding: LineEnding = "none", forceEnding = false) => {
    if (!btConnected) { setNotice("Connect a Bluetooth serial device first."); return false; }
    const message = text + lineEndings[forceEnding ? standaloneEnding : project?.lineEnding ?? standaloneEnding];
    if (!native) {
      appendSerial("TX", message);
      appendSerial("RX", `Demo echo: ${message}`);
      return true;
    }
    const session = serialSession.current;
    if (session === undefined) return false;
    const id = ++deviceRequestId.current;
    pendingWrites.current.set(id, message);
    requestDevice("sendText", { id, session, text: message });
    return true;
  };
  const pressCarControl = (event: PointerEvent<HTMLButtonElement>, command: string) => {
    if (event.button !== 0 || releaseCarControl.current || !sendText(command)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    releaseCarControl.current = () => {
      releaseCarControl.current = null;
      sendText(stopCommand);
    };
  };
  const releaseCar = () => releaseCarControl.current?.();
  const saveBindings = (kind: "car" | "smart", values: Binding[]) => {
    const normalized = values.map((item) => ({ label: item.label.slice(0, 18), command: item.command.slice(0, 80) }));
    if (project) {
      updateProject(kind === "car" ? { carBindings: normalized } : { smartBindings: normalized });
      return;
    }
    if (kind === "car") { setCarBindings(normalized); localStorage.setItem("robocontrol-car-bindings", JSON.stringify(normalized)); }
    else { setSmartBindings(normalized); localStorage.setItem("robocontrol-smart-bindings", JSON.stringify(normalized)); }
  };
  const connect = () => {
    onNavigate();
    (document.activeElement as HTMLElement | null)?.blur();
    localStorage.setItem("hexapod-host", host);
    localStorage.setItem("hexapod-port", port);
    void engine.connect(host, +port);
  };
  const sendAxes = (values: number[]) => {
    setAxes(values);
    engine.command(
      bodyMode === "move"
        ? moveBody(...(values as [number, number, number]))
        : rotateBody(...(values as [number, number, number])),
      bodyMode === "move" ? "Positioning body" : "Rotating body",
    );
  };
  const Scroll = native ? "div" : MobileScroll;
  const Field = native ? "input" : KeyboardInput;
  const TextArea = native ? "textarea" : KeyboardTextarea;
  const backLabel = configuring ? "Back to controls" : mode === "projects" && projectForm ? "All projects" : mode === "controllers" && controllerInner ? "My controllers" : mode === "voice" && voiceModelsOpen ? "Back to Voice Lab" : mode === "project" ? "All projects" : project ? "Back to project" : "All modes";
  const selectEnding = (value: LineEnding) => {
    if (project) updateProject({ lineEnding: value });
    else setTerminalEnding(value);
  };
  const content = (
    <>
      {mode === "home" && (
        <section className="mode-home">
          <img className="workshop-hero" src="/assets/brand/workshop-hero.png" alt="Hexapod and robot car with Arduino, Raspberry Pi, ESP32 and camera boards on a workshop table" draggable={false} />
          <div className="home-intro">
            <svg className="home-hero-accent" viewBox="0 0 100 44" preserveAspectRatio="none" aria-hidden="true">
              <path d="M100 0 C83 13 64 17 42 22 C22 27 4 32 1 38 C-1 42 3 44 10 44 H100 Z" fill="currentColor" />
            </svg>
            
            <h2>What will you build?</h2>
            <p>Choose a controller and bring your robot to life.</p>
          </div>
          <button className="projects-entry" onClick={() => { setProjectForm(undefined); openMode("projects"); }}>
            <span className="mode-card-icon"><ModeArtwork name="projects" /></span>
            <span className="mode-card-copy"><strong>Projects</strong><small>Save a control panel for each build.</small></span>
            <CaretRight />
          </button>
          <div className="mode-grid" aria-label="Choose a control mode">
            {([
              ["hexapod", "Hexapod", "Walk, turn and pose your Freenove robot."],
              ["car", "Car remote", "A familiar two-hand layout for driving."],
              ["voice", "Voice control", "Speak in English, French or Arabic."],
              ["terminal", "Terminal", "Send text commands over Bluetooth serial."],
              ["smart", "Smart buttons", "Build a simple panel for your device."],
              ["controllers", "More controllers", "Keypad · RGB · LED · Camera"],
            ] as const).map(([id, title, description], index) => (
              <button className={`mode-card mode-card-${index + 1}`} key={id} onPointerEnter={() => warmScreenArtwork(id)} onFocus={() => warmScreenArtwork(id)} onPointerDown={() => warmScreenArtwork(id)} onClick={() => openMode(id)}>
                <span className="mode-card-icon"><ModeArtwork name={id} /></span>
                <span className="mode-card-copy"><strong>{title}</strong><small>{description}</small></span>
                <CaretRight className="mode-card-arrow" />
              </button>
            ))}
          </div>
          <button className="device-summary" onClick={() => openMode("devices")}>
            <span className={`status-dot ${btConnected ? "online" : ""}`} />
            <span><strong>{btConnected ? (btName || "Bluetooth device connected") : "Connect a Bluetooth device"}</strong><small>{btConnected ? "Serial link ready" : "Pair and choose a serial device"}</small></span>
            <Bluetooth size={20} />
            <CaretRight />
          </button>
          <div className="home-credit"><button className="privacy-link" onClick={() => openMode("privacy")}>Privacy policy</button><span>Built by Marwane Haddane</span></div>
        </section>
      )}
      {mode === "privacy" && <section className="secondary-page privacy-page">
        <div className="section-heading"><h2>Privacy policy</h2><p>RoboContol · Developer: Marwane Haddane</p></div>
        <h3>Information used by the app</h3><p>RoboContol stores your controller profiles, commands, settings and selected device addresses on your phone. You can delete profiles in the app or clear app storage in Android settings.</p>
        <h3>Microphone and speech</h3><p>Microphone access is requested when you choose voice recognition. Installed Whisper and Vosk models process recordings on your phone. Android system speech and playback providers may process data according to their own policies, including online processing.</p>
        <h3>Devices and cameras</h3><p>When you connect, commands are sent to your selected Bluetooth or local Wi-Fi device. Camera frames and device responses are displayed in the app. Local HTTP traffic is unencrypted, so use a trusted network.</p>
        <h3>Model downloads</h3><p>When you download a speech model, the app connects to Hugging Face or Alpha Cephei. Those services receive ordinary connection information such as your IP address. Downloaded models remain on your phone until you remove them.</p>
        <h3>Sharing and retention</h3><p>RoboContol has no account or analytics service. Exporting a project or copying code puts it in the destination you choose or on the Android clipboard. App data remains on the phone until you delete it or uninstall the app.</p>
        <h3>Contact</h3><p>Contact Marwane Haddane on LinkedIn or use the contact details on the Google Play listing.</p>
        {native ? <button className="privacy-link" onClick={() => requestDevice("openDeveloperLinkedIn")}>Open LinkedIn profile</button> : <a href="https://ma.linkedin.com/in/marwane-haddane" target="_blank" rel="noreferrer">Open LinkedIn profile</a>}
        <details className="license-notices"><summary>Open source licenses</summary><pre>{thirdPartyNotices}</pre></details>
      </section>}
      {mode === "controllers" && <ControllerHub native={native} btConnected={btConnected} btName={btName}
        sendSerial={(text) => sendText(text, "lf", true)} onBluetooth={() => openMode("devices")} onNavigate={onNavigate} onBackChange={onControllerBackChange} resumeSelected={resumeController} requestAndroid={requestAndroid} />}
      {mode === "projects" && (
        <section className="secondary-page project-page">
          {projectForm === "create" ? <div className="section-heading new-project-intro"><img src="/assets/brand/robocontrol-mascot.png" alt="" draggable={false} /><div><h2>Start a new build</h2><p>Create a project, choose a template, and start controlling your board.</p></div></div> : <div className="section-heading"><h2>Your projects</h2><p>Keep each board, command set, and control panel together.</p></div>}
          {projectForm === "create" && (
            <form className="project-panel new-project-form" onSubmit={(event) => {
              event.preventDefault();
              const item = createProject(projectDraft, projectTemplate, projectTemplate === "car" ? legacyCar : undefined);
              setProjects((old) => [...old, item]);
              goToProject(item);
            }}>
              <label className="project-field">Project name<Field value={projectDraft} maxLength={48} onChange={(event) => setProjectDraft(event.target.value)} placeholder={projectTemplates[projectTemplate].title} /></label>
              <fieldset className="project-templates">
                <legend>Template</legend>
                {(Object.keys(projectTemplates) as ProjectTemplate[]).map((id) => (
                  <label key={id}>
                    <input type="radio" name="template" checked={projectTemplate === id} onChange={() => setProjectTemplate(id)} />
                    <span className={`template-icon template-icon-${id}`}>{id === "led" ? <Lightbulb /> : <ModeArtwork name={id === "car" ? "car" : "terminal"} />}</span>
                    <span><strong>{projectTemplates[id].title}</strong><small>{projectTemplates[id].hint}</small></span>
                  </label>
                ))}
              </fieldset>
              <div className="project-actions"><button type="button" className="secondary-button" onClick={() => changeProjectForm()}>Cancel</button><button className="primary-button" type="submit">Create project</button></div>
            </form>
          )}
          {projectForm === "import" && (
            <form className="project-panel" onSubmit={(event) => {
              event.preventDefault();
              const item = importProject(projectDraft);
              if (!item) { setNotice("Paste a valid RoboContol project export."); return; }
              setProjects((old) => [...old, item]);
              goToProject(item);
            }}>
              <label className="project-field">Project JSON<TextArea value={projectDraft} maxLength={24000} onChange={(event) => setProjectDraft(event.target.value)} placeholder="Paste a shared project" /></label>
              <div className="project-actions"><button type="button" className="secondary-button" onClick={() => changeProjectForm()}>Cancel</button><button className="primary-button" type="submit" disabled={!projectDraft.trim()}>Import project</button></div>
            </form>
          )}
          {!projectForm && <>
            <div className="project-actions"><button className="primary-button" onClick={() => changeProjectForm("create")}><Plus /> New project</button><button className="secondary-button" onClick={() => changeProjectForm("import")}>Import JSON</button></div>
            {projects.length ? <div className="project-list">
              {projects.map((item) => <button className="project-row" key={item.id} onClick={() => goToProject(item)}>
                <ModeArtwork name="projects" /><span><strong>{item.name}</strong><small>{projectTemplates[item.template].title} · Bluetooth Classic</small></span><CaretRight />
              </button>)}
            </div> : <p className="project-empty">Start with the LED lab, an RC car, or a blank project.</p>}
          </>}
        </section>
      )}
      {mode === "project" && project && (
        <section className="secondary-page project-page">
          <div className="section-heading"><h2>{project.name}</h2><p>{projectTemplates[project.template].title} · Bluetooth Classic SPP</p></div>
          <button className={`mode-device-chip ${btConnected ? "connected" : ""}`} onClick={() => openMode("devices")}><span className={`status-dot ${btConnected ? "online" : ""}`} />{btConnected ? btName : "Choose Bluetooth device"}<CaretRight /></button>
          <div className="project-list project-tools">
            {([
              ["smart", "Smart buttons", "Send saved commands with a tap", House],
              ["car", "Car remote", "Drive with your mapped commands", CarSimple],
              ["terminal", "Terminal", "Inspect sent commands and board replies", TerminalWindow],
              ["voice", "Voice Lab", "Practice a command or send it to this project", Microphone],
            ] as const).map(([id, label, description]) => <button className="project-row" key={id} onClick={() => openMode(id)}>
              <ModeArtwork name={id} /><span><strong>{label}</strong><small>{description}</small></span><CaretRight />
            </button>)}
          </div>
          <div className="project-panel">
            <h3>Command settings</h3>
            <label className="device-select-label">Line ending<select value={serialEnding} onChange={(event) => selectEnding(event.target.value as LineEnding)}>{Object.entries(lineEndingLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            <label className="project-field">Car stop command<Field value={stopCommand} maxLength={80} onChange={(event) => updateProject({ stopCommand: event.target.value })} onBlur={(event) => { if (!event.target.value.trim()) updateProject({ stopCommand: "0" }); }} /></label>
            <p className="info-note">The line ending applies to every command in this project. Confirm your sketch handles the stop command before driving.</p>
          </div>
          <button className="secondary-button" onClick={() => changeProjectForm(projectForm === "share" ? undefined : "share")}><Copy /> {projectForm === "share" ? "Hide project JSON" : "Share project"}</button>
          {projectForm === "share" && <div className="project-panel">
            <p className="info-note">Share this JSON with a teammate. They pair their own device.</p>
            <button className="primary-button" onClick={async () => {
              const json = exportProject(project);
              if (native) requestDevice("copyProject", { id: -7, text: json });
              else {
                try { await navigator.clipboard.writeText(json); setNotice("Project JSON copied"); }
                catch { setNotice("Select and copy the JSON below."); }
              }
            }}><Copy /> Copy project JSON</button>
            <pre className="project-export" tabIndex={0}>{exportProject(project)}</pre>
          </div>}
        </section>
      )}
      {mode === "devices" && (
        <section className="secondary-page device-page">
          <div className="section-heading"><span className="eyebrow">DEVICE CONNECTION</span><h2>Choose a device.</h2><p>Connect a paired Bluetooth Classic SPP controller.</p></div>
          <div className="device-callout device-mascot-callout"><img src="/assets/brand/robocontrol-mascot.png" alt="" draggable={false} /><div className="device-pairing-message"><span className="device-bluetooth-mark"><Bluetooth /></span><strong>{btConnected ? `Connected to ${btName || "your controller"}.` : "Pair your controller in Android settings first."}</strong></div></div>
          <button className="device-action" onClick={() => window.HexapodNative ? requestDevice("bluetoothSettings") : refreshBluetooth()}><Bluetooth /><span>{window.HexapodNative ? "Open Bluetooth settings" : "Show demo device"}</span><CaretRight /></button>
          <button className="device-action" disabled={btBusy} onClick={refreshBluetooth}><ArrowCounterClockwise /><span>{btBusy ? "Checking paired devices…" : "Refresh paired devices"}</span><CaretRight /></button>
          <label className="device-select-label">Paired device<select value={selectedDevice} disabled={btBusy || btConnected} onChange={(event) => selectBluetoothDevice(event.target.value)}>
            <option value="">Choose a paired device</option>
            {selectedDevice && !btDevices.some((device) => device.address === selectedDevice) && <option value={selectedDevice}>Saved device ({selectedDevice})</option>}
            {btDevices.map((device) => <option key={device.address} value={device.address}>{device.name} ({device.address})</option>)}
          </select></label>
          <button className={`primary-button ${btConnected ? "disconnect-button" : ""}`} disabled={btBusy || (!selectedDevice && !btConnected)} onClick={() => {
            if (btConnected) { disconnectBluetooth(); appendSerial("Link", "Disconnected"); setNotice("Bluetooth disconnected"); }
            else connectBluetooth();
          }}>{btConnected ? <><PlugsConnected /> Disconnect device</> : btBusy ? "Working..." : <><Bluetooth /> Connect device</>}</button>
          <p className="info-note">Classic SPP only, such as HC-05 or HC-06. Your sketch must understand the commands.</p>
          
        </section>
      )}
      {mode === "car" && (
        <section className={`secondary-page car-page${configuring ? " is-configuring" : ""}`}>
          <div className="section-heading"><span className="eyebrow">BLUETOOTH REMOTE</span><h2>Drive your car.</h2><p>Hold a direction to move. Release sends stop.</p><span className={`car-link-state ${btConnected ? "connected" : ""}`}><span className={`status-dot ${btConnected ? "online" : ""}`} />{btConnected ? (window.HexapodNative ? "Connected" : "Demo link") : "Bluetooth disconnected"}</span></div>
          <button className={`mode-device-chip ${btConnected ? "connected" : ""}`} onClick={() => openMode("devices")}><span className={`status-dot ${btConnected ? "online" : ""}`} />{btConnected ? (btName || "Serial connected") : "Choose Bluetooth device"}<CaretRight /></button>
          {configuring ? <BindingEditor title="Car controls" rows={carBindings} onSave={(rows) => { saveBindings("car", rows); setConfiguring(false); }} onCancel={() => setConfiguring(false)} Field={Field} /> : <>
            <div className="car-control-layout">
              <div className="car-dpad" aria-label="Car directional controls">
                {([0, 1, 2, 3] as const).map((i) => { const Icon = [CaretUp, CaretLeft, CaretDown, CaretRight][i]; const binding = carBindings[i]; return <button key={i} className={`car-direction dir-${i}`} aria-label={binding.label} disabled={!btConnected || !binding.command} onPointerDown={(event) => pressCarControl(event, binding.command)} onPointerUp={releaseCar} onPointerCancel={releaseCar} onLostPointerCapture={releaseCar} onClick={(event) => { if (event.detail === 0 && sendText(binding.command)) sendText(stopCommand); }}><Icon weight="bold" /></button>; })}
                <span className="dpad-center"><img src="/assets/car/controller-center.png" alt="Textured cyan D-pad center" draggable={false} /></span>
              </div>
              <div className="car-face-buttons" aria-label="Car action buttons">
                {carBindings.slice(4).map((binding, i) => { const Icon = [Triangle, Square, X, Circle][i]; return <button key={i} className={`face-button face-${i}`} disabled={!btConnected || !binding.command} aria-label={`Send ${binding.label}`} onPointerDown={(event) => pressCarControl(event, binding.command)} onPointerUp={releaseCar} onPointerCancel={releaseCar} onLostPointerCapture={releaseCar} onClick={(event) => { if (event.detail === 0 && sendText(binding.command)) sendText(stopCommand); }}><Icon weight="bold" /></button>; })}
              </div>
            </div>
            <div className="car-hint"><span className="status-dot online" />Press and hold <span>·</span> release to send <code>{stopCommand}</code></div>
            <div className="car-actions-row">
              <button className="secondary-button configure-button" onClick={() => setConfiguring(true)}><PencilSimple /> Configure commands</button>
              <button className="stop-button" disabled={!btConnected} onClick={() => { if (releaseCarControl.current) releaseCar(); else sendText(stopCommand); }}><Square weight="fill" /> Stop</button>
            </div>
          </>}
        </section>
      )}
      {mode === "terminal" && (
        <section className="secondary-page terminal-page">
          <div className="section-heading terminal-intro"><div className="terminal-intro-title"><img src="/assets/brand/robocontrol-mascot.png" alt="" draggable={false} /><div><span className="eyebrow">BLUETOOTH SERIAL</span><h2>Terminal</h2></div></div><p>Send text commands to your Bluetooth SPP device.</p></div>
          <button className={`mode-device-chip ${btConnected ? "connected" : ""}`} onClick={() => openMode("devices")}><span className={`status-dot ${btConnected ? "online" : ""}`} />{btConnected ? (btName || "Serial connected") : "Choose Bluetooth device"}<CaretRight /></button>
          <div className="serial-toolbar">
            <label className="device-select-label">Line ending<select value={serialEnding} onChange={(event) => selectEnding(event.target.value as LineEnding)}>{Object.entries(lineEndingLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            <button className="secondary-button" disabled={!terminalLog.length} onClick={() => setTerminalLog([])}><TrashSimple /> Clear log</button>
          </div>
          <div className="terminal-log serial-log" aria-live="polite" ref={(element) => { if (element) element.scrollTop = element.scrollHeight; }}>
            {terminalLog.length ? terminalLog.map(({ time, direction, text }, index) => <p key={index} className={`serial-${direction.toLowerCase()}`}><time>{time}</time> <strong>{direction}</strong> <code>{JSON.stringify(text).slice(1, -1)}</code></p>) : <div className="terminal-empty"><ModeArtwork name="terminal" /><strong>No commands yet</strong><span>Commands and incoming data appear here.</span></div>}
          </div>
          <div className="terminal-legend"><span><Square weight="fill" /><span><b>TX</b> = sent to the device</span></span><span><Square weight="fill" /><span><b>RX</b> = from the device</span></span></div>
          <form className="terminal-composer" onSubmit={(event) => {
            event.preventDefault();
            if (terminalText && sendText(terminalText, terminalEnding)) setTerminalText("");
            (document.activeElement as HTMLElement | null)?.blur();
            onNavigate();
          }}>
            <Field value={terminalText} maxLength={512} onChange={(event) => setTerminalText(event.target.value)} placeholder="Enter a command" aria-label="Terminal command" autoComplete="off" spellCheck={false} />
            <button type="submit" aria-label="Send command" disabled={!btConnected || !terminalText}><PaperPlaneTilt /></button>
          </form>
          <p className="info-note">TX is written to the link. RX is data from the board. Line endings are shown as {"\\n"} and {"\\r"}.</p>
        </section>
      )}
      {mode === "voice" && (
        <VoicePanel
          native={native} TextArea={TextArea} project={project} btConnected={btConnected} btName={btName}
          modelsOpen={voiceModelsOpen} onModelsOpen={(open) => { setVoiceModelsOpen(open); onNavigate(); requestAnimationFrame(() => document.querySelector(".app-scroll")?.scrollTo(0,0)); }}
          request={requestAndroid} onConnect={() => openMode("devices")}
          onSend={(command) => sendText(command, "lf")}
        />
      )}
      {mode === "smart" && (
        <section className="secondary-page smart-page">
          <div className="section-heading"><span className="eyebrow">YOUR CUSTOM PANEL</span><h2>Your custom panel</h2><p>Assign a label and command to each button.</p></div>
          <button className={`mode-device-chip ${btConnected ? "connected" : ""}`} onClick={() => openMode("devices")}><span className={`status-dot ${btConnected ? "online" : ""}`} />{btConnected ? (btName || "Serial connected") : "Choose Bluetooth device"}<CaretRight /></button>
          {configuring ? <BindingEditor title="Smart buttons" rows={smartBindings} resizable onSave={(rows) => { saveBindings("smart", rows); setConfiguring(false); }} onCancel={() => setConfiguring(false)} Field={Field} /> : <>
            <div className="smart-grid">{smartBindings.map((binding, i) => <button key={i} className="smart-button" disabled={!btConnected || !binding.command} onClick={() => sendText(binding.command)}><span className="smart-light" /><strong>{binding.label || `Button ${i + 1}`}</strong><small>{binding.command ? `Send “${binding.command}”` : "Set a command"}</small></button>)}</div>
            <div className="smart-mascot-note"><img src="/assets/brand/robocontrol-mascot.png" alt="" draggable={false} /><p>{btConnected ? "Set your commands, then tap a button to send." : "Connect a device and set commands to enable."}</p></div>
            <button className="primary-button configure-button" onClick={() => setConfiguring(true)}><PencilSimple /> Configure buttons</button>
          </>}
        </section>
      )}
      {tab === "drive" && (
        mode === "hexapod" && <>
        <>
          <section className="robot-hero" aria-label="Robot status">
            <img
              src={`${ASSETS}robot.png`}
              alt="Black six-legged Freenove hexapod robot"
              draggable={false}
            />
            <div>
              <h2>
                {ready ? (
                  <>
                    Ready to
                    <br />
                    explore
                  </>
                ) : (
                  <>
                    Let’s get
                    <br />
                    connected
                  </>
                )}
              </h2>
              <span className="hero-rule" />
            </div>
          </section>
          <section className="drive-control" aria-label="Drive controls">
            <div className="section-heading">
              <h2>Drive</h2>
              <p>{ready ? "Release to stop" : "Connect before moving"}</p>
            </div>
            <Joystick
              disabled={!ready}
              stopToken={stopToken}
              onMove={(x, y) => {
                if (Math.hypot(x, y) < 0.14) engine.stop();
                else engine.hold(crawl(-x * 42, -y * 42), "Walking");
              }}
              onStop={() => engine.stop()}
            />
            <div className="turn-row">
              <HoldButton
                label="Turn left"
                icon={<ArrowUUpLeft />}
                disabled={!ready}
                onStart={() => engine.hold([Order.TurnLeft], "Turning left")}
                onStop={() => engine.stop()}
              />
              <HoldButton
                label="Turn right"
                icon={<ArrowUUpRight />}
                disabled={!ready}
                onStart={() => engine.hold([Order.TurnRight], "Turning right")}
                onStop={() => engine.stop()}
              />
            </div>
            <button
              className="stop-button"
              onClick={() => {
                engine.stop();
                setStopToken((v) => v + 1);
                setNotice(
                  state.busy ? "Stopping after this step" : "Movement stopped",
                );
              }}
              aria-label="Stop movement"
            >
              <Square weight="fill" />
              Stop
            </button>
            <button
              className="sleep-button"
              disabled={!ready}
              onClick={() => {
                engine.stop();
                engine.command(
                  [state.asleep ? Order.Activate : Order.Sleep],
                  state.asleep ? "Activating" : "Going to sleep",
                );
              }}
            >
              {state.asleep ? (
                <>
                  <Play />
                  Activate
                </>
              ) : (
                "Sleep"
              )}
            </button>
            {!ready && (
              <button
                className="connect-prompt"
                onClick={() => navigate("settings")}
              >
                <WifiHigh />
                Connect robot
              </button>
            )}
          </section>
        </>
        </>
      )}
      {tab === "body" && (
        mode === "hexapod" &&
        <section className="secondary-page body-page">
          <div className="section-heading">
            <h2>{bodyMode === "move" ? "Move body" : "Rotate body"}</h2>
            <p>
              {bodyMode === "move"
                ? "Drag the robot body."
                : "Drag the body to tilt it."}
            </p>
          </div>
          <div className="segmented" aria-label="Body control mode">
            <button
              className={bodyMode === "move" ? "selected" : ""}
              onClick={() => {
                engine.stop();
                setBodyMode("move");
                setAxes([0, 0, 0]);
              }}
            >
              Move body
            </button>
            <button
              className={bodyMode === "rotate" ? "selected" : ""}
              onClick={() => {
                engine.stop();
                setBodyMode("rotate");
                setAxes([0, 0, 0]);
              }}
            >
              Rotate body
            </button>
          </div>
          <span className="requested-pose-label">REQUESTED POSE</span>
          <BodyPad
            mode={bodyMode}
            values={axes}
            disabled={!ready}
            stopToken={stopToken}
            onChange={sendAxes}
          />
          <div className="pose-readout" aria-label="Requested body position">
            {bodyMode === "move" ? (
              <span>
                <b>
                  {axes[0] < 0 ? "Right" : "Left"} {Math.abs(axes[0])} mm ·{" "}
                  {axes[1] < 0 ? "Back" : "Forward"} {Math.abs(axes[1])} mm
                </b>
              </span>
            ) : (
              <>
                <span>
                  Roll <b>{axes[0]}°</b>
                </span>
                <span>
                  Pitch <b>{axes[1]}°</b>
                </span>
              </>
            )}
          </div>
          <Slider
            label={bodyMode === "move" ? "Body height" : "Turn body"}
            value={axes[2]}
            min={bodyMode === "move" ? 0 : -10}
            max={bodyMode === "move" ? 45 : 10}
            unit={bodyMode === "move" ? "mm" : "°"}
            disabled={!ready}
            onChange={(value) => sendAxes([axes[0], axes[1], value])}
          />
          <div className="body-actions">
            <button
              className="secondary-button"
              disabled={!ready}
              onClick={() => {
                setStopToken((v) => v + 1);
                sendAxes([0, 0, 0]);
              }}
            >
              <ArrowCounterClockwise />
              Center body
            </button>
            <button
              className="stop-button compact"
              onClick={() => {
                engine.stop();
                setStopToken((v) => v + 1);
              }}
            >
              <Square weight="fill" />
              Stop
            </button>
          </div>
        </section>
      )}
      {tab === "settings" && (
        mode === "hexapod" &&
        <section className="secondary-page settings-page">
          <div className="section-heading">
            <span className="eyebrow">YOUR ROBOT, YOUR CONTROL</span>
            <h2>Connection.</h2>
            <p>
              {demo
                ? "Explore the controls in demo mode."
                : "Join your robot’s Wi-Fi, then connect."}
            </p>
          </div>
          <div className="wifi-instructions">
            <WifiHigh size={28} />
            <div>
              <strong>Freenove Hexapod Robot</strong>
              <p>
                Password: <span>Freenove</span>
              </p>
            </div>
          </div>
          {native && !demo && (
            <button
              className="secondary-button"
              onClick={() =>
                window.HexapodNative?.request(
                  JSON.stringify({ id: 0, action: "wifi" }),
                )
              }
            >
              Open Wi-Fi settings
            </button>
          )}
          <div className="connection-fields">
            <label>
              Robot address
              <Field
                value={host}
                onChange={(e) => setHost(e.target.value)}
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                disabled={ready || state.status === "connecting"}
                aria-label="Robot address"
              />
            </label>
            <label>
              Port
              <Field
                value={port}
                onChange={(e) => setPort(e.target.value)}
                inputMode="numeric"
                autoComplete="off"
                disabled={ready || state.status === "connecting"}
                aria-label="Port"
              />
            </label>
          </div>
          <button
            className={`primary-button ${ready ? "disconnect-button" : ""}`}
            disabled={state.status === "connecting"}
            onClick={() => (ready ? engine.disconnect() : connect())}
          >
            {ready ? (
              <>
                <PlugsConnected />
                {demo ? "End demo" : "Disconnect"}
              </>
            ) : state.status === "connecting" ? (
              "Connecting…"
            ) : (
              <>
                <WifiHigh />
                {demo ? "Start demo" : "Connect robot"}
              </>
            )}
          </button>
          {demo && (
            <p className="info-note">
              Demo uses simulated commands and a sample battery reading. Install
              the Android app to control your robot.
            </p>
          )}
        </section>
      )}
    </>
  );
  return (
    <div className={`hexapod-app ${native ? "native-app" : "preview-app"} mode-${mode}`}>
      <div className="header-corners" aria-hidden="true">
        <img className="header-corner-left" src="/assets/brand/corner-left.png" alt="" draggable={false} />
        <img className="header-corner-right" src="/assets/brand/corner-right.png" alt="" draggable={false} />
      </div>
      <header className={`app-header ${mode === "home" ? "home-header" : "mode-header"}`}>
        <div className="header-brand">
          {mode === "home" && <img className="brand-mascot" src="/assets/brand/robocontrol-mascot.png" alt="RoboContol robot mascot holding a phone" draggable={false} />}
          <div>
          {mode !== "home" && <button className="header-back" aria-label={backLabel} onClick={back}><ArrowLeft /></button>}
          
          <h1>{mode === "hexapod" && <Spider />}{mode === "voice" && voiceModelsOpen ? "Speech models" : mode === "projects" && projectForm === "create" ? "New project" : modeTitles[mode]}</h1>
          </div>
        </div>
        {mode === "home" ? <button
          className="home-connection"
          aria-label="Connect a device"
          onClick={() => openMode("devices")}
        >
          <Bluetooth /><span>{btConnected ? "Connected" : "Disconnected"}</span>
        </button> : mode !== "hexapod" && mode !== "privacy" && !(mode === "voice" && voiceModelsOpen) && <button className="home-connection" aria-label="Bluetooth device" onClick={() => openMode("devices")}><Bluetooth /><span>{btConnected ? "Connected" : "Disconnected"}</span></button>}
      </header>
      {mode === "hexapod" && <button
        className="connection-status"
        onClick={() => navigate("settings")}
        aria-label="View connection settings"
      >
        <span className={`status-dot ${ready ? "online" : ""}`} />
        <span>
          {ready
            ? "Connected"
            : state.status === "connecting"
              ? "Connecting…"
              : "Disconnected"}
        </span>
        {demo && <span className="demo-badge">DEMO</span>}
        <span className="voltage">
          {state.voltage === null ? "— V" : `${state.voltage.toFixed(2)} V`}
        </span>
      </button>}
      <Scroll className="app-scroll">
        <div key={mode} data-screen-direction={direction.current} className={`app-content ${tab === "drive" ? "drive-page" : ""} ${mode === "home" ? "home-content" : ""}`}>
          {content}
        </div>
      </Scroll>
      {(state.error || notice) && (
        <div
          className={`notice ${state.error ? "error" : ""}`}
          role={state.error ? "alert" : "status"}
        >
          <span>{state.error || notice}</span>
          <button
            aria-label="Dismiss message"
            onClick={() => (state.error ? engine.disconnect() : setNotice(""))}
          >
            <X />
          </button>
        </div>
      )}
      {mode === "hexapod" ? <footer className="app-footer">
        <nav aria-label="Main navigation">
            {(
            [
              { id: "drive", label: "Drive", Icon: Spider },
              { id: "body", label: "Body", Icon: CubeTransparent },
              { id: "settings", label: "Settings", Icon: GearSix },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              aria-current={tab === id ? "page" : undefined}
              className={tab === id ? "active" : ""}
              onClick={() => navigate(id)}
            >
              <Icon />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <p>Built by Marwane Haddane</p>
      </footer> : mode !== "home" && <footer className="mode-footer"><p>Built by Marwane Haddane</p></footer>}
    </div>
  );
}


const exampleFiles = import.meta.glob(["../examples/**/*.ino", "../examples/**/*.py", "../examples/**/*.md"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;
type AndroidRequest = (action: string, args: Record<string, unknown>) => VoiceRequest;
function ExampleSource({ path, requestAndroid }: { path: string; requestAndroid: AndroidRequest }) {
  const code = exampleFiles[`../${path}`];
  const [status, setStatus] = useState("");
  const copy = async () => {
    setStatus("");
    try {
      if (window.HexapodNative) {
        const result = await requestAndroid("copyCode", { text: code }).result;
        if (!result.ok) throw new Error();
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const field = document.createElement("textarea");
        field.value = code; field.style.position = "fixed"; field.style.opacity = "0";
        document.body.appendChild(field); field.select();
        try { if (!document.execCommand("copy")) throw new Error(); }
        finally { field.remove(); }
      }
      setStatus("Code copied to clipboard.");
    } catch { setStatus("Could not copy. Select the code to copy it manually."); }
  };
  return code ? <details className="example-source"><summary>Read example code</summary>
    <p className="info-note">Upload this example to the matching board using its documented setup. Replace Wi-Fi placeholders locally.</p>
    <div className="example-toolbar"><button type="button" className="secondary-button" onClick={() => void copy()}><Copy /> Copy code</button><span role="status">{status}</span></div>
    <pre>{code}</pre>
  </details> : null;
}

function ControllerHub({ native, btConnected, btName, sendSerial, onBluetooth, onNavigate, onBackChange, resumeSelected, requestAndroid }: {
  native: boolean; btConnected: boolean; btName: string; sendSerial: (text: string) => boolean;
  onBluetooth: () => void; onNavigate: () => void;
  onBackChange: (handler?: () => void) => void;
  resumeSelected: boolean;
  requestAndroid: AndroidRequest;
}) {
  const [profiles, setProfiles] = useState(() => loadControllers(localStorage));
  const [selected, setSelected] = useState<string | undefined>(() => resumeSelected ? localStorage.getItem("robocontol-selected-controller") || undefined : undefined);
  const profile = profiles.find((p) => p.id === selected);
  const [page, setPage] = useState<"saved" | "library" | "import" | "export">("saved");
  const [tool, setTool] = useState<"all" | "keypad" | "rgb" | "led" | "camera">("all");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [capabilities, setCapabilities] = useState<string[]>([]);
  const [panel, setPanel] = useState<"keypad" | "rgb" | "led">("keypad");
  const generation = useRef(0);
  const queue = useRef(Promise.resolve());
  const Field = native ? "input" : KeyboardInput;
  const TextArea = native ? "textarea" : KeyboardTextarea;
  const camera = profile?.template === "esp32-cam" || profile?.template === "pi-camera" || profile?.template === "network-camera";
  const wifi = profile?.template === "esp32-wifi";
  const connected = wifi ? capabilities.length > 0 : btConnected;
  const dismiss = () => { (document.activeElement as HTMLElement | null)?.blur(); onNavigate(); };
  const changePage = (next: typeof page) => { dismiss(); setPage(next); setError(""); setMessage(""); requestAnimationFrame(() => document.querySelector(".app-scroll")?.scrollTo(0,0)); };
  useEffect(() => {
    try { localStorage.setItem(controllerStorageKey, JSON.stringify(profiles)); }
    catch { setError("Local storage is unavailable. Export your profile before closing."); }
  }, [profiles]);
  useEffect(() => {
    try {
      if (selected) localStorage.setItem("robocontol-selected-controller", selected);
      else localStorage.removeItem("robocontol-selected-controller");
    } catch { /* Profile storage reports the failure above. */ }
  }, [selected]);
  useEffect(() => {
    const clear = () => { generation.current++; setCapabilities([]); setConnecting(false); };
    const hidden = () => { if (document.hidden) clear(); };
    window.addEventListener("hexapod-background", clear);
    document.addEventListener("visibilitychange", hidden);
    return () => { clear(); window.removeEventListener("hexapod-background", clear); document.removeEventListener("visibilitychange", hidden); };
  }, []);
  const update = (changes: Partial<ControllerProfile>) => {
    setProfiles((old) => old.map((p) => p.id === selected ? { ...p, ...changes } : p));
    setMessage("");
  };
  const leave = () => { dismiss(); generation.current++; setCapabilities([]); setConnecting(false); setSelected(undefined); setTool("all"); setPage("saved"); setError(""); setMessage(""); requestAnimationFrame(() => document.querySelector(".app-scroll")?.scrollTo(0,0)); };
  useEffect(() => {
    onBackChange(profile || page !== "saved" ? leave : undefined);
    return () => onBackChange(undefined);
  },[profile?.id,page,onBackChange]);
  const connect = async () => {
    if (!profile) return;
    dismiss(); setError(""); setMessage(""); setCapabilities([]);
    const token = ++generation.current;
    try {
      const url = deviceEndpoint(profile.baseUrl, "status");
      setConnecting(true);
      const result = await controllerRequest("controllerHttp", { url });
      if (token !== generation.current) return;
      if (!result.ok) throw new Error(result.error);
      const caps = result.data?.capabilities;
      if (result.data?.api !== "robocontrol.v1" || !Array.isArray(caps) || !caps.every((c) => typeof c === "string") || !caps.some((c) => ["keypad", "rgb", "rover", "led"].includes(c)))
        throw new Error("This endpoint does not report a compatible robocontrol.v1 device profile.");
      setCapabilities(caps);
      setMessage("Compatible firmware connected. Commands require a device acknowledgement.");
    } catch (e) { if (token === generation.current) setError((e as Error).message); }
    finally { if (token === generation.current) setConnecting(false); }
  };
  const send = (text: string, release = false): Promise<boolean> => {
    if (!profile) return Promise.resolve(false);
    if (!wifi) {
      const ok = sendSerial(text);
      if (ok) setMessage(`${native ? "Sent on Bluetooth serial" : "Demo serial only"}. See Terminal for board replies.`);
      return Promise.resolve(ok);
    }
    const token = generation.current;
    const task = async () => {
      if (token !== generation.current && !release) return false;
      try {
        const body = wifiMessage(text);
        if (!release && (!connected || !capabilities.includes(body.command === "key" ? "keypad" : String(body.command))))
          throw new Error("Connect a profile that supports this command first.");
        const result = await controllerRequest("controllerHttp", { url: deviceEndpoint(profile.baseUrl, "command"), body });
        if (token !== generation.current) return false;
        if (!result.ok || result.data?.ok !== true) throw new Error(result.error || "Device rejected the command. Check its firmware command format.");
        setError(""); setMessage("Device acknowledged the command.");
        return true;
      } catch (e) {
        if (token === generation.current) { setError((e as Error).message); setCapabilities([]); }
        return false;
      }
    };
    const result = queue.current.then(task, task);
    queue.current = result.then(() => undefined);
    return result;
  };
  if (!profile) return <section className={`secondary-page controller-hub${page === "saved" ? " control-desk" : ""}`}>
    <div className="section-heading"><h2>{page === "saved" ? "Your control desk" : page === "import" ? "Import controller" : tool === "all" ? "Choose a template" : tool === "camera" ? "Camera templates" : tool === "keypad" ? "Keypad templates" : tool === "rgb" ? "RGB templates" : "LED templates"}</h2><p>{page === "saved" ? "Pick up where you left off." : page === "import" ? "Bring a shared controller into your collection." : "Choose your hardware, then add its connection details."}</p></div>
    {page === "saved" && <>
      <button className="desk-new-controller" onClick={() => { setTool("all"); changePage("library"); }}><Plus weight="bold" /><span>New controller</span><img src="/assets/brand/control-desk/new-controller.png" alt="" draggable={false} /></button>
      <section className="desk-saved" aria-label="Saved controllers"><h3>Saved controllers</h3>
      {profiles.length ? <div className="desk-saved-list">{profiles.map((p) => {
        const isCamera=p.template === "esp32-cam" || p.template === "pi-camera" || p.template === "network-camera";
        const art=p.template === "esp32-wifi" ? "esp32" : p.template === "pi-camera" ? "pi-camera" : isCamera ? "camera" : "keypad";
        const description=p.template === "esp32-wifi" ? "Keypad · RGB · LED" : p.template === "pi-camera" ? "Raspberry Pi Camera" : p.template === "esp32-cam" ? "ESP32-CAM · Wi-Fi" : p.template === "network-camera" ? "Camera by URL" : "Arduino · Bluetooth SPP";
        const serialConnected=p.template === "arduino-spp" && btConnected;
        return <button className="desk-saved-row" key={p.id} onClick={() => { dismiss(); setSelected(p.id); setPanel("keypad"); setError(""); requestAnimationFrame(() => document.querySelector(".app-scroll")?.scrollTo(0,0)); }}><span className="desk-product-art"><img src={`/assets/brand/control-desk/${art}.png`} alt="" draggable={false} /></span><span className="desk-saved-copy"><strong>{p.name}</strong><span>{description}</span><small className={serialConnected ? "online" : ""}>{p.template === "arduino-spp" ? <Bluetooth /> : <WifiHigh />}{serialConnected ? "Serial link connected" : "Disconnected"}</small></span><CaretRight /></button>;
      })}</div> : <div className="desk-empty"><p>No controllers yet.</p><span>Start with a template for your first build.</span></div>}
      </section>
      <section className="desk-tool-section" aria-label="Start from a tool"><img className="desk-corner-start" src="/assets/brand/corner-left.png" alt="" aria-hidden="true" /><img className="desk-corner-end" src="/assets/brand/corner-left.png" alt="" aria-hidden="true" /><h3>Start from a tool</h3><div className="desk-tool-grid">{([ ["keypad","Keypad"], ["rgb","RGB"], ["led","LED"], ["camera","Camera"] ] as const).map(([id,label]) => <button key={id} onClick={() => { setTool(id); changePage("library"); }}><img src={`/assets/brand/control-desk/${id}.png`} alt="" draggable={false} /><span>{label}</span></button>)}</div></section>
      <button className="desk-import" onClick={() => { setDraft(""); changePage("import"); }}><UploadSimple /><span>Import JSON</span></button>
      <div className="desk-mascot-message"><img src="/assets/brand/control-desk/mascot.png" alt="Friendly RoboContol robot holding a controller" draggable={false} /><p>One profile for every build.</p></div>
    </>}
    {page === "library" && <div className="template-library">{(Object.entries(controllerTemplates) as [TemplateId, typeof controllerTemplates[TemplateId]][]).filter(([id]) => tool === "all" || (tool === "camera" ? ["esp32-cam","pi-camera","network-camera"].includes(id) : tool === "keypad" ? ["arduino-spp","esp32-wifi"].includes(id) : id === "esp32-wifi")).map(([id, template]) => <article className="project-panel template-card" key={id}>
      <small className="template-transport">{template.transport}</small><h3>{template.title}</h3><p>{template.board}</p>
      <details><summary>Setup, commands & limits</summary><p>{template.setup}</p><p className="command-example">{template.commands}</p><p>{template.limits}</p><p>Repository example: <code>{template.example}</code></p><ExampleSource path={template.example} requestAndroid={requestAndroid} /></details>
      <button className="primary-button" disabled={profiles.length >= 50} onClick={() => { const p = createController(id); setProfiles((old) => [...old, p]); dismiss(); setPanel(tool === "rgb" ? "rgb" : tool === "led" ? "led" : "keypad"); setSelected(p.id); setError(""); requestAnimationFrame(() => document.querySelector(".app-scroll")?.scrollTo(0,0)); }}>Use template</button>
    </article>)}</div>}
    {page === "import" && <form className="project-panel" onSubmit={(e) => {
      e.preventDefault();
      try { if (profiles.length >= 50) throw new Error("Maximum 50 controllers. Delete one first."); const p = importController(draft); setProfiles((old) => [...old, p]); dismiss(); setSelected(p.id); setPage("saved"); setError(""); }
      catch { setError("Use a valid RoboContol controller export. Maximum 50 controllers."); }
    }}><label className="project-field">Controller JSON<TextArea value={draft} maxLength={24000} onChange={(e) => setDraft(e.target.value)} /></label><div className="project-actions"><button type="button" className="secondary-button" onClick={() => changePage("saved")}>Cancel</button><button className="primary-button" disabled={!draft.trim()}>Import</button></div></form>}
    {error && <p role="alert" className="controller-error">{error}</p>}
    {!native && <p className="info-note">UI preview only. Local Wi-Fi and camera access run in the installable Android app.</p>}
  </section>;
  const template = controllerTemplates[profile.template];
  return <section className="secondary-page controller-hub">
    <div className="section-heading"><span className="eyebrow">{camera ? "LOCAL CAMERA" : "YOUR CONTROL PANEL"}</span><h2>{profile.name}</h2><p>{template.transport}</p></div>
    <details className="project-panel controller-settings"><summary>Profile & setup</summary>
      <label className="project-field">Controller name<Field value={profile.name} maxLength={48} onChange={(e) => update({ name: e.target.value })} /></label>
      {wifi && <label className="project-field">Board base address<Field value={profile.baseUrl} placeholder="http://192.168.1.50" maxLength={1024} disabled={connected || connecting} onChange={(e) => update({ baseUrl: e.target.value })} autoCapitalize="none" autoCorrect="off" /></label>}
      <p>{template.board}</p><p>{template.setup}</p><p className="command-example">{template.commands}</p><p>{template.limits}</p><p>Example: <code>{template.example}</code></p><ExampleSource path={template.example} requestAndroid={requestAndroid} />
      <p>Saved on this phone. Exports include key commands, so review them before sharing. Network URLs are omitted.</p>
      <div className="project-actions"><button className="secondary-button" onClick={() => { setDraft(exportController(profile)); changePage(page === "export" ? "saved" : "export"); }}>Export JSON</button><button className="secondary-button" onClick={() => { setProfiles((old) => old.filter((p) => p.id !== profile.id)); leave(); }}>Delete profile</button></div>
      {page === "export" && <label className="project-field">Copy controller JSON<TextArea value={draft} readOnly onFocus={(e) => e.target.select()} /></label>}
    </details>
    {!camera && <>
      <div className={`controller-link ${connected ? "connected" : ""}`} role="status"><span className={`status-dot ${connected ? "online" : ""}`} /><span>{connecting ? "Connecting…" : connected ? wifi ? "Wi-Fi firmware connected" : `${native ? "Bluetooth" : "Demo Bluetooth"}: ${btName || "Serial connected"}` : "Disconnected"}</span></div>
      {wifi ? <>
        {!profile.baseUrl && <p className="info-note">Open Profile & setup and enter your board address first.</p>}
        <button className="secondary-button" disabled={connecting} onClick={() => { if (connected) { generation.current++; setCapabilities([]); setMessage(""); } else void connect(); }}>{connected ? "Disconnect" : connecting ? "Checking firmware…" : "Connect Wi-Fi profile"}</button>
        <p className="info-note">Only connect on a trusted local network. HTTP is unencrypted. Phone and board need a network path.</p>
        <div className="segmented"><button className={panel === "keypad" ? "selected" : ""} onClick={() => { dismiss(); setPanel("keypad"); }}>Keypad</button><button className={panel === "rgb" ? "selected" : ""} onClick={() => { dismiss(); setPanel("rgb"); }}>RGB light</button><button className={panel === "led" ? "selected" : ""} onClick={() => { dismiss(); setPanel("led"); }}>LED</button></div>
      </> : <button className="secondary-button" onClick={onBluetooth}>Choose Bluetooth Classic SPP device</button>}
      {panel === "led" && wifi ? <div className="project-panel"><h3>LED control</h3><p className="info-note">GPIO2 test LED · state changes require compatible firmware acknowledgement. Board polarity may vary.</p><button className="primary-button" disabled={!connected || !capabilities.includes("led")} onClick={() => void send(JSON.stringify({ command: "led", on: true }))}><Lightbulb /> LED on</button><button className="secondary-button" disabled={!connected || !capabilities.includes("led")} onClick={() => void send(JSON.stringify({ command: "led", on: false }))}>LED off</button></div> : panel === "rgb" && wifi ? <RgbController connected={connected && capabilities.includes("rgb")} send={(value) => send(value)} /> : <ConfigurableKeypad key={profile.id} profile={profile} update={update} native={native} connected={connected && (!wifi || capabilities.includes("keypad"))} send={send} onNavigate={dismiss} />}
    </>}
    {camera && <CameraController key={profile.id} profile={profile} update={update} native={native} />}
    {error && <p role="alert" className="controller-error">{error}</p>}
    {message && <p role="status" className="controller-message">{message}</p>}
  </section>;
}

function ConfigurableKeypad({ profile, update, native, connected, send, onNavigate }: {
  profile: ControllerProfile; update: (p: Partial<ControllerProfile>) => void; native: boolean; connected: boolean;
  send: (text: string, release?: boolean) => Promise<boolean>; onNavigate: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [editIndex, setEditIndex] = useState(0);
  const [active, setActive] = useState<number[]>([]);
  const held = useRef(new Map<number, KeyBinding>());
  const toggleGesture = useRef<{ index: number; x: number; y: number; moved: boolean } | null>(null);
  const sendRef = useRef(send); sendRef.current = send;
  const Field = native ? "input" : KeyboardInput;
  const release = (index: number) => {
    const binding = held.current.get(index);
    held.current.delete(index);
    setActive([...held.current.keys()]);
    if (binding?.release) void sendRef.current(binding.release, true);
  };
  const releaseAll = () => { for (const index of [...held.current.keys()]) release(index); };
  useEffect(() => {
    const hidden = () => { if (document.hidden) releaseAll(); };
    window.addEventListener("blur", releaseAll);
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("hexapod-background", releaseAll);
    return () => { releaseAll(); window.removeEventListener("blur", releaseAll); document.removeEventListener("visibilitychange", hidden); window.removeEventListener("hexapod-background", releaseAll); };
  }, []);
  useEffect(() => { if (!connected) releaseAll(); }, [connected]);
  const press = (index: number) => {
    const key = profile.keys[index];
    if (!connected || !key.command || held.current.has(index)) return;
    const binding = { ...key };
    held.current.set(index, binding); setActive([...held.current.keys()]);
    void send(key.command).then((ok) => { if (!ok && held.current.get(index) === binding) release(index); });
  };
  const edit = (changes: Partial<KeyBinding>) => update({ keys: profile.keys.map((key, index) => index === editIndex ? { ...key, ...changes } : key) });
  return <div className="keypad-controller">
    <div className="controller-title"><h3>Keypad · {profile.columns} × 4</h3><button className="secondary-button" onClick={() => { releaseAll(); onNavigate(); setEditing(!editing); }}>{editing ? "Done" : "Edit keys"}</button></div>
    {editing && <div className="project-panel keypad-editor">
      <label className="device-select-label">Layout<select value={profile.columns} onChange={(e) => {
        const columns = +e.target.value as 3 | 4;
        const defaults = defaultKeys(columns, profile.template === "esp32-wifi");
        update({ columns, keys: defaults.map((key) => profile.keys.find((old) => old.label === key.label) || key) }); setEditIndex(0);
      }}><option value="3">3 × 4</option><option value="4">4 × 4</option></select></label>
      <label className="device-select-label">Key to edit<select value={editIndex} onChange={(e) => setEditIndex(+e.target.value)}>{profile.keys.map((key, index) => <option key={index} value={index}>{index + 1}: {key.label}</option>)}</select></label>
      <label className="project-field">Key label<Field maxLength={18} value={profile.keys[editIndex].label} onChange={(e) => edit({ label: e.target.value })} /></label>
      <label className="device-select-label">Behavior<select value={profile.keys[editIndex].toggle ? "toggle" : "momentary"} onChange={(e) => edit({ toggle: e.target.value === "toggle" })}><option value="momentary">Momentary · press / release</option><option value="toggle">Toggle · tap on / tap off</option></select></label>
      <label className="project-field">Press / ON command<Field maxLength={256} value={profile.keys[editIndex].command} onChange={(e) => edit({ command: e.target.value })} /></label>
      <label className="project-field">Release / OFF command (optional)<Field maxLength={256} value={profile.keys[editIndex].release} onChange={(e) => edit({ release: e.target.value })} /></label>
      <p className="info-note">Wi-Fi commands are JSON objects with a command field. Serial commands use LF. Motion keys should be momentary with an explicit stop command. Without a release command, releasing or toggling off changes only the local key state.</p>
    </div>}
    <p className="info-note">Hold a momentary key; lift to send its release command. Tap a toggle to turn it on or off. Leaving this panel sends configured releases. Delivery depends on the connection; use a firmware motion timeout.</p>
    <div className="configurable-keypad" style={{ gridTemplateColumns: `repeat(${profile.columns}, minmax(0, 1fr))` }} aria-label="Configurable keypad" data-scroll-drag="ignore">
      {profile.keys.map((key, index) => <button type="button" key={index} disabled={!connected || editing || !key.command} className={active.includes(index) ? "key-active" : ""} aria-label={`Key ${key.label || index + 1}`} aria-pressed={key.toggle ? active.includes(index) : undefined}
        onPointerDown={(event) => { if (event.button !== 0) return; if (key.toggle) { toggleGesture.current = { index, x: event.clientX, y: event.clientY, moved: false }; return; } event.currentTarget.setPointerCapture(event.pointerId); press(index); }}
        onPointerMove={(event) => { const gesture = toggleGesture.current; if (key.toggle && gesture?.index === index && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 8) gesture.moved = true; }}
        onPointerUp={() => { if (!key.toggle) release(index); }} onPointerCancel={() => { if (!key.toggle) release(index); }} onLostPointerCapture={() => { if (!key.toggle) release(index); }}
        onKeyDown={(event) => { if (!key.toggle && !event.repeat && [" ", "Enter"].includes(event.key)) { event.preventDefault(); press(index); } }}
        onKeyUp={(event) => { if (!key.toggle && [" ", "Enter"].includes(event.key)) { event.preventDefault(); release(index); } }} onBlur={() => { if (!key.toggle) release(index); }}
        onClick={(event) => { if (key.toggle) { if (event.detail > 0 && toggleGesture.current?.index === index && toggleGesture.current.moved) return; if (held.current.has(index)) release(index); else press(index); } else if (event.detail === 0) { press(index); release(index); } }}>
        <strong>{key.label || index + 1}</strong><small>{key.toggle ? active.includes(index) ? "ON · tap off" : "Toggle" : key.release ? "Hold · release" : "Press only"}</small>
      </button>)}
    </div>
  </div>;
}

function RgbController({ connected, send }: { connected: boolean; send: (value: string) => Promise<boolean> }) {
  const [color, setColor] = useState("#4167c8");
  const [brightness, setBrightness] = useState(75);
  const [busy, setBusy] = useState(false);
  const value = rgbMessage(color, brightness);
  return <div className="rgb-controller"><h3>RGB light</h3><p className="info-note">Basic RGB LED · robocontrol.v1 profile. Changes are staged until you tap Send color. Connect compatible RGB firmware to enable sending.</p>
    <label className="rgb-picker" style={{ backgroundColor: color }} data-scroll-drag="ignore"><input type="color" aria-label="Choose RGB color" value={color} onChange={(e) => setColor(e.target.value)} /><span>Choose color</span></label>
    <label className="rgb-brightness" data-scroll-drag="ignore">Brightness <strong>{brightness}%</strong><input aria-label="RGB brightness" type="range" min="0" max="100" value={brightness} onChange={(e) => setBrightness(+e.target.value)} /></label>
    <div className="rgb-presets">{rgbPresets.map((preset) => <button key={preset.name} className="secondary-button" onClick={() => setColor(`#${[preset.r, preset.g, preset.b].map((v) => v.toString(16).padStart(2, "0")).join("")}`)}><span style={{ backgroundColor: `rgb(${preset.r},${preset.g},${preset.b})` }} />{preset.name}</button>)}</div>
    <p className="rgb-values">Red {value.r} · Green {value.g} · Blue {value.b}</p>
    <button className="primary-button" disabled={!connected || busy} onClick={async () => { setBusy(true); try { await send(JSON.stringify(value)); } finally { setBusy(false); } }}>{busy ? "Sending…" : "Send color"}</button>
    <p className="info-note">Values describe the requested color. WS2812/NeoPixel strips need their own firmware; this template uses three PWM channels.</p>
  </div>;
}

function CameraController({ profile, update, native }: { profile: ControllerProfile; update: (p: Partial<ControllerProfile>) => void; native: boolean }) {
  const [state, setState] = useState<"disconnected" | "loading" | "live" | "error">("disconnected");
  const [frame, setFrame] = useState("");
  const [error, setError] = useState("");
  const [telemetry, setTelemetry] = useState<Record<string, unknown>>();
  const [statusState, setStatusState] = useState("Status endpoint not configured");
  const [updated, setUpdated] = useState("");
  const generation = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const currentProfile = useRef(profile); currentProfile.current = profile;
  const Field = native ? "input" : KeyboardInput;
  const stop = () => {
    generation.current++; timers.current.forEach(clearTimeout); timers.current = [];
    void controllerRequest("controllerCameraStop"); setFrame(""); setError(""); setTelemetry(undefined); setUpdated(""); setState("disconnected"); setStatusState(currentProfile.current.statusUrl ? "Status disconnected" : "Status endpoint not configured");
  };
  useEffect(() => {
    const hidden = () => { if (document.hidden) stop(); };
    window.addEventListener("hexapod-background", stop); document.addEventListener("visibilitychange", hidden);
    return () => { stop(); window.removeEventListener("hexapod-background", stop); document.removeEventListener("visibilitychange", hidden); };
  }, []);
  const start = async () => {
    stop(); const token = generation.current;
    const current = () => token === generation.current;
    const later = (callback: () => void, delay: number) => { const timer = setTimeout(() => { timers.current = timers.current.filter((id) => id !== timer); callback(); }, delay); timers.current.push(timer); };
    let url: string;
    let statusUrl: string | undefined;
    setError(""); setState("loading");
    try { url = localHttpUrl(profile.streamUrl); if (profile.statusUrl) statusUrl = localHttpUrl(profile.statusUrl); }
    catch (e) { setState("error"); setError((e as Error).message); return; }
    const pollStatus = async () => {
      if (!statusUrl || !current()) return;
      setStatusState("Checking status…");
      const result = await controllerRequest("controllerHttp", { url: statusUrl });
      if (!current()) return;
      if (result.ok && result.data) { setTelemetry(result.data); setStatusState("Status live"); setUpdated(new Date().toLocaleTimeString()); }
      else { setTelemetry(undefined); setUpdated(""); setStatusState("Status unavailable · retrying"); }
      later(() => { void pollStatus(); }, 3000);
    };
    if (statusUrl) void pollStatus();
    let session: number | undefined;
    if (profile.format === "mjpeg") {
      const result = await controllerRequest("controllerCameraStart", { url });
      if (!current()) return;
      if (!result.ok) { setState("error"); setError(result.error || "Could not open camera."); return; }
      session = result.session;
    }
    const read = async () => {
      if (!current()) return;
      const result = await controllerRequest(profile.format === "mjpeg" ? "controllerCameraFrame" : "controllerSnapshot", profile.format === "mjpeg" ? { session } : { url });
      if (!current()) return;
      if (!result.ok || !result.frame) { setFrame(""); setState("error"); setError(result.error || "No camera frame received."); void controllerRequest("controllerCameraStop"); return; }
      setFrame(result.frame); setState("live");
      later(() => { void read(); }, profile.format === "mjpeg" ? 100 : 1000);
    };
    void read();
  };
  const running = state === "live" || state === "loading";
  return <div className="camera-controller">
    <div className="project-panel">
      <label className="project-field">Stream / snapshot URL<Field placeholder="http://192.168.1.50:81/stream" value={profile.streamUrl} maxLength={1024} disabled={running} autoCapitalize="none" autoCorrect="off" onChange={(e) => update({ streamUrl: e.target.value })} /></label>
      <label className="device-select-label">Format<select value={profile.format} disabled={running} onChange={(e) => update({ format: e.target.value as "mjpeg" | "snapshot" })}><option value="mjpeg">MJPEG over HTTP</option><option value="snapshot">JPEG snapshot · refresh every second</option></select></label>
      <label className="project-field">Separate status URL (optional)<Field placeholder="http://192.168.1.50/status" value={profile.statusUrl} maxLength={1024} disabled={running} autoCapitalize="none" autoCorrect="off" onChange={(e) => update({ statusUrl: e.target.value })} /></label>
      <p className="info-note">Private IPv4 HTTP only. Use a trusted network; video and status are unencrypted. Phone and camera need a network path. No Bluetooth video, RTSP, redirects, or login URLs.</p>
    </div>
    <div className="camera-state" role="status"><span className={`status-dot ${state === "live" ? "online" : ""}`} />{state === "loading" ? "Loading camera…" : state === "live" ? profile.format === "snapshot" ? "Snapshots updating" : "Camera live" : state === "error" ? "Camera connection failed" : "Camera disconnected"}</div>
    <div className="camera-viewport">{frame ? <img src={frame} alt="Local camera view" draggable={false} onError={() => { stop(); setState("error"); setError("The camera returned an invalid JPEG image."); }} /> : <div><CubeTransparent size={38} /><p>{state === "loading" ? "Waiting for the first frame…" : "Your camera view will appear here"}</p></div>}</div>
    <div className="project-actions"><button className="primary-button" disabled={!profile.streamUrl} onClick={() => { void start(); }}>{state === "disconnected" ? "Connect camera" : "Reconnect"}</button><button className="secondary-button" disabled={!running && state !== "error"} onClick={stop}>Disconnect</button></div>
    {error && <p className="controller-error" role="alert">{error}</p>}
    <div className="telemetry-panel"><h3>Device status</h3><p role="status">{statusState}{updated ? ` · ${updated}` : ""}</p><dl>{telemetryFields(telemetry).map((field) => <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl><small>Video and telemetry are separate endpoints. Unavailable fields are never estimated.</small></div>
  </div>;
}

type VoiceRequest = { id: number; result: Promise<DeviceResult>; cancel: () => void };
type VoicePanelProps = {
  native: boolean;
  TextArea: "textarea" | typeof KeyboardTextarea;
  project?: Project;
  btConnected: boolean;
  btName: string;
  request: (action: string, args: Record<string, unknown>) => VoiceRequest;
  onConnect: () => void;
  onSend: (command: string) => boolean;
  modelsOpen: boolean;
  onModelsOpen: (open: boolean) => void;
};

const modelDetails: Record<VoiceModelStatus, string> = {
  installed: "Language model installed. You can listen without internet.",
  pending: "Android has queued the download. Check again when it finishes.",
  downloadable: "An offline language model is available to download.",
  unsupported: "The installed speech service does not offer this locale offline.",
  unavailable: "Android has no on-device recognizer available. Check speech settings or use the system recognizer.",
  unknown: "The speech service did not report model availability. You can request it or check Android speech settings.",
  settings: "Install language data in your speech provider’s settings, then return and try listening.",
  requested: "Download requested. Follow any Android prompt, then check the model status.",
};

function VoicePanel({ native, TextArea, project, btConnected, btName, request, onConnect, onSend, modelsOpen, onModelsOpen }: VoicePanelProps) {
  const [locale, setLocale] = useState<SpeechLocale>(() => {
    const saved = localStorage.getItem("robocontrol-voice-locale");
    return saved && Object.hasOwn(speechLanguages, saved) ? saved as SpeechLocale : "en-US";
  });
  const [provider, setProvider] = useState<SpeechProvider>(() => {
    const saved=localStorage.getItem("robocontrol-voice-provider");
    return isSpeechProvider(saved) ? saved : "system";
  });
  const [transcript, setTranscript] = useState("");
  const [media, setMedia] = useState<"listening" | "speaking">();
  const [feedback, setFeedback] = useState("");
  const [commandFeedback, setCommandFeedback] = useState("");
  const [model, setModel] = useState<VoiceModelStatus>();
  const [checking, setChecking] = useState(false);
  const [voskOpen, setVoskOpen] = useState(false);
  const [androidOpen, setAndroidOpen] = useState(false);
  const [wifiOnly, setWifiOnly] = useState(true);
  const policyRevision = useRef(0);
  const policyPending = useRef(false);
  const [models, setModels] = useState<OfflineSpeechModel[]>([]);
  const [catalogError, setCatalogError] = useState("");
  const [modelAction, setModelAction] = useState("");
  const [processing, setProcessing] = useState(false);
  const modelRequest = useRef<VoiceRequest | undefined>(undefined);
  const mediaRequest = useRef<VoiceRequest | undefined>(undefined);
  const bindings = project?.template === "car" ? [...project.carBindings, ...project.smartBindings] : project?.smartBindings ?? [];
  const example = bindings.find(({ label, command }) => label.trim() && command)?.label ?? speechLanguages[locale].sample;
  const packet = previewVoiceCommand(transcript, bindings, project?.lineEnding ?? "lf");
  const appModel=offlineSpeechModels.find(item => item.id === provider);
  const selectedModel=models.find(item => item.id === provider);
  const languageMatches=!appModel || appModel.language === "multilingual" || locale.startsWith(appModel.language);
  const readyToListen=!native || !appModel || (selectedModel?.status === "installed" && selectedModel.supported && languageMatches);
  const selectProvider=(value: SpeechProvider) => {
    setProvider(value); setFeedback(""); localStorage.setItem("robocontrol-voice-provider",value);
  };
  const readCatalog=useCallback(async () => {
    if (!native) return;
    const revision=policyRevision.current;
    const result=await request("voiceModels",{}).result;
    if (Array.isArray(result.models)) { setModels(result.models); setCatalogError(""); if (!policyPending.current && revision === policyRevision.current && typeof result.wifiOnly === "boolean") setWifiOnly(result.wifiOnly); }
    else if (result.error) setCatalogError(result.error);
  },[native,request]);
  useEffect(() => {
    if (!native) return;
    let active=true, polling=false;
    const refresh=async () => {
      if (!active || polling) return;
      polling=true;
        const revision=policyRevision.current;
      const result=await request("voiceModels",{}).result;
      polling=false;
      if (!active) return;
        if (Array.isArray(result.models)) { setModels(result.models); setCatalogError(""); if (!policyPending.current && revision === policyRevision.current && typeof result.wifiOnly === "boolean") setWifiOnly(result.wifiOnly); }
      else if (result.error) setCatalogError(result.error);
    };
    void refresh();
    const timer=setInterval(() => void refresh(),1500);
    return () => { active=false; clearInterval(timer); };
  },[native,request]);
  const manageModel=async (action: "voiceInstallModel" | "voiceRemoveModel" | "voiceCancelDownload", id: string) => {
    setModelAction(id); setCatalogError("");
    const result=await request(action,{model:id}).result;
    if (Array.isArray(result.models)) setModels(result.models);
    if (result.error) setCatalogError(result.error);
    if (result.ok && action === "voiceRemoveModel" && provider === id) selectProvider("system");
    setModelAction("");
  };

  const updateModel = useCallback(async (action: "voiceModel" | "voiceDownload") => {
    modelRequest.current?.cancel();
    const job = request(action, { locale });
    modelRequest.current = job;
    setChecking(true);
    const result = await job.result;
    if (modelRequest.current !== job) return;
    modelRequest.current = undefined;
    setChecking(false);
    setModel(result.status ?? "unknown");
    if (result.error) setFeedback(result.error);
  }, [locale, request]);

  useEffect(() => {
    setModel(undefined);
    setChecking(false);
    if (native && provider === "offline") void updateModel("voiceModel");
    return () => {
      const job = modelRequest.current;
      modelRequest.current = undefined;
      job?.cancel();
    };
  }, [native, provider, updateModel]);
  useEffect(() => () => {
    const job = mediaRequest.current;
    mediaRequest.current = undefined;
    job?.cancel();
  }, []);
  useEffect(() => {
    const progress=(event: Event) => {
      const detail=(event as CustomEvent<{id:number;phase:string}>).detail;
      if (detail?.id === mediaRequest.current?.id) setProcessing(detail.phase === "processing");
    };
    window.addEventListener("voice-progress",progress);
    return () => window.removeEventListener("voice-progress",progress);
  },[]);

  const updateTranscript = (value: string) => {
    setTranscript(value.slice(0, 512));
    setFeedback("");
    setCommandFeedback("");
  };
  const actOnSpeech = async (next: "listening" | "speaking") => {
    if (mediaRequest.current) return;
    setFeedback("");
    if (!native) {
      if (next === "listening") updateTranscript(example);
      setFeedback(next === "listening" ? "Sample transcript loaded for this preview." : "Speech playback is available on Android.");
      return;
    }
    const job = next === "listening"
      ? request("voiceListen", { locale, provider, offline: provider === "offline" })
      : request("voiceSpeak", { locale, text: transcript });
    mediaRequest.current = job;
    setMedia(next);
    setProcessing(false);
    const result = await job.result;
    if (mediaRequest.current !== job) return;
    mediaRequest.current = undefined;
    setMedia(undefined);
    setProcessing(false);
    if (result.ok && result.text !== undefined) updateTranscript(result.text);
    else if (result.ok && next === "speaking") setFeedback("Playback finished.");
    else if (result.error) setFeedback(result.error);
  };
  const cancelMedia = () => {
    const job = mediaRequest.current;
    mediaRequest.current = undefined;
    job?.cancel();
    setFeedback(media === "listening" ? "Listening cancelled." : "Playback stopped.");
    setMedia(undefined);
  };
  const openSpeechSettings = async (voices: boolean) => {
    const result = await request("voiceSettings", { voices }).result;
    setFeedback(result.error ?? "");
  };

  const renderModel=(item: (typeof offlineSpeechModels)[number]) => {
    const entry=models.find(model => model.id === item.id);
    const downloading=entry?.status === "downloading" || entry?.status === "installing";
    const installed=entry?.status === "installed";
    const supported=entry?.supported !== false;
    const languageReady=item.language === "multilingual" || locale.startsWith(item.language);
    const anyDownload=models.some(model => model.status === "downloading" || model.status === "installing");
    return <article className={`speech-model-card speech-model-row model-${item.id}`} key={item.id}>
      <span className="speech-model-icon"><Microphone /></span>
      <div className="speech-model-copy"><strong>{item.title}</strong><p>{item.language === "multilingual" ? "Multilingual" : item.language === "en" ? "English" : "French"} · {Math.ceil(item.sizeBytes/1048576)} MiB</p>
        <span className={`speech-model-status ${installed ? "installed" : ""}`} role="status">{!native ? "Available in Android app" : !entry ? "Checking phone…" : !supported ? "Unavailable on this processor" : downloading ? entry.status === "installing" ? "Verifying and installing…" : `Downloading · ${Math.round(entry.downloadedBytes / entry.sizeBytes * 100)}%` : installed ? provider === item.id ? "Installed · selected" : "Installed on this phone" : entry.error ?? "Not downloaded"}</span>
        {!installed && !downloading && <small>{item.id === "whisper-tiny" ? "Smaller Whisper model" : item.id === "whisper-base" ? "Larger model · more resources" : "Compact language pack"}</small>}
        {downloading && <progress max={item.sizeBytes} value={entry?.downloadedBytes ?? 0} aria-label={`${item.title} download progress`} />}
      </div>
      <div className="speech-model-actions">{downloading ? <button className="secondary-button" disabled={modelAction === item.id} onClick={() => void manageModel("voiceCancelDownload",item.id)}>Cancel download</button> : installed ? <><button className="primary-button" disabled={!!media || provider === item.id || !languageReady} onClick={() => selectProvider(item.id)}>{provider === item.id ? "Selected" : "Use model"}</button><button className="secondary-button" disabled={!!media || !!modelAction || entry?.inUse} onClick={() => void manageModel("voiceRemoveModel",item.id)}>Remove</button></> : <button className={item.id === "whisper-tiny" ? "primary-button" : "secondary-button"} aria-label={`Install ${item.title}`} disabled={!native || !entry || !supported || anyDownload || !!modelAction} onClick={() => void manageModel("voiceInstallModel",item.id)}><DownloadSimple /> Download</button>}</div>
      {installed && !languageReady && <small className="model-language-note">Choose {item.language === "fr" ? "French" : "English"} in Voice Lab to use this pack.</small>}
    </article>;
  };
  if (modelsOpen) return <section className="secondary-page speech-model-screen">
    <div className="section-heading voice-intro"><img src="/assets/brand/robocontrol-mascot.png" alt="" draggable={false} /><div><h2>Offline speech recognition</h2><p>Choose a model to understand speech on your phone.</p></div></div>
    <article className="speech-model-card speech-model-row android-model-row"><span className="speech-model-icon"><AndroidLogo /></span><div className="speech-model-copy"><strong>Android speech packs</strong><p>Managed by your Android speech service.</p></div><button className="secondary-button" disabled={!native || checking} onClick={() => { setAndroidOpen(!androidOpen); void updateModel("voiceModel"); }}>Check availability</button></article>
    {androidOpen && <div className="android-model-options"><p role="status">{checking ? "Checking…" : modelDetails[model ?? "unknown"]}</p><button className="primary-button" disabled={!native || checking} onClick={() => void updateModel("voiceDownload")}>Download Android speech pack</button><button className="secondary-button" disabled={!native} onClick={() => void openSpeechSettings(false)}>Open speech settings</button></div>}
    {offlineSpeechModels.filter(item => item.id.startsWith("whisper-")).map(renderModel)}
    <article className="speech-model-card speech-model-row vosk-model-row"><span className="speech-model-icon"><Stack /></span><div className="speech-model-copy"><strong>Vosk language packs</strong><p>Choose a language · size varies</p></div><button className="secondary-button" aria-expanded={voskOpen} onClick={() => setVoskOpen(!voskOpen)}>{voskOpen ? "Hide packs" : "Browse packs"}</button></article>
    {voskOpen && <div className="vosk-language-packs">{offlineSpeechModels.filter(item => item.id.startsWith("vosk-")).map(renderModel)}</div>}
    <label className="speech-wifi-setting"><WifiHigh /><strong>Wi-Fi only downloads</strong><input type="checkbox" role="switch" checked={wifiOnly} disabled={!native || modelAction === "policy"} onChange={async (event) => {
        const next=event.target.checked; const previous=wifiOnly;
        policyPending.current=true; policyRevision.current++; setWifiOnly(next); setModelAction("policy");
      const result=await request("voiceSetDownloadPolicy",{wifiOnly:next}).result;
        if (typeof result.wifiOnly === "boolean") setWifiOnly(result.wifiOnly); else setWifiOnly(previous);
      if (result.error) setCatalogError(result.error);
        policyPending.current=false; policyRevision.current++;
      setModelAction("");
    }} /><span className="speech-switch-track" aria-hidden="true"><span /></span></label>
    <p className="speech-download-note"><Info /><span>Internet is needed to download. Offline models run on your phone; speed depends on your device. Whisper covers English, French and Arabic; dialect accuracy varies.</span></p>
    {catalogError && <p role="alert" className="controller-error">{catalogError}</p>}
    <button className="speech-playback-note" onClick={() => onModelsOpen(false)}><SpeakerHigh /><strong>Playback voices are managed in Voice Lab.</strong></button>
    <button className="speech-refresh" disabled={!native} onClick={() => void readCatalog()}>Refresh installed models</button>
  </section>;
  return (
    <section className="secondary-page voice-page">
      <div className="section-heading voice-intro"><img src="/assets/brand/robocontrol-mascot.png" alt="" draggable={false} /><div><h2>Speak, review, then send.</h2><p>{project ? `Review voice commands for ${project.name}.` : "Turn your words into a command for your board."}</p></div></div>
      <div className="voice-settings-grid">
        <label className="device-select-label">Speech language
          <select disabled={!!media} value={locale} onChange={(event) => {
            const value = event.target.value as SpeechLocale;
            setLocale(value);
            setFeedback("");
            localStorage.setItem("robocontrol-voice-locale", value);
            if (appModel && appModel.language !== "multilingual" && !value.startsWith(appModel.language)) selectProvider("system");
          }}>
            {(Object.entries(speechLanguages)).map(([tag, { label }]) => <option key={tag} value={tag}>{label}</option>)}
          </select>
        </label>
        <label className="device-select-label">Recognition
          <select disabled={!!media} value={provider} onChange={(event) => {
            const value = event.target.value as SpeechProvider;
            selectProvider(value);
          }}>
            <option value="system">System recognizer</option>
            <option value="offline">On-device only</option>
            {offlineSpeechModels.map(item => <option key={item.id} value={item.id} disabled={models.find(model => model.id === item.id)?.status !== "installed" || (item.language !== "multilingual" && !locale.startsWith(item.language))}>{item.title}{models.find(model => model.id === item.id)?.status === "installed" ? "" : " · install first"}</option>)}
          </select>
        </label>
      </div>
      <button className="secondary-button" onClick={() => { (document.activeElement as HTMLElement | null)?.blur(); onModelsOpen(true); }}><DownloadSimple /> Speech models</button>
      {provider === "offline" ? <div className="voice-model project-panel">
        <h3>Offline speech model</h3>
        <p className="info-note" aria-live="polite">{!native ? "Open RoboContol on Android to manage models." : checking ? "Checking with the speech service…" : modelDetails[model ?? "unknown"]}</p>
        {native && <div className="voice-actions">
          {(model === "downloadable" || model === "unknown") && <button type="button" className="primary-button" disabled={checking || !!media} onClick={() => void updateModel("voiceDownload")}><DownloadSimple /> Download model</button>}
          <button type="button" className="secondary-button" disabled={checking || !!media} onClick={() => void updateModel("voiceModel")}>Check status</button>
          <button type="button" className="secondary-button" disabled={!!media} onClick={() => void openSpeechSettings(false)}>Speech settings</button>
        </div>}
      </div> : <p className="info-note voice-provider-note">{appModel ? "The selected model runs on this phone. Record up to 12 seconds, finish recording, then review the transcript. Arabic dialect accuracy varies." : "English, French and Arabic. The system recognizer can use installed packs or the internet, depending on Android’s provider."}</p>}

      <div className="voice-workbench project-panel">
        <div className="voice-actions">
          <button type="button" className="primary-button voice-listen-button" disabled={!!media || !readyToListen || (provider === "offline" && native && model === "unavailable")} onClick={() => void actOnSpeech("listening")}><Microphone weight="fill" /><span>{media === "listening" ? processing ? "Transcribing on your phone…" : "Listening…" : native ? "Tap to speak" : "Try sample speech"}</span></button>
          {media === "listening" && appModel && !processing && <button className="secondary-button" onClick={() => { setProcessing(true); void request("voiceStopRecording",{}).result; }}>Finish recording</button>}
          {media === "listening" && provider !== "system" && <button type="button" className="secondary-button" onClick={cancelMedia}>Cancel</button>}
        </div>
        {appModel && !readyToListen && <p className="info-note">{!languageMatches ? "Choose a model that supports the selected language." : "Install this model in Speech models before listening."}</p>}
        <label className="project-field voice-transcript-field">Transcript
          <TextArea dir="auto" value={transcript} onChange={(event) => updateTranscript(event.target.value)} maxLength={512} rows={2} readOnly={!!media} placeholder="Speak or type a command" />
        </label>
        <div className="voice-actions">
          <button type="button" className="secondary-button" disabled={!!media} onClick={() => updateTranscript(example)}>Use example</button>
          <button type="button" className="secondary-button" disabled={!transcript.trim() || media === "listening"} onClick={() => media === "speaking" ? cancelMedia() : void actOnSpeech("speaking")}><SpeakerHigh /> {media === "speaking" ? "Stop playback" : "Read aloud"}</button>
          {native && <button type="button" className="secondary-button" disabled={!!media} onClick={() => void openSpeechSettings(true)}>Install playback voice</button>}
        </div>
        {feedback && <p className="voice-feedback" role="status">{feedback}</p>}
      </div>

      <div className="voice-output project-panel">
        <h3>Command preview</h3>
        <p className="info-note">Review the text and line ending. Recognition never sends a command automatically.</p>
        <button type="button" className={`mode-device-chip ${btConnected ? "connected" : ""}`} onClick={onConnect}><span className={`status-dot ${btConnected ? "online" : ""}`} />{btConnected ? btName || "Serial connected" : "Choose Bluetooth device"}<CaretRight /></button>
        {packet?.kind === "packet" ? <div className="voice-packet">
          <code dir="ltr">{packet.literal}</code>
          <small>{packet.mapped ? "Matched a saved button · " : ""}{packet.bytes} UTF-8 {packet.bytes === 1 ? "byte" : "bytes"}</small>
        </div> : <p className="info-note">{packet?.kind === "ambiguous" ? "More than one button matches. Type the board command directly." : "Enter a single-line transcript to preview the serial data."}</p>}
        <div className="voice-actions">
          <button type="button" className="primary-button" disabled={!!media || packet?.kind !== "packet" || !btConnected} onClick={() => {
            if (packet?.kind !== "packet") return;
            if (onSend(packet.command)) setCommandFeedback("Command submitted. See Terminal for the link result.");
          }}><PaperPlaneTilt /> Send command</button>
          {project?.template === "car" && <button type="button" className="secondary-button" disabled={!btConnected} onClick={() => {
            if (onSend(project.stopCommand)) setCommandFeedback("Stop command submitted.");
          }}><Square /> Send stop command</button>}
        </div>
        {commandFeedback && <p className="voice-feedback" role="status">{commandFeedback}</p>}
      </div>
    </section>
  );
}
function BodyPad({
  mode,
  values,
  disabled,
  stopToken,
  onChange,
}: {
  mode: "move" | "rotate";
  values: number[];
  disabled: boolean;
  stopToken: number;
  onChange: (v: number[]) => void;
}) {
  const active = useRef<number | null>(null);
  const grab = useRef<{ x: number; y: number; px: number; py: number } | null>(
    null,
  );
  const position = padFromBodyAxes(mode, values);
  const release = () => {
    active.current = null;
    grab.current = null;
  };
  useEffect(() => {
    release();
  }, [mode, disabled, stopToken]);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) release();
    };
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (active.current !== event.pointerId || !grab.current) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x =
      grab.current.px +
      ((event.clientX - grab.current.x) * 400) / (box.width * 42);
    const y =
      grab.current.py +
      ((event.clientY - grab.current.y) * 360) / (box.height * 42);
    onChange(bodyAxesFromPad(mode, x, y, values[2]));
  };
  return (
    <div
      className={`body-pad ${disabled ? "disabled" : ""}`}
      data-testid="body-pad"
      data-scroll-drag="ignore"
      role="group"
      aria-label={
        mode === "move"
          ? "Body position touch control"
          : "Body tilt touch control"
      }
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : 0}
      onPointerDown={(event) => {
        if (
          disabled ||
          event.button !== 0 ||
          active.current !== null ||
          !(event.target as Element).closest("[data-chassis]")
        )
          return;
        event.preventDefault();
        active.current = event.pointerId;
        grab.current = {
          x: event.clientX,
          y: event.clientY,
          px: position.x,
          py: position.y,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={drag}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onBlur={release}
      onKeyDown={(event) => {
        if (disabled) return;
        const steps: Record<string, [number, number]> = {
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
          ArrowUp: [0, -1],
          ArrowDown: [0, 1],
        };
        if (event.key === "Home") {
          event.preventDefault();
          onChange([0, 0, values[2]]);
          return;
        }
        const step = steps[event.key];
        if (!step) return;
        event.preventDefault();
        const scale = mode === "move" ? 30 : 10;
        onChange(
          bodyAxesFromPad(
            mode,
            position.x + step[0] / scale,
            position.y + step[1] / scale,
            values[2],
          ),
        );
      }}
    >
      <RobotRig mode={mode} values={values} disabled={disabled} />
      <span className="sr-only">
        Drag the chassis, or use arrow keys to adjust. Home centers the touch
        control.
      </span>
    </div>
  );
}
function readBindings(key: string, fallback: Binding[], variable = false): Binding[] {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return fallback;
    const parsed = JSON.parse(saved);
    if (variable) return parseSmartBindings(parsed) ?? fallback;
    if (!Array.isArray(parsed)) return fallback;
    return fallback.map((item, i) => ({
      label: String(parsed[i]?.label ?? item.label).slice(0, 18),
      command: String(parsed[i]?.command ?? item.command).slice(0, 80),
    }));
  } catch { return fallback; }
}
function BindingEditor({
  title, rows, onSave, onCancel, Field, resizable = false,
}: {
  title: string;
  rows: Binding[];
  onSave: (rows: Binding[]) => void;
  onCancel: () => void;
  Field: React.ElementType;
  resizable?: boolean;
}) {
  const [draft, setDraft] = useState(rows);
  const [count, setCount] = useState(rows.length);
  const resize = (next: number) => {
    if (next < 1 || next > maxSmartButtons) return;
    setDraft((all) => all.length >= next ? all : [...all, ...Array.from({ length: next - all.length }, (_, i) => ({ label: `Button ${all.length + i + 1}`, command: "" }))]);
    setCount(next);
  };
  return <div className={`binding-editor${resizable ? " smart-binding-editor" : ""}`}>
    <div className="binding-editor-title"><div><span className="eyebrow">PERSONALIZE</span><h3>{title}</h3></div><button className="icon-button" aria-label="Close editor" onClick={onCancel}><X /></button></div>
    {resizable && <div className="smart-count-setting"><div><strong>Number of buttons</strong><small>1–{maxSmartButtons} buttons · changes apply when saved</small></div><div className="smart-count-controls"><button type="button" aria-label="Remove last button" disabled={count === 1} onClick={() => resize(count - 1)}><Minus /></button><output aria-label="Button count" aria-live="polite">{count}</output><button type="button" aria-label="Add button" disabled={count === maxSmartButtons} onClick={() => resize(count + 1)}><Plus /></button></div></div>}
    {(resizable ? draft.slice(0, count) : draft).map((row, i) => <div className="binding-row" key={i}>
      {resizable && <span className="binding-index">{i + 1}</span>}
      <Field value={row.label} maxLength={18} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDraft((all) => all.map((item, j) => j === i ? { ...item, label: e.target.value } : item))} aria-label={`${title} button ${i + 1} label`} placeholder={`Button ${i + 1}`} />
      <Field value={row.command} maxLength={80} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDraft((all) => all.map((item, j) => j === i ? { ...item, command: e.target.value } : item))} aria-label={`${title} button ${i + 1} command`} placeholder="Command text" autoComplete="off" spellCheck={false} />
    </div>)}
    <p className="info-note">Car and button actions are sent as exact text; terminal and voice commands add a line break. Check your device’s command format.</p>
    <div className="binding-actions"><button className="secondary-button" onClick={onCancel}>Cancel</button><button className="primary-button" onClick={() => onSave(resizable ? draft.slice(0, count) : draft)}>Save controls</button></div>
  </div>;
}
function Slider({
  label,
  value,
  min,
  max,
  unit,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  disabled: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <label className="axis-slider">
      <span>
        {label}
        <output>
          {value > 0 ? "+" : ""}
          {value}
          {unit === "°" ? "" : " "}
          {unit}
        </output>
      </span>
      <input
        data-scroll-drag="ignore"
        type="range"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(+e.target.value)}
        aria-label={label}
      />
      <span className="range-endpoints">
        <small>
          {min}
          {unit}
        </small>
        <small>
          {max}
          {unit}
        </small>
      </span>
    </label>
  );
}
function HoldButton({
  label,
  icon,
  disabled,
  onStart,
  onStop,
}: {
  label: string;
  icon: React.ReactNode;
  disabled: boolean;
  onStart: () => void;
  onStop: () => void;
}) {
  return (
    <button
      data-scroll-drag="ignore"
      className="turn-button"
      disabled={disabled}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        onStart();
      }}
      onPointerUp={onStop}
      onPointerCancel={onStop}
      onLostPointerCapture={onStop}
      onKeyDown={(e) => {
        if (!e.repeat && (e.key === " " || e.key === "Enter")) {
          e.preventDefault();
          onStart();
        }
      }}
      onKeyUp={onStop}
      onBlur={onStop}
    >
      <span className="turn-icon">{icon}</span>
      <span>{label}</span>
    </button>
  );
}
function Joystick({
  disabled,
  stopToken,
  onMove,
  onStop,
}: {
  disabled: boolean;
  stopToken: number;
  onMove: (x: number, y: number) => void;
  onStop: () => void;
}) {
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const active = useRef<number | null>(null);
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (active.current !== event.pointerId) return;
    const r = event.currentTarget.getBoundingClientRect(),
      radius = r.width * 0.34;
    let x = (event.clientX - r.left - r.width / 2) / radius,
      y = (event.clientY - r.top - r.height / 2) / radius;
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    setPosition({ x: x * radius, y: y * radius });
    onMove(x, y);
  };
  const stop = () => {
    active.current = null;
    setPosition({ x: 0, y: 0 });
    onStop();
  };
  useEffect(() => {
    stop();
  }, [stopToken, disabled]);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) stop();
    };
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);
  return (
    <div
      className={`joystick ${disabled ? "disabled" : ""}`}
      role="group"
      aria-label="Movement joystick"
      data-scroll-drag="ignore"
      data-testid="joystick"
      onPointerDown={(e) => {
        if (disabled || e.button !== 0 || active.current !== null) return;
        e.preventDefault();
        active.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
    >
      <CaretUp className="joystick-arrow up" />
      <CaretDown className="joystick-arrow down" />
      <CaretLeft className="joystick-arrow left" />
      <CaretRight className="joystick-arrow right" />
      <img
        className="joystick-thumb"
        src={`${ASSETS}thumb.png`}
        alt=""
        draggable={false}
        style={{ transform: `translate(${position.x}px,${position.y}px)` }}
      />
      <div className="sr-only">
        {[
          [0, -1, "Forward"],
          [0, 1, "Backward"],
          [-1, 0, "Left"],
          [1, 0, "Right"],
        ].map(([x, y, label]) => (
          <button
            key={label}
            disabled={disabled}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                onMove(+x, +y);
              }
            }}
            onKeyUp={stop}
            onBlur={stop}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
