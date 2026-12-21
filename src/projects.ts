export type Binding = { label: string; command: string };
export type LineEnding = "none" | "lf" | "crlf" | "cr";
export type ProjectTemplate = "car" | "led" | "blank";

export type Project = {
  id: string;
  name: string;
  template: ProjectTemplate;
  deviceAddress: string;
  lineEnding: LineEnding;
  stopCommand: string;
  carBindings: Binding[];
  smartBindings: Binding[];
};

export const projectsKey = "robocontrol-projects-v1";
export const lineEndings: Record<LineEnding, string> = { none: "", lf: "\n", crlf: "\r\n", cr: "\r" };
export const lineEndingLabels: Record<LineEnding, string> = { none: "None", lf: "LF (\\n)", crlf: "CRLF (\\r\\n)", cr: "CR (\\r)" };
export const projectTemplates = {
  car: { title: "RC car", hint: "Directional controls and a configurable stop command" },
  led: { title: "LED lab", hint: "Toggle an LED and ask the board for its state" },
  blank: { title: "Blank project", hint: "Start with a terminal and map your own commands" },
};

export const defaultCarBindings: Binding[] = [
  { label: "Up", command: "O" },
  { label: "Left", command: "J" },
  { label: "Down", command: "K" },
  { label: "Right", command: "L" },
  { label: "Triangle", command: "A" },
  { label: "Square", command: "B" },
  { label: "X", command: "X" },
  { label: "Circle", command: "Y" },
];

export const defaultSmartBindings = Array.from({ length: 6 }, (_, index) => ({
  label: `Button ${index + 1}`,
  command: "",
}));
export const maxSmartButtons = 24;

function projectId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createProject(name: string, template: ProjectTemplate, carBindings = defaultCarBindings, smartBindings = defaultSmartBindings): Project {
  const ledBindings = [
    { label: "LED on", command: "LED ON" },
    { label: "LED off", command: "LED OFF" },
    { label: "Read state", command: "STATUS" },
  ];
  return {
    id: projectId(),
    name: name.trim().slice(0, 48) || projectTemplates[template].title,
    template,
    deviceAddress: "",
    lineEnding: template === "car" ? "none" : "lf",
    stopCommand: "0",
    carBindings: carBindings.map((row) => ({ ...row })),
    smartBindings: smartBindings.map((row, index) => (template === "led" && ledBindings[index]) || { ...row }),
  };
}

function parseBindings(value: unknown, minimum: number, maximum = minimum): Binding[] | undefined {
  if (!Array.isArray(value) || value.length < minimum || value.length > maximum) return;
  const rows: Binding[] = [];
  for (const row of value) {
    if (!row || typeof row.label !== "string" || typeof row.command !== "string") return;
    rows.push({ label: row.label.slice(0, 18), command: row.command.slice(0, 80) });
  }
  return rows;
}
export function parseSmartBindings(value: unknown): Binding[] | undefined {
  return parseBindings(value, 1, maxSmartButtons);
}

function parseProfile(value: Partial<Project> | null): Omit<Project, "id" | "deviceAddress"> | undefined {
  if (!value || typeof value.name !== "string" || !value.name.trim()) return;
  if (value.template !== "car" && value.template !== "led" && value.template !== "blank") return;
  if (value.lineEnding !== "none" && value.lineEnding !== "lf" && value.lineEnding !== "crlf" && value.lineEnding !== "cr") return;
  const carBindings = parseBindings(value.carBindings, 8);
  const smartBindings = parseSmartBindings(value.smartBindings);
  if (!carBindings || !smartBindings || typeof value.stopCommand !== "string" || !value.stopCommand.trim()) return;
  return {
    name: value.name.trim().slice(0, 48), template: value.template, lineEnding: value.lineEnding,
    stopCommand: value.stopCommand.slice(0, 80), carBindings, smartBindings,
  };
}

export function loadProjects(storage: Pick<Storage, "getItem">): Project[] {
  try {
    const values: unknown = JSON.parse(storage.getItem(projectsKey) ?? "[]");
    if (!Array.isArray(values)) return [];
    const projects: Project[] = [];
    for (const value of values) {
      const profile = parseProfile(value);
      if (!profile || typeof value.id !== "string" || projects.some((project) => project.id === value.id)) continue;
      const address = value.deviceAddress;
      const deviceAddress = typeof address === "string" && /^(?:[\dA-F]{2}:){5}[\dA-F]{2}$/i.test(address) ? address : "";
      projects.push({ ...profile, id: value.id, deviceAddress });
    }
    return projects;
  } catch {
    return [];
  }
}

export function exportProject(project: Project): string {
  const { name, template, lineEnding, stopCommand, carBindings, smartBindings } = project;
  return JSON.stringify({ version: 1, project: { name, template, lineEnding, stopCommand, carBindings, smartBindings } }, null, 2);
}

export function importProject(text: string): Project | undefined {
  if (text.length > 24_000) return;
  try {
    const value = JSON.parse(text);
    const profile = value?.version === 1 ? parseProfile(value.project) : undefined;
    if (profile) return { ...profile, id: projectId(), deviceAddress: "" };
  } catch {
    return;
  }
}
